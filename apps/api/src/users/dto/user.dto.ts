import {
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { UserRole } from '@snegpm/shared';

export class UserAccessDto {
  @IsOptional()
  @IsBoolean()
  notes?: boolean;

  @IsOptional()
  @IsBoolean()
  personalTasks?: boolean;

  @IsOptional()
  @IsBoolean()
  deptTasks?: boolean;

  @IsOptional()
  @IsBoolean()
  workload?: boolean;

  @IsOptional()
  @IsBoolean()
  chat?: boolean;
}

export class UpdateUserDto {
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsUUID()
  departmentId?: string | null;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UserAccessDto)
  access?: UserAccessDto;

  @IsOptional()
  @IsBoolean()
  blocked?: boolean;
}
