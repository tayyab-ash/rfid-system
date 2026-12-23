import { Injectable, StreamableFile } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { AuthUser, limitedTo, permittedTypes } from '../../common/auth-user';
import { startOfDay } from '../../common/dates';
import {
  Column,
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import { Page, toSkipTake } from '../../common/pagination';
import { ENV } from '../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import { countsAsInsideFrom } from '../scans/movement';
import { SettingsService } from '../settings/settings.service';
import type {
  MovementDayDto,
  MovementHourDto,
  MovementReportDto,
  TimeInsideDto,
  TimeInsideQueryDto,
} from './dto/movement.dto';
import type { GateReportQueryDto } from './dto/report.dto';
import { assertPeriod, fillDays } from './reports.service';
import { onlyTypes } from './type-filter';

/** How long a stay can be when no rule says so. */
const MAX_STAY_HOURS = 31 * 24;
const HOUR_MS = 3_600_000;

const COUNTS = Prisma.sql`
  (count(*) FILTER (WHERE s.direction = 'ENTRY'))::int AS "entries",
  (count(*) FILTER (WHERE s.direction = 'EXIT'))::int AS "exits"`;

const SORTS: Record<TimeInsideQueryDto['sort'], Prisma.Sql> = {
  minutes: Prisma.raw('"minutes"'),
  visits: Prisma.raw('"visits"'),
  missedExits: Prisma.raw('"missedExits"'),
  fullName: Prisma.raw('p.full_name'),
};

const COLUMNS: Column<TimeInsideDto>[] = [
  { title: 'Name', value: ({ fullName }) => fullName },
  { title: 'ID', value: ({ identifier }) => identifier },
  { title: 'Department', value: ({ departmentName }) => departmentName },
  { title: 'Visits', value: ({ visits }) => visits },
  {
    title: 'Hours inside',
    value: ({ minutes }) => Math.round((minutes / 60) * 100) / 100,
  },
  { title: 'Visits without an exit scan', value: (row) => row.missedExits },
  {
    title: 'Inside at the moment',
    value: ({ isInside }) => (isInside ? 'Yes' : 'No'),
  },
];

/** Who went in and out, from the scans that have a direction. */
@Injectable()
export class MovementReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly exports: ExportService,
  ) {}

  async movement(
    actor: AuthUser,
    { from, to }: GateReportQueryDto,
  ): Promise<MovementReportDto> {
    assertPeriod(from, to);
    const scans = Prisma.sql`
      FROM scans s
      JOIN people p ON p.id = s.person_id
      WHERE s.created_at >= ${startOfDay(from)}
        AND s.created_at < ${startOfDay(to, 1)}
        AND s.result = 'VALID' AND s.direction IS NOT NULL
        ${onlyTypes(permittedTypes(actor, 'report.read'))}
      GROUP BY 1`;
    const [days, hours] = await Promise.all([
      this.prisma.$queryRaw<MovementDayDto[]>`
        SELECT
          to_char(s.created_at AT TIME ZONE ${ENV.TIMEZONE}::text, 'YYYY-MM-DD')
            AS "date",
          ${COUNTS} ${scans}`,
      this.prisma.$queryRaw<MovementHourDto[]>`
        SELECT
          extract(hour FROM s.created_at AT TIME ZONE ${ENV.TIMEZONE}::text)::int
            AS "hour",
          ${COUNTS} ${scans}`,
    ]);
    const byHour = new Map(hours.map((row) => [row.hour, row]));
    return {
      days: fillDays(from, to, days, { entries: 0, exits: 0 }),
      hours: Array.from(
        { length: 24 },
        (_, hour) => byHour.get(hour) ?? { hour, entries: 0, exits: 0 },
      ),
    };
  }

  /**
   * How long each person was inside. A stay runs from an entry to the exit
   * that follows it, and counts on the day it began. Without such an exit its
   * length is unknown, so it is counted but adds no time.
   */
  async timeInside(
    actor: AuthUser,
    query: TimeInsideQueryDto,
  ): Promise<Page<TimeInsideDto>> {
    const { from, to } = query;
    assertPeriod(from, to);
    const rules = await this.settings.getGate();
    const stayHours = rules.leaveAfterHours ?? MAX_STAY_HOURS;
    const end = startOfDay(to, 1);
    const until = new Date(end.getTime() + stayHours * HOUR_MS);
    const types = onlyTypes(permittedTypes(actor, 'report.read'));
    const words = (query.q ?? '').split(/\s+/).filter(Boolean);
    const search = words.map((word) => {
      const pattern = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
      return Prisma.sql`AND (p.full_name ILIKE ${pattern} OR p.identifier ILIKE ${pattern})`;
    });
    const people = Prisma.sql`${types}
      ${query.typeId ? Prisma.sql`AND p.type_id = ${query.typeId}::uuid` : Prisma.empty}
      ${search.length > 0 ? Prisma.join(search, ' ') : Prisma.empty}`;
    const direction = Prisma.raw(query.order === 'asc' ? 'ASC' : 'DESC');
    const { skip, take } = toSkipTake(query);

    const rows = await this.prisma.$queryRaw<
      (TimeInsideDto & { total: number })[]
    >`
      WITH moves AS (
        SELECT s.person_id, s.direction, s.created_at,
          lead(s.direction) OVER later AS next_direction,
          lead(s.created_at) OVER later AS next_at
        FROM scans s
        JOIN people p ON p.id = s.person_id
        WHERE s.created_at >= ${startOfDay(from)} AND s.created_at < ${until}
          AND s.result = 'VALID' AND s.direction IS NOT NULL ${people}
        WINDOW later AS (PARTITION BY s.person_id ORDER BY s.created_at, s.id)
      ),
      stays AS (
        SELECT person_id,
          CASE WHEN next_direction = 'EXIT'
            AND next_at <= created_at + make_interval(hours => ${stayHours}::int)
            THEN extract(epoch FROM next_at - created_at) / 60
          END AS minutes,
          next_at IS NULL AND created_at > ${countsAsInsideFrom(rules)}
            AS is_inside
        FROM moves
        WHERE direction = 'ENTRY' AND created_at < ${end}
      )
      SELECT p.id, p.type_id AS "typeId", p.full_name AS "fullName",
        p.identifier, d.name AS "departmentName",
        count(*)::int AS "visits",
        coalesce(round(sum(v.minutes)), 0)::int AS "minutes",
        (count(*) FILTER (WHERE v.minutes IS NULL AND NOT v.is_inside))::int
          AS "missedExits",
        bool_or(v.is_inside) AS "isInside",
        (count(*) OVER ())::int AS "total"
      FROM stays v
      JOIN people p ON p.id = v.person_id
      LEFT JOIN departments d ON d.id = p.department_id
      GROUP BY p.id, d.name
      ORDER BY ${SORTS[query.sort]} ${direction}, p.id
      LIMIT ${take} OFFSET ${skip}`;
    return {
      items: rows.map(({ total: _total, ...row }) => row),
      total: rows[0]?.total ?? 0,
    };
  }

  exportTimeInside(
    actor: AuthUser,
    query: TimeInsideQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: 'time-inside',
      format,
      query,
      list: (page) => this.timeInside(limited, page),
      columns: COLUMNS,
    });
  }
}
