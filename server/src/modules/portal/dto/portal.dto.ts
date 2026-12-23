import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { TrimLowerCase, TrimUpperCase } from '../../../common/transforms';
import { CardVoucherDto } from '../../cards/dto/card.dto';

export class PortalSignInDto {
  /** The ID number on the card, such as a CMS number or employee ID. */
  @TrimUpperCase()
  @IsString()
  @IsNotEmpty({ message: 'Enter your ID number' })
  @MaxLength(50)
  identifier: string;

  @TrimLowerCase()
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(200)
  email: string;
}

export class PortalCodeSentDto {
  expiresAt: Date;
  /** Earliest time another code can be requested. */
  resendAt: Date;
}

/** What cardholders can say. A mistake of the institution is up to staff. */
export const PORTAL_CAUSES = ['LOST', 'DAMAGED', 'EXPIRED'] as const;
export type PortalCause = (typeof PORTAL_CAUSES)[number];

const CARD_STATUSES = [
  'PENDING',
  'PRINTED',
  'ASSIGNED',
  'DELIVERED',
  'LOST',
] as const;

export class PortalReprintDto {
  @IsIn(PORTAL_CAUSES, { message: 'Choose a reason' })
  cause: PortalCause;
}

export class PortalCardDto {
  id: string;
  cardNumber: string;
  cardTypeName: string;
  @ApiProperty({ enum: CARD_STATUSES })
  status: (typeof CARD_STATUSES)[number];
  /** Last day it opens the gate, "YYYY-MM-DD". Null when it has no end. */
  validTill: string | null;
  isExpired: boolean;
  createdAt: Date;
  /** Whether it is the newest of its type. */
  isCurrent: boolean;
  canReportLost: boolean;
  /** The reasons for which a reprint can be requested now. Often none. */
  @ApiProperty({ enum: PORTAL_CAUSES, isArray: true })
  reprintCauses: PortalCause[];
  /** What a reprint costs. Zero: free. */
  reprintFee: number;
  voucher: CardVoucherDto | null;
}

export class PortalPhotoDto {
  /** Of the current photo. Null when there is none. */
  version: string | null;
  /** Of the photo that waits for approval, if any. */
  waitingVersion: string | null;
  /** Why the last one was refused, until another is sent. */
  refusedReason: string | null;
}

export class PortalCancelledDto {
  /** Of the card that was requested. */
  id: string;
  cardTypeName: string;
  /** What staff wrote. Null when they gave no reason. */
  reason: string | null;
  cancelledAt: Date;
}

export class PortalMeDto {
  fullName: string;
  identifier: string;
  /** What the organization calls the ID number, such as "CMS No". */
  identifierLabel: string;
  typeName: string;
  departmentName: string | null;
  programName: string | null;
  sessionName: string | null;
  isBlocked: boolean;
  photo: PortalPhotoDto;
  /** Why no reprint can be requested at all. Null when it can. */
  reprintProblem: string | null;
  currency: string;
  /** Newest first. Without cancelled ones. */
  cards: PortalCardDto[];
  /** Requests that staff cancelled and that no newer one replaced. */
  cancelledRequests: PortalCancelledDto[];
}
