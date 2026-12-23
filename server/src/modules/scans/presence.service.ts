import { Injectable, StreamableFile } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { assertCan, limitedTo, permittedTypes } from '../../common/auth-user';
import {
  addDays,
  startOfDay,
  today,
  toLocalDateTime,
} from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import {
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import type { Column } from '../../common/export/export.service';
import { matchesText, Page, toSkipTake } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { PERSON_SELECT, toPersonDto } from '../cards/card-mapping';
import { SettingsService } from '../settings/settings.service';
import type {
  PersonPresenceDto,
  PresenceDto,
  PresenceQueryDto,
  RollCallDto,
} from './dto/presence.dto';
import { countsAsInsideFrom } from './movement';

type Types = 'all' | string[];

const INCLUDE = {
  person: {
    select: {
      ...PERSON_SELECT,
      phone: true,
      type: { select: { name: true } },
    },
  },
  device: { select: { name: true } },
} satisfies Prisma.PresenceInclude;

const toDto = ({
  personId,
  person: { phone, type, ...person },
  device,
  enteredAt,
}: Prisma.PresenceGetPayload<{ include: typeof INCLUDE }>): PresenceDto => ({
  id: personId,
  person: toPersonDto(person),
  typeName: type.name,
  phone,
  enteredAt,
  deviceName: device?.name ?? null,
});

const COLUMNS: Column<PresenceDto>[] = [
  { title: 'Name', value: ({ person }) => person.fullName },
  { title: 'ID', value: ({ person }) => person.identifier },
  { title: 'Type', value: ({ typeName }) => typeName },
  { title: 'Department', value: ({ person }) => person.departmentName },
  { title: 'Phone', value: ({ phone }) => phone },
  {
    title: 'Inside since',
    value: ({ enteredAt }) => toLocalDateTime(enteredAt),
  },
  {
    title: 'Came in at',
    value: ({ deviceName }) => deviceName ?? 'Gate screen',
  },
];

/** The dashboard counts who is inside when gates were used for it lately. */
const RECENT_DAYS = 7;

/** Who is inside now. ScansService keeps the list up to date. */
@Injectable()
export class PresenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly exports: ExportService,
  ) {}

  async list(
    actor: AuthUser,
    query: PresenceQueryDto,
  ): Promise<Page<PresenceDto>> {
    const words = (query.q ?? '').split(/\s+/).filter(Boolean);
    const where: Prisma.PresenceWhereInput = {
      AND: [
        await this.inside(permittedTypes(actor, 'scan.read')),
        {
          person: {
            typeId: query.typeId,
            departmentId: query.departmentId,
            AND: words.map((word) =>
              matchesText(word, ['fullName', 'identifier']),
            ),
          },
        },
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.presence.findMany({
        where,
        include: INCLUDE,
        orderBy: [
          query.sort === 'fullName'
            ? { person: { fullName: query.order } }
            : { enteredAt: query.order },
          { personId: 'asc' },
        ],
        ...toSkipTake(query),
      }),
      this.prisma.presence.count({ where }),
    ]);
    return { items: rows.map(toDto), total };
  }

  export(
    actor: AuthUser,
    query: PresenceQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: 'inside',
      format,
      query,
      list: (page) => this.list(limited, page),
      columns: COLUMNS,
    });
  }

  /** Everyone on one list, for an evacuation. */
  async rollCall(actor: AuthUser): Promise<RollCallDto> {
    const types = permittedTypes(actor, 'scan.read');
    const rows = await this.prisma.presence.findMany({
      where: await this.inside(types),
      include: INCLUDE,
      orderBy: [
        { person: { department: { name: 'asc' } } },
        { person: { fullName: 'asc' } },
        { personId: 'asc' },
      ],
    });
    return {
      people: rows.map(toDto),
      isComplete: types === 'all',
      createdAt: new Date(),
    };
  }

  async ofPerson(actor: AuthUser, id: string): Promise<PersonPresenceDto> {
    const person = await this.prisma.person.findUnique({
      where: { id },
      select: { typeId: true },
    });
    if (!person) throw new AppException('NOT_FOUND');
    assertCan(actor, 'scan.read', person.typeId);
    const [presence, exit] = await Promise.all([
      this.prisma.presence.findFirst({
        where: { AND: [await this.inside('all'), { personId: id }] },
      }),
      this.prisma.scan.findFirst({
        where: { personId: id, result: 'VALID', direction: 'EXIT' },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);
    return {
      enteredAt: presence?.enteredAt ?? null,
      lastLeftAt: exit?.createdAt ?? null,
    };
  }

  /** For the dashboard. Null when no gate records who goes in and out. */
  async count(types: Types): Promise<number | null> {
    const total = await this.prisma.presence.count({
      where: await this.inside(types),
    });
    return total > 0 || (await this.isUsed()) ? total : null;
  }

  private async isUsed(): Promise<boolean> {
    const device = await this.prisma.device.findFirst({
      where: { isActive: true, mode: { not: 'CHECK' } },
      select: { id: true },
    });
    if (device) return true;
    // Gate screens choose for themselves, so only their scans show it
    const scan = await this.prisma.scan.findFirst({
      where: {
        direction: { not: null },
        createdAt: { gte: startOfDay(addDays(today(), -RECENT_DAYS)) },
      },
      select: { id: true },
    });
    return scan !== null;
  }

  private async inside(types: Types): Promise<Prisma.PresenceWhereInput> {
    const rules = await this.settings.getGate();
    return {
      enteredAt: { gt: countsAsInsideFrom(rules) },
      ...(types !== 'all' && { person: { typeId: { in: types } } }),
    };
  }
}
