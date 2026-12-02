import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  canViewAllDepartments,
  hasAccess,
  TaskStatus,
} from '@snegpm/shared';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { DeptTask } from '../dept-tasks/dept-task.entity';
import { PersonalTask } from '../personal-tasks/personal-task.entity';

@Injectable()
export class WorkloadService {
  constructor(
    private users: UsersService,
    @InjectRepository(DeptTask) private deptTasks: Repository<DeptTask>,
    @InjectRepository(PersonalTask)
    private personalTasks: Repository<PersonalTask>,
  ) {}

  async getWorkload(viewer: User, departmentId?: string) {
    if (!hasAccess(viewer, 'workload')) {
      throw new ForbiddenException('Нет доступа к занятости отдела');
    }

    let deptId = viewer.departmentId;
    if (canViewAllDepartments(viewer.role)) {
      deptId = departmentId || viewer.departmentId;
    }
    if (!deptId) return [];

    const people = await this.users.findByDepartment(deptId);
    const tasks = await this.deptTasks.find({
      where: { departmentId: deptId },
      relations: ['assignees', 'participants'],
    });
    const sharedPersonal = await this.personalTasks
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.owner', 'owner')
      .where('t.visibleToManagers = true')
      .andWhere('owner.departmentId = :deptId', { deptId })
      .andWhere('t.status != :done', { done: TaskStatus.DONE })
      .getMany();

    return people.map((person) => {
      const deptTasks = tasks
        .filter(
          (t) =>
            t.status !== TaskStatus.DONE &&
            ((t.assignees || []).some((a) => a.id === person.id) ||
              (t.participants || []).some((p) => p.id === person.id)),
        )
        .map((t) => ({ id: t.id, title: t.title, status: t.status }));

      const sharedPersonalTasks = sharedPersonal
        .filter((t) => t.ownerId === person.id)
        .map((t) => ({ id: t.id, title: t.title, status: t.status }));

      return {
        userId: person.id,
        displayName: person.displayName,
        role: person.role,
        deptTasks,
        sharedPersonalTasks,
      };
    });
  }
}
