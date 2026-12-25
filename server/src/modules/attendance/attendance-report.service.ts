import { Injectable, StreamableFile } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import {
  assertCan,
  AuthUser,
  limitedTo,
  permittedTypes,
} from '../../common/auth-user';
import { toLocalDateTime } from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import {
  Column,
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import { Page, toSkipTake } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { assertPeriod } from '../reports/reports.service';
import { onlyTypes, personSearch } from '../reports/type-filter';
import { SettingsService } from '../settings/settings.service';
import { attendanceTable } from './attendance-sql';
import type {
  AttendanceCountDto,
  AttendanceDayDto,
  AttendanceDayQueryDto,
  AttendanceDayRowDto,
  AttendancePeriodQueryDto,
  AttendancePeriodRowDto,
  AttendancePersonDayDto,
  AttendancePersonQueryDto,
  AttendanceStatus,
} from './dto/attendance-report.dto';

const DAY_SORTS: Record<AttendanceDayQueryDto['sort'], Prisma.Sql> = {
  fullName: Prisma.raw('p.full_name'),
  firstAt: Prisma.raw('a.first_at'),
};
const PERIOD_SORTS: Record<AttendancePeriodQueryDto['sort'], Prisma.Sql> = {
  fullName: Prisma.raw('p.full_name'),
  present: Prisma.raw('"present"'),
  late: Prisma.raw('"late"'),
  absent: Prisma.raw('"absent"'),
};

/** For exported files. The same words as on the screen. */
const STATUS_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'Present',
  LATE: 'Late',
  UNCLEAR: 'Present, arrival not recorded',
  ABSENT: 'Absent',
  NOT_IN: 'Not in yet',
  NO_CARD: 'No usable card',
  BLOCKED: 'Blocked',
  DAY_OFF: 'Day off',
  NO_DATA: 'No data',
};

type PersonColumns = {
  fullName: string;
  identifier: string;
  departmentName: string | null;
};
const PERSON_COLUMNS: Column<PersonColumns>[] = [
  { title: 'Name', value: ({ fullName }) => fullName },
  { title: 'ID', value: ({ identifier }) => identifier },
  { title: 'Department', value: ({ departmentName }) => departmentName },
];
const DAY_COLUMNS: Column<AttendanceDayRowDto>[] = [
  ...PERSON_COLUMNS,
  { title: 'Status', value: ({ status }) => STATUS_LABELS[status] },
  { title: 'First scan', value: ({ firstAt }) => toLocalDateTime(firstAt) },
];
const PERIOD_COLUMNS: Column<AttendancePeriodRowDto>[] = [
  ...PERSON_COLUMNS,
  { title: 'Days present', value: ({ present }) => present },
  { title: 'Days late', value: ({ late }) => late },
  { title: 'Days absent', value: ({ absent }) => absent },
  { title: 'Days not counted', value: ({ notCounted }) => notCounted },
];

const PERSON = Prisma.sql`
  p.id, p.type_id AS "typeId", p.full_name AS "fullName", p.identifier,
  d.name AS "departmentName"`;

type WithTotal<Row> = Row & { total: number };

const toPage = <Row extends object>(rows: WithTotal<Row>[]): Page<Row> => ({
  items: rows.map(({ total: _total, ...row }) => row as unknown as Row),
  total: rows[0]?.total ?? 0,
});

