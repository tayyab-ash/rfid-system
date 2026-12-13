import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../../common/transforms';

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
