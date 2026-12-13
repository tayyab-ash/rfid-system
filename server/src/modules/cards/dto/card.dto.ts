import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { Trim, TrimToNull } from '../../../common/transforms';

export const CARD_STATUSES = [
  'PENDING',
  'PRINTED',
  'ASSIGNED',
  'DELIVERED',
  'LOST',
  'CANCELLED',
] as const;
export type CardStatusName = (typeof CARD_STATUSES)[number];

export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
export type PriorityName = (typeof PRIORITIES)[number];

export const REPRINT_CAUSES = ['LOST', 'DAMAGED', 'INSTITUTION'] as const;
export type ReprintCauseName = (typeof REPRINT_CAUSES)[number];

export const VOUCHER_STATUSES = ['PENDING', 'PAID', 'CANCELLED'] as const;
export type VoucherStatusName = (typeof VOUCHER_STATUSES)[number];

export class CardQueryDto extends SearchQueryDto {
  @IsIn(CARD_STATUSES)
  @IsOptional()
  status?: CardStatusName;

  /** "printable": waiting for print, with nothing left to pay. */
  @IsIn(['printable'])
  @IsOptional()
  queue?: 'printable';

  @IsIn(PRIORITIES)
  @IsOptional()
  priority?: PriorityName;

  @IsIn(['first', 'reprint'])
  @IsOptional()
  kind?: 'first' | 'reprint';

  @IsUUID()
  @IsOptional()
  cardTypeId?: string;

  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @IsUUID()
  @IsOptional()
  personId?: string;

  /** "priority" puts the most urgent first, then the oldest. */
  @IsIn(['createdAt', 'updatedAt', 'priority'])
  @IsOptional()
  sort: 'createdAt' | 'updatedAt' | 'priority' = 'createdAt';
}

export class RequestCardDto {
  @IsUUID()
  personId: string;

  @IsUUID(undefined, { message: 'Choose a card type' })
  cardTypeId: string;

  @IsIn(PRIORITIES)
  priority: PriorityName;

  /** Set to replace a card the person already had. */
  @IsIn(REPRINT_CAUSES)
  @IsOptional()
  reprintCause?: ReprintCauseName | null;

  @TrimToNull()
  @IsString()
  @MaxLength(500)
  @IsOptional()
  notes?: string | null;
}

export class CardIdsDto {
  @IsUUID(undefined, { each: true })
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(100, { message: 'Choose at most 100 cards at a time' })
  ids: string[];
}

export class AssignRfidDto {
  /** As the reader sends it. Spaces, colons and hyphens are removed. */
  @IsString()
  @MaxLength(100)
  @Matches(/^[\s:-]*(?:[A-Za-z0-9][\s:-]*){4,64}$/, {
    message: 'Use 4 to 64 letters and numbers',
  })
  rfidNumber: string;
}

export class DeliverCardDto {
  /** What the person showed. */
  @IsIn(['identifier', 'nationalId'])
  proof: 'identifier' | 'nationalId';

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter the number' })
  @MaxLength(50)
  value: string;

  @TrimToNull()
  @IsString()
  @MaxLength(300)
  @IsOptional()
  notes?: string | null;
}

export class CloseCardDto {
  @TrimToNull()
  @IsString()
  @MaxLength(300)
  @IsOptional()
  reason?: string | null;
}

export class OverrideCardDto {
  @IsIn(CARD_STATUSES)
  status: CardStatusName;

  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Enter a reason' })
  @MaxLength(300)
  reason: string;
}

export class CardPersonDto {
  id: string;
  typeId: string;
  fullName: string;
  identifier: string;
  departmentName: string | null;
  photoVersion: string | null;
}

export class CardTypeRefDto {
  id: string;
  name: string;
}

export class CardVoucherDto {
  id: string;
  /** Such as "INV-000123". */
  number: string;
  amount: number;
  currency: string;
  @ApiProperty({ enum: VOUCHER_STATUSES })
  status: VoucherStatusName;
}

export class CardDto {
  id: string;
  cardNumber: string;
  @ApiProperty({ enum: CARD_STATUSES })
  status: CardStatusName;
  @ApiProperty({ enum: PRIORITIES })
  priority: PriorityName;
  /** Null for a first card. */
  @ApiProperty({ enum: REPRINT_CAUSES, nullable: true })
  reprintCause: ReprintCauseName | null;
  notes: string | null;
  rfidNumber: string | null;
  person: CardPersonDto;
  cardType: CardTypeRefDto;
  requestedByName: string | null;
  /** The reprint fee, if there is one. */
  voucher: CardVoucherDto | null;
  downloadedAt: Date | null;
  printedAt: Date | null;
  assignedAt: Date | null;
  deliveredAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
}

export class CardPageDto {
  items: CardDto[];
  total: number;
}

/** Work waiting for this user. Zero where they have no permission. */
export class QueueCountsDto {
  print: number;
  assign: number;
  deliver: number;
  /** Reprints that were not paid yet. */
  pay: number;
}

export class ChangedCountDto {
  changed: number;
}

export class CardEventDto {
  id: string;
  action: string;
  actorName: string | null;
  /** A reason or note that was given with it. */
  note: string | null;
  createdAt: Date;
}
