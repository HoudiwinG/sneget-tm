import { Injectable } from '@nestjs/common';
import { User } from '../users/user.entity';
import { PersonalTasksService } from '../personal-tasks/personal-tasks.service';
import { DeptTasksService } from '../dept-tasks/dept-tasks.service';
import { NotesService } from '../notes/notes.service';

@Injectable()
export class DashboardService {
  constructor(
    private personalTasks: PersonalTasksService,
    private deptTasks: DeptTasksService,
    private notes: NotesService,
  ) {}

  async get(user: User) {
    const [mine, allDept, notesCount] = await Promise.all([
      this.personalTasks.listMine(user),
      this.deptTasks.list(user),
      this.notes.count(user.id),
    ]);

    const deptTasks = allDept.filter(
      (t) =>
        t.assigneeIds.includes(user.id) ||
        t.participantIds.includes(user.id),
    );

    return {
      personalTasks: mine,
      deptTasks,
      notesCount,
    };
  }
}
