import { IsOptional, IsString, Matches } from 'class-validator';

export class ExportDocxQueryDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate!: string;

  /** Примечания перед таблицей, каждая строка — отдельный абзац */
  @IsOptional()
  @IsString()
  notes?: string;
}
