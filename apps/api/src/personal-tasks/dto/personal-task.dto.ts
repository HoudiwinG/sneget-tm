import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { TaskStatus } from '@snegpm/shared';

export class CreatePersonalTaskDto {
  @IsString()
  @MinLength(1)
  title: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsBoolean()
  visibleToManagers?: boolean;

  @IsOptional()
  @IsString()
  dueDate?: string | null;
}

export class UpdatePersonalTaskDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsBoolean()
  visibleToManagers?: boolean;

  @IsOptional()
  @IsString()
  dueDate?: string | null;
}
