import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { User } from '../users/user.entity';
import { Department } from '../departments/department.entity';
import { Note } from '../notes/note.entity';
import { PersonalTask } from '../personal-tasks/personal-task.entity';
import { DeptTask } from '../dept-tasks/dept-task.entity';
import { TaskActivity } from '../dept-tasks/task-activity.entity';
import { TaskMessage } from '../dept-tasks/task-message.entity';
import { TaskAttachment } from '../dept-tasks/task-attachment.entity';
import { ChatRoom } from '../chat/chat-room.entity';
import { ChatRoomMember } from '../chat/chat-room-member.entity';
import { ChatMessage } from '../chat/chat-message.entity';
import { ChatFile } from '../chat/chat-file.entity';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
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
  migrations: ['dist/db/migrations/*.js'],
  synchronize: false,
});
