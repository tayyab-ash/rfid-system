import { Injectable, StreamableFile } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type {
  Card,
  CardStatus,
  Person,
  Prisma,
} from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { toDbDate, today, toPrintDate } from '../../common/dates';
import {
  assertCan,
  assertCanFor,
  limitedTo,
  permittedTypes,
} from '../../common/auth-user';
import type { AuthUser, Cardholder } from '../../common/auth-user';
import { AppException } from '../../common/errors/app.exception';
import {
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import { matchesText, Page, toSkipTake } from '../../common/pagination';
import type { Permission } from '../../common/permissions';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { Copy, DesignsService } from '../designs/designs.service';
import { photoKey } from '../people/people.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { CardEmailsService } from './card-emails.service';
import { CARD_COLUMNS } from './export-columns';
import { CARD_INCLUDE, toActorName, toCardDto } from './card-mapping';
import {
  columnsToClear,
  IN_PROGRESS,
  PRINTABLE,
  StepName,
  STEPS,
} from './card-state';
import { cardValues, PRINT_INCLUDE, PrintableCard } from './card-values';
import { normalizeRfid } from './rfid-number';
import type {
  AssignRfidDto,
  BulkRequestDto,
  BulkRequestResultDto,
  CardDto,
  CardEventDto,
  CardQueryDto,
  CloseCardDto,
  DeliverCardDto,
  OverrideCardDto,
  QueueCountsDto,
  RequestCardDto,
} from './dto/card.dto';

type Tx = Prisma.TransactionClient;
type CardWithPerson = Card & { person: Person };

/** What to say when a step does not fit the card's status. */
const STATUS_NAMES: Record<CardStatus, string> = {
  PENDING: 'waiting to be printed',
  PRINTED: 'printed and waiting for an RFID number',
  ASSIGNED: 'ready for delivery',
  DELIVERED: 'delivered',
  LOST: 'lost',
  CANCELLED: 'cancelled',
};

@Injectable()
export class CardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly designs: DesignsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly exports: ExportService,
    private readonly emails: CardEmailsService,
  ) {}

  async list(actor: AuthUser, query: CardQueryDto): Promise<Page<CardDto>> {
    const permitted = permittedTypes(actor, 'card.read');
    const where: Prisma.CardWhereInput = {
      status: query.status,
      priority: query.priority,
      cardTypeId: query.cardTypeId,
      personId: query.personId,
      ...(query.kind && {
        reprintCause: query.kind === 'reprint' ? { not: null } : null,
      }),
      AND: [
        permitted === 'all' ? {} : { person: { typeId: { in: permitted } } },
        query.departmentId
          ? { person: { departmentId: query.departmentId } }
          : {},
        query.queue ? PRINTABLE : {},
        ...(query.q ?? '')
          .split(/\s+/)
          .filter(Boolean)
          .map(
            (word): Prisma.CardWhereInput => ({
              OR: [
                matchesText(word, ['cardNumber']),
                // As the reader sends it: "04:A2" finds "04A2"
                ...(normalizeRfid(word)
                  ? [matchesText(normalizeRfid(word), ['rfidNumber'])]
                  : []),
                {
                  person: matchesText(word, [
                    'fullName',
                    'identifier',
                    'nationalId',
                  ]),
                },
              ],
            }),
          ),
      ],
    };
    const orderBy: Prisma.CardOrderByWithRelationInput[] =
      query.sort === 'priority'
        ? [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }]
        : [{ [query.sort]: query.order }, { id: 'asc' }];
    const [rows, total] = await Promise.all([
      this.prisma.card.findMany({
        where,
        include: CARD_INCLUDE,
        orderBy,
        ...toSkipTake(query),
      }),
      this.prisma.card.count({ where }),
    ]);
    return { items: rows.map(toCardDto), total };
  }

  export(
    actor: AuthUser,
    query: CardQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: 'cards',
      format,
      query,
      list: (page) => this.list(limited, page),
      columns: CARD_COLUMNS,
    });
  }

  /** How much work waits in each queue that this user handles. */
  async countQueues(actor: AuthUser): Promise<QueueCountsDto> {
    const count = (
      permission: Permission,
      where: Prisma.CardWhereInput,
    ): Promise<number> => {
      const types = permittedTypes(actor, permission);
      if (types === 'all') return this.prisma.card.count({ where });
      if (types.length === 0) return Promise.resolve(0);
      return this.prisma.card.count({
        where: { ...where, person: { typeId: { in: types } } },
      });
    };
    const [print, assign, deliver, pay] = await Promise.all([
      count('card.print', PRINTABLE),
      count('card.assign', { status: 'PRINTED' }),
      count('card.deliver', { status: 'ASSIGNED' }),
      count('payment.manage', { voucher: { status: 'PENDING' } }),
    ]);
    return { print, assign, deliver, pay };
  }

  async get(actor: AuthUser, id: string): Promise<CardDto> {
    await this.find(this.prisma, actor, id, 'card.read');
    return this.load(this.prisma, id);
  }

  async history(actor: AuthUser, id: string): Promise<CardEventDto[]> {
    await this.find(this.prisma, actor, id, 'card.read');
    const entries = await this.prisma.auditLog.findMany({
      where: { entityType: 'card', entityId: id },
      include: { actor: { select: { firstName: true, lastName: true } } },
      orderBy: { id: 'desc' },
    });
    return entries.map((entry) => ({
      id: String(entry.id),
      action: entry.action,
      actorName: toActorName(entry),
      note: (entry.after as { note?: string } | null)?.note ?? null,
      createdAt: entry.createdAt,
    }));
  }

  /** Asks for a first card or, with a cause, for one that replaces it. */
  async request(
    actor: AuthUser | Cardholder,
    dto: RequestCardDto,
  ): Promise<CardDto> {
    const { currency } = await this.settings.getPayments();
    return this.prisma.$transaction(async (tx) => {
      // Two requests for the same person wait for each other
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM people WHERE id = ${dto.personId}::uuid FOR UPDATE`;
      if (!locked) throw new AppException('NOT_FOUND');
      const person = await tx.person.findUniqueOrThrow({
        where: { id: dto.personId },
        include: { session: { select: { name: true } } },
      });
      assertCanFor(actor, 'card.request', person);
      if (person.status === 'BLOCKED') {
        throw new AppException(
          'CONFLICT',
          'This person is blocked. Unblock them before requesting a card.',
        );
      }
      const cardType = await tx.cardType.findUnique({
        where: { id: dto.cardTypeId },
      });
      if (!cardType?.isActive || cardType.personTypeId !== person.typeId) {
        throw invalid('cardTypeId', 'This person cannot get this card type');
      }
      if (dto.validTill) checkValidity(dto.validTill, person.session?.name);
      // Without a date, a card lasts until the session ends, or for good
      const validTill = dto.validTill ?? sessionEnd(person.session?.name);

      const earlier = await tx.card.findMany({
        where: {
          personId: person.id,
          cardTypeId: cardType.id,
          status: { not: 'CANCELLED' },
        },
      });
      if (earlier.some(({ status }) => IN_PROGRESS.includes(status))) {
        throw new AppException(
          'CONFLICT',
          `A ${cardType.name} for this person is already on its way.`,
        );
      }
      const isReprint = !!dto.reprintCause;
      const current = earlier.filter(({ status }) => status === 'DELIVERED');
      if (!isReprint && earlier.length > 0) {
        throw new AppException(
          'CONFLICT',
          `This person already had a ${cardType.name}. Request a reprint instead.`,
        );
      }
      if (isReprint && earlier.length === 0) {
        throw invalid('reprintCause', 'There is no earlier card to replace');
      }
      for (const card of current) {
        await this.move(tx, card, 'lose', 'Replaced by a reprint');
      }

      const { id } = await tx.card.create({
        data: {
          cardNumber: await freeCardNumber(tx),
          personId: person.id,
          cardTypeId: cardType.id,
          priority: dto.priority,
          validTill: validTill ? toDbDate(validTill) : null,
          reprintCause: dto.reprintCause ?? null,
          notes: dto.notes ?? null,
          requestedById: 'personId' in actor ? null : actor.id,
        },
      });
      const isCharged =
        isReprint &&
        dto.reprintCause !== 'INSTITUTION' &&
        cardType.reprintFee.greaterThan(0);
      if (isCharged) {
        await tx.voucher.create({
          data: { cardId: id, amount: cardType.reprintFee, currency },
        });
      } else if (dto.priority === 'URGENT') {
        await this.notifyUrgent(tx, id, person);
      }
      await this.record(tx, 'card.requested', id, { note: dto.notes });
      await this.emails.queue(tx, [id], 'PENDING');
      return this.load(tx, id);
    });
  }

  /**
   * Each person on their own, so one who cannot get a card does not stop the
   * others. Returns who got none and why.
   */
  async requestMany(
    actor: AuthUser,
    { personIds, ...card }: BulkRequestDto,
  ): Promise<BulkRequestResultDto> {
    const problems: BulkRequestResultDto['problems'] = [];
    for (const personId of personIds) {
      try {
        await this.request(actor, { ...card, personId });
      } catch (error) {
        if (!(error instanceof AppException)) throw error;
        const [field] = Object.values(error.fields ?? {});
        problems.push({
          personId,
          fullName: '',
          identifier: '',
          message: field?.[0] ?? error.message,
        });
      }
    }
    const names = await this.prisma.person.findMany({
      where: { id: { in: problems.map(({ personId }) => personId) } },
      select: { id: true, fullName: true, identifier: true },
    });
    for (const problem of problems) {
      const person = names.find(({ id }) => id === problem.personId);
      problem.fullName = person?.fullName ?? 'Unknown person';
      problem.identifier = person?.identifier ?? '';
    }
    return { requested: personIds.length - problems.length, problems };
  }

  /** One PDF with all chosen cards, in the order they were chosen. */
  async printFile(actor: AuthUser, ids: string[]): Promise<Buffer> {
    const rows = await this.prisma.card.findMany({
      where: { id: { in: ids }, ...PRINTABLE },
      include: PRINT_INCLUDE,
    });
    for (const { person } of rows)
      assertCan(actor, 'card.print', person.typeId);
    if (rows.length !== ids.length) {
      throw new AppException(
        'CONFLICT',
        'Some of these cards can no longer be printed. Reload the list and try again.',
      );
    }
    const [{ design }] = rows.map(({ cardType }) => cardType);
    if (!design) {
      throw new AppException(
        'CONFLICT',
        `"${rows[0].cardType.name}" has no design yet. Choose one under Card types.`,
      );
    }
    if (rows.some(({ cardType }) => cardType.designId !== design.id)) {
      throw new AppException(
        'CONFLICT',
        'These cards have different designs. Choose cards of one type.',
      );
    }

    const byId = new Map(rows.map((row) => [row.id, row]));
    const copies = await Promise.all(
      ids.map((id) => this.toCopy(byId.get(id)!)),
    );
    const pdf = await this.designs.print(design, copies);
    await this.prisma.$transaction(async (tx) => {
      await tx.card.updateMany({
        where: { id: { in: ids } },
        data: { downloadedAt: new Date() },
      });
      await this.recordAll(tx, 'card.downloaded', ids);
    });
    return pdf;
  }

  /** Cards that changed in the meantime are left alone and not counted. */
  markPrinted(actor: AuthUser, ids: string[]): Promise<{ changed: number }> {
    return this.prisma.$transaction(async (tx) => {
      const cards = await tx.card.findMany({
        where: { id: { in: ids } },
        select: { person: { select: { typeId: true } } },
      });
      for (const { person } of cards) {
        assertCan(actor, 'card.print', person.typeId);
      }
      const printed = await tx.card.updateManyAndReturn({
        where: { id: { in: ids }, ...PRINTABLE },
        data: { status: STEPS.print.to, printedAt: new Date() },
        select: { id: true },
      });
      const printedIds = printed.map(({ id }) => id);
      await this.recordAll(tx, 'card.printed', printedIds);
      await this.emails.queue(tx, printedIds, 'PRINTED');
      return { changed: printed.length };
    });
  }

  assign(actor: AuthUser, id: string, dto: AssignRfidDto): Promise<CardDto> {
    const rfidNumber = normalizeRfid(dto.rfidNumber);
    return this.step(actor, id, 'assign', async (tx, card) => {
      const used = await tx.card.findUnique({
        where: { rfidNumber },
        include: { person: true },
      });
      if (used) {
        const { typeId, fullName, identifier } = used.person;
        const types = permittedTypes(actor, 'card.read');
        const maySee = types === 'all' || types.includes(typeId);
        throw invalid(
          'rfidNumber',
          maySee
            ? `Already used for ${fullName} (${identifier})`
            : 'Already used for someone else',
        );
      }
      await this.notifications.notifyUser(tx, card.requestedById, {
        kind: 'CARD_READY',
        subject: card.person.fullName,
        entityId: id,
      });
      return { data: { rfidNumber } };
    });
  }

  /** Only after comparing a number the person shows with their record. */
  deliver(actor: AuthUser, id: string, dto: DeliverCardDto): Promise<CardDto> {
    return this.step(actor, id, 'deliver', (_tx, { person }) => {
      const expected = person[dto.proof];
      if (!expected) {
        throw invalid('value', 'This number is not on record for this person');
      }
      if (simplify(dto.value) !== simplify(expected)) {
        throw invalid('value', 'This does not match the person’s record');
      }
      return { note: dto.notes };
    });
  }

  reportLost(
    actor: AuthUser | Cardholder,
    id: string,
    dto: CloseCardDto,
  ): Promise<CardDto> {
    return this.step(actor, id, 'lose', () => ({ note: dto.reason }));
  }

  cancel(actor: AuthUser, id: string, dto: CloseCardDto): Promise<CardDto> {
    return this.step(actor, id, 'cancel', async (tx, card) => {
      const voucher = await tx.voucher.findUnique({
        where: { cardId: card.id },
      });
      if (voucher?.status === 'PAID') {
        throw new AppException(
          'CONFLICT',
          'The reprint is already paid, so it cannot be cancelled.',
        );
      }
      await tx.voucher.updateMany({
        where: { cardId: card.id, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      return { note: dto.reason };
    });
  }

  /** Sets any status by hand, to correct a mistake. Needs a reason. */
  override(
    actor: AuthUser,
    id: string,
    { status, reason }: OverrideCardDto,
  ): Promise<CardDto> {
    return this.prisma.$transaction(async (tx) => {
      const card = await this.find(tx, actor, id, 'card.override');
      if (card.status === status) {
        throw invalid('status', 'The card already has this status');
      }
      const needsRfid = status === 'ASSIGNED' || status === 'DELIVERED';
      if (needsRfid && !card.rfidNumber) {
        throw invalid('status', 'The card has no RFID number yet');
      }
      const step = Object.values(STEPS).find(({ to }) => to === status);
      await tx.card.update({
        where: { id },
        data: {
          status,
          ...columnsToClear(status),
          ...(step && { [step.timestamp]: new Date() }),
        },
      });
      await this.record(tx, 'card.corrected', id, {
        note: `${STATUS_NAMES[card.status]} → ${STATUS_NAMES[status]}: ${reason}`,
      });
      await this.emails.queue(tx, [id], status);
      return this.load(tx, id);
    });
  }

  /** Tells those who print that a card cannot wait. */
  notifyUrgent(
    tx: Tx,
    cardId: string,
    person: { fullName: string; typeId: string },
  ): Promise<void> {
    return this.notifications.notifyHolders(
      tx,
      { permission: 'card.print', personTypeId: person.typeId },
      { kind: 'URGENT_CARD', subject: person.fullName, entityId: cardId },
    );
  }

  /** The card and photo in the form a design needs. */
  async toCopy(card: PrintableCard): Promise<Copy> {
    const { id, photoVersion } = card.person;
    return {
      values: cardValues(card),
      photo: photoVersion
        ? await this.storage.read(photoKey(id, photoVersion))
        : null,
    };
  }

  /** Checks access and runs one step, with any extra checks and columns. */
  private step(
    actor: AuthUser | Cardholder,
    id: string,
    name: StepName,
    prepare: (
      tx: Tx,
      card: CardWithPerson,
    ) => MaybePromise<{
      data?: Prisma.CardUncheckedUpdateManyInput;
      note?: string | null;
    }>,
  ): Promise<CardDto> {
    return this.prisma.$transaction(async (tx) => {
      const card = await this.find(tx, actor, id, STEPS[name].permission);
      assertStep(card, name);
      const { data, note } = await prepare(tx, card);
      await this.move(tx, card, name, note, data);
      // Other notes are for staff only
      const reason = name === 'cancel' ? note : null;
      await this.emails.queue(tx, [id], STEPS[name].to, reason);
      return this.load(tx, id);
    });
  }

  private async move(
    tx: Tx,
    card: Card,
    name: StepName,
    note?: string | null,
    data: Prisma.CardUncheckedUpdateManyInput = {},
  ): Promise<void> {
    const { from, to, timestamp } = STEPS[name];
    // Matching on the status lets only one of two people take the same step
    const { count } = await tx.card.updateMany({
      where: { id: card.id, status: { in: [...from] } },
      data: { ...data, status: to, [timestamp]: new Date() },
    });
    if (count === 0) {
      throw new AppException(
        'CONFLICT',
        'Someone else has just changed this card. Reload and try again.',
      );
    }
    await this.record(tx, `card.${EVENT_NAMES[name]}`, card.id, { note });
  }

  private async find(
    db: Tx,
    actor: AuthUser | Cardholder,
    id: string,
    permission: Permission,
  ): Promise<CardWithPerson> {
    const card = await db.card.findUnique({
      where: { id },
      include: { person: true },
    });
    if (!card) throw new AppException('NOT_FOUND');
    assertCanFor(actor, permission, card.person);
    return card;
  }

  private async load(db: Tx, id: string): Promise<CardDto> {
    return toCardDto(
      await db.card.findUniqueOrThrow({
        where: { id },
        include: CARD_INCLUDE,
      }),
    );
  }

  private record(
    tx: Tx,
    action: string,
    entityId: string,
    { note }: { note?: string | null } = {},
  ): Promise<void> {
    return this.audit.record(
      {
        action,
        entityType: 'card',
        entityId,
        after: note ? { note } : undefined,
      },
      tx,
    );
  }

  private async recordAll(
    tx: Tx,
    action: string,
    ids: string[],
  ): Promise<void> {
    for (const id of ids) await this.record(tx, action, id);
  }
}

type MaybePromise<T> = T | Promise<T>;

const EVENT_NAMES: Record<StepName, string> = {
  print: 'printed',
  assign: 'rfid_assigned',
  deliver: 'delivered',
  lose: 'lost',
  cancel: 'cancelled',
};

function assertStep(card: Card, name: StepName): void {
  const from: readonly CardStatus[] = STEPS[name].from;
  if (!from.includes(card.status)) {
    throw new AppException(
      'CONFLICT',
      `This is not possible because the card is ${STATUS_NAMES[card.status]}.`,
    );
  }
}

/** The year a session such as "2025-2029" ends: the last year in its name. */
export function sessionEnd(name: string | undefined): string | null {
  const year = name && /(\d{4})\D*$/.exec(name)?.[1];
  return year ? `${year}-12-31` : null;
}

function checkValidity(
  validTill: string,
  sessionName: string | undefined,
): void {
  if (validTill < today()) {
    throw invalid('validTill', 'Choose a day that is not in the past');
  }
  const end = sessionEnd(sessionName);
  if (end && validTill > end) {
    throw invalid(
      'validTill',
      `Choose a day no later than ${toPrintDate(end)}, when session ${sessionName} ends`,
    );
  }
}

const invalid = (field: string, message: string): AppException =>
  new AppException('VALIDATION_FAILED', undefined, { [field]: [message] });

const simplify = (text: string): string =>
  text.replace(/[\s\-/.]/g, '').toUpperCase();

/** Twelve random digits, so numbers cannot be guessed from one another. */
async function freeCardNumber(tx: Tx): Promise<string> {
  for (;;) {
    const cardNumber = `${randomInt(100_000, 1_000_000)}${randomInt(100_000, 1_000_000)}`;
    const used = await tx.card.findUnique({ where: { cardNumber } });
    if (!used) return cardNumber;
  }
}
