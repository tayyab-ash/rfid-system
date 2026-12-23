import { Injectable, StreamableFile } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { assertCan, limitedTo, permittedTypes } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import {
  fromDbDate,
  toDbDate,
  today,
  toLocalDateTime,
} from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import {
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import type { Column } from '../../common/export/export.service';
import { matchesText, toSkipTake } from '../../common/pagination';
import type { Permission } from '../../common/permissions';
import { toSafeWebp } from '../../common/storage/images';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { toActorName } from '../cards/card-mapping';
import type {
  BlockedCountDto,
  CardSummary,
  CreatePersonDto,
  PersonDto,
  PersonEventDto,
  PersonPageDto,
  PersonQueryDto,
  PersonState,
  SetBlockedDto,
  UpdatePersonDto,
} from './dto/person.dto';
import type { PersonField, PersonTypeSettings } from './person-fields';
import { PersonTypesService } from './person-types.service';
import { checkPerson, fitProgram, PersonValues } from './person-rules';

export const PHOTO_MAX_SIZE = 800;
const HISTORY_LENGTH = 50;

const INCLUDE = {
  department: { select: { name: true } },
  program: { select: { name: true } },
  session: { select: { name: true } },
  // The newest card that counts
  cards: {
    where: { status: { not: 'CANCELLED' } },
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { status: true, validTill: true },
  },
} satisfies Prisma.PersonInclude;

type PersonRow = Prisma.PersonGetPayload<{ include: typeof INCLUDE }>;

/** A delivered card whose last day has passed is expired. */
function summarizeCard(
  card: PersonRow['cards'][number] | undefined,
): CardSummary {
  if (!card) return 'NONE';
  const validTill = fromDbDate(card.validTill);
  const isUsable = card.status === 'DELIVERED' || card.status === 'ASSIGNED';
  if (isUsable && validTill && validTill < today()) return 'EXPIRED';
  // Cancelled cards were left out by the query
  return card.status === 'CANCELLED' ? 'NONE' : card.status;
}

/** Hides the card status from those who may not see cards of the type. */
const forReader =
  (actor: AuthUser) =>
  (person: PersonDto): PersonDto =>
    hasCardAccess(actor, person.typeId)
      ? person
      : { ...person, cardStatus: null };

function hasCardAccess(actor: AuthUser, typeId: string): boolean {
  const types = permittedTypes(actor, 'card.read');
  return types === 'all' || types.includes(typeId);
}

/** Whether a card has expired is told by the card status. */
const stateOf = (row: PersonRow): PersonState =>
  row.status === 'BLOCKED' ? 'blocked' : 'active';

const toDto = (row: PersonRow): PersonDto => ({
  id: row.id,
  typeId: row.typeId,
  identifier: row.identifier,
  fullName: row.fullName,
  nationalId: row.nationalId,
  guardianName: row.guardianName,
  designation: row.designation,
  departmentId: row.departmentId,
  departmentName: row.department?.name ?? null,
  programId: row.programId,
  programName: row.program?.name ?? null,
  sessionId: row.sessionId,
  sessionName: row.session?.name ?? null,
  dateOfBirth: fromDbDate(row.dateOfBirth),
  email: row.email,
  phone: row.phone,
  address: row.address,
  issueDate: fromDbDate(row.issueDate),
  notes: row.notes,
  photoVersion: row.photoVersion,
  state: stateOf(row),
  cardStatus: summarizeCard(row.cards[0]),
  blockReason: row.blockReason,
  customFields: row.customFields as PersonDto['customFields'],
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

/** Turns checked values into columns. Fields that are left out stay as is. */
export function toColumns(
  values: PersonValues,
): Omit<Prisma.PersonUncheckedCreateInput, 'typeId'> {
  const { dateOfBirth, issueDate, ...rest } = values;
  const toDate = (iso: string | null | undefined): Date | null | undefined =>
    iso ? toDbDate(iso) : (iso as null | undefined);
  return {
    ...rest,
    dateOfBirth: toDate(dateOfBirth),
    issueDate: toDate(issueDate),
  };
}

export const photoKey = (personId: string, version: string): string =>
  `people/${personId}/${version}.webp`;

/** Only what an edit changed, for a readable audit trail. */
function diff(
  before: PersonDto,
  after: PersonDto,
): { before: object; after: object } {
  const ignored = new Set(['updatedAt', 'state', 'cardStatus']);
  const changed = (Object.keys(after) as (keyof PersonDto)[]).filter(
    (key) =>
      !ignored.has(key) &&
      JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
  const pick = (person: PersonDto): object =>
    Object.fromEntries(changed.map((key) => [key, person[key]]));
  return { before: pick(before), after: pick(after) };
}

@Injectable()
export class PeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly types: PersonTypesService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly exports: ExportService,
  ) {}

  async list(actor: AuthUser, query: PersonQueryDto): Promise<PersonPageDto> {
    const permitted = permittedTypes(actor, 'person.read');
    const where: Prisma.PersonWhereInput = {
      typeId: query.typeId,
      departmentId: query.departmentId,
      programId: query.programId,
      sessionId: query.sessionId,
      AND: [
        permitted === 'all' ? {} : { typeId: { in: permitted } },
        stateFilter(query.state),
        cardFilter(actor, query),
        // Each word must match somewhere, so "khan cs-01" narrows down
        ...(query.q ?? '')
          .split(/\s+/)
          .map((word) =>
            matchesText(word, [
              'fullName',
              'identifier',
              'nationalId',
              'phone',
              'email',
            ]),
          ),
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.person.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ [query.sort]: query.order }, { id: 'asc' }],
        ...toSkipTake(query),
      }),
      this.prisma.person.count({ where }),
    ]);
    return { items: rows.map(toDto).map(forReader(actor)), total };
  }

  /** The columns follow the person type, like the table on screen. */
  async export(
    actor: AuthUser,
    query: PersonQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    if (!query.typeId) {
      throw new AppException('BAD_REQUEST', 'Choose a person type first.');
    }
    const type = await this.types.get(query.typeId);
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: type.key,
      format,
      query,
      list: (page) => this.list(limited, page),
      columns: exportColumns(type),
    });
  }

  async get(actor: AuthUser, id: string): Promise<PersonDto> {
    return forReader(actor)(
      toDto(await this.find(this.prisma, actor, id, 'person.read')),
    );
  }

  async create(
    actor: AuthUser,
    { typeId, ...dto }: CreatePersonDto,
  ): Promise<PersonDto> {
    assertCan(actor, 'person.manage', typeId);
    const values = check(await this.types.get(typeId), dto);
    return this.prisma.$transaction(async (tx) => {
      await checkProgram(tx, values);
      const row = await tx.person.create({
        data: { ...toColumns(values), typeId },
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: 'person.created',
          entityType: 'person',
          entityId: row.id,
          after: toDto(row),
        },
        tx,
      );
      return toDto(row);
    });
  }

  async update(
    actor: AuthUser,
    id: string,
    dto: UpdatePersonDto,
  ): Promise<PersonDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, actor, id, 'person.manage');
      const type = await this.types.get(before.typeId, tx);
      const values = check(type, dto);
      await checkProgram(tx, values);
      const currentKeys = type.customFields.map(({ key }) => key);
      const row = await tx.person.update({
        where: { id },
        data: {
          ...toColumns(values),
          // Values of custom fields that were removed from the type are kept
          customFields: {
            ...omit(before.customFields as Record<string, string>, currentKeys),
            ...values.customFields,
          },
        },
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: 'person.updated',
          entityType: 'person',
          entityId: id,
          ...diff(toDto(before), toDto(row)),
        },
        tx,
      );
      return toDto(row);
    });
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const person = await this.find(tx, actor, id, 'person.delete');
      if ((await tx.card.count({ where: { personId: id } })) > 0) {
        throw new AppException(
          'CONFLICT',
          'This person has cards, and their records must be kept. Block the person instead.',
        );
      }
      await tx.person.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'person.deleted',
          entityType: 'person',
          entityId: id,
          before: toDto(person),
        },
        tx,
      );
    });
    // Also a photo from the portal that waits for approval
    await this.storage.removeFolder(`people/${id}`);
  }

  /** Changes all of them or, when one is not allowed, none. */
  async setBlocked(
    actor: AuthUser,
    { ids, blocked, reason }: SetBlockedDto,
  ): Promise<BlockedCountDto> {
    return this.prisma.$transaction(async (tx) => {
      const people = await tx.person.findMany({
        where: { id: { in: ids } },
        select: { id: true, typeId: true, status: true },
      });
      if (people.length !== ids.length) throw new AppException('NOT_FOUND');
      for (const typeId of new Set(people.map((person) => person.typeId))) {
        assertCan(actor, 'person.block', typeId);
      }
      const status = blocked ? 'BLOCKED' : 'ACTIVE';
      const changing = people.filter((person) => person.status !== status);
      await tx.person.updateMany({
        where: { id: { in: changing.map(({ id }) => id) } },
        data: { status, blockReason: blocked ? (reason ?? null) : null },
      });
      for (const { id } of changing) {
        await this.audit.record(
          {
            action: blocked ? 'person.blocked' : 'person.unblocked',
            entityType: 'person',
            entityId: id,
            after: blocked ? { blockReason: reason ?? null } : undefined,
          },
          tx,
        );
      }
      return { changed: changing.length };
    });
  }

  async setPhoto(
    actor: AuthUser,
    id: string,
    image: Buffer,
  ): Promise<PersonDto> {
    // Checked before spending time on the image
    await this.find(this.prisma, actor, id, 'person.manage');
    const version = randomUUID();
    await this.storage.write(
      photoKey(id, version),
      await toSafeWebp(image, PHOTO_MAX_SIZE),
    );
    return this.changePhoto(actor, id, version);
  }

  removePhoto(actor: AuthUser, id: string): Promise<PersonDto> {
    return this.changePhoto(actor, id, null);
  }

  async readPhoto(actor: AuthUser, id: string): Promise<Buffer> {
    const { photoVersion } = await this.find(
      this.prisma,
      actor,
      id,
      'person.read',
    );
    const photo =
      photoVersion && (await this.storage.read(photoKey(id, photoVersion)));
    if (!photo) throw new AppException('NOT_FOUND');
    return photo;
  }

  async history(actor: AuthUser, id: string): Promise<PersonEventDto[]> {
    await this.find(this.prisma, actor, id, 'person.read');
    const entries = await this.prisma.auditLog.findMany({
      where: { entityType: 'person', entityId: id },
      include: { actor: { select: { firstName: true, lastName: true } } },
      orderBy: { id: 'desc' },
      take: HISTORY_LENGTH,
    });
    return entries.map((entry) => ({
      id: String(entry.id),
      action: entry.action,
      actorName: toActorName(entry),
      changedFields:
        entry.action === 'person.updated'
          ? Object.keys((entry.after ?? {}) as object)
          : [],
      createdAt: entry.createdAt,
    }));
  }

  private async find(
    db: Prisma.TransactionClient,
    actor: AuthUser,
    id: string,
    permission: Permission,
  ): Promise<PersonRow> {
    const row = await db.person.findUnique({ where: { id }, include: INCLUDE });
    if (!row) throw new AppException('NOT_FOUND');
    assertCan(actor, permission, row.typeId);
    return row;
  }

  private async changePhoto(
    actor: AuthUser,
    id: string,
    photoVersion: string | null,
  ): Promise<PersonDto> {
    const { before, after } = await this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, actor, id, 'person.manage');
      const after = await tx.person.update({
        where: { id },
        data: { photoVersion },
        include: INCLUDE,
      });
      await this.audit.record(
        {
          action: photoVersion ? 'person.photo_added' : 'person.photo_removed',
          entityType: 'person',
          entityId: id,
        },
        tx,
      );
      return { before, after };
    });
    await this.removePhotoFile(before);
    return toDto(after);
  }

  private async removePhotoFile({
    id,
    photoVersion,
  }: PersonRow): Promise<void> {
    if (photoVersion) await this.storage.remove(photoKey(id, photoVersion));
  }
}

