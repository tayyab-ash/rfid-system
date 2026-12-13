import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { TrimToNull } from '../../../common/transforms';

export const PERSON_STATES = ['active', 'expired', 'blocked'] as const;
export type PersonState = (typeof PERSON_STATES)[number];

/** "none", or the status of a card they have. EXPIRED: past its own date. */
export const CARD_FILTERS = [
  'none',
  'PENDING',
  'PRINTED',
  'ASSIGNED',
  'DELIVERED',
  'LOST',
  'EXPIRED',
] as const;

/** Where the newest card of someone is. */
export const CARD_SUMMARIES = [
  'NONE',
  'PENDING',
  'PRINTED',
  'ASSIGNED',
  'DELIVERED',
  'LOST',
  'EXPIRED',
] as const;
export type CardSummary = (typeof CARD_SUMMARIES)[number];

export class PersonQueryDto extends SearchQueryDto {
  @IsUUID()
  @IsOptional()
  typeId?: string;

  @IsIn(PERSON_STATES)
  @IsOptional()
  state?: PersonState;

  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @IsUUID()
  @IsOptional()
  programId?: string;

  @IsUUID()
  @IsOptional()
  sessionId?: string;

  /** People without a card, or with one in this status. */
  @IsIn(CARD_FILTERS)
  @IsOptional()
  card?: (typeof CARD_FILTERS)[number];

  /** Makes `card` look only at cards of this type. */
  @IsUUID()
  @IsOptional()
  cardTypeId?: string;

  @IsIn(['fullName', 'identifier', 'validTill', 'createdAt'])
  @IsOptional()
  sort: 'fullName' | 'identifier' | 'validTill' | 'createdAt' = 'createdAt';
}

/**
 * Only basic checks happen here. Which fields are needed, and how they must
 * look, depends on the person type: see checkPerson().
 */
export class UpdatePersonDto {
  @IsString()
  @MaxLength(200)
  fullName: string;

  @IsString()
  @MaxLength(200)
  identifier: string;

  @IsString()
  @IsOptional()
  nationalId?: string | null;

  @IsString()
  @IsOptional()
  guardianName?: string | null;

  @IsString()
  @IsOptional()
  designation?: string | null;

  @IsUUID()
  @IsOptional()
  departmentId?: string | null;

  @IsUUID()
  @IsOptional()
  programId?: string | null;

  @IsUUID()
  @IsOptional()
  sessionId?: string | null;

  /** Dates are "YYYY-MM-DD". */
  @IsString()
  @IsOptional()
  dateOfBirth?: string | null;

  @IsString()
  @IsOptional()
  email?: string | null;

  @IsString()
  @IsOptional()
  phone?: string | null;

  @IsString()
  @IsOptional()
  address?: string | null;

  @IsString()
  @IsOptional()
  issueDate?: string | null;

  @IsString()
  @IsOptional()
  validTill?: string | null;

  @IsString()
  @IsOptional()
  notes?: string | null;

  /** Values of the type's custom fields, by key. */
  @IsObject()
  @IsOptional()
  customFields?: Record<string, string | number | boolean | null>;
}

export class CreatePersonDto extends UpdatePersonDto {
  @IsUUID()
  typeId: string;
}

export class SetBlockedDto {
  @IsUUID(undefined, { each: true })
  @ArrayUnique()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  ids: string[];

  @IsIn([true, false])
  blocked: boolean;

  @TrimToNull()
  @IsString()
  @MaxLength(300)
  @IsOptional()
  reason?: string | null;
}

export class BlockedCountDto {
  /** How many people changed. The others already were as asked. */
  changed: number;
}

export class PersonDto {
  id: string;
  typeId: string;
  identifier: string;
  fullName: string;
  nationalId: string | null;
  guardianName: string | null;
  designation: string | null;
  departmentId: string | null;
  departmentName: string | null;
  programId: string | null;
  programName: string | null;
  sessionId: string | null;
  sessionName: string | null;
  dateOfBirth: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  issueDate: string | null;
  validTill: string | null;
  notes: string | null;
  /** Changes with every upload. Null when there is no photo. */
  photoVersion: string | null;
  state: PersonState;
  /**
   * Of their newest card. Null for those who may not see cards of this type.
   */
  @ApiProperty({ enum: CARD_SUMMARIES, nullable: true })
  cardStatus: CardSummary | null;
  blockReason: string | null;
  customFields: Record<string, string | number | boolean>;
  createdAt: Date;
  updatedAt: Date;
}

export class PersonPageDto {
  items: PersonDto[];
  total: number;
}

export class PersonEventDto {
  id: string;
  action: string;
  /** Null when the system did it or the user no longer exists. */
  actorName: string | null;
  /** Names of the fields an edit changed. */
  changedFields: string[];
  createdAt: Date;
}
