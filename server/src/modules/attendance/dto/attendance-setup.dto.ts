import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsCalendarDate, Trim } from '../../../common/transforms';

export class SaveScheduleDto {
  @IsUUID(undefined, { message: 'Choose a person type' })
  typeId: string;

  /** First day it applies, "YYYY-MM-DD". Until the next one of the type. */
  @IsCalendarDate()
  startsOn: string;

  /** 1 is Monday, 7 is Sunday. None switches attendance off. */
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays: number[];

  /** "HH:MM" on the organization's clock. */
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Enter a time' })
  startTime: string;

  /** Arriving this many minutes later is still on time. */
  @IsInt()
  @Min(0)
  @Max(240)
  graceMinutes: number;
}

export class ScheduleDto extends SaveScheduleDto {
  id: string;
}

export class SaveHolidayDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(100)
  name: string;

  /** First day, "YYYY-MM-DD". */
  @IsCalendarDate()
  startsOn: string;

  /** Last day, "YYYY-MM-DD". */
  @IsCalendarDate()
  endsOn: string;
}

export class HolidayDto extends SaveHolidayDto {
  id: string;
}
