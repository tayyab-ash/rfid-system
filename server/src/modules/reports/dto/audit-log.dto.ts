import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { IsCalendarDate } from '../../../common/transforms';

export class AuditLogQueryDto extends SearchQueryDto {
  /** A kind of record, such as "card" or "role". */
  @IsString()
  @MaxLength(50)
  @IsOptional()
  entityType?: string;

  @IsUUID()
  @IsOptional()
  actorId?: string;

  /** First day to include, "YYYY-MM-DD". */
  @IsCalendarDate()
  @IsOptional()
  from?: string;

  /** Last day to include, "YYYY-MM-DD". */
  @IsCalendarDate()
  @IsOptional()
  to?: string;

  @IsIn(['createdAt'])
  @IsOptional()
  sort: 'createdAt' = 'createdAt';
}

const JSON_VALUE = {
  type: 'object',
  additionalProperties: true,
  nullable: true,
} as const;

export class AuditEntryDto {
  id: string;
  /** Such as "person.updated". */
  action: string;
  entityType: string | null;
  entityId: string | null;
  actorId: string | null;
  /** Null for what the system or an unknown person did. */
  actorName: string | null;
  @ApiProperty(JSON_VALUE)
  before: object | null;
  @ApiProperty(JSON_VALUE)
  after: object | null;
  ipAddress: string | null;
  createdAt: Date;
}

export class AuditLogPageDto {
  items: AuditEntryDto[];
  total: number;
}
