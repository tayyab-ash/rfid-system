import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { IsCalendarDate } from '../../../common/transforms';

export class MovementDayDto {
  /** "YYYY-MM-DD" */
  date: string;
  entries: number;
  exits: number;
}

export class MovementHourDto {
  /** 0 to 23, on the organization's clock. */
  hour: number;
  entries: number;
  exits: number;
}

export class MovementReportDto {
  /** Every day, also those without scans. */
  days: MovementDayDto[];
  /** All 24 hours, each added up over the period. */
  hours: MovementHourDto[];
}

export const TIME_INSIDE_SORTS = [
  'minutes',
  'visits',
  'missedExits',
  'fullName',
] as const;

export class TimeInsideQueryDto extends SearchQueryDto {
  /** First day, "YYYY-MM-DD". */
  @IsCalendarDate()
  from: string;

  /** Last day, "YYYY-MM-DD". At most 92 days after the first. */
  @IsCalendarDate()
  to: string;

  @IsUUID()
  @IsOptional()
  typeId?: string;

  @IsIn(TIME_INSIDE_SORTS)
  @IsOptional()
  sort: (typeof TIME_INSIDE_SORTS)[number] = 'minutes';
}

export class TimeInsideDto {
  /** Of the person. */
  id: string;
  typeId: string;
  fullName: string;
  identifier: string;
  departmentName: string | null;
  visits: number;
  /** Of the visits that have an exit scan. */
  minutes: number;
  /** Visits that ended without a scan. Their length is not known. */
  missedExits: number;
  /** Whether the last visit still goes on. */
  isInside: boolean;
}

export class TimeInsidePageDto {
  items: TimeInsideDto[];
  total: number;
}
