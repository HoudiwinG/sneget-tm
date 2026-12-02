import {
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateDirectChatDto {
  @IsUUID('4')
  userId: string;
}

export class CreateGroupChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name: string;

  @IsArray()
  @IsUUID('4', { each: true })
  userIds: string[];
}

export class CreateChatMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body: string;
}

export class UpdateChatAdminDto {
  @IsUUID('4')
  userId: string;
}

export class AddChatMemberDto {
  @IsUUID('4')
  userId: string;
}

export class ChatRoomsQueryDto {
  @IsOptional()
  @IsString()
  scope?: 'general' | 'department' | 'group' | 'direct';
}
