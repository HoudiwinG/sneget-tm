import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { UserRole } from '@snegpm/shared';
import { User } from '../users/user.entity';
import { ChatService } from '../chat/chat.service';
import {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from './dto/department.dto';
import { UpdateChatAdminDto } from '../chat/dto/chat.dto';

@Controller('departments')
@UseGuards(JwtAuthGuard)
export class DepartmentsController {
  constructor(
    private departments: DepartmentsService,
    private chat: ChatService,
  ) {}

  @Get()
  async list() {
    const items = await this.departments.findAll();
    return Promise.all(items.map((d) => this.departments.toDto(d)));
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async create(@CurrentUser() user: User, @Body() dto: CreateDepartmentDto) {
    const dept = await this.departments.create(dto.name);
    await this.chat.ensureDepartmentRoomForDepartment(dept.id, dept.name, user);
    return this.departments.toDto(dept);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async update(@Param('id') id: string, @Body() dto: UpdateDepartmentDto) {
    const dept = await this.departments.update(id, dto.name);
    return this.departments.toDto(dept);
  }

  @Post(':id/chat-admin')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async setChatAdmin(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateChatAdminDto,
  ) {
    const dept = await this.departments.findById(id);
    if (!dept) throw new NotFoundException('Отдел не найден');
    await this.chat.assignDepartmentChatAdmin(
      dept.id,
      dept.name,
      user,
      dto.userId,
    );
    return this.departments.toDto(dept);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async remove(@Param('id') id: string) {
    return this.departments.remove(id);
  }
}
