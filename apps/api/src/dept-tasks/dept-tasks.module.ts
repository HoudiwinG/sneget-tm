import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { diskStorage } from 'multer';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { DeptTask } from './dept-task.entity';
import { TaskActivity } from './task-activity.entity';
import { TaskMessage } from './task-message.entity';
import { TaskAttachment } from './task-attachment.entity';
import { DeptTasksService } from './dept-tasks.service';
import { DeptTasksExportService } from './dept-tasks-export.service';
import { DeptTasksCollabService } from './dept-tasks-collab.service';
import { DeptTasksController } from './dept-tasks.controller';
import { UsersModule } from '../users/users.module';

function ensureUploadDir(config: ConfigService) {
  const dir = config.get<string>('UPLOAD_DIR') || join(process.cwd(), 'uploads');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DeptTask,
      TaskActivity,
      TaskMessage,
      TaskAttachment,
    ]),
    UsersModule,
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const uploadDir = ensureUploadDir(config);
        const maxMb = Number(config.get('UPLOAD_MAX_MB') || 50);
        return {
          storage: diskStorage({
            destination: uploadDir,
            filename: (_req, file, cb) => {
              const safe = file.originalname.replace(
                /[^\w.\-()а-яА-ЯёЁ ]/g,
                '_',
              );
              cb(null, `${randomUUID()}-${safe}`);
            },
          }),
          limits: { fileSize: maxMb * 1024 * 1024 },
        };
      },
    }),
  ],
  providers: [DeptTasksService, DeptTasksExportService, DeptTasksCollabService],
  controllers: [DeptTasksController],
  exports: [DeptTasksService],
})
export class DeptTasksModule {}
