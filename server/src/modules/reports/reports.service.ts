import { Injectable, StreamableFile } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { assertCan, AuthUser, permittedTypes } from '../../common/auth-user';
import { addDays, startOfDay, today } from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import {
  Column,
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import { ENV } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CardReportQueryDto,
  CardReportRowDto,
  GateDayDto,
  GateReportDto,
  GateReportQueryDto,
  PaymentMonthDto,
  ReportGroup,
  ScanReasonDto,
} from './dto/report.dto';
import { onlyTypes } from './type-filter';

const MAX_GATE_DAYS = 92;
const PAYMENT_MONTHS = 12;

/** Table and column of each way to group people. */
const GROUPS: Record<ReportGroup, { table: Prisma.Sql; column: Prisma.Sql }> = {
  program: {
    table: Prisma.raw('programs'),
    column: Prisma.raw('p.program_id'),
  },
  department: {
    table: Prisma.raw('departments'),
    column: Prisma.raw('p.department_id'),
  },
  session: {
    table: Prisma.raw('academic_sessions'),
    column: Prisma.raw('p.session_id'),
  },
};

const CARD_COLUMNS: Column<CardReportRowDto>[] = [
  { title: 'Group', value: ({ name }) => name ?? 'Not set' },
  { title: 'People', value: ({ people }) => people },
  { title: 'Never requested', value: (row) => row.neverRequested },
  { title: 'To be printed', value: ({ pending }) => pending },
  { title: 'Needs RFID', value: ({ printed }) => printed },
  { title: 'Ready for delivery', value: ({ assigned }) => assigned },
  { title: 'Delivered', value: ({ delivered }) => delivered },
  { title: 'Lost', value: ({ lost }) => lost },
];

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exports: ExportService,
  ) {}

  /** How far each program, department or session is with its cards. */
  cards(
    actor: AuthUser,
    { typeId, groupBy, ...query }: CardReportQueryDto,
  ): Promise<CardReportRowDto[]> {
    assertCan(actor, 'report.read', typeId);
    const { table, column } = GROUPS[groupBy];
    const and = (name: Prisma.Sql, id: string | undefined): Prisma.Sql =>
      id ? Prisma.sql`AND ${name} = ${id}::uuid` : Prisma.empty;
    const having = (status: string): Prisma.Sql =>
      Prisma.sql`(count(DISTINCT p.id) FILTER (WHERE c.status::text = ${status}))::int`;

    return this.prisma.$queryRaw<CardReportRowDto[]>`
      SELECT g.id, g.name,
        count(DISTINCT p.id)::int AS "people",
        (count(DISTINCT p.id) FILTER (WHERE c.id IS NULL))::int
          AS "neverRequested",
        ${having('PENDING')} AS "pending",
        ${having('PRINTED')} AS "printed",
        ${having('ASSIGNED')} AS "assigned",
        ${having('DELIVERED')} AS "delivered",
        ${having('LOST')} AS "lost"
      FROM people p
      LEFT JOIN ${table} g ON g.id = ${column}
      LEFT JOIN cards c
        ON c.person_id = p.id AND c.status <> 'CANCELLED' ${and(Prisma.raw('c.card_type_id'), query.cardTypeId)}
      WHERE p.type_id = ${typeId}::uuid
        ${and(Prisma.raw('p.program_id'), query.programId)}
        ${and(Prisma.raw('p.department_id'), query.departmentId)}
        ${and(Prisma.raw('p.session_id'), query.sessionId)}
      GROUP BY g.id, g.name
      ORDER BY g.name NULLS LAST`;
  }

  async exportCards(
    actor: AuthUser,
    query: CardReportQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    assertCan(actor, 'data.export', query.typeId);
    return this.exports.fromRows({
      name: `cards-by-${query.groupBy}`,
      format,
      columns: CARD_COLUMNS,
      rows: await this.cards(actor, query),
      filters: query,
    });
  }

  /** What was paid in each of the last months, the latest first. */
  payments(actor: AuthUser): Promise<PaymentMonthDto[]> {
    const types = permittedTypes(actor, 'payment.manage');
    const firstMonth = new Date(`${today().slice(0, 7)}-01T00:00:00Z`);
    firstMonth.setUTCMonth(firstMonth.getUTCMonth() - PAYMENT_MONTHS + 1);
    const from = startOfDay(firstMonth.toISOString().slice(0, 10));
    return this.prisma.$queryRaw<PaymentMonthDto[]>`
      SELECT
        to_char(v.paid_at AT TIME ZONE ${ENV.TIMEZONE}::text, 'YYYY-MM') AS "month",
        v.currency,
        count(*)::int AS "count",
        sum(v.amount)::float8 AS "amount"
      FROM vouchers v
      JOIN cards c ON c.id = v.card_id
      JOIN people p ON p.id = c.person_id
      WHERE v.status = 'PAID' AND v.paid_at >= ${from} ${onlyTypes(types)}
      GROUP BY 1, 2
      ORDER BY 1 DESC, 2`;
  }

  async gate(
    actor: AuthUser,
    { from, to }: GateReportQueryDto,
  ): Promise<GateReportDto> {
    assertPeriod(from, to);
    const types = permittedTypes(actor, 'report.read');
    const [days, reasons] = await Promise.all([
      this.countGateDays(types, from, to),
      this.prisma.$queryRaw<ScanReasonDto[]>`
        SELECT s.result::text AS "result", count(*)::int AS "count"
        FROM scans s
        LEFT JOIN people p ON p.id = s.person_id
        WHERE s.created_at >= ${startOfDay(from)}
          AND s.created_at < ${startOfDay(to, 1)}
          AND s.result <> 'VALID' ${onlyTypes(types)}
        GROUP BY 1
        ORDER BY 2 DESC, 1`,
    ]);
    return { days, reasons };
  }

  /** Also used by the dashboard. Unknown cards only count for "all". */
  async countGateDays(
    types: 'all' | string[],
    from: string,
    to: string,
  ): Promise<GateDayDto[]> {
    const rows = await this.prisma.$queryRaw<GateDayDto[]>`
      SELECT
        to_char(s.created_at AT TIME ZONE ${ENV.TIMEZONE}::text, 'YYYY-MM-DD')
          AS "date",
        (count(*) FILTER (WHERE s.result = 'VALID'))::int AS "allowed",
        (count(*) FILTER (WHERE s.result <> 'VALID'))::int AS "refused"
      FROM scans s
      LEFT JOIN people p ON p.id = s.person_id
      WHERE s.created_at >= ${startOfDay(from)}
        AND s.created_at < ${startOfDay(to, 1)} ${onlyTypes(types)}
      GROUP BY 1`;
    return fillDays(from, to, rows, { allowed: 0, refused: 0 });
  }
}

/** Reports on scans read every scan in the period, so it has a limit. */
export function assertPeriod(from: string, to: string): void {
  if (from > to || addDays(from, MAX_GATE_DAYS) < to) {
    throw new AppException(
      'BAD_REQUEST',
      `Choose a period of at most ${MAX_GATE_DAYS} days.`,
    );
  }
}

/** Adds the days on which nothing happened, so a chart shows them as empty. */
export function fillDays<Counts extends object>(
  from: string,
  to: string,
  rows: (Counts & { date: string })[],
  none: Counts,
): (Counts & { date: string })[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const days: (Counts & { date: string })[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.push(byDate.get(date) ?? { ...none, date });
  }
  return days;
}
