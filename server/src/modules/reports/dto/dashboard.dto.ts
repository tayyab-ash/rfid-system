import { ApiProperty } from '@nestjs/swagger';
import { CARD_STATUSES } from '../../cards/dto/card.dto';
import type { CardStatusName } from '../../cards/dto/card.dto';
import { GateDayDto } from './report.dto';

export class PeopleOfTypeDto {
  id: string;
  key: string;
  name: string;
  total: number;
  blocked: number;
  /** Not blocked, but past their "valid till" date. */
  expired: number;
}

export class CardStatusCountDto {
  @ApiProperty({ enum: CARD_STATUSES })
  status: CardStatusName;
  count: number;
}

export class DayCountDto {
  /** "YYYY-MM-DD" */
  date: string;
  count: number;
}

export class DashboardCardsDto {
  byStatus: CardStatusCountDto[];
  /** Cards requested on each of the last 30 days. */
  requested: DayCountDto[];
}

export class MoneyDto {
  currency: string;
  amount: number;
  count: number;
}

export class DashboardPaymentsDto {
  /** One for each currency; normally there is one. */
  unpaid: MoneyDto[];
  paidThisMonth: MoneyDto[];
}

/** Parts the user has no permission for are null. */
export class DashboardDto {
  people: PeopleOfTypeDto[] | null;
  cards: DashboardCardsDto | null;
  payments: DashboardPaymentsDto | null;
  /** The last 14 days. */
  gate: GateDayDto[] | null;
  /**
   * How many people are inside. Also null when no gate records who goes in
   * and out.
   */
  inside: number | null;
}
