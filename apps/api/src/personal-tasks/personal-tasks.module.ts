import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PersonalTask } from './personal-task.entity';
import { PersonalTasksService } from './personal-tasks.service';
import { PersonalTasksController } from './personal-tasks.controller';

@Module({
  imports: [TypeOrmModule.forFeature([PersonalTask])],
  providers: [PersonalTasksService],
  controllers: [PersonalTasksController],
  exports: [PersonalTasksService],
})
export class PersonalTasksModule {}
