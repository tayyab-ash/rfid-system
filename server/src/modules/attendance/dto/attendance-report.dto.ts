import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { IsCalendarDate } from '../../../common/transforms';

/** What each one means: attendance-sql.ts */
export const ATTENDANCE_STATUSES = [
  'PRESENT',
  'LATE',
  'UNCLEAR',
  'ABSENT',
  'NOT_IN',
  'NO_CARD',
  'BLOCKED',
  'DAY_OFF',
  'NO_DATA',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

class AttendanceQueryDto extends SearchQueryDto {
  @IsUUID()
  @IsOptional()
  typeId?: string;

  @IsUUID()
  @IsOptional()
  departmentId?: string;
}

export const ATTENDANCE_DAY_SORTS = ['fullName', 'firstAt'] as const;

export class AttendanceDayQueryDto extends AttendanceQueryDto {
  /** "YYYY-MM-DD" */
  @IsCalendarDate()
  date: string;

  @IsIn(ATTENDANCE_STATUSES)
  @IsOptional()
  status?: AttendanceStatus;

  @IsIn(ATTENDANCE_DAY_SORTS)
  @IsOptional()
  sort: (typeof ATTENDANCE_DAY_SORTS)[number] = 'fullName';
}

export const ATTENDANCE_PERIOD_SORTS = [
  'fullName',
  'present',
  'late',
  'absent',
] as const;

export class AttendancePeriodQueryDto extends AttendanceQueryDto {
  /** First day, "YYYY-MM-DD". */
  @IsCalendarDate()
  from: string;

  /** Last day, "YYYY-MM-DD". At most 92 days after the first. */
  @IsCalendarDate()
  to: string;

  @IsIn(ATTENDANCE_PERIOD_SORTS)
  @IsOptional()
  sort: (typeof ATTENDANCE_PERIOD_SORTS)[number] = 'absent';
}

export class AttendancePersonQueryDto {
  /** First day, "YYYY-MM-DD". */
  @IsCalendarDate()
  from: string;

  /** Last day, "YYYY-MM-DD". At most 92 days after the first. */
  @IsCalendarDate()
  to: string;
}

class AttendancePersonDto {
  /** Of the person. */
  id: string;
  typeId: string;
  fullName: string;
  identifier: string;
  departmentName: string | null;
}

export class AttendanceDayRowDto extends AttendancePersonDto {
  @ApiProperty({ enum: ATTENDANCE_STATUSES })
  status: AttendanceStatus;
  /** The first allowed scan of the day, in either direction. */
  firstAt: Date | null;
}

export class AttendanceCountDto {
  @ApiProperty({ enum: ATTENDANCE_STATUSES })
  status: AttendanceStatus;
  count: number;
}

export class AttendanceDayDto {
  items: AttendanceDayRowDto[];
  total: number;
  /** With all filters but the status. Statuses that nobody has are left out. */
  counts: AttendanceCountDto[];
}

/** Counts working days only. */
export class AttendancePeriodRowDto extends AttendancePersonDto {
  /** On time, or with an arrival that was not recorded. */
  present: number;
  late: number;
  absent: number;
  /** Without a usable card, blocked, or without scan data. */
  notCounted: number;
}

export class AttendancePeriodDto {
  items: AttendancePeriodRowDto[];
  total: number;
}

export class AttendancePersonDayDto {
  /** "YYYY-MM-DD" */
  date: string;
  @ApiProperty({ enum: ATTENDANCE_STATUSES })
  status: AttendanceStatus;
  firstAt: Date | null;
}
