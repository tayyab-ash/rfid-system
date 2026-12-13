import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { CardPersonDto } from '../../cards/dto/card.dto';

export const SCAN_RESULTS = [
  'VALID',
  'UNKNOWN',
  'LOST',
  'CANCELLED',
  'NOT_DELIVERED',
  'BLOCKED',
  'EXPIRED',
] as const;
export type ScanResultName = (typeof SCAN_RESULTS)[number];

/** A result, or "REFUSED" for all except VALID. */
const RESULT_FILTERS = [...SCAN_RESULTS, 'REFUSED'] as const;

export class SubmitScanDto {
  /** As the reader sends it. Spaces, colons and hyphens are removed. */
  @IsString()
  @MaxLength(100)
  @Matches(/^[\s:-]*(?:[A-Za-z0-9][\s:-]*)+$/, {
    message: 'Use only letters and numbers',
  })
  rfidNumber: string;
}

export class GatePersonDto {
  fullName: string;
  identifier: string;
  typeName: string;
  departmentName: string | null;
  programName: string | null;
  designation: string | null;
  /** Calendar date, "YYYY-MM-DD". */
  validTill: string | null;
  /**
   * The photo itself, as a data URL. Sent along because gate staff may not
   * open people's records, and so that one request is enough.
   */
  photo: string | null;
}

export class GateCheckDto {
  @ApiProperty({ enum: SCAN_RESULTS })
  result: ScanResultName;
  rfidNumber: string;
  /** Null when no card has this number. */
  person: GatePersonDto | null;
  scannedAt: Date;
}

export class DevicePersonDto {
  fullName: string;
  identifier: string;
}

export class DeviceScanDto {
  /** Whether to open the gate. */
  allowed: boolean;
  @ApiProperty({ enum: SCAN_RESULTS })
  result: ScanResultName;
  /** Short enough for a small display. */
  message: string;
  person: DevicePersonDto | null;
  scannedAt: Date;
}

export class DeviceStatusDto {
  name: string;
}

export class ScanQueryDto extends SearchQueryDto {
  @IsIn(RESULT_FILTERS)
  @IsOptional()
  result?: (typeof RESULT_FILTERS)[number];

  @IsUUID()
  @IsOptional()
  deviceId?: string;

  @IsUUID()
  @IsOptional()
  personId?: string;

  /** First day to include, "YYYY-MM-DD". */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  @IsOptional()
  from?: string;

  /** Last day to include, "YYYY-MM-DD". */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  @IsOptional()
  to?: string;

  @IsIn(['createdAt'])
  @IsOptional()
  sort: 'createdAt' = 'createdAt';
}

export class ScanDto {
  id: string;
  @ApiProperty({ enum: SCAN_RESULTS })
  result: ScanResultName;
  rfidNumber: string;
  cardId: string | null;
  person: CardPersonDto | null;
  /** The reader, or null when someone used the gate screen. */
  deviceName: string | null;
  /** Who used the gate screen. */
  userName: string | null;
  createdAt: Date;
}

export class ScanPageDto {
  items: ScanDto[];
  total: number;
}
