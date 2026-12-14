import { Injectable, StreamableFile } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { AuthUser, permittedTypes } from '../../common/auth-user';
import { startOfDay, toLocalDateTime } from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import {
  Column,
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import { matchesText, Page, toSkipTake } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { toFullName } from '../cards/card-mapping';
import type { AuditEntryDto, AuditLogQueryDto } from './dto/audit-log.dto';

const toText = (value: object | null): string | null =>
  value && JSON.stringify(value);

const COLUMNS: Column<AuditEntryDto>[] = [
  { title: 'Time', value: ({ createdAt }) => toLocalDateTime(createdAt) },
  { title: 'User', value: ({ actorName }) => actorName },
  { title: 'Action', value: ({ action }) => action },
  { title: 'Record', value: ({ entityId }) => entityId },
  { title: 'Before', value: ({ before }) => toText(before) },
  { title: 'After', value: ({ after }) => toText(after) },
  { title: 'IP address', value: ({ ipAddress }) => ipAddress },
];

@Injectable()
export class AuditLogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exports: ExportService,
  ) {}

  async list(query: AuditLogQueryDto): Promise<Page<AuditEntryDto>> {
    const words = (query.q ?? '').split(/\s+/).filter(Boolean);
    // Users are few, so they are looked up first: matching them through a
    // join would read every entry there is
    const actors = await Promise.all(
      words.map((word) =>
        this.prisma.user.findMany({
          where: matchesText(word, ['firstName', 'lastName', 'email']),
          select: { id: true },
        }),
      ),
    );
    const where: Prisma.AuditLogWhereInput = {
      entityType: query.entityType,
      actorId: query.actorId,
      createdAt: {
        gte: query.from && startOfDay(query.from),
        lt: query.to && startOfDay(query.to, 1),
      },
      AND: words.map((word, index) => ({
        OR: [
          matchesText(word, ['action', 'entityId']),
          { actorId: { in: actors[index].map(({ id }) => id) } },
        ],
      })),
    };
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { firstName: true, lastName: true } } },
        orderBy: [{ createdAt: query.order }, { id: query.order }],
        ...toSkipTake(query),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: String(row.id),
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        actorId: row.actorId,
        actorName: toFullName(row.actor),
        before: row.before as object | null,
        after: row.after as object | null,
        ipAddress: row.ipAddress,
        createdAt: row.createdAt,
      })),
      total,
    };
  }

  /** The log covers every person type, so a limited permission is not enough. */
  async export(
    actor: AuthUser,
    query: AuditLogQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    if (permittedTypes(actor, 'data.export') !== 'all') {
      throw new AppException('FORBIDDEN');
    }
    return this.exports.fromList({
      name: 'audit-log',
      format,
      query,
      list: (page) => this.list(page),
      columns: COLUMNS,
    });
  }
}
