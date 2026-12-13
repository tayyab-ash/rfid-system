import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type {
  ImportJob,
  ImportRow,
  ImportRowStatus,
  Prisma,
} from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { assertCan } from '../../common/auth-user';
import type { AuthUser } from '../../common/auth-user';
import { parseDate } from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import { writeSpreadsheet } from '../../common/export/write-file';
import { Page, toSkipTake } from '../../common/pagination';
import { toSafeWebp } from '../../common/storage/images';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import { DAY_MS } from '../auth/auth-tokens';
import { NotificationsService } from '../notifications/notifications.service';
import type { PersonTypeDto } from '../people/dto/person-type.dto';
import { photoKey, toColumns } from '../people/people.service';
import type { PersonField } from '../people/person-fields';
import {
  checkPerson,
  PersonValues,
  Problems,
  RawValue,
  fitProgram,
  type ProgramHome,
} from '../people/person-rules';
import { PersonTypesService } from '../people/person-types.service';
import { RealtimeService } from '../realtime/realtime.service';
import { Archive, openArchive } from './archive';
import { LookupFinder, planColumns, readRow, templateColumns } from './columns';
import type {
  ImportCountsDto,
  ImportDto,
  ImportRowDto,
  ImportRowQueryDto,
  ImportRowState,
} from './dto/import.dto';
import { readSpreadsheet, Sheet } from './spreadsheet';

const KEEP_MS = 7 * DAY_MS;
const BATCH_SIZE = 200;
const PHOTO_MAX_SIZE = 800;

type Upload = { name: string; path: string };
type Download = { fileName: string; data: Buffer };
type NewRow = Omit<Prisma.ImportRowCreateManyInput, 'jobId'>;

@Injectable()
export class ImportsService implements OnModuleInit {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly types: PersonTypesService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  /** A restart stops a running import. It can then be continued by hand. */
  async onModuleInit(): Promise<void> {
    await this.prisma.importJob.updateMany({
      where: { status: 'RUNNING' },
      data: { status: 'PREVIEW' },
    });
  }

  /** Reads and checks the file. Nothing is saved as a person yet. */
  async create(
    actor: AuthUser,
    typeId: string,
    upload: Upload,
  ): Promise<ImportDto> {
    assertCan(actor, 'person.import', typeId);
    const type = await this.types.get(typeId);
    await this.removeOldJobs();

    const isZip = upload.name.toLowerCase().endsWith('.zip');
    const archive = isZip ? await openArchive(upload.path) : null;
    try {
      const sheet = archive
        ? await readSpreadsheet(archive.sheet.name, await archive.sheet.read())
        : await readSpreadsheet(upload.name, await readFile(upload.path));
      return await this.savePreview(actor, type, upload.name, sheet, archive);
    } finally {
      archive?.close();
    }
  }

  async get(actor: AuthUser, id: string): Promise<ImportDto> {
    return this.toDto(await this.find(actor, id));
  }

  async listRows(
    actor: AuthUser,
    id: string,
    query: ImportRowQueryDto,
  ): Promise<Page<ImportRowDto>> {
    const job = await this.find(actor, id);
    const type = await this.types.get(job.typeId);
    const where = {
      jobId: id,
      status: query.state?.toUpperCase() as ImportRowStatus | undefined,
    };
    const [rows, total] = await Promise.all([
      this.prisma.importRow.findMany({
        where,
        orderBy: { rowNumber: 'asc' },
        ...toSkipTake(query),
      }),
      this.prisma.importRow.count({ where }),
    ]);
    const plan = planColumns(job.columns as string[], type);
    return {
      items: rows.map((row) => {
        const { input } = readRow(
          row.source as Record<string, RawValue>,
          plan,
          () => null,
        );
        return {
          rowNumber: row.rowNumber,
          state: row.status.toLowerCase() as ImportRowState,
          fullName: String(input.fullName ?? ''),
          identifier: String(input.identifier ?? ''),
          hasPhoto: row.photoKey !== null,
          problems: row.problems,
        };
      }),
      total,
    };
  }

  /** Starts saving the valid rows and returns at once. Announces its progress. */
  async start(actor: AuthUser, id: string): Promise<ImportDto> {
    const job = await this.find(actor, id);
    // Only one of several parallel calls gets past this
    const started = await this.prisma.importJob.updateMany({
      where: { id, status: 'PREVIEW' },
      data: { status: 'RUNNING' },
    });
    if (started.count === 0) {
      throw new AppException('CONFLICT', 'This import was already started.');
    }
    void this.run(job, actor.id);
    return this.get(actor, id);
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    const job = await this.find(actor, id);
    if (job.status === 'RUNNING') {
      throw new AppException('CONFLICT', 'This import is still running.');
    }
    await this.removeJob(id);
  }

