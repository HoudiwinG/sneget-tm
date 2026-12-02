import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@snegpm/shared';
import { User } from '../users/user.entity';
import { Department } from '../departments/department.entity';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Department) private departments: Repository<Department>,
    private dataSource: DataSource,
    private config: ConfigService,
  ) {}

  async onModuleInit() {
    const deptName =
      this.config.get<string>('DEFAULT_DEPARTMENT_NAME') || 'Отдел';
    let dept = await this.departments.findOne({ where: { name: deptName } });
    if (!dept) {
      dept = await this.departments.save(
        this.departments.create({ name: deptName }),
      );
      this.logger.log(`Created department: ${deptName}`);
    }

    const username = this.config.get<string>('ADMIN_USERNAME') || 'admin';
    const adminPassword = this.config.get<string>('ADMIN_PASSWORD');
    if (!adminPassword) {
      throw new Error(
        'ADMIN_PASSWORD must be set (see .env.example) before starting the API',
      );
    }
    const displayName =
      this.config.get<string>('ADMIN_DISPLAY_NAME') || 'System Admin';
    let admin = await this.users.findOne({ where: { username } });
    if (!admin) {
      admin = await this.users.save(
        this.users.create({
          username,
          displayName,
          email: `${username}@local`,
          role: UserRole.ADMIN,
          passwordHash: await bcrypt.hash(adminPassword, 10),
          authSource: 'local',
          departmentId: dept.id,
        }),
      );
      this.logger.log(`Bootstrap admin created: ${username}`);
    } else {
      admin.passwordHash = await bcrypt.hash(adminPassword, 10);
      admin.displayName = displayName;
      admin.role = UserRole.ADMIN;
      admin.authSource = 'local';
      if (!admin.departmentId) admin.departmentId = dept.id;
      await this.users.save(admin);
      this.logger.log(`Bootstrap admin synced: ${username}`);
    }

    await this.removeLocalNonAdminUsers(username, admin.id);
  }

  private async removeLocalNonAdminUsers(
    adminUsername: string,
    fallbackActorId: string,
  ) {
    const staleUsers = await this.users.find({
      where: { authSource: 'local' },
    });
    const targets = staleUsers.filter((u) => u.username !== adminUsername);
    if (!targets.length) return;

    const manager = this.dataSource.manager;
    const safeQuery = async (sql: string, params: unknown[] = []) => {
      try {
        await manager.query(sql, params);
      } catch {
        /* ignore differing constraints/table state */
      }
    };

    for (const target of targets) {
      await safeQuery(`DELETE FROM chat_room_members WHERE "userId" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM chat_rooms WHERE "createdById" = $1`, [
        target.id,
      ]);
      await safeQuery(
        `UPDATE chat_rooms SET "chatAdminId" = NULL WHERE "chatAdminId" = $1`,
        [target.id],
      );
      await safeQuery(`DELETE FROM chat_messages WHERE "authorId" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM chat_files WHERE "uploadedById" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM dept_task_assignees WHERE "usersId" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM dept_task_assignees WHERE "userId" = $1`, [
        target.id,
      ]);
      await safeQuery(
        `DELETE FROM dept_task_participants WHERE "usersId" = $1`,
        [target.id],
      );
      await safeQuery(`DELETE FROM dept_task_participants WHERE "userId" = $1`, [
        target.id,
      ]);
      await safeQuery(
        `UPDATE dept_tasks SET "completedById" = NULL WHERE "completedById" = $1`,
        [target.id],
      );
      await safeQuery(
        `UPDATE dept_tasks SET "createdById" = $2 WHERE "createdById" = $1`,
        [target.id, fallbackActorId],
      );
      await safeQuery(`DELETE FROM task_activities WHERE "actorId" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM task_messages WHERE "authorId" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM task_attachments WHERE "uploadedById" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM personal_tasks WHERE "ownerId" = $1`, [
        target.id,
      ]);
      await safeQuery(`DELETE FROM notes WHERE "ownerId" = $1`, [target.id]);
      await manager.delete(User, target.id);
    }

    this.logger.log(`Removed local non-admin users: ${targets.length}`);
  }
}
