import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkloadService } from './workload.service';
import { WorkloadController } from './workload.controller';
import { UsersModule } from '../users/users.module';
import { DeptTask } from '../dept-tasks/dept-task.entity';
import { PersonalTask } from '../personal-tasks/personal-task.entity';

@Module({
  imports: [
    UsersModule,
    TypeOrmModule.forFeature([DeptTask, PersonalTask]),
  ],
  providers: [WorkloadService],
  controllers: [WorkloadController],
})
export class WorkloadModule {}