  async template(actor: AuthUser, typeId: string): Promise<Download> {
    assertCan(actor, 'person.import', typeId);
    const type = await this.types.get(typeId);
    return {
      fileName: `${type.key}-template.xlsx`,
      data: await writeSpreadsheet(templateColumns(type), []),
    };
  }

  /** The rows that were not saved, with the reason, ready to fix and re-upload. */
  async problemFile(actor: AuthUser, id: string): Promise<Download> {
    const job = await this.find(actor, id);
    const columns = job.columns as string[];
    const rows = await this.prisma.importRow.findMany({
      where: { jobId: id, status: { in: ['INVALID', 'SKIPPED'] } },
      orderBy: { rowNumber: 'asc' },
    });
    const body = rows.map((row) => {
      const source = row.source as Record<string, RawValue>;
      return [
        ...columns.map((column) => String(source[column] ?? '')),
        row.problems.join('. '),
      ];
    });
    return {
      fileName: 'rows-to-fix.xlsx',
      data: await writeSpreadsheet([...columns, 'Problem'], body),
    };
  }

  private async savePreview(
    actor: AuthUser,
    type: PersonTypeDto,
    fileName: string,
    sheet: Sheet,
    archive: Archive | null,
  ): Promise<ImportDto> {
    const plan = planColumns(sheet.columns, type);
    if (plan.missing.length > 0) {
      throw new AppException(
        'BAD_REQUEST',
        `These columns are missing: ${plan.missing.join(', ')}. Download the template to see what is expected.`,
      );
    }
    const findLookup = await this.lookupFinder();
    const programs = await this.programHomes();
    const checked = sheet.rows.map(({ rowNumber, cells }) => {
      const { input, problems } = readRow(cells, plan, findLookup);
      const result = checkPerson(type, input);
      const programId = result.values.programId;
      const misfit =
        programId && fitProgram(result.values, programs.get(programId));
      if (misfit) result.problems.programId = misfit;
      return {
        rowNumber,
        cells,
        values: result.values,
        // "Not in the list" is more helpful than "Department is required"
        problems: { ...result.problems, ...problems },
      };
    });
    await this.flagDuplicates(type, checked);

    const jobId = randomUUID();
    const rows: NewRow[] = [];
    try {
      for (const { rowNumber, cells, values, problems } of checked) {
        const isReady = Object.keys(problems).length === 0;
        const readPhoto = archive?.photos.get(values.identifier);
        let key: string | null = null;
        if (isReady && readPhoto) {
          key = `imports/${jobId}/${rowNumber}`;
          await this.storage.write(key, await readPhoto());
        }
        rows.push({
          rowNumber,
          status: isReady ? 'READY' : 'INVALID',
          source: toStored(cells),
          values: isReady ? values : undefined,
          problems: describeProblems(type, problems),
          photoKey: key,
        });
      }
      await this.prisma.$transaction([
        this.prisma.importJob.create({
          data: {
            id: jobId,
            typeId: type.id,
            createdById: actor.id,
            fileName: fileName.slice(0, 200),
            columns: sheet.columns,
          },
        }),
        ...chunk(rows, 1000).map((data) =>
          this.prisma.importRow.createMany({
            data: data.map((row) => ({ ...row, jobId })),
          }),
        ),
      ]);
    } catch (error) {
      await this.storage.removeFolder(`imports/${jobId}`);
      throw error;
    }
    return this.get(actor, jobId);
  }

  /** Marks rows whose identifier or national ID repeats or exists already. */
  private async flagDuplicates(
    type: PersonTypeDto,
    rows: { rowNumber: number; values: PersonValues; problems: Problems }[],
  ): Promise<void> {
    const labelOf = (field: PersonField): string =>
      type.fields.find((setting) => setting.field === field)!.label;

    for (const field of ['identifier', 'nationalId'] as const) {
      const values = rows.flatMap((row) => row.values[field] || []);
      const existing = new Set<string | null>();
      for (const part of chunk([...new Set(values)], 5000)) {
        const found = await this.prisma.person.findMany({
          where: { typeId: type.id, [field]: { in: part } },
          select: { identifier: true, nationalId: true },
        });
        for (const person of found) existing.add(person[field]);
      }
      const firstRow = new Map<string, number>();
      for (const row of rows) {
        const value = row.values[field];
        if (!value) continue;
        const first = firstRow.get(value);
        if (existing.has(value)) {
          row.problems[field] =
            `A ${type.name.toLowerCase()} with ${labelOf(field)} ${value} exists already`;
        } else if (first) {
          row.problems[field] =
            `${labelOf(field)} ${value} is also in row ${first}`;
        } else {
          firstRow.set(value, row.rowNumber);
        }
      }
    }
  }

