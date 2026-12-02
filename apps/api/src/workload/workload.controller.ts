import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { WorkloadService } from './workload.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '../users/user.entity';

@Controller('workload')
@UseGuards(JwtAuthGuard)
export class WorkloadController {
  constructor(private workload: WorkloadService) {}

  @Get()
  get(@CurrentUser() user: User, @Query('departmentId') departmentId?: string) {
    return this.workload.getWorkload(user, departmentId);
  }
}