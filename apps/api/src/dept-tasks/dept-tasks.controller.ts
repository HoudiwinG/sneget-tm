import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  StreamableFile,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DeptTasksService } from './dept-tasks.service';
import { DeptTasksExportService } from './dept-tasks-export.service';
import { DeptTasksCollabService } from './dept-tasks-collab.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '../users/user.entity';
import { CreateDeptTaskDto, UpdateDeptTaskDto } from './dto/dept-task.dto';
import { ExportDocxQueryDto } from './dto/export-docx.dto';
import { CreateTaskMessageDto } from './dto/task-message.dto';

@Controller('dept-tasks')
@UseGuards(JwtAuthGuard)
export class DeptTasksController {
  constructor(
    private tasks: DeptTasksService,
    private exportService: DeptTasksExportService,
    private collab: DeptTasksCollabService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: User,
    @Query('personId') personId?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    return this.tasks.list(user, personId, departmentId);
  }

  @Get('export/docx')
  async exportDocx(
    @CurrentUser() user: User,
    @Query() query: ExportDocxQueryDto,
  ) {
    const notes = query.notes
      ? query.notes.split('\n').map((line) => line.trim()).filter(Boolean)
      : [];
    const buffer = await this.exportService.generate(user, {
      startDate: query.startDate,
      endDate: query.endDate,
      notes,
    });
    const filename = this.exportService.buildFilename(
      query.startDate,
      query.endDate,
    );
    const encoded = encodeURIComponent(filename);
    return new StreamableFile(buffer, {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      disposition: `attachment; filename="plan.docx"; filename*=UTF-8''${encoded}`,
    });
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tasks.get(id, user);
  }

  @Get(':id/activities')
  activities(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tasks.listActivities(id, user);
  }

  @Get(':id/messages')
  messages(@Param('id') id: string, @CurrentUser() user: User) {
    return this.collab.listMessages(id, user);
  }

  @Post(':id/messages')
  postMessage(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: CreateTaskMessageDto,
  ) {
    return this.collab.postMessage(id, user, dto);
  }

  @Get(':id/attachments')
  attachments(@Param('id') id: string, @CurrentUser() user: User) {
    return this.collab.listAttachments(id, user);
  }

  @Post(':id/attachments')
  @UseInterceptors(FileInterceptor('file'))
  uploadAttachment(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.collab.saveAttachment(id, user, file);
  }

  @Get(':id/attachments/:attachmentId/download')
  async downloadAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @CurrentUser() user: User,
  ) {
    const { stream, filename, mimeType } =
      await this.collab.downloadAttachment(id, attachmentId, user);
    const encoded = encodeURIComponent(filename);
    return new StreamableFile(stream, {
      type: mimeType,
      disposition: `attachment; filename="file"; filename*=UTF-8''${encoded}`,
    });
  }

  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @CurrentUser() user: User,
  ) {
    return this.collab.removeAttachment(id, attachmentId, user);
  }

  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateDeptTaskDto) {
    return this.tasks.create(user, dto);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateDeptTaskDto,
  ) {
    return this.tasks.update(id, user, dto);
  }

  @Post(':id/join')
  join(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tasks.join(id, user);
  }

  @Post(':id/claim')
  claim(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tasks.claim(id, user);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tasks.complete(id, user);
  }

  @Post(':id/subtasks')
  createSubtask(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: CreateDeptTaskDto,
  ) {
    return this.tasks.createSubtask(id, user, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: User) {
    return this.tasks.remove(id, user);
  }
}
