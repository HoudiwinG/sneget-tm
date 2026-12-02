import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { createReadStream, existsSync, unlinkSync } from 'fs';
import { extname, join } from 'path';
import { ChatRoom } from './chat-room.entity';
import { ChatRoomMember } from './chat-room-member.entity';
import { ChatMessage } from './chat-message.entity';
import { ChatFile } from './chat-file.entity';
import { User } from '../users/user.entity';
import {
  CreateChatMessageDto,
  CreateGroupChatDto,
  UpdateChatAdminDto,
} from './dto/chat.dto';
import { DepartmentsService } from '../departments/departments.service';
import { UsersService } from '../users/users.service';
import { UserRole } from '@snegpm/shared';

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatRoom) private rooms: Repository<ChatRoom>,
    @InjectRepository(ChatRoomMember) private members: Repository<ChatRoomMember>,
    @InjectRepository(ChatMessage) private messages: Repository<ChatMessage>,
    @InjectRepository(ChatFile) private files: Repository<ChatFile>,
    private departments: DepartmentsService,
    private users: UsersService,
    private config: ConfigService,
  ) {}

  private fileUploadDir() {
    return this.config.get<string>('UPLOAD_DIR') || join(process.cwd(), 'uploads');
  }

  private isBlocked(user: User | null | undefined) {
    return !user || !!user.blocked;
  }

  private parseCsvList(raw: string | undefined, fallback: string[]) {
    const list = (raw || '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    return list.length ? list : fallback;
  }

  private allowedUploadExts() {
    return this.parseCsvList(this.config.get<string>('UPLOAD_ALLOWED_EXTS'), [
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
  }

  private blockedUploadExts() {
    return this.parseCsvList(this.config.get<string>('UPLOAD_BLOCKED_EXTS'), [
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
  }

  private allowedUploadMimePrefixes() {
    return this.parseCsvList(
      this.config.get<string>('UPLOAD_ALLOWED_MIME_PREFIXES'),
      ['application/', 'image/', 'text/'],
    );
  }

  private validateUpload(file: Express.Multer.File) {
    const ext = extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    const allowedExts = this.allowedUploadExts();
    const blockedExts = this.blockedUploadExts();
    const allowedMimePrefixes = this.allowedUploadMimePrefixes();
    if (!ext || blockedExts.includes(ext) || !allowedExts.includes(ext)) {
      throw new BadRequestException('Недопустимый тип файла');
    }
    if (
      mime &&
      !allowedMimePrefixes.some((prefix) =>
        prefix.endsWith('/') ? mime.startsWith(prefix) : mime === prefix,
      )
    ) {
      throw new BadRequestException('Недопустимый MIME-тип файла');
    }
  }

  private toRoomDto(room: ChatRoom, memberCount?: number) {
    return {
      id: room.id,
      type: room.type,
      name: room.name,
      departmentId: room.departmentId,
      chatAdminId: room.chatAdminId,
      chatAdminName: room.chatAdmin?.displayName ?? null,
      createdById: room.createdById,
      createdByName: room.createdBy?.displayName,
      memberCount: memberCount ?? 0,
      unreadCount: 0,
      lastMessageAt: null,
      createdAt: room.createdAt.toISOString(),
      updatedAt: room.updatedAt.toISOString(),
    };
  }

  private toMessageDto(msg: ChatMessage) {
    return {
      id: msg.id,
      roomId: msg.roomId,
      authorId: msg.authorId,
      authorName: msg.author?.displayName,
      body: msg.body,
      createdAt: msg.createdAt.toISOString(),
    };
  }

  private toFileDto(file: ChatFile) {
    return {
      id: file.id,
      roomId: file.roomId,
      uploadedById: file.uploadedById,
      uploadedByName: file.uploadedBy?.displayName,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: Number(file.size),
      createdAt: file.createdAt.toISOString(),
    };
  }

  private async roomMemberCount(roomId: string) {
    return this.members.count({ where: { roomId } });
  }

  private async ensureGeneralRoom(user: User) {
    let room = await this.rooms.findOne({
      where: { type: 'general' },
      relations: ['chatAdmin', 'createdBy'],
    });
    if (!room) {
      room = await this.rooms.save(
        this.rooms.create({
          type: 'general',
          name: 'Общий',
          departmentId: null,
          createdById: user.id,
          chatAdminId: null,
        }),
      );
    }
    const allUsers = await this.users.findAll(false);
    for (const u of allUsers) {
      const exists = await this.members.findOne({
        where: { roomId: room.id, userId: u.id },
      });
      if (!exists) {
        await this.members.save(this.members.create({ roomId: room.id, userId: u.id }));
      }
    }
    return this.rooms.findOne({
      where: { id: room.id },
      relations: ['chatAdmin', 'createdBy'],
    });
  }

  private async ensureDepartmentRoom(user: User) {
    if (!user.departmentId) return null;
    return this.ensureDepartmentRoomForDepartment(
      user.departmentId,
      null,
      user,
    );
  }

  async ensureDepartmentRoomForDepartment(
    departmentId: string,
    departmentName: string | null,
    actor: User,
  ) {
    let room = await this.rooms.findOne({
      where: { type: 'department', departmentId },
      relations: ['chatAdmin', 'createdBy'],
    });
    if (!room) {
      const dept = await this.departments.findById(departmentId);
      const name = departmentName || dept?.name || 'Отдел';
      room = await this.rooms.save(
        this.rooms.create({
          type: 'department',
          name: `Отдел: ${name}`,
          departmentId,
          createdById: actor.id,
          chatAdminId: null,
        }),
      );
    }
    const deptUsers = await this.users.findByDepartment(departmentId);
    for (const u of deptUsers) {
      const exists = await this.members.findOne({
        where: { roomId: room.id, userId: u.id },
      });
      if (!exists) {
        await this.members.save(
          this.members.create({ roomId: room.id, userId: u.id }),
        );
      }
    }
    return this.rooms.findOne({
      where: { id: room.id },
      relations: ['chatAdmin', 'createdBy'],
    });
  }

  async syncUserDepartment(userId: string, newDepartmentId: string | null) {
    const memberships = await this.members.find({ where: { userId } });
    if (!memberships.length) return;

    const roomIds = memberships.map((m) => m.roomId);
    const deptRooms = await this.rooms.find({
      where: roomIds.map((id) => ({ id, type: 'department' as const })),
    });

    for (const room of deptRooms) {
      if (room.departmentId !== newDepartmentId) {
        await this.members.delete({ roomId: room.id, userId });
      }
    }

    if (newDepartmentId) {
      const room = await this.rooms.findOne({
        where: { type: 'department', departmentId: newDepartmentId },
      });
      if (room) {
        const exists = await this.members.findOne({
          where: { roomId: room.id, userId },
        });
        if (!exists) {
          await this.members.save(
            this.members.create({ roomId: room.id, userId }),
          );
        }
      }
    }
  }

  private isRoomModerator(room: ChatRoom, user: User) {
    return room.chatAdminId === user.id || user.role === UserRole.ADMIN;
  }

  private async assertUserAllowedInRoom(room: ChatRoom, target: User) {
    if (this.isBlocked(target)) {
      throw new BadRequestException('Нельзя добавить заблокированного пользователя');
    }
    if (room.type === 'department') {
      if (!room.departmentId || target.departmentId !== room.departmentId) {
        throw new ForbiddenException(
          'В чат отдела можно добавлять только сотрудников этого отдела',
        );
      }
    }
  }

  private async ensureSystemRooms(user: User) {
    await this.ensureGeneralRoom(user);
    await this.ensureDepartmentRoom(user);
  }

  private async assertRoomAccess(roomId: string, user: User) {
    const member = await this.members.findOne({ where: { roomId, userId: user.id } });
    if (!member) throw new ForbiddenException('Нет доступа к чату');
    const room = await this.rooms.findOne({
      where: { id: roomId },
      relations: ['chatAdmin', 'createdBy'],
    });
    if (!room) throw new NotFoundException('Чат не найден');
    return room;
  }

  private async getMember(roomId: string, userId: string) {
    return this.members.findOne({ where: { roomId, userId } });
  }

  private async unreadCount(roomId: string, userId: string, lastReadAt: Date | null) {
    const qb = this.messages
      .createQueryBuilder('m')
      .where('m.roomId = :roomId', { roomId })
      .andWhere('m.authorId != :userId', { userId });
    if (lastReadAt) {
      qb.andWhere('m.createdAt > :lastReadAt', { lastReadAt });
    }
    return qb.getCount();
  }

  private async getLastMessage(roomId: string) {
    return this.messages.findOne({
      where: { roomId },
      order: { createdAt: 'DESC' },
      relations: ['author'],
    });
  }

  private async markRoomRead(roomId: string, userId: string) {
    const member = await this.getMember(roomId, userId);
    if (!member) return;
    member.lastReadAt = new Date();
    await this.members.save(member);
  }

  async listRooms(user: User, scope?: string) {
    await this.ensureSystemRooms(user);
    const memberships = await this.members.find({ where: { userId: user.id } });
    if (!memberships.length) return [];

    const ids = memberships.map((m) => m.roomId);
    const rooms = await this.rooms.find({
      where: ids.map((id) => ({ id })),
      relations: ['chatAdmin', 'createdBy'],
      order: { updatedAt: 'DESC' },
    });

    const filtered = scope ? rooms.filter((r) => r.type === scope) : rooms;
    const enriched = await Promise.all(
      filtered.map(async (r) => {
        const member = await this.getMember(r.id, user.id);
        const lastMessage = await this.getLastMessage(r.id);
        return {
          ...this.toRoomDto(r, await this.roomMemberCount(r.id)),
          unreadCount: await this.unreadCount(
            r.id,
            user.id,
            member?.lastReadAt ?? null,
          ),
          lastMessageAt: lastMessage?.createdAt?.toISOString() ?? null,
        };
      }),
    );
    return enriched;
  }

  async createDirect(user: User, otherUserId: string) {
    if (otherUserId === user.id) {
      throw new BadRequestException('Нельзя создать личный чат с собой');
    }
    const other = await this.users.findById(otherUserId);
    if (!other) throw new NotFoundException('Пользователь не найден');
    if (other.blocked) {
      throw new BadRequestException('Нельзя создать чат с заблокированным пользователем');
    }

    const myMemberships = await this.members.find({ where: { userId: user.id } });
    const roomIds = myMemberships.map((m) => m.roomId);
    if (roomIds.length) {
      const candidateRooms = await this.rooms.find({
        where: roomIds.map((id) => ({ id, type: 'direct' as const })),
      });
      for (const room of candidateRooms) {
        const members = await this.members.find({ where: { roomId: room.id } });
        const ids = members.map((m) => m.userId).sort();
        const pair = [user.id, otherUserId].sort();
        if (ids.length === 2 && ids[0] === pair[0] && ids[1] === pair[1]) {
          const full = await this.rooms.findOne({
            where: { id: room.id },
            relations: ['chatAdmin', 'createdBy'],
          });
          return this.toRoomDto(full!, 2);
        }
      }
    }

    const room = await this.rooms.save(
      this.rooms.create({
        type: 'direct',
        name: `${user.displayName} / ${other.displayName}`,
        departmentId: null,
        createdById: user.id,
        chatAdminId: null,
      }),
    );
    await this.members.save(this.members.create({ roomId: room.id, userId: user.id }));
    await this.members.save(this.members.create({ roomId: room.id, userId: otherUserId }));
    const full = await this.rooms.findOne({
      where: { id: room.id },
      relations: ['chatAdmin', 'createdBy'],
    });
    return this.toRoomDto(full!, 2);
  }

  async createGroup(user: User, dto: CreateGroupChatDto) {
    const uniqueUserIds = Array.from(new Set(dto.userIds.filter(Boolean)));
    const withCreator = Array.from(new Set([...uniqueUserIds, user.id]));
    const users = await Promise.all(withCreator.map((id) => this.users.findById(id)));
    if (users.some((u) => !u)) throw new NotFoundException('Один из пользователей не найден');
    if (users.some((u) => u?.blocked)) {
      throw new BadRequestException('Нельзя добавить заблокированного пользователя');
    }

    const room = await this.rooms.save(
      this.rooms.create({
        type: 'group',
        name: dto.name.trim(),
        departmentId: null,
        createdById: user.id,
        chatAdminId: user.id,
      }),
    );
    for (const userId of withCreator) {
      await this.members.save(
        this.members.create({
          roomId: room.id,
          userId,
          lastReadAt: userId === user.id ? new Date() : null,
        }),
      );
    }
    const full = await this.rooms.findOne({
      where: { id: room.id },
      relations: ['chatAdmin', 'createdBy'],
    });
    return this.toRoomDto(full!, withCreator.length);
  }

  async assignDepartmentChatAdmin(
    departmentId: string,
    departmentName: string,
    actor: User,
    adminUserId: string,
  ) {
    const room = await this.ensureDepartmentRoomForDepartment(
      departmentId,
      departmentName,
      actor,
    );
    if (!room) throw new NotFoundException('Чат отдела не создан');
    return this.updateRoomAdmin(room.id, actor, { userId: adminUserId });
  }

  async updateRoomAdmin(roomId: string, actor: User, dto: UpdateChatAdminDto) {
    if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Только главный Администратор может назначать админа чата');
    }
    const room = await this.rooms.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Чат не найден');
    if (room.type !== 'general' && room.type !== 'department') {
      throw new BadRequestException('Админ чата назначается только для Общего и Отдела');
    }
    const target = await this.users.findById(dto.userId);
    if (!target) throw new NotFoundException('Пользователь не найден');
    if (target.blocked) {
      throw new BadRequestException('Нельзя назначить заблокированного пользователя');
    }
    await this.assertUserAllowedInRoom(room, target);
    const member = await this.members.findOne({
      where: { roomId: room.id, userId: dto.userId },
    });
    if (!member) {
      await this.members.save(this.members.create({ roomId: room.id, userId: dto.userId }));
    }
    await this.rooms.update({ id: room.id }, { chatAdminId: dto.userId });
    const full = await this.rooms.findOne({
      where: { id: room.id },
      relations: ['chatAdmin', 'createdBy'],
    });
    return this.toRoomDto(full!, await this.roomMemberCount(room.id));
  }

  async listMessages(roomId: string, user: User) {
    await this.assertRoomAccess(roomId, user);
    const items = await this.messages.find({
      where: { roomId },
      relations: ['author'],
      order: { createdAt: 'ASC' },
      take: 1000,
    });
    await this.markRoomRead(roomId, user.id);
    return items.map((m) => this.toMessageDto(m));
  }

  async postMessage(roomId: string, user: User, dto: CreateChatMessageDto) {
    await this.assertRoomAccess(roomId, user);
    const msg = await this.messages.save(
      this.messages.create({
        roomId,
        authorId: user.id,
        body: dto.body.trim(),
      }),
    );
    const full = await this.messages.findOne({
      where: { id: msg.id },
      relations: ['author'],
    });
    await this.markRoomRead(roomId, user.id);
    return this.toMessageDto(full!);
  }

  async listFiles(roomId: string, user: User) {
    await this.assertRoomAccess(roomId, user);
    const items = await this.files.find({
      where: { roomId },
      relations: ['uploadedBy'],
      order: { createdAt: 'DESC' },
    });
    return items.map((f) => this.toFileDto(f));
  }

  async saveFile(roomId: string, user: User, file: Express.Multer.File) {
    await this.assertRoomAccess(roomId, user);
    if (!file) throw new BadRequestException('Файл не передан');
    this.validateUpload(file);
    const record = await this.files.save(
      this.files.create({
        roomId,
        uploadedById: user.id,
        originalName: file.originalname,
        storedName: file.filename,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size,
      }),
    );
    const full = await this.files.findOne({
      where: { id: record.id },
      relations: ['uploadedBy'],
    });
    return this.toFileDto(full!);
  }

  async downloadFile(roomId: string, fileId: string, user: User) {
    await this.assertRoomAccess(roomId, user);
    const file = await this.files.findOne({ where: { id: fileId, roomId } });
    if (!file) throw new NotFoundException('Файл не найден');
    const filePath = join(this.fileUploadDir(), file.storedName);
    if (!existsSync(filePath)) throw new NotFoundException('Файл отсутствует');
    return {
      stream: createReadStream(filePath),
      filename: file.originalName,
      mimeType: file.mimeType,
    };
  }

  async removeFile(roomId: string, fileId: string, user: User) {
    const room = await this.assertRoomAccess(roomId, user);
    const file = await this.files.findOne({ where: { id: fileId, roomId } });
    if (!file) throw new NotFoundException('Файл не найден');
    const isRoomAdmin = this.isRoomModerator(room, user);
    const isOwner = file.uploadedById === user.id;
    if (!isOwner && !isRoomAdmin) {
      throw new ForbiddenException('Недостаточно прав для удаления файла');
    }
    const filePath = join(this.fileUploadDir(), file.storedName);
    if (existsSync(filePath)) unlinkSync(filePath);
    await this.files.remove(file);
    return { ok: true };
  }

  async deleteMessage(roomId: string, messageId: string, user: User) {
    const room = await this.assertRoomAccess(roomId, user);
    const message = await this.messages.findOne({
      where: { id: messageId, roomId },
    });
    if (!message) throw new NotFoundException('Сообщение не найдено');
    const isAuthor = message.authorId === user.id;
    const isModerator = this.isRoomModerator(room, user);
    if (!isAuthor && !isModerator) {
      throw new ForbiddenException('Недостаточно прав для удаления сообщения');
    }
    await this.messages.remove(message);
    return { ok: true };
  }

  async addMember(roomId: string, actor: User, targetUserId: string) {
    const room = await this.assertRoomAccess(roomId, actor);
    if (room.type !== 'general' && room.type !== 'department') {
      throw new BadRequestException('Участников можно добавлять только в Общий и Отдел');
    }
    if (!this.isRoomModerator(room, actor)) {
      throw new ForbiddenException('Только администратор чата может добавлять участников');
    }
    const target = await this.users.findById(targetUserId);
    if (!target) throw new NotFoundException('Пользователь не найден');
    await this.assertUserAllowedInRoom(room, target);
    const exists = await this.members.findOne({
      where: { roomId, userId: targetUserId },
    });
    if (!exists) {
      await this.members.save(
        this.members.create({ roomId, userId: targetUserId }),
      );
    }
    return { ok: true };
  }

  async removeMember(roomId: string, actor: User, targetUserId: string) {
    const room = await this.assertRoomAccess(roomId, actor);
    if (room.type !== 'general' && room.type !== 'department') {
      throw new BadRequestException('Участников можно удалять только из Общего и Отдела');
    }
    if (!this.isRoomModerator(room, actor)) {
      throw new ForbiddenException('Только администратор чата может удалять участников');
    }
    if (targetUserId === room.chatAdminId) {
      throw new BadRequestException('Нельзя удалить администратора чата');
    }
    await this.members.delete({ roomId, userId: targetUserId });
    return { ok: true };
  }

  async listMembers(roomId: string, user: User) {
    await this.assertRoomAccess(roomId, user);
    const items = await this.members.find({
      where: { roomId },
      relations: ['user'],
    });
    return items.map((m) => ({
      userId: m.userId,
      displayName: m.user?.displayName ?? '',
      role: m.user?.role,
      online: m.user ? this.users.toAuthUser(m.user).online : false,
    }));
  }

  async notifications(user: User) {
    const rooms = await this.listRooms(user);
    const unreadRooms = rooms
      .filter((r) => r.unreadCount > 0)
      .sort((a, b) => {
        const aTime = a.lastMessageAt ? Date.parse(a.lastMessageAt) : 0;
        const bTime = b.lastMessageAt ? Date.parse(b.lastMessageAt) : 0;
        return bTime - aTime;
      });
    const items = await Promise.all(
      unreadRooms.slice(0, 20).map(async (room) => {
        const lastMessage = await this.getLastMessage(room.id);
        return {
          roomId: room.id,
          roomName: room.name,
          roomType: room.type,
          unreadCount: room.unreadCount,
          lastMessageText: lastMessage?.body ?? null,
          lastMessageAt: lastMessage?.createdAt?.toISOString() ?? null,
        };
      }),
    );
    return {
      totalUnread: unreadRooms.reduce((sum, room) => sum + room.unreadCount, 0),
      items,
    };
  }
}
