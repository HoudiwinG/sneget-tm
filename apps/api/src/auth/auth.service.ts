import {
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { LdapService } from './ldap.service';
import { DepartmentsService } from '../departments/departments.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly loginAttempts = new Map<
    string,
    { count: number; blockedUntil: number; firstFailedAt: number }
  >();

  constructor(
    private users: UsersService,
    private ldap: LdapService,
    private jwt: JwtService,
    private departments: DepartmentsService,
    private config: ConfigService,
  ) {}

  async login(dto: LoginDto, ip = 'unknown') {
    const username = dto.username.trim();
    const password = dto.password;
    const adminUsername = this.config.get<string>('ADMIN_USERNAME') || 'admin';
    const normalizedIp = ip || 'unknown';

    this.assertLoginAllowed(username, normalizedIp);

    try {
      const local = await this.users.findByUsername(username);
      if (local?.passwordHash && local.username === adminUsername) {
        const ok = await bcrypt.compare(password, local.passwordHash);
        if (ok) {
          this.users.assertCanLogin(local);
          this.recordLoginSuccess(username, normalizedIp);
          return this.issue(local);
        }
        if (local.authSource === 'local') {
          throw new UnauthorizedException('Неверный логин или пароль');
        }
      } else if (local?.authSource === 'local') {
        throw new UnauthorizedException(
          'Локальный вход разрешён только для администратора',
        );
      }

      if (this.ldap.isEnabled()) {
        const profile = await this.ldap.authenticate(username, password);
        if (profile) {
          const dept = await this.departments.findDefault();
          const user = await this.users.upsertLdapUser({
            username: profile.username,
            displayName: profile.displayName,
            email: profile.email,
            departmentId: dept?.id || null,
          });
          this.users.assertCanLogin(user);
          this.recordLoginSuccess(username, normalizedIp);
          return this.issue(user);
        }
      }

      throw new UnauthorizedException('Неверный логин или пароль');
    } catch (error) {
      this.recordLoginFailure(username, normalizedIp);
      throw error;
    }
  }

  private issue(user: Awaited<ReturnType<UsersService['findById']>>) {
    if (!user) throw new UnauthorizedException();
    this.users.assertCanLogin(user);
    const token = this.jwt.sign({
      sub: user.id,
      role: user.role,
      username: user.username,
    });
    return {
      accessToken: token,
      user: this.users.toAuthUser(user),
    };
  }

  private getRateLimitKeys(username: string, ip: string) {
    return [`user:${username.toLowerCase()}`, `ip:${ip}`];
  }

  private assertLoginAllowed(username: string, ip: string) {
    for (const key of this.getRateLimitKeys(username, ip)) {
      const state = this.loginAttempts.get(key);
      if (!state) continue;
      if (state.blockedUntil > Date.now()) {
        throw new UnauthorizedException(
          'Слишком много неудачных попыток входа. Повторите позже.',
        );
      }
      if (state.blockedUntil && state.blockedUntil <= Date.now()) {
        this.loginAttempts.delete(key);
      }
    }
  }

  private recordLoginSuccess(username: string, ip: string) {
    for (const key of this.getRateLimitKeys(username, ip)) {
      this.loginAttempts.delete(key);
    }
  }

  private recordLoginFailure(username: string, ip: string) {
    const maxAttempts = Number(this.config.get('AUTH_RATE_LIMIT_MAX') || 5);
    const windowMs = Number(this.config.get('AUTH_RATE_LIMIT_WINDOW_MS') || 300000);
    const lockMs = Number(this.config.get('AUTH_RATE_LIMIT_LOCK_MS') || 900000);
    const now = Date.now();
    for (const key of this.getRateLimitKeys(username, ip)) {
      const current = this.loginAttempts.get(key);
      const next =
        current && now - current.firstFailedAt < windowMs
          ? { ...current, count: current.count + 1 }
          : { count: 1, blockedUntil: 0, firstFailedAt: now };

      if (next.count >= maxAttempts) {
        next.blockedUntil = now + lockMs;
        this.logger.warn(
          `Login throttled for ${username} from ${ip} on ${key} after ${next.count} failures`,
        );
      } else {
        this.logger.warn(`Failed login for ${username} from ${ip}`);
      }

      this.loginAttempts.set(key, next);
    }
  }
}
