import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from '../../../common/transforms';

export const DESIGN_KINDS = ['CARD', 'VOUCHER'] as const;
export type DesignKindName = (typeof DESIGN_KINDS)[number];

export class CreateDesignDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(80)
  name: string;

  @IsIn(DESIGN_KINDS)
  kind: DesignKindName;
}

export class UpdateDesignDto {
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a name' })
  @MaxLength(80)
  name: string;

  @IsNumber({}, { message: 'Enter a number' })
  @Min(10)
  @Max(1000)
  widthMm: number;

  @IsNumber({}, { message: 'Enter a number' })
  @Min(10)
  @Max(1000)
  heightMm: number;

  /** Width in pixels the HTML was drawn at. */
  @IsInt({ message: 'Enter a whole number' })
  @Min(50)
  @Max(5000)
  canvasWidth: number;
}

export class DesignDto extends UpdateDesignDto {
  id: string;

  @ApiProperty({ enum: DESIGN_KINDS })
  kind: DesignKindName;

  pageCount: number;
  /** What the import left out or did not understand. */
  warnings: string[];
  /** Names of the card types that use it. */
  usedBy: string[];
  updatedAt: Date;
}

export class PlaceholderDto {
  name: string;
  label: string;
}

export class PlaceholderGroupDto {
  title: string;
  @ApiProperty({ enum: DESIGN_KINDS, isArray: true })
  kinds: DesignKindName[];
  items: PlaceholderDto[];
}
