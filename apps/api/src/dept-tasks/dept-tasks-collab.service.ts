import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { createReadStream, existsSync, mkdirSync, unlinkSync } from 'fs';
import { join } from 'path';
import { canAssignDeptTasks } from '@snegpm/shared';
import { DeptTask } from './dept-task.entity';
import { TaskMessage } from './task-message.entity';
import { TaskAttachment } from './task-attachment.entity';
import { User } from '../users/user.entity';
import { CreateTaskMessageDto } from './dto/task-message.dto';

@Injectable()
export class DeptTasksCollabService {
  private uploadDir: string;

  constructor(
    @InjectRepository(DeptTask) private tasks: Repository<DeptTask>,
    @InjectRepository(TaskMessage) private messages: Repository<TaskMessage>,
    @InjectRepository(TaskAttachment)
    private attachments: Repository<TaskAttachment>,
    private config: ConfigService,
  ) {
    this.uploadDir =
      this.config.get<string>('UPLOAD_DIR') || join(process.cwd(), 'uploads');
    if (!existsSync(this.uploadDir)) {
      mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  private async assertTaskAccess(taskId: string, user: User) {
    const task = await this.tasks.findOne({ where: { id: taskId } });
    if (!task) throw new NotFoundException();
    if (task.departmentId !== user.departmentId && user.role !== 'admin') {
      throw new ForbiddenException();
    }
    return task;
  }

  private messageDto(msg: TaskMessage) {
    return {
      id: msg.id,
      taskId: msg.taskId,
      authorId: msg.authorId,
      authorName: msg.author?.displayName,
      body: msg.body,
      createdAt: msg.createdAt.toISOString(),
    };
  }

  private attachmentDto(att: TaskAttachment) {
    return {
      id: att.id,
      taskId: att.taskId,
      uploadedById: att.uploadedById,
      uploadedByName: att.uploadedBy?.displayName,
      originalName: att.originalName,
      mimeType: att.mimeType,
      size: Number(att.size),
      createdAt: att.createdAt.toISOString(),
    };
  }

  async listMessages(taskId: string, user: User) {
    await this.assertTaskAccess(taskId, user);
    const items = await this.messages.find({
      where: { taskId },
      relations: ['author'],
      order: { createdAt: 'ASC' },
      take: 500,
    });
    return items.map((m) => this.messageDto(m));
  }

  async postMessage(taskId: string, user: User, dto: CreateTaskMessageDto) {
    await this.assertTaskAccess(taskId, user);
    const saved = await this.messages.save(
      this.messages.create({
        taskId,
        authorId: user.id,
        body: dto.body.trim(),
      }),
    );
    const full = await this.messages.findOne({
      where: { id: saved.id },
      relations: ['author'],
    });
    return this.messageDto(full!);
  }

  async listAttachments(taskId: string, user: User) {
    await this.assertTaskAccess(taskId, user);
    const items = await this.attachments.find({
      where: { taskId },
      relations: ['uploadedBy'],
      order: { createdAt: 'DESC' },
    });
    return items.map((a) => this.attachmentDto(a));
  }

  async saveAttachment(taskId: string, user: User, file: Express.Multer.File) {
    await this.assertTaskAccess(taskId, user);
    if (!file) throw new BadRequestException('Файл не передан');

    const maxMb = Number(this.config.get('UPLOAD_MAX_MB') || 50);
    if (file.size > maxMb * 1024 * 1024) {
      throw new BadRequestException(`Максимальный размер файла — ${maxMb} МБ`);
    }

    const storedName = file.filename;
    const saved = await this.attachments.save(
      this.attachments.create({
        taskId,
        uploadedById: user.id,
        originalName: file.originalname,
        storedName,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size,
      }),
    );
    const full = await this.attachments.findOne({
      where: { id: saved.id },
      relations: ['uploadedBy'],
    });
    return this.attachmentDto(full!);
  }

  async downloadAttachment(
    taskId: string,
    attachmentId: string,
    user: User,
  ) {
    await this.assertTaskAccess(taskId, user);
    const att = await this.attachments.findOne({
      where: { id: attachmentId, taskId },
    });
    if (!att) throw new NotFoundException();

    const filePath = join(this.uploadDir, att.storedName);
    if (!existsSync(filePath)) throw new NotFoundException('Файл не найден');

    return {
      stream: createReadStream(filePath),
      filename: att.originalName,
      mimeType: att.mimeType,
    };
  }

  async removeAttachment(
    taskId: string,
    attachmentId: string,
    user: User,
  ) {
    await this.assertTaskAccess(taskId, user);
    const att = await this.attachments.findOne({
      where: { id: attachmentId, taskId },
    });
    if (!att) throw new NotFoundException();

    const canManage = canAssignDeptTasks(user.role);
    if (att.uploadedById !== user.id && !canManage) {
      throw new ForbiddenException('Нет прав удалить файл');
    }

    const filePath = join(this.uploadDir, att.storedName);
    if (existsSync(filePath)) unlinkSync(filePath);
    await this.attachments.remove(att);
    return { ok: true };
  }
}
