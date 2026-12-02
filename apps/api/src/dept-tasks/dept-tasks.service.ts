import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  canAssignDeptTasks,
  canViewAllDepartments,
  hasAccess,
  TaskPriority,
  TaskStatus,
  UserRole,
} from '@snegpm/shared';
import { DeptTask } from './dept-task.entity';
import { TaskActivity } from './task-activity.entity';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { CreateDeptTaskDto, UpdateDeptTaskDto } from './dto/dept-task.dto';

@Injectable()
export class DeptTasksService {
  constructor(
    @InjectRepository(DeptTask) private tasks: Repository<DeptTask>,
    @InjectRepository(TaskActivity)
    private activityRepo: Repository<TaskActivity>,
    private users: UsersService,
  ) {}

  private async loadTask(id: string) {
    return this.tasks.findOne({
      where: { id },
      relations: ['assignees', 'participants', 'createdBy', 'completedBy'],
    });
  }

  toDto(task: DeptTask) {
    return {
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      departmentId: task.departmentId,
      parentId: task.parentId,
      startDate: task.startDate,
      endDate: task.endDate,
      createdById: task.createdById,
      createdByName: task.createdBy?.displayName,
      assigneeIds: (task.assignees || []).map((u) => u.id),
      participantIds: (task.participants || []).map((u) => u.id),
      assignees: (task.assignees || []).map((u) => ({
        id: u.id,
        displayName: u.displayName,
      })),
      participants: (task.participants || []).map((u) => ({
        id: u.id,
        displayName: u.displayName,
      })),
      completedById: task.completedById,
      completedByName: task.completedBy?.displayName ?? null,
      completedAt: task.completedAt?.toISOString() ?? null,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    };
  }

  private async log(
    taskId: string,
    actorId: string,
    action: string,
    detail = '',
  ) {
    await this.activityRepo.save(
      this.activityRepo.create({ taskId, actorId, action, detail }),
    );
  }

  private applyCompletion(task: DeptTask, user: User, status: TaskStatus) {
    if (status === TaskStatus.DONE) {
      task.completedById = user.id;
      task.completedAt = new Date();
    } else {
      task.completedById = null;
      task.completedAt = null;
    }
  }

  private canAccessTask(task: DeptTask, user: User) {
    if (canViewAllDepartments(user.role)) return true;
    if (task.departmentId !== user.departmentId) return false;
    if (user.role !== UserRole.SPECIALIST) return true;
    const assignees = task.assignees || [];
    const participants = task.participants || [];
    if (assignees.length === 0) return true;
    return (
      assignees.some((u) => u.id === user.id) ||
      participants.some((u) => u.id === user.id)
    );
  }

  async list(user: User, personId?: string, departmentId?: string) {
    if (!hasAccess(user, 'deptTasks')) return [];

    const viewAll = canViewAllDepartments(user.role);
    let targetDeptId: string | null = null;

    if (viewAll) {
      targetDeptId = departmentId || null;
      if (!targetDeptId && !departmentId) {
        // all departments
      } else if (!targetDeptId) {
        return [];
      }
    } else {
      if (!user.departmentId) return [];
      targetDeptId = user.departmentId;
    }

    let qb = this.tasks
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.assignees', 'assignees')
      .leftJoinAndSelect('t.participants', 'participants')
      .leftJoinAndSelect('t.createdBy', 'createdBy')
      .leftJoinAndSelect('t.completedBy', 'completedBy')
      .leftJoinAndSelect('t.department', 'department')
      .orderBy('t.updatedAt', 'DESC');

    if (targetDeptId) {
      qb = qb.where('t.departmentId = :deptId', { deptId: targetDeptId });
    }

    if (personId) {
      qb = qb.andWhere(
        '(assignees.id = :personId OR participants.id = :personId)',
        { personId },
      );
    }

    let items = await qb.getMany();

    if (user.role === UserRole.SPECIALIST) {
      items = items.filter((t) => this.canAccessTask(t, user));
    }

    return items.map((t) => this.toDto(t));
  }

