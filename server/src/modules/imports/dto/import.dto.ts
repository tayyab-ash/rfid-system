import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PageQueryDto } from '../../../common/pagination';

export class ImportTemplateQueryDto {
  @IsUUID()
  typeId: string;
}

export const IMPORT_ROW_STATES = [
  'ready',
  'invalid',
  'imported',
  'skipped',
] as const;
export type ImportRowState = (typeof IMPORT_ROW_STATES)[number];

export class ImportRowQueryDto extends PageQueryDto {
  @IsIn(IMPORT_ROW_STATES)
  @IsOptional()
  state?: ImportRowState;
}

export class ImportCountsDto {
  ready: number;
  invalid: number;
  imported: number;
  skipped: number;
  /** Ready or imported rows that have a photo. */
  photos: number;
}

export class ImportDto {
  id: string;
  typeId: string;
  fileName: string;
  status: 'preview' | 'running' | 'done' | 'failed';
  counts: ImportCountsDto;
  /** Columns that match no field and are left out. */
  ignoredColumns: string[];
  createdAt: Date;
  finishedAt: Date | null;
}

export class ImportRowDto {
  rowNumber: number;
  state: ImportRowState;
  /** As written in the file, even when it is not valid. */
  fullName: string;
  identifier: string;
  hasPhoto: boolean;
  problems: string[];
}

export class ImportRowPageDto {
  items: ImportRowDto[];
  total: number;
}
