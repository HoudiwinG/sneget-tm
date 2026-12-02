import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { extname, join } from 'path';
import { ChatRoom } from './chat-room.entity';
import { ChatRoomMember } from './chat-room-member.entity';
import { ChatMessage } from './chat-message.entity';
import { ChatFile } from './chat-file.entity';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { UsersModule } from '../users/users.module';
import { DepartmentsModule } from '../departments/departments.module';

function ensureUploadDir(config: ConfigService) {
  const base = config.get<string>('UPLOAD_DIR') || join(process.cwd(), 'uploads');
  if (!existsSync(base)) mkdirSync(base, { recursive: true });
  return base;
}

function parseList(raw: string | undefined, fallback: string[]) {
  const list = (raw || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return list.length ? list : fallback;
}

@Module({
  imports: [
    TypeOrmModule.forFeature([ChatRoom, ChatRoomMember, ChatMessage, ChatFile]),
    forwardRef(() => UsersModule),
    forwardRef(() => DepartmentsModule),
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const uploadDir = ensureUploadDir(config);
        const maxMb = Number(config.get('UPLOAD_MAX_MB') || 50);
        const allowedExts = parseList(config.get<string>('UPLOAD_ALLOWED_EXTS'), [
          '.pdf',
          '.doc',
          '.docx',
          '.xls',
          '.xlsx',
          '.ppt',
          '.pptx',
          '.txt',
          '.rtf',
          '.csv',
          '.zip',
          '.rar',
          '.7z',
          '.png',
          '.jpg',
          '.jpeg',
          '.gif',
          '.webp',
        ]);
        const blockedExts = parseList(config.get<string>('UPLOAD_BLOCKED_EXTS'), [
          '.exe',
          '.bat',
          '.cmd',
          '.com',
          '.scr',
          '.msi',
          '.ps1',
          '.psm1',
          '.js',
          '.vbs',
          '.jar',
          '.hta',
          '.lnk',
        ]);
        return {
          storage: diskStorage({
            destination: uploadDir,
            filename: (_req, file, cb) => {
              const safe = file.originalname.replace(/[^\w.() \-а-яА-ЯёЁ]/g, '_');
              cb(null, `${randomUUID()}-${safe}`);
            },
          }),
          limits: { fileSize: maxMb * 1024 * 1024 },
          fileFilter: (_req, file, cb) => {
            const ext = extname(file.originalname || '').toLowerCase();
            if (!ext || blockedExts.includes(ext) || !allowedExts.includes(ext)) {
              return cb(new Error('Недопустимый тип файла'), false);
            }
            cb(null, true);
          },
        };
      },
    }),
  ],
  providers: [ChatService],
  controllers: [ChatController],
  exports: [ChatService],
})
export class ChatModule {}
