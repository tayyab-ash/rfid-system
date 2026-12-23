import { Injectable } from '@nestjs/common';
import type { VoucherStatus } from '../../../generated/prisma/client';
import { AuthUser, permittedTypes } from '../../common/auth-user';
import { addDays, startOfDay, today } from '../../common/dates';
import type { Permission } from '../../common/permissions';
import { ENV } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import { PresenceService } from '../scans/presence.service';
import type {
  DashboardCardsDto,
  DashboardDto,
  DashboardPaymentsDto,
  DayCountDto,
  MoneyDto,
  PeopleOfTypeDto,
} from './dto/dashboard.dto';
import { fillDays, ReportsService } from './reports.service';
import { onlyTypes } from './type-filter';

const REQUEST_DAYS = 30;
const GATE_DAYS = 14;

type Types = 'all' | string[];

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
    private readonly presence: PresenceService,
  ) {}

  /** Each part only for those who may open the list behind it. */
  async get(actor: AuthUser): Promise<DashboardDto> {
    const part = <Part>(
      permission: Permission,
      load: (types: Types) => Promise<Part>,
    ): Promise<Part> | null => {
      const types = permittedTypes(actor, permission);
      return types === 'all' || types.length > 0 ? load(types) : null;
    };
    const now = today();
    const [people, cards, payments, gate, inside] = await Promise.all([
      part('person.read', (types) => this.countPeople(types, now)),
      part('card.read', (types) => this.countCards(types, now)),
      part('payment.manage', (types) => this.sumPayments(types, now)),
      part('scan.read', (types) =>
        this.reports.countGateDays(types, addDays(now, 1 - GATE_DAYS), now),
      ),
      part('scan.read', (types) => this.presence.count(types)),
    ]);
    return { people, cards, payments, gate, inside };
  }

  private countPeople(types: Types, now: string): Promise<PeopleOfTypeDto[]> {
    return this.prisma.$queryRaw<PeopleOfTypeDto[]>`
      SELECT t.id, t.key, t.plural_name AS "name",
        count(*)::int AS "total",
        (count(*) FILTER (WHERE p.status = 'BLOCKED'))::int AS "blocked",
        -- People whose newest card is in use and past its date
        (count(*) FILTER (
          WHERE p.status = 'ACTIVE' AND (
            SELECT c.status IN ('ASSIGNED', 'DELIVERED') AND c.valid_till < ${now}::date
            FROM cards c
            WHERE c.person_id = p.id AND c.status <> 'CANCELLED'
            ORDER BY c.created_at DESC
            LIMIT 1
          )
        ))::int AS "expired"
      FROM people p
      JOIN person_types t ON t.id = p.type_id
      WHERE TRUE ${onlyTypes(types)}
      GROUP BY t.id
      ORDER BY t.name`;
  }

  private async countCards(
    types: Types,
    now: string,
  ): Promise<DashboardCardsDto> {
    const first = addDays(now, 1 - REQUEST_DAYS);
    const [byStatus, requested] = await Promise.all([
      this.prisma.card.groupBy({
        by: ['status'],
        where: types === 'all' ? {} : { person: { typeId: { in: types } } },
        _count: true,
      }),
      this.prisma.$queryRaw<DayCountDto[]>`
        SELECT
          to_char(c.created_at AT TIME ZONE ${ENV.TIMEZONE}::text, 'YYYY-MM-DD')
            AS "date",
          count(*)::int AS "count"
        FROM cards c
        JOIN people p ON p.id = c.person_id
        WHERE c.created_at >= ${startOfDay(first)} ${onlyTypes(types)}
        GROUP BY 1`,
    ]);
    return {
      byStatus: byStatus.map(({ status, _count }) => ({
        status,
        count: _count,
      })),
      requested: fillDays(first, now, requested, { count: 0 }),
    };
  }

  private async sumPayments(
    types: Types,
    now: string,
  ): Promise<DashboardPaymentsDto> {
    const sum = async (
      status: VoucherStatus,
      paidAt?: { gte: Date },
    ): Promise<MoneyDto[]> => {
      const rows = await this.prisma.voucher.groupBy({
        by: ['currency'],
        where: {
          status,
          paidAt,
          ...(types !== 'all' && {
            card: { person: { typeId: { in: types } } },
          }),
        },
        _count: true,
        _sum: { amount: true },
        orderBy: { currency: 'asc' },
      });
      return rows.map(({ currency, _count, _sum }) => ({
        currency,
        amount: _sum.amount?.toNumber() ?? 0,
        count: _count,
      }));
    };
    const [unpaid, paidThisMonth] = await Promise.all([
      sum('PENDING'),
      sum('PAID', { gte: startOfDay(`${now.slice(0, 7)}-01`) }),
    ]);
    return { unpaid, paidThisMonth };
  }
}
