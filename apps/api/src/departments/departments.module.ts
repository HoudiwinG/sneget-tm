import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Department } from './department.entity';
import { DepartmentsService } from './departments.service';
import { DepartmentsController } from './departments.controller';
import { RolesGuard } from '../auth/roles.guard';
import { User } from '../users/user.entity';
import { ChatRoom } from '../chat/chat-room.entity';
import { ChatModule } from '../chat/chat.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Department, User, ChatRoom]),
    forwardRef(() => ChatModule),
  ],
  providers: [DepartmentsService, RolesGuard],
  controllers: [DepartmentsController],
  exports: [DepartmentsService],
})
export class DepartmentsModule {}
