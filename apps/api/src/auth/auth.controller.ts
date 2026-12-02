import {
  Controller,
  Post,
  Body,
  Res,
  Get,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { ConfigService } from '@nestjs/config';

@Controller('auth')
export class AuthController {
  constructor(
    private auth: AuthService,
    private users: UsersService,
    private config: ConfigService,
  ) {}

  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto, req.ip);
    const secureCookies =
      (this.config.get<string>('COOKIE_SECURE') || '').toLowerCase() === 'true' ||
      (process.env.NODE_ENV || '').toLowerCase() === 'production';
    const sameSite = secureCookies ? 'strict' : 'lax';
    res.cookie('access_token', result.accessToken, {
      httpOnly: true,
      sameSite,
      secure: secureCookies,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
    return { user: result.user };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('access_token', { path: '/' });
    return { ok: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: User) {
    const fresh = await this.users.markSeen(user.id);
    return this.users.toAuthUser(fresh || user);
  }

  @Post('ping')
  @UseGuards(JwtAuthGuard)
  async ping(@CurrentUser() user: User) {
    const fresh = await this.users.markSeen(user.id);
    return { ok: true, user: this.users.toAuthUser(fresh || user) };
  }

  @Get('ldap-status')
  ldapStatus() {
    return {
      enabled: (this.config.get<string>('LDAP_ENABLED') || 'false') === 'true',
    };
  }
}