  async get(id: string, user: User) {
    const task = await this.loadTask(id);
    if (!task) throw new NotFoundException();
    if (!this.canAccessTask(task, user)) {
      throw new ForbiddenException();
    }
    return this.toDto(task);
  }

  private defaultDates() {
    const start = new Date();
    const end = new Date();
    end.setDate(end.getDate() + 7);
    return {
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
    };
  }

  async create(user: User, dto: CreateDeptTaskDto) {
    if (!canAssignDeptTasks(user.role)) {
      throw new ForbiddenException('Нет прав на назначение задач');
    }
    if (!user.departmentId) {
      throw new BadRequestException('Пользователь не привязан к отделу');
    }

    let departmentId = user.departmentId;
    if (dto.parentId) {
      const parent = await this.loadTask(dto.parentId);
      if (!parent) throw new NotFoundException('Родительская задача не найдена');
      if (
        !canViewAllDepartments(user.role) &&
        parent.departmentId !== user.departmentId
      ) {
        throw new ForbiddenException();
      }
      departmentId = parent.departmentId;
    }

    let assignees: User[] = [];
    if (dto.assigneeIds?.length) {
      const people = await this.users.findByDepartment(departmentId);
      assignees = people.filter((u) => dto.assigneeIds!.includes(u.id));
    }

    const dates = this.defaultDates();
    const task = this.tasks.create({
      title: dto.title,
      description: dto.description || '',
      status: TaskStatus.TODO,
      priority: dto.priority || TaskPriority.MEDIUM,
      departmentId,
      parentId: dto.parentId || null,
      startDate: dto.startDate || dates.startDate,
      endDate: dto.endDate || dates.endDate,
      createdById: user.id,
      assignees,
      participants: [],
      completedById: null,
      completedAt: null,
    });
    const saved = await this.tasks.save(task);
    const detail = dto.parentId
      ? `подзадача: ${dto.title}`
      : assignees.length > 0
        ? assignees.map((u) => u.displayName).join(', ')
        : 'без исполнителя — в общий пул';
    await this.log(saved.id, user.id, dto.parentId ? 'subtask' : 'created', detail);
    return this.toDto((await this.loadTask(saved.id))!);
  }

  async createSubtask(parentId: string, user: User, dto: CreateDeptTaskDto) {
    return this.create(user, { ...dto, parentId });
  }

  async update(id: string, user: User, dto: UpdateDeptTaskDto) {
    const task = await this.loadTask(id);
    if (!task) throw new NotFoundException();
    if (!this.canAccessTask(task, user)) {
      throw new ForbiddenException();
    }

    const isAssignee = (task.assignees || []).some((u) => u.id === user.id);
    const canManage = canAssignDeptTasks(user.role);

    if (dto.title !== undefined || dto.description !== undefined || dto.priority !== undefined || dto.assigneeIds !== undefined) {
      if (!canManage) {
        throw new ForbiddenException('Только руководитель может менять задачу');
      }
    }

    if (dto.status !== undefined && !canManage && !isAssignee) {
      throw new ForbiddenException('Нет прав менять статус этой задачи');
    }

    if (dto.title !== undefined) task.title = dto.title;
    if (dto.description !== undefined) task.description = dto.description;
    if (dto.priority !== undefined && canManage) task.priority = dto.priority;
    if (dto.startDate !== undefined) task.startDate = dto.startDate;
    if (dto.endDate !== undefined) task.endDate = dto.endDate;

    if (dto.status !== undefined) {
      const prev = task.status;
      task.status = dto.status;
      this.applyCompletion(task, user, dto.status);
      if (dto.status === TaskStatus.DONE) {
        await this.log(task.id, user.id, 'completed', user.displayName);
      } else if (prev === TaskStatus.DONE) {
        await this.log(task.id, user.id, 'reopened', dto.status);
      } else {
        await this.log(task.id, user.id, 'status', dto.status);
      }
    }

    if (dto.assigneeIds !== undefined && canManage) {
      const people = await this.users.findByDepartment(task.departmentId);
      task.assignees = people.filter((u) => dto.assigneeIds!.includes(u.id));
      await this.log(
        task.id,
        user.id,
        'assignees',
        task.assignees.length
          ? task.assignees.map((u) => u.displayName).join(', ')
          : 'снято — в общий пул',
      );
    }

    await this.tasks.save(task);
    return this.toDto((await this.loadTask(id))!);
  }

