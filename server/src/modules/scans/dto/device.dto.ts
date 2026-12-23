import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../../common/transforms';
import { GATE_MODES } from './scan.dto';
import type { GateModeName } from './scan.dto';

export class SaveDeviceDto {
  /** Where the reader is, such as "Main gate". */
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(60)
  name: string;

  /** A switched off device gets no answers. */
  @IsBoolean()
  isActive: boolean;

  /**
   * What its scans mean: only check, going in, going out, or both. With both,
   * a scan of someone who is inside means going out.
   */
  @ApiProperty({ enum: GATE_MODES })
  @IsIn(GATE_MODES)
  mode: GateModeName;
}

export class DeviceDto extends SaveDeviceDto {
  id: string;
  /** The last characters of its key. */
  keyHint: string;
  lastSeenAt: Date | null;
  createdAt: Date;
}

/** For filters. */
export class DeviceOptionDto {
  id: string;
  name: string;
}

export class DeviceKeyDto {
  device: DeviceDto;
  /** Shown once. It cannot be read again. */
  key: string;
}
