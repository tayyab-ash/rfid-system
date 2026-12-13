import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { SearchQueryDto } from '../../../common/pagination';
import { IsCalendarDate, TrimToNull } from '../../../common/transforms';
import {
  CARD_STATUSES,
  CardPersonDto,
  CardTypeRefDto,
  CardVoucherDto,
  VOUCHER_STATUSES,
} from './card.dto';
import type { CardStatusName, VoucherStatusName } from './card.dto';

export class VoucherQueryDto extends SearchQueryDto {
  @IsIn(VOUCHER_STATUSES)
  @IsOptional()
  status?: VoucherStatusName;

  /** First day of payment to include, "YYYY-MM-DD". */
  @IsCalendarDate()
  @IsOptional()
  paidFrom?: string;

  /** Last day of payment to include, "YYYY-MM-DD". */
  @IsCalendarDate()
  @IsOptional()
  paidTo?: string;

  @IsIn(['createdAt', 'paidAt', 'number'])
  @IsOptional()
  sort: 'createdAt' | 'paidAt' | 'number' = 'createdAt';
}

export class PayVoucherDto {
  /** Bank slip or receipt number. */
  @TrimToNull()
  @IsString()
  @MaxLength(100)
  @IsOptional()
  reference?: string | null;
}

export class VoucherDto extends CardVoucherDto {
  reference: string | null;
  paidAt: Date | null;
  receivedByName: string | null;
  createdAt: Date;
  person: CardPersonDto;
  cardType: CardTypeRefDto;
  cardId: string;
  cardNumber: string;
  @ApiProperty({ enum: CARD_STATUSES })
  cardStatus: CardStatusName;
}

export class VoucherPageDto {
  items: VoucherDto[];
  total: number;
  /** Sum of all that match the filters, not just this page. */
  totalAmount: number;
}
