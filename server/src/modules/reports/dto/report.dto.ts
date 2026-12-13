import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { IsCalendarDate } from '../../../common/transforms';
import { SCAN_RESULTS } from '../../scans/dto/scan.dto';
import type { ScanResultName } from '../../scans/dto/scan.dto';

export const REPORT_GROUPS = ['program', 'department', 'session'] as const;
export type ReportGroup = (typeof REPORT_GROUPS)[number];

export class CardReportQueryDto {
  @IsUUID()
  typeId: string;

  /** One row for each of these. */
  @IsIn(REPORT_GROUPS)
  @IsOptional()
  groupBy: ReportGroup = 'program';

  @IsUUID()
  @IsOptional()
  cardTypeId?: string;

  @IsUUID()
  @IsOptional()
  programId?: string;

  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @IsUUID()
  @IsOptional()
  sessionId?: string;
}

/**
 * Counts people, not cards: someone with two delivered cards counts once, but
 * someone with one lost and one delivered card is in both columns.
 */
export class CardReportRowDto {
  /** Null for people without a program, department or session. */
  id: string | null;
  name: string | null;
  people: number;
  neverRequested: number;
  pending: number;
  printed: number;
  assigned: number;
  delivered: number;
  lost: number;
}

export class PaymentMonthDto {
  /** "YYYY-MM" */
  month: string;
  currency: string;
  count: number;
  amount: number;
}

export class GateReportQueryDto {
  /** First day, "YYYY-MM-DD". */
  @IsCalendarDate()
  from: string;

  /** Last day, "YYYY-MM-DD". At most 92 days after the first. */
  @IsCalendarDate()
  to: string;
}

export class GateDayDto {
  /** "YYYY-MM-DD" */
  date: string;
  allowed: number;
  refused: number;
}

export class ScanReasonDto {
  @ApiProperty({ enum: SCAN_RESULTS })
  result: ScanResultName;
  count: number;
}

export class GateReportDto {
  /** Every day, also those without scans. */
  days: GateDayDto[];
  /** Why cards were refused, most frequent first. */
  reasons: ScanReasonDto[];
}
