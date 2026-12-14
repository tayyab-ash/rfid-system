import { Injectable, StreamableFile } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { limitedTo, permittedTypes } from '../../common/auth-user';
import {
  fromDbDate,
  startOfDay,
  today,
  toLocalDateTime,
} from '../../common/dates';
import {
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import type { Column } from '../../common/export/export.service';
import { matchesText, Page, toSkipTake } from '../../common/pagination';
import { noteChange } from '../../common/request-context';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { PERSON_SELECT, toFullName, toPersonDto } from '../cards/card-mapping';
import { normalizeRfid } from '../cards/rfid-number';
import { NotificationsService } from '../notifications/notifications.service';
import { photoKey } from '../people/people.service';
import { SettingsService } from '../settings/settings.service';
import type {
  GatePersonDto,
  ScanDto,
  ScanQueryDto,
  ScanResultName,
} from './dto/scan.dto';
import { judgeScan, SCAN_LABELS } from './judge-scan';

const CARD_INCLUDE = {
  person: {
    include: {
      type: { select: { name: true } },
      department: { select: { name: true } },
      program: { select: { name: true } },
    },
  },
} satisfies Prisma.CardInclude;

type CheckedCard = Prisma.CardGetPayload<{ include: typeof CARD_INCLUDE }>;

export type Check = {
  result: ScanResultName;
  rfidNumber: string;
  card: CheckedCard | null;
  scannedAt: Date;
};

/** A reader at the gate, or a person using the gate screen. */
type Source = { deviceId: string; place: string } | { userId: string };

const COLUMNS: Column<ScanDto>[] = [
  { title: 'Time', value: ({ createdAt }) => toLocalDateTime(createdAt) },
  { title: 'Result', value: ({ result }) => SCAN_LABELS[result] },
  { title: 'Name', value: ({ person }) => person?.fullName ?? null },
  { title: 'ID', value: ({ person }) => person?.identifier ?? null },
  {
    title: 'Department',
    value: ({ person }) => person?.departmentName ?? null,
  },
  { title: 'RFID number', value: ({ rfidNumber }) => rfidNumber },
  {
    title: 'Checked at',
    value: ({ deviceName }) => deviceName ?? 'Gate screen',
  },
  { title: 'Checked by', value: ({ userName }) => userName },
];

/**
 * Above this, a search word is matched through a join instead. Postgres takes
 * the IDs as one array, so even thousands stay fast.
 */
const MAX_MATCHED_PEOPLE = 10_000;

@Injectable()
export class ScansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly exports: ExportService,
  ) {}

  /** Decides whether a card may pass, and adds it to the log. */
  async check(source: Source, number: string): Promise<Check> {
    const rfidNumber = normalizeRfid(number);
    const [card, rules] = await Promise.all([
      this.prisma.card.findUnique({
        where: { rfidNumber },
        include: CARD_INCLUDE,
      }),
      this.settings.getGate(),
    ]);
    const result = judgeScan(
      card && {
        status: card.status,
        person: {
          status: card.person.status,
          validTill: fromDbDate(card.validTill),
        },
      },
      rules,
      today(),
    );
    const isDevice = 'deviceId' in source;
    const scan = await this.prisma.$transaction(async (tx) => {
      const scan = await tx.scan.create({
        data: {
          rfidNumber,
          result,
          cardId: card?.id,
          personId: card?.personId,
          deviceId: isDevice ? source.deviceId : null,
          userId: isDevice ? null : source.userId,
        },
      });
      if (card && (result === 'LOST' || result === 'BLOCKED')) {
        const what =
          result === 'LOST' ? 'Card reported lost' : 'Person is blocked';
        await this.notifications.notifyHolders(
          tx,
          { permission: 'person.block', personTypeId: card.person.typeId },
          {
            kind: 'CARD_REFUSED',
            subject: card.person.fullName,
            detail: isDevice ? `${what}. ${source.place}` : what,
            entityId: card.personId,
            // Repeated tries with one card count up in one notification
            groupKey: `CARD_REFUSED:${card.id}`,
          },
        );
      }
      return scan;
    });
    noteChange('scan');
    return { result, rfidNumber, card, scannedAt: scan.createdAt };
  }

  /** What the gate screen shows, with the photo. */
  async describe({ person, validTill }: CheckedCard): Promise<GatePersonDto> {
    const photo =
      person.photoVersion &&
      (await this.storage.read(photoKey(person.id, person.photoVersion)));
    return {
      fullName: person.fullName,
      identifier: person.identifier,
      typeName: person.type.name,
      departmentName: person.department?.name ?? null,
      programName: person.program?.name ?? null,
      designation: person.designation,
      // The card's: people have no date of their own
      validTill: fromDbDate(validTill),
      photo: photo
        ? `data:image/webp;base64,${photo.toString('base64')}`
        : null,
    };
  }

  /**
   * Unknown cards belong to no person type, so only those who may see every
   * type see them.
   */
  async list(actor: AuthUser, query: ScanQueryDto): Promise<Page<ScanDto>> {
    const permitted = permittedTypes(actor, 'scan.read');
    const words = (query.q ?? '').split(/\s+/).filter(Boolean);
    const matches = await Promise.all(
      words.map((word) => this.matchWord(word, permitted)),
    );
    const where: Prisma.ScanWhereInput = {
      result: query.result === 'REFUSED' ? { not: 'VALID' } : query.result,
      deviceId: query.deviceId,
      personId: query.personId,
      createdAt: {
        gte: query.from && startOfDay(query.from),
        lt: query.to && startOfDay(query.to, 1),
      },
      ...(permitted !== 'all' && { person: { typeId: { in: permitted } } }),
      AND: matches,
    };
    const [rows, total] = await Promise.all([
      this.prisma.scan.findMany({
        where,
        include: {
          person: { select: PERSON_SELECT },
          device: { select: { name: true } },
          user: { select: { firstName: true, lastName: true } },
        },
        orderBy: [{ createdAt: query.order }, { id: query.order }],
        ...toSkipTake(query),
      }),
      this.prisma.scan.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: String(row.id),
        result: row.result,
        rfidNumber: row.rfidNumber,
        cardId: row.cardId,
        person: row.person && toPersonDto(row.person),
        deviceName: row.device?.name ?? null,
        userName: toFullName(row.user),
        createdAt: row.createdAt,
      })),
      total,
    };
  }

  /**
   * Scans with this RFID number, or of people with this name or ID number.
   * The people are looked up first: matching them through a join would read
   * every scan there is. Only a word that fits very many people, such as a
   * single letter, still does that.
   */
  private async matchWord(
    word: string,
    permitted: 'all' | string[],
  ): Promise<Prisma.ScanWhereInput> {
    const rfidNumber = normalizeRfid(word);
    const byPerson = matchesText(word, ['fullName', 'identifier']);
    const people = await this.prisma.person.findMany({
      where: {
        ...byPerson,
        ...(permitted !== 'all' && { typeId: { in: permitted } }),
      },
      select: { id: true },
      take: MAX_MATCHED_PEOPLE + 1,
    });
    return {
      OR: [
        ...(rfidNumber ? [matchesText(rfidNumber, ['rfidNumber'])] : []),
        people.length > MAX_MATCHED_PEOPLE
          ? { person: byPerson }
          : { personId: { in: people.map(({ id }) => id) } },
      ],
    };
  }

  export(
    actor: AuthUser,
    query: ScanQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: 'scans',
      format,
      query,
      list: (page) => this.list(limited, page),
      columns: COLUMNS,
    });
  }
}
