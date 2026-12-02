import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { PersonalTasksService } from './personal-tasks.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '../users/user.entity';
import {
  CreatePersonalTaskDto,
  UpdatePersonalTaskDto,
} from './dto/personal-task.dto';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '@snegpm/shared';

@Controller('personal-tasks')
@UseGuards(JwtAuthGuard)
export class PersonalTasksController {
  constructor(private tasks: PersonalTasksService) {}

  @Get()
  listMine(@CurrentUser() user: User) {
    return this.tasks.listMine(user);
  }

  @Get('shared')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.RUKOVODITEL, UserRole.NACHALNIK)
  listShared(@CurrentUser() user: User) {
    return this.tasks.listVisibleToManager(user);
  }

  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreatePersonalTaskDto) {
    return this.tasks.create(user, dto);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdatePersonalTaskDto,
  ) {
    return this.tasks.update(id, user, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tasks.remove(id, user);
  }
}
