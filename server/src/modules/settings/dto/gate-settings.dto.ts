import { IsBoolean, IsIn, IsOptional } from 'class-validator';

/** Which cards open the gate. */
export class GateSettingsDto {
  /** Lets people in after their "valid till" date. */
  @IsBoolean()
  allowExpired: boolean;

  /** Accepts cards that have a number but were not handed over yet. */
  @IsBoolean()
  allowUndelivered: boolean;

  /** Older scans are deleted every day. Null keeps them forever. */
  @IsIn([3, 6, 12, 24])
  @IsOptional()
  keepScansMonths?: number | null;

  /**
   * After this many hours, someone who never scanned out no longer counts as
   * inside. Null counts them until they leave.
   */
  @IsIn([12, 24])
  @IsOptional()
  leaveAfterHours?: number | null;
}
