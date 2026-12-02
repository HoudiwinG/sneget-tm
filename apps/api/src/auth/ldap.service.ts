import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, ClientOptions } from 'ldapts';
import { UserRole } from '@snegpm/shared';

export interface LdapProfile {
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
}

@Injectable()
export class LdapService {
  private readonly logger = new Logger(LdapService.name);

  constructor(private config: ConfigService) {}

  isEnabled() {
    return (this.config.get<string>('LDAP_ENABLED') || 'false') === 'true';
  }

  private createClient() {
    const url = this.config.get<string>('LDAP_URL') || '';
    const requireTls =
      (this.config.get<string>('LDAP_REQUIRE_TLS') || 'true') === 'true';
    const allowInsecure =
      (this.config.get<string>('LDAP_ALLOW_INSECURE') || 'false') === 'true';

    if (requireTls && !url.toLowerCase().startsWith('ldaps://') && !allowInsecure) {
      throw new Error(
        'LDAP security policy requires ldaps://. Set LDAP_ALLOW_INSECURE=true only for temporary debugging.',
      );
    }
    const options: ClientOptions = {
      url,
      timeout: 10000,
      connectTimeout: 10000,
    };
    if (url.toLowerCase().startsWith('ldaps://')) {
      options.tlsOptions = {
        rejectUnauthorized:
          (this.config.get<string>('LDAP_TLS_REJECT_UNAUTHORIZED') ||
            'true') === 'true',
      };
    }
    return new Client(options);
  }

  private bindCandidates(bindDN: string): string[] {
    const candidates = [bindDN];
    if (bindDN.includes('@')) {
      const [user, domain] = bindDN.split('@');
      if (user && domain) {
        const netbios = domain.split('.')[0].toUpperCase();
        candidates.push(`${netbios}\\${user}`);
      }
    }
    return Array.from(new Set(candidates));
  }

  async authenticate(
    username: string,
    password: string,
  ): Promise<LdapProfile | null> {
    if (!this.isEnabled()) return null;
    if (!password) return null;

    const url = this.config.get<string>('LDAP_URL');
    const baseDN = this.config.get<string>('LDAP_BASE_DN');
    const bindDN = this.config.get<string>('LDAP_BIND_DN');
    const bindPassword = this.config.get<string>('LDAP_BIND_PASSWORD');
    const filterTemplate =
      this.config.get<string>('LDAP_SEARCH_FILTER') ||
      '(&(objectClass=user)(sAMAccountName={{username}}))';

    if (!url || !baseDN || !bindDN || !bindPassword) {
      this.logger.warn('LDAP enabled but incomplete configuration');
      return null;
    }

    const cleanUsername = username
      .trim()
      .replace(/^.*\\/, '')
      .replace(/@.*$/, '');

    let client: Client | null = null;
    try {
      client = this.createClient();
      let bound = false;
      let lastBindError: Error | null = null;
      for (const candidate of this.bindCandidates(bindDN)) {
        try {
          await client.bind(candidate, bindPassword);
          bound = true;
          this.logger.debug(`LDAP service bind ok as ${candidate}`);
          break;
        } catch (err) {
          lastBindError = err as Error;
          this.logger.warn(
            `LDAP service bind failed as ${candidate}: ${(err as Error).message}`,
          );
        }
      }
      if (!bound) {
        this.logger.error(
          `LDAP service account bind failed: ${lastBindError?.message}`,
        );
        return null;
      }

      const filter = filterTemplate.replace('{{username}}', cleanUsername);
      const { searchEntries } = await client.search(baseDN, {
        scope: 'sub',
        filter,
        attributes: [
          'dn',
          'cn',
          'displayName',
          'mail',
          'sAMAccountName',
          'memberOf',
        ],
      });

      if (!searchEntries.length) {
        this.logger.warn(`LDAP user not found: ${cleanUsername} (filter=${filter})`);
        return null;
      }
      const entry = searchEntries[0];
      const userDn = entry.dn;
      const sam = String(entry.sAMAccountName || cleanUsername);

      const userClient = this.createClient();
      try {
        await userClient.bind(userDn, password);
      } catch (err) {
        this.logger.warn(
          `LDAP user bind failed for ${sam}: ${(err as Error).message}`,
        );
        return null;
      } finally {
        await userClient.unbind().catch(() => undefined);
      }

      const memberOf = this.normalizeMemberOf(entry.memberOf);
      const role = this.mapRole(memberOf);
      const displayName = String(entry.displayName || entry.cn || sam);
      const emailDomain =
        this.config.get<string>('LDAP_EMAIL_DOMAIN') || 'example.local';
      const email = String(entry.mail || `${sam}@${emailDomain}`);

      this.logger.log(`LDAP auth ok: ${sam}`);
      return { username: sam, displayName, email, role };
    } catch (err) {
      this.logger.error(`LDAP auth failed: ${(err as Error).message}`);
      return null;
    } finally {
      await client?.unbind().catch(() => undefined);
    }
  }

  private normalizeMemberOf(memberOf: unknown): string[] {
    if (!memberOf) return [];
    if (Array.isArray(memberOf)) return memberOf.map(String);
    return [String(memberOf)];
  }

  private mapRole(memberOf: string[]): UserRole {
    const joined = memberOf.join('|').toLowerCase();
    const admin = (
      this.config.get<string>('LDAP_GROUP_ADMIN') || 'SnegPM-Admin'
    ).toLowerCase();
    const ruk = (
      this.config.get<string>('LDAP_GROUP_RUCOVODITEL') || 'SnegPM-Rukovoditel'
    ).toLowerCase();
    const nach = (
      this.config.get<string>('LDAP_GROUP_NACHALNIK') || 'SnegPM-Nachalnik'
    ).toLowerCase();
    const spec = (
      this.config.get<string>('LDAP_GROUP_SPECIALIST') || 'SnegPM-Specialist'
    ).toLowerCase();

    if (joined.includes(admin)) return UserRole.ADMIN;
    if (joined.includes(ruk)) return UserRole.RUKOVODITEL;
    if (joined.includes(nach)) return UserRole.NACHALNIK;
    if (joined.includes(spec)) return UserRole.SPECIALIST;
    return UserRole.SPECIALIST;
  }
}