  /** Подобрать свободную задачу из общего пула */
  async claim(id: string, user: User) {
    const task = await this.loadTask(id);
    if (!task) throw new NotFoundException();
    if (!this.canAccessTask(task, user)) throw new ForbiddenException();
    if (task.status === TaskStatus.DONE) {
      throw new BadRequestException('Задача уже закрыта');
    }

    const assignees = task.assignees || [];
    if (assignees.length === 0) {
      task.assignees = [user];
      task.status = TaskStatus.IN_PROGRESS;
      await this.tasks.save(task);
      await this.log(task.id, user.id, 'claimed', 'из общего пула');
      return this.toDto((await this.loadTask(id))!);
    }

    if (assignees.some((u) => u.id === user.id)) {
      if (task.status === TaskStatus.TODO) {
        task.status = TaskStatus.IN_PROGRESS;
        await this.tasks.save(task);
        await this.log(task.id, user.id, 'started');
      }
      return this.toDto((await this.loadTask(id))!);
    }

    throw new ForbiddenException('Задача назначена другим сотрудникам');
  }

  /** Завершить задачу (для исполнителя) */
  async complete(id: string, user: User) {
    const task = await this.loadTask(id);
    if (!task) throw new NotFoundException();
    if (!this.canAccessTask(task, user)) throw new ForbiddenException();

    const isAssignee = (task.assignees || []).some((u) => u.id === user.id);
    const canManage = canAssignDeptTasks(user.role);
    if (!isAssignee && !canManage) {
      throw new ForbiddenException('Только исполнитель может закрыть задачу');
    }

    task.status = TaskStatus.DONE;
    this.applyCompletion(task, user, TaskStatus.DONE);
    await this.tasks.save(task);
    await this.log(task.id, user.id, 'completed', user.displayName);
    return this.toDto((await this.loadTask(id))!);
  }

  async join(id: string, user: User) {
    const task = await this.loadTask(id);
    if (!task) throw new NotFoundException();
    if (!this.canAccessTask(task, user)) throw new ForbiddenException();

    const already =
      (task.participants || []).some((u) => u.id === user.id) ||
      (task.assignees || []).some((u) => u.id === user.id);
    if (!already) {
      task.participants = [...(task.participants || []), user];
      await this.tasks.save(task);
      await this.log(task.id, user.id, 'joined');
    }
    return this.toDto((await this.loadTask(id))!);
  }

  async remove(id: string, user: User) {
    if (!canAssignDeptTasks(user.role)) throw new ForbiddenException();
    const task = await this.tasks.findOne({ where: { id } });
    if (!task) throw new NotFoundException();
    const children = await this.tasks.find({ where: { parentId: id } });
    for (const child of children) {
      await this.tasks.remove(child);
    }
    await this.tasks.remove(task);
    return { ok: true };
  }

  async listActivities(id: string, user: User) {
    await this.get(id, user);
    const items = await this.activityRepo.find({
      where: { taskId: id },
      relations: ['actor'],
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return items.map((a) => ({
      id: a.id,
      action: a.action,
      detail: a.detail,
      actorName: a.actor?.displayName,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async listForUsers(userIds: string[], departmentId: string) {
    if (!userIds.length) return [];
    return this.tasks
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.assignees', 'assignees')
      .leftJoinAndSelect('t.participants', 'participants')
      .where('t.departmentId = :departmentId', { departmentId })
      .andWhere(
        '(assignees.id IN (:...userIds) OR participants.id IN (:...userIds))',
        { userIds },
      )
      .getMany();
  }
}