  /** The department of each program, to check that they fit. */
  private async programHomes(): Promise<Map<string, ProgramHome>> {
    const programs = await this.prisma.program.findMany({
      select: {
        id: true,
        name: true,
        departmentId: true,
        department: { select: { name: true } },
      },
    });
    return new Map(
      programs.map(({ id, department, ...program }) => [
        id,
        { ...program, departmentName: department?.name ?? null },
      ]),
    );
  }

  private async lookupFinder(): Promise<LookupFinder> {
    const [departments, programs, sessions] = await Promise.all([
      this.prisma.department.findMany({ where: { isActive: true } }),
      this.prisma.program.findMany({ where: { isActive: true } }),
      this.prisma.academicSession.findMany({ where: { isActive: true } }),
    ]);
    const index = (
      items: { id: string; name: string; code?: string }[],
    ): Map<string, string> =>
      new Map(
        items.flatMap(({ id, name, code }) => [
          [name.toLowerCase(), id],
          ...(code ? [[code.toLowerCase(), id] as const] : []),
        ]),
      );
    const lists: Partial<Record<PersonField, Map<string, string>>> = {
      departmentId: index(departments),
      programId: index(programs),
      sessionId: index(sessions),
    };
    return (field, text) => lists[field]?.get(text.toLowerCase()) ?? null;
  }

  private async run(job: ImportJob, actorId: string): Promise<void> {
    try {
      let batch: ImportRow[];
      do {
        batch = await this.prisma.importRow.findMany({
          where: { jobId: job.id, status: 'READY' },
          orderBy: { rowNumber: 'asc' },
          take: BATCH_SIZE,
        });
        await this.saveBatch(job, batch, actorId);
        this.realtime.announce(['import', 'person']);
      } while (batch.length === BATCH_SIZE);

      const { imported, skipped } = await this.countRows(job.id);
      await this.audit.record({
        action: 'person.imported',
        entityType: 'import',
        entityId: job.id,
        after: { fileName: job.fileName, imported, skipped },
        actorId,
      });
      await this.notify(job, actorId, {
        kind: 'IMPORT_DONE',
        detail: `${imported} added${skipped ? `, ${skipped} skipped` : ''}`,
      });
      // Last, so that everything is in place once it counts as done
      await this.finish(job, 'DONE');
      await this.storage.removeFolder(`imports/${job.id}`);
    } catch (error) {
      this.logger.error({ err: error, jobId: job.id }, 'Import failed');
      await this.notify(job, actorId, { kind: 'IMPORT_FAILED' });
      await this.finish(job, 'FAILED').catch((cause: unknown) =>
        this.logger.error(cause),
      );
    }
  }

  private async finish(
    job: ImportJob,
    status: 'DONE' | 'FAILED',
  ): Promise<void> {
    await this.prisma.importJob.update({
      where: { id: job.id },
      data: { status, finishedAt: new Date() },
    });
    // The request that started it was answered long ago, so nothing else does
    this.realtime.announce(['import', 'person', 'notification']);
  }

  /** Whoever started it may have moved on to another page long ago. */
  private async notify(
    job: ImportJob,
    actorId: string,
    news: { kind: 'IMPORT_DONE' | 'IMPORT_FAILED'; detail?: string },
  ): Promise<void> {
    try {
      const type = await this.types.get(job.typeId);
      await this.notifications.notifyUser(this.prisma, actorId, {
        ...news,
        subject: `${type.pluralName}: ${job.fileName}`,
        entityId: job.id,
        groupKey: `import:${job.id}`,
        alsoToActor: true,
      });
    } catch (error) {
      // The import itself is finished, so this must not mark it as failed
      this.logger.error({ err: error }, 'Import notification failed');
    }
  }

