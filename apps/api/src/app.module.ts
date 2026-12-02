import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { DepartmentsModule } from './departments/departments.module';
import { NotesModule } from './notes/notes.module';
import { PersonalTasksModule } from './personal-tasks/personal-tasks.module';
import { DeptTasksModule } from './dept-tasks/dept-tasks.module';
import { WorkloadModule } from './workload/workload.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { ChatModule } from './chat/chat.module';
import { SeedService } from './seed/seed.service';
import { HealthController } from './health.controller';
import { User } from './users/user.entity';
import { Department } from './departments/department.entity';
import { Note } from './notes/note.entity';
import { PersonalTask } from './personal-tasks/personal-task.entity';
import { DeptTask } from './dept-tasks/dept-task.entity';
import { TaskActivity } from './dept-tasks/task-activity.entity';
import { TaskMessage } from './dept-tasks/task-message.entity';
import { TaskAttachment } from './dept-tasks/task-attachment.entity';
import { ChatRoom } from './chat/chat-room.entity';
import { ChatRoomMember } from './chat/chat-room-member.entity';
import { ChatMessage } from './chat/chat-message.entity';
import { ChatFile } from './chat/chat-file.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env', '../../../.env'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get<string>('DATABASE_URL'),
        entities: [
          User,
          Department,
          Note,
          PersonalTask,
          DeptTask,
          TaskActivity,
          TaskMessage,
          TaskAttachment,
          ChatRoom,
          ChatRoomMember,
          ChatMessage,
          ChatFile,
        ],
        synchronize:
          (config.get<string>('DB_SYNCHRONIZE') || 'false').toLowerCase() ===
          'true',
      }),
    }),
    TypeOrmModule.forFeature([User, Department]),
    AuthModule,
    UsersModule,
    DepartmentsModule,
    NotesModule,
    PersonalTasksModule,
    DeptTasksModule,
    WorkloadModule,
    DashboardModule,
    ChatModule,
  ],
  controllers: [HealthController],
  providers: [SeedService],
})
export class AppModule {}
