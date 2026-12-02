import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from './department.entity';
import { User } from '../users/user.entity';
import { ChatRoom } from '../chat/chat-room.entity';

@Injectable()
export class DepartmentsService {
  constructor(
    @InjectRepository(Department) private departments: Repository<Department>,
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(ChatRoom) private chatRooms: Repository<ChatRoom>,
  ) {}

  findAll() {
    return this.departments.find({ order: { name: 'ASC' } });
  }

  findById(id: string) {
    return this.departments.findOne({ where: { id } });
  }

  findDefault() {
    return this.departments.find({ take: 1 }).then((d) => d[0] || null);
  }

  async create(name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException('Название отдела обязательно');
    const exists = await this.departments.findOne({ where: { name: trimmed } });
    if (exists) throw new BadRequestException('Отдел с таким названием уже существует');
    return this.departments.save(this.departments.create({ name: trimmed }));
  }

  async update(id: string, name: string) {
    const dept = await this.findById(id);
    if (!dept) throw new NotFoundException('Отдел не найден');
    const trimmed = name.trim();
    const exists = await this.departments.findOne({ where: { name: trimmed } });
    if (exists && exists.id !== id) {
      throw new BadRequestException('Отдел с таким названием уже существует');
    }
    dept.name = trimmed;
    const saved = await this.departments.save(dept);
    const room = await this.chatRooms.findOne({
      where: { type: 'department', departmentId: id },
    });
    if (room) {
      room.name = `Отдел: ${trimmed}`;
      await this.chatRooms.save(room);
    }
    return saved;
  }

  async remove(id: string) {
    const dept = await this.findById(id);
    if (!dept) throw new NotFoundException('Отдел не найден');
    const userCount = await this.users.count({ where: { departmentId: id } });
    if (userCount > 0) {
      throw new BadRequestException('Сначала переместите сотрудников из отдела');
    }
    await this.departments.remove(dept);
    return { ok: true };
  }

  async toDto(dept: Department) {
    const userCount = await this.users.count({ where: { departmentId: dept.id } });
    const room = await this.chatRooms.findOne({
      where: { type: 'department', departmentId: dept.id },
      relations: ['chatAdmin'],
    });
    return {
      id: dept.id,
      name: dept.name,
      userCount,
      chatRoomId: room?.id ?? null,
      chatAdminId: room?.chatAdminId ?? null,
      chatAdminName: room?.chatAdmin?.displayName ?? null,
      createdAt: dept.createdAt.toISOString(),
    };
  }
}