/** Whether someone has a card is only known to those who may see cards. */
function cardFilter(
  actor: AuthUser,
  { card, cardTypeId }: PersonQueryDto,
): Prisma.PersonWhereInput {
  if (!card && !cardTypeId) return {};
  const permitted = permittedTypes(actor, 'card.read');
  const cards: Prisma.CardListRelationFilter =
    card === 'none'
      ? { none: { cardTypeId, status: { not: 'CANCELLED' } } }
      : card === 'EXPIRED'
        ? {
            some: {
              cardTypeId,
              status: { in: ['ASSIGNED', 'DELIVERED'] },
              validTill: { lt: toDbDate(today()) },
            },
          }
        : { some: { status: card, cardTypeId } };
  return {
    ...(permitted !== 'all' && { typeId: { in: permitted } }),
    cards,
  };
}

const LOOKUP_NAMES: Partial<Record<PersonField, keyof PersonDto>> = {
  departmentId: 'departmentName',
  programId: 'programName',
  sessionId: 'sessionName',
};

function exportColumns({
  fields,
  customFields,
}: PersonTypeSettings): Column<PersonDto>[] {
  return [
    { title: 'Name', value: ({ fullName }) => fullName },
    { title: 'Status', value: ({ state }) => state },
    ...fields
      .filter(({ use }) => use !== 'hidden')
      .map(({ field, label }) => ({
        title: label,
        value: (person: PersonDto): string | null =>
          person[LOOKUP_NAMES[field] ?? field] as string | null,
      })),
    ...customFields.map(({ key, label }) => ({
      title: label,
      value: (person: PersonDto): string | number | null => {
        const value = person.customFields[key] ?? null;
        return typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;
      },
    })),
    { title: 'Added', value: ({ createdAt }) => toLocalDateTime(createdAt) },
  ];
}

