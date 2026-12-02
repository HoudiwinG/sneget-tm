import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '../users/user.entity';
import { ChatService } from './chat.service';
import {
  AddChatMemberDto,
  ChatRoomsQueryDto,
  CreateChatMessageDto,
  CreateDirectChatDto,
  CreateGroupChatDto,
  UpdateChatAdminDto,
} from './dto/chat.dto';

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private chat: ChatService) {}

  @Get('rooms')
  listRooms(@CurrentUser() user: User, @Query() query: ChatRoomsQueryDto) {
    return this.chat.listRooms(user, query.scope);
  }

  @Get('notifications')
  notifications(@CurrentUser() user: User) {
    return this.chat.notifications(user);
  }

  @Post('rooms/direct')
  createDirect(@CurrentUser() user: User, @Body() dto: CreateDirectChatDto) {
    return this.chat.createDirect(user, dto.userId);
  }

  @Post('rooms/group')
  createGroup(@CurrentUser() user: User, @Body() dto: CreateGroupChatDto) {
    return this.chat.createGroup(user, dto);
  }

  @Patch('rooms/:id/admin')
  setAdmin(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateChatAdminDto,
  ) {
    return this.chat.updateRoomAdmin(id, user, dto);
  }

  @Get('rooms/:id/messages')
  listMessages(@Param('id') id: string, @CurrentUser() user: User) {
    return this.chat.listMessages(id, user);
  }

  @Post('rooms/:id/messages')
  postMessage(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: CreateChatMessageDto,
  ) {
    return this.chat.postMessage(id, user, dto);
  }

  @Get('rooms/:id/files')
  listFiles(@Param('id') id: string, @CurrentUser() user: User) {
    return this.chat.listFiles(id, user);
  }

  @Post('rooms/:id/files')
  @UseInterceptors(FileInterceptor('file'))
  uploadFile(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.chat.saveFile(id, user, file);
  }

  @Get('rooms/:id/files/:fileId/download')
  async downloadFile(
    @Param('id') id: string,
    @Param('fileId') fileId: string,
    @CurrentUser() user: User,
  ) {
    const file = await this.chat.downloadFile(id, fileId, user);
    const encoded = encodeURIComponent(file.filename);
    return new StreamableFile(file.stream, {
      type: file.mimeType,
      disposition: `attachment; filename="file"; filename*=UTF-8''${encoded}`,
    });
  }

  @Delete('rooms/:id/files/:fileId')
  removeFile(
    @Param('id') id: string,
    @Param('fileId') fileId: string,
    @CurrentUser() user: User,
  ) {
    return this.chat.removeFile(id, fileId, user);
  }

  @Delete('rooms/:id/messages/:messageId')
  deleteMessage(
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @CurrentUser() user: User,
  ) {
    return this.chat.deleteMessage(id, messageId, user);
  }

  @Get('rooms/:id/members')
  listMembers(@Param('id') id: string, @CurrentUser() user: User) {
    return this.chat.listMembers(id, user);
  }

  @Post('rooms/:id/members')
  addMember(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: AddChatMemberDto,
  ) {
    return this.chat.addMember(id, user, dto.userId);
  }

  @Delete('rooms/:id/members/:userId')
  removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: User,
  ) {
    return this.chat.removeMember(id, user, userId);
  }
}
