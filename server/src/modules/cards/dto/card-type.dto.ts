import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from '../../../common/transforms';

export class SaveCardTypeDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(60)
  name: string;

  /** Who can get it. Cannot change once there are cards. */
  @IsUUID(undefined, { message: 'Choose a person type' })
  personTypeId: string;

  @IsUUID()
  @IsOptional()
  designId?: string | null;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Enter an amount, such as 500' },
  )
  @Min(0)
  @Max(10_000_000)
  reprintFee: number;

  @IsBoolean()
  isActive: boolean;
}

export class CardTypeDto {
  id: string;
  name: string;
  personTypeId: string;
  designId: string | null;
  designName: string | null;
  reprintFee: number;
  isActive: boolean;
}