/** Who was present, late or absent, worked out from the scans each time. */
@Injectable()
export class AttendanceReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly exports: ExportService,
  ) {}

  async day(
    actor: AuthUser,
    query: AttendanceDayQueryDto,
  ): Promise<AttendanceDayDto> {
    const [page, counts] = await Promise.all([
      this.listDay(actor, query),
      this.countDay(actor, query),
    ]);
    return { ...page, counts };
  }

  private async listDay(
    actor: AuthUser,
    query: AttendanceDayQueryDto,
  ): Promise<Page<AttendanceDayRowDto>> {
    const { skip, take } = toSkipTake(query);
    const rows = await this.prisma.$queryRaw<WithTotal<AttendanceDayRowDto>[]>`
      WITH ${await this.table(actor, query, query.date, query.date)}
      SELECT ${PERSON}, a.status, a.first_at AS "firstAt",
        (count(*) OVER ())::int AS "total"
      FROM attendance a
      JOIN people p ON p.id = a.person_id
      LEFT JOIN departments d ON d.id = p.department_id
      ${query.status ? Prisma.sql`WHERE a.status = ${query.status}` : Prisma.empty}
      ORDER BY ${DAY_SORTS[query.sort]} ${direction(query)} NULLS LAST, p.id
      LIMIT ${take} OFFSET ${skip}`;
    return toPage(rows);
  }

  private async countDay(
    actor: AuthUser,
    query: AttendanceDayQueryDto,
  ): Promise<AttendanceCountDto[]> {
    return this.prisma.$queryRaw<AttendanceCountDto[]>`
      WITH ${await this.table(actor, query, query.date, query.date)}
      SELECT status, count(*)::int AS "count"
      FROM attendance
      GROUP BY status`;
  }

  async period(
    actor: AuthUser,
    query: AttendancePeriodQueryDto,
  ): Promise<Page<AttendancePeriodRowDto>> {
    const { from, to } = query;
    assertPeriod(from, to);
    const { skip, take } = toSkipTake(query);
    const rows = await this.prisma.$queryRaw<
      WithTotal<AttendancePeriodRowDto>[]
    >`
      WITH ${await this.table(actor, query, from, to)},
      totals AS (
        SELECT person_id,
          (count(*) FILTER (WHERE status IN ('PRESENT', 'UNCLEAR')))::int
            AS "present",
          (count(*) FILTER (WHERE status = 'LATE'))::int AS "late",
          (count(*) FILTER (WHERE status = 'ABSENT'))::int AS "absent",
          (count(*) FILTER (
            WHERE status IN ('NO_CARD', 'BLOCKED', 'NO_DATA')
          ))::int AS "notCounted"
        FROM attendance
        WHERE is_working
        GROUP BY person_id
      )
      SELECT ${PERSON}, v."present", v."late", v."absent", v."notCounted",
        (count(*) OVER ())::int AS "total"
      FROM totals v
      JOIN people p ON p.id = v.person_id
      LEFT JOIN departments d ON d.id = p.department_id
      ORDER BY ${PERIOD_SORTS[query.sort]} ${direction(query)}, p.id
      LIMIT ${take} OFFSET ${skip}`;
    return toPage(rows);
  }

  /** The newest day first. Empty when attendance is not kept for them. */
  async ofPerson(
    actor: AuthUser,
    id: string,
    { from, to }: AttendancePersonQueryDto,
  ): Promise<AttendancePersonDayDto[]> {
    assertPeriod(from, to);
    const person = await this.prisma.person.findUnique({
      where: { id },
      select: { typeId: true },
    });
    if (!person) throw new AppException('NOT_FOUND');
    assertCan(actor, 'report.read', person.typeId);
    const table = attendanceTable({
      from,
      to,
      rules: await this.settings.getGate(),
      people: Prisma.sql`AND p.id = ${id}::uuid`,
    });
    return this.prisma.$queryRaw<AttendancePersonDayDto[]>`
      WITH ${table}
      SELECT to_char(day, 'YYYY-MM-DD') AS "date", status,
        first_at AS "firstAt"
      FROM attendance
      ORDER BY day DESC`;
  }

  exportDay(
    actor: AuthUser,
    query: AttendanceDayQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: `attendance-of-${query.date}`,
      format,
      query,
      list: (page) => this.listDay(limited, page),
      columns: DAY_COLUMNS,
    });
  }

  exportPeriod(
    actor: AuthUser,
    query: AttendancePeriodQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: 'attendance',
      format,
      query,
      list: (page) => this.period(limited, page),
      columns: PERIOD_COLUMNS,
    });
  }

  private async table(
    actor: AuthUser,
    query: { q?: string; typeId?: string; departmentId?: string },
    from: string,
    to: string,
  ): Promise<Prisma.Sql> {
    const { typeId, departmentId } = query;
    return attendanceTable({
      from,
      to,
      rules: await this.settings.getGate(),
      people: Prisma.sql`${onlyTypes(permittedTypes(actor, 'report.read'))}
        ${typeId ? Prisma.sql`AND p.type_id = ${typeId}::uuid` : Prisma.empty}
        ${departmentId ? Prisma.sql`AND p.department_id = ${departmentId}::uuid` : Prisma.empty}
        ${personSearch(query.q)}`,
    });
  }
}

const direction = ({ order }: { order: 'asc' | 'desc' }): Prisma.Sql =>
  Prisma.raw(order === 'asc' ? 'ASC' : 'DESC');
