import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  defaultUserAccess,
  resolveUserAccess,
  UserRole,
} from '@snegpm/shared';
import { User } from './user.entity';
import { UpdateUserDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    private dataSource: DataSource,
  ) {}

  private isOnline(user: User) {
    if (user.blocked) return false;
    if (!user.lastSeenAt) return false;
    return Date.now() - user.lastSeenAt.getTime() < 2 * 60 * 1000;
  }

  findByUsername(username: string) {
    return this.users.findOne({ where: { username } });
  }

  findById(id: string) {
    return this.users.findOne({ where: { id } });
  }

  findByDepartment(departmentId: string) {
    return this.users.find({
      where: { departmentId, blocked: false },
      order: { displayName: 'ASC' },
    });
  }

  findAll(includeBlocked = true) {
    if (includeBlocked) {
      return this.users.find({ order: { displayName: 'ASC' } });
    }
    return this.users.find({
      where: { blocked: false },
      order: { displayName: 'ASC' },
    });
  }

  findActiveDirectory() {
    return this.users.find({
      where: { blocked: false },
      order: { displayName: 'ASC' },
    });
  }

  async findDirectoryFor(actor: User) {
    if (actor.role === UserRole.ADMIN || actor.role === UserRole.RUKOVODITEL) {
      return this.findActiveDirectory();
    }
    if (!actor.departmentId) {
      const self = await this.findById(actor.id);
      return self && !self.blocked ? [self] : [];
    }
    return this.findByDepartment(actor.departmentId);
  }

  async markSeen(userId: string) {
    await this.users.update({ id: userId }, { lastSeenAt: new Date() });
    return this.findById(userId);
  }

  async upsertLdapUser(data: {
    username: string;
    displayName: string;
    email: string;
    departmentId: string | null;
  }) {
    let user = await this.findByUsername(data.username);
    if (!user) {
      user = this.users.create({
        username: data.username,
        displayName: data.displayName,
        email: data.email,
        role: UserRole.SPECIALIST,
        departmentId: data.departmentId,
        passwordHash: null,
        authSource: 'ldap',
        access: null,
        blocked: false,
      });
    } else {
      user.displayName = data.displayName;
      user.email = data.email;
      user.authSource = 'ldap';
    }
    return this.users.save(user);
  }

  async updateUser(id: string, dto: UpdateUserDto) {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('Пользователь не найден');

    if (dto.role !== undefined) user.role = dto.role;
    if (dto.departmentId !== undefined) user.departmentId = dto.departmentId;
    if (dto.blocked !== undefined) user.blocked = dto.blocked;
    if (dto.access !== undefined) {
      const base = defaultUserAccess(user.role);
      user.access = { ...base, ...user.access, ...dto.access };
    }

    return this.users.save(user);
  }

  async setBlocked(id: string, blocked: boolean, actorId: string) {
    if (id === actorId) {
      throw new BadRequestException('Нельзя заблокировать свой аккаунт');
    }
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('Пользователь не найден');
    if (blocked && user.role === UserRole.ADMIN) {
      await this.assertNotLastAdmin(user);
    }
    user.blocked = blocked;
    return this.users.save(user);
  }

  async removeUser(id: string, actorId: string) {
    if (id === actorId) {
      throw new BadRequestException('Нельзя удалить свой аккаунт');
    }
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('Пользователь не найден');
    await this.assertNotLastAdmin(user);

    await this.dataSource.transaction(async (manager) => {
      const safeDelete = async (sql: string, params: unknown[] = []) => {
        try {
          await manager.query(sql, params);
        } catch {
          /* table/column may differ — ignore */
        }
      };

      await safeDelete(`DELETE FROM chat_room_members WHERE "userId" = $1`, [id]);
      await safeDelete(
        `UPDATE chat_rooms SET "chatAdminId" = NULL WHERE "chatAdminId" = $1`,
        [id],
      );
      await safeDelete(`DELETE FROM chat_messages WHERE "authorId" = $1`, [id]);
      await safeDelete(`DELETE FROM chat_files WHERE "uploadedById" = $1`, [id]);
      await safeDelete(
        `DELETE FROM dept_task_assignees WHERE "usersId" = $1`,
        [id],
      );
      await safeDelete(
        `DELETE FROM dept_task_assignees WHERE "userId" = $1`,
        [id],
      );
      await safeDelete(
        `DELETE FROM dept_task_participants WHERE "usersId" = $1`,
        [id],
      );
      await safeDelete(
        `DELETE FROM dept_task_participants WHERE "userId" = $1`,
        [id],
      );
      await safeDelete(
        `UPDATE dept_tasks SET "completedById" = NULL WHERE "completedById" = $1`,
        [id],
      );
      await safeDelete(
        `UPDATE dept_tasks SET "createdById" = $2 WHERE "createdById" = $1`,
        [id, actorId],
      );
      await safeDelete(`DELETE FROM task_activities WHERE "actorId" = $1`, [id]);
      await safeDelete(`DELETE FROM task_messages WHERE "authorId" = $1`, [id]);
      await safeDelete(
        `DELETE FROM task_attachments WHERE "uploadedById" = $1`,
        [id],
      );
      await manager.delete(User, id);
    });

    return { ok: true };
  }

  async assertNotLastAdmin(user: User, nextRole?: UserRole) {
    if (user.role !== UserRole.ADMIN) return;
    if (nextRole !== undefined && nextRole === UserRole.ADMIN) return;
    const count = await this.users.count({
      where: { role: UserRole.ADMIN, blocked: false },
    });
    if (count <= 1) {
      throw new BadRequestException(
        'Нельзя снять/заблокировать/удалить последнего администратора',
      );
    }
  }

  assertCanLogin(user: User) {
    if (user.blocked) {
      throw new UnauthorizedException(
        'Учётная запись заблокирована. Обратитесь к администратору.',
      );
    }
  }

  toAuthUser(user: User) {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId,
      access: resolveUserAccess(user),
      blocked: !!user.blocked,
      lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
      online: this.isOnline(user),
    };
  }

  toManagementDto(user: User) {
    return {
      ...this.toAuthUser(user),
      authSource: user.authSource,
      blocked: !!user.blocked,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
