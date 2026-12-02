import { Module } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { PersonalTasksModule } from '../personal-tasks/personal-tasks.module';
import { DeptTasksModule } from '../dept-tasks/dept-tasks.module';
import { NotesModule } from '../notes/notes.module';

@Module({
  imports: [PersonalTasksModule, DeptTasksModule, NotesModule],
  providers: [DashboardService],
  controllers: [DashboardController],
})
export class DashboardModule {}
