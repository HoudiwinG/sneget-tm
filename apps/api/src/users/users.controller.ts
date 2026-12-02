import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
  forwardRef,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from './user.entity';
import { UserRole } from '@snegpm/shared';
import { UpdateUserDto } from './dto/user.dto';
import { ChatService } from '../chat/chat.service';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private users: UsersService,
    @Inject(forwardRef(() => ChatService))
    private chat: ChatService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: User) {
    return this.users.toAuthUser(user);
  }

  @Get()
  async list(@CurrentUser() user: User) {
    if (user.role === UserRole.ADMIN || user.role === UserRole.RUKOVODITEL) {
      return (await this.users.findAll(false)).map((u) =>
        this.users.toAuthUser(u),
      );
    }
    if (!user.departmentId) return [];
    return (await this.users.findByDepartment(user.departmentId)).map((u) =>
      this.users.toAuthUser(u),
    );
  }

  @Get('directory')
  async directory(@CurrentUser() user: User) {
    return (await this.users.findDirectoryFor(user)).map((u) =>
      this.users.toAuthUser(u),
    );
  }

  @Get('admin')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async adminList() {
    return (await this.users.findAll(true)).map((u) =>
      this.users.toManagementDto(u),
    );
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async update(
    @Param('id') id: string,
    @CurrentUser() actor: User,
    @Body() dto: UpdateUserDto,
  ) {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException();
    if (dto.role !== undefined && dto.role !== user.role) {
      await this.users.assertNotLastAdmin(user, dto.role);
    }
    if (dto.blocked === true) {
      if (id === actor.id) {
        throw new BadRequestException('Нельзя заблокировать свой аккаунт');
      }
      await this.users.assertNotLastAdmin(user);
    }
    const prevDepartmentId = user.departmentId;
    const updated = await this.users.updateUser(id, dto);
    if (
      dto.departmentId !== undefined &&
      dto.departmentId !== prevDepartmentId
    ) {
      await this.chat.syncUserDepartment(id, dto.departmentId ?? null);
    }
    return this.users.toManagementDto(updated);
  }

  @Post(':id/block')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async block(@Param('id') id: string, @CurrentUser() actor: User) {
    const updated = await this.users.setBlocked(id, true, actor.id);
    return this.users.toManagementDto(updated);
  }

  @Post(':id/unblock')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async unblock(@Param('id') id: string, @CurrentUser() actor: User) {
    const updated = await this.users.setBlocked(id, false, actor.id);
    return this.users.toManagementDto(updated);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async remove(@Param('id') id: string, @CurrentUser() actor: User) {
    return this.users.removeUser(id, actor.id);
  }
}