  private async saveBatch(
    job: ImportJob,
    rows: ImportRow[],
    actorId: string,
  ): Promise<void> {
    const people = await Promise.all(
      rows.map(async (row) => {
        const id = randomUUID();
        const photo = await this.preparePhoto(row, id);
        return { row, id, ...photo };
      }),
    );
    const savedIds = await this.prisma.$transaction(async (tx) => {
      const created = await tx.person.createManyAndReturn({
        data: people.map(({ row, id, photoVersion }) => ({
          ...toColumns(row.values as PersonValues),
          id,
          typeId: job.typeId,
          photoVersion,
        })),
        // Someone may have added the same person since the preview
        skipDuplicates: true,
        select: { id: true },
      });
      const ids = new Set(created.map(({ id }) => id));
      const numbersOf = (saved: boolean): number[] =>
        people
          .filter(({ id }) => ids.has(id) === saved)
          .map(({ row }) => row.rowNumber);
      await tx.importRow.updateMany({
        where: { jobId: job.id, rowNumber: { in: numbersOf(true) } },
        data: { status: 'IMPORTED' },
      });
      await tx.importRow.updateMany({
        where: { jobId: job.id, rowNumber: { in: numbersOf(false) } },
        data: {
          status: 'SKIPPED',
          problems: ['This person was added while the import was waiting'],
        },
      });
      await tx.auditLog.createMany({
        data: [...ids].map((entityId) => ({
          action: 'person.created',
          entityType: 'person',
          entityId,
          actorId,
          after: { importId: job.id },
        })),
      });
      for (const { row, photoProblem } of people) {
        if (!photoProblem) continue;
        await tx.importRow.update({
          where: {
            jobId_rowNumber: { jobId: job.id, rowNumber: row.rowNumber },
          },
          data: { photoKey: null, problems: { push: photoProblem } },
        });
      }
      return ids;
    });
    for (const { id, photoVersion } of people) {
      if (photoVersion && !savedIds.has(id)) {
        await this.storage.remove(photoKey(id, photoVersion));
      }
    }
  }

  /** An unusable photo is noted but does not stop the person being saved. */
  private async preparePhoto(
    row: ImportRow,
    personId: string,
  ): Promise<{ photoVersion: string | null; photoProblem?: string }> {
    const original = row.photoKey && (await this.storage.read(row.photoKey));
    if (!original) return { photoVersion: null };
    try {
      const photo = await toSafeWebp(original, PHOTO_MAX_SIZE);
      const photoVersion = randomUUID();
      await this.storage.write(photoKey(personId, photoVersion), photo);
      return { photoVersion };
    } catch (error) {
      if (!(error instanceof AppException)) throw error;
      return {
        photoVersion: null,
        photoProblem: 'The photo could not be used',
      };
    }
  }

  private async find(actor: AuthUser, id: string): Promise<ImportJob> {
    const job = await this.prisma.importJob.findUnique({ where: { id } });
    if (!job) throw new AppException('NOT_FOUND');
    assertCan(actor, 'person.import', job.typeId);
    return job;
  }

  private async countRows(jobId: string): Promise<ImportCountsDto> {
    const [groups, photos] = await Promise.all([
      this.prisma.importRow.groupBy({
        by: ['status'],
        where: { jobId },
        _count: true,
      }),
      this.prisma.importRow.count({
        where: {
          jobId,
          photoKey: { not: null },
          status: { in: ['READY', 'IMPORTED'] },
        },
      }),
    ]);
    const countOf = (status: ImportRowStatus): number =>
      groups.find((group) => group.status === status)?._count ?? 0;
    return {
      ready: countOf('READY'),
      invalid: countOf('INVALID'),
      imported: countOf('IMPORTED'),
      skipped: countOf('SKIPPED'),
      photos,
    };
  }

  private async toDto(job: ImportJob): Promise<ImportDto> {
    const type = await this.types.get(job.typeId);
    return {
      id: job.id,
      typeId: job.typeId,
      fileName: job.fileName,
      status: job.status.toLowerCase() as ImportDto['status'],
      counts: await this.countRows(job.id),
      ignoredColumns: planColumns(job.columns as string[], type).ignored,
      createdAt: job.createdAt,
      finishedAt: job.finishedAt,
    };
  }

  /** Uploaded files hold personal data, so they are not kept for long. */
  private async removeOldJobs(): Promise<void> {
    const old = await this.prisma.importJob.findMany({
      where: {
        createdAt: { lt: new Date(Date.now() - KEEP_MS) },
        status: { not: 'RUNNING' },
      },
      select: { id: true },
    });
    for (const { id } of old) await this.removeJob(id);
  }

  private async removeJob(id: string): Promise<void> {
    await this.prisma.importJob.deleteMany({ where: { id } });
    await this.storage.removeFolder(`imports/${id}`);
  }
}

/** Names the field in each message, since a row has no field to show it under. */
function describeProblems(type: PersonTypeDto, problems: Problems): string[] {
  const labels: Record<string, string> = Object.fromEntries([
    ...type.fields.map(({ field, label }) => [field, label]),
    ...type.customFields.map(({ key, label }) => [
      `customFields.${key}`,
      label,
    ]),
  ]);
  return Object.entries(problems).map(([field, text]) => {
    const label = labels[field] ?? 'Full name';
    return text.includes(label) ? text : `${label}: ${text}`;
  });
}

/** Cells as plain JSON, with dates as "YYYY-MM-DD". */
const toStored = (cells: Record<string, RawValue>): Prisma.InputJsonObject =>
  Object.fromEntries(
    Object.entries(cells).map(([name, cell]) => [
      name,
      cell instanceof Date ? parseDate(cell) : (cell ?? null),
    ]),
  );

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}