function stateFilter(state?: PersonState): Prisma.PersonWhereInput {
  if (!state) return {};
  return { status: state === 'blocked' ? 'BLOCKED' : 'ACTIVE' };
}

const omit = (
  values: Record<string, string>,
  keys: string[],
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values).filter(([key]) => !keys.includes(key)),
  );

/** Throws when the program is not one of the chosen department. */
async function checkProgram(
  db: Prisma.TransactionClient,
  values: PersonValues,
): Promise<void> {
  if (!values.programId) return;
  const program = await db.program.findUnique({
    where: { id: values.programId },
    select: {
      name: true,
      departmentId: true,
      department: { select: { name: true } },
    },
  });
  const problem = fitProgram(
    values,
    program
      ? { ...program, departmentName: program.department?.name ?? null }
      : undefined,
  );
  if (problem) {
    throw new AppException('VALIDATION_FAILED', undefined, {
      programId: [problem],
    });
  }
}

/** Throws with the problems by field when the details are not acceptable. */
function check(type: PersonTypeSettings, dto: UpdatePersonDto): PersonValues {
  const { values, problems } = checkPerson(type, dto);
  const fields = Object.entries(problems);
  if (fields.length > 0) {
    throw new AppException(
      'VALIDATION_FAILED',
      undefined,
      Object.fromEntries(fields.map(([field, text]) => [field, [text]])),
    );
  }
  return values;
}
