import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isManager, TaskStatus } from '@snegpm/shared';
import { PersonalTask } from './personal-task.entity';
import { User } from '../users/user.entity';
import {
  CreatePersonalTaskDto,
  UpdatePersonalTaskDto,
} from './dto/personal-task.dto';

@Injectable()
export class PersonalTasksService {
  constructor(
    @InjectRepository(PersonalTask)
    private tasks: Repository<PersonalTask>,
  ) {}

  toDto(task: PersonalTask) {
    return {
      id: task.id,
      title: task.title,
      status: task.status,
      visibleToManagers: task.visibleToManagers,
      dueDate: task.dueDate,
      ownerId: task.ownerId,
      ownerDisplayName: task.owner?.displayName,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    };
  }

  async listMine(user: User) {
    const items = await this.tasks.find({
      where: { ownerId: user.id },
      order: { updatedAt: 'DESC' },
    });
    return items.map((t) => this.toDto(t));
  }

  async listVisibleToManager(user: User) {
    if (!isManager(user.role) || !user.departmentId) return [];
    const items = await this.tasks
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.owner', 'owner')
      .where('t.visibleToManagers = true')
      .andWhere('owner.departmentId = :deptId', { deptId: user.departmentId })
      .orderBy('t.updatedAt', 'DESC')
      .getMany();
    return items.map((t) => this.toDto(t));
  }

  async create(user: User, dto: CreatePersonalTaskDto) {
    const task = this.tasks.create({
      title: dto.title,
      status: dto.status || TaskStatus.TODO,
      visibleToManagers: dto.visibleToManagers || false,
      dueDate: dto.dueDate || null,
      ownerId: user.id,
    });
    return this.toDto(await this.tasks.save(task));
  }

  async update(id: string, user: User, dto: UpdatePersonalTaskDto) {
    const task = await this.tasks.findOne({ where: { id } });
    if (!task) throw new NotFoundException();
    if (task.ownerId !== user.id) throw new ForbiddenException();
    if (dto.title !== undefined) task.title = dto.title;
    if (dto.status !== undefined) task.status = dto.status;
    if (dto.visibleToManagers !== undefined)
      task.visibleToManagers = dto.visibleToManagers;
    if (dto.dueDate !== undefined) task.dueDate = dto.dueDate;
    return this.toDto(await this.tasks.save(task));
  }

  async remove(id: string, user: User) {
    const task = await this.tasks.findOne({ where: { id } });
    if (!task) throw new NotFoundException();
    if (task.ownerId !== user.id) throw new ForbiddenException();
    await this.tasks.remove(task);
    return { ok: true };
  }
}
