import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors/app.exception';
import { matchesText, Page, toSkipTake } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  DepartmentDto,
  LookupDto,
  LookupQueryDto,
  ProgramDto,
  SaveDepartmentDto,
  SaveLookupDto,
  SaveProgramDto,
} from './dto/lookup.dto';

type LookupTypes = {
  department: { save: SaveDepartmentDto; row: DepartmentDto };
  program: { save: SaveProgramDto; row: ProgramDto };
  programLevel: { save: SaveLookupDto; row: LookupDto };
  academicSession: { save: SaveLookupDto; row: LookupDto };
};
export type LookupKind = keyof LookupTypes;

/** The part of a Prisma model this service uses. They all share it. */
type Table = {
  findMany(args: object): Promise<object[]>;
  count(args: object): Promise<number>;
  findUnique(args: object): Promise<object | null>;
  create(args: object): Promise<{ id: string }>;
  update(args: object): Promise<{ id: string }>;
  delete(args: object): Promise<object>;
};

const CONFIG: Record<LookupKind, { search: string[]; include?: object }> = {
  department: { search: ['name', 'code'] },
  program: {
    search: ['name', 'code'],
    include: {
      department: { select: { name: true } },
      level: { select: { name: true } },
    },
  },
  programLevel: { search: ['name'] },
  academicSession: { search: ['name'] },
};

/** Departments, programs, levels and sessions: simple lists that work alike. */
@Injectable()
export class LookupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list<K extends LookupKind>(
    kind: K,
    query: LookupQueryDto,
  ): Promise<Page<LookupTypes[K]['row']>> {
    const { search, include } = CONFIG[kind];
    const table = this.table(kind);
    const where = {
      isActive: query.isActive,
      ...matchesText(query.q, search),
    };
    const [rows, total] = await Promise.all([
      table.findMany({
        where,
        include,
        orderBy: [{ [query.sort]: query.order }, { id: 'asc' }],
        ...toSkipTake(query),
      }),
      table.count({ where }),
    ]);
    return { items: rows.map((row) => this.toDto<K>(row)), total };
  }

  create<K extends LookupKind>(
    kind: K,
    dto: LookupTypes[K]['save'],
  ): Promise<LookupTypes[K]['row']> {
    return this.prisma.$transaction(async (tx) => {
      const { include } = CONFIG[kind];
      const row = await this.table(kind, tx).create({ data: dto, include });
      await this.record(tx, kind, 'created', row.id, { after: dto });
      return this.toDto<K>(row);
    });
  }

  update<K extends LookupKind>(
    kind: K,
    id: string,
    dto: LookupTypes[K]['save'],
  ): Promise<LookupTypes[K]['row']> {
    return this.prisma.$transaction(async (tx) => {
      const table = this.table(kind, tx);
      const before = await table.findUnique({ where: { id } });
      const row = await table.update({
        where: { id },
        data: dto,
        include: CONFIG[kind].include,
      });
      await this.record(tx, kind, 'updated', id, { before, after: dto });
      return this.toDto<K>(row);
    });
  }

  /** Only for unused entries. Used ones can be made inactive instead. */
  async remove(kind: LookupKind, id: string): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const before = await this.table(kind, tx).delete({ where: { id } });
        await this.record(tx, kind, 'deleted', id, { before });
      });
    } catch (error) {
      if ((error as { code?: unknown }).code !== 'P2003') throw error;
      throw new AppException(
        'CONFLICT',
        'This is still in use. Make it inactive instead.',
      );
    }
  }

  private table(
    kind: LookupKind,
    db: Prisma.TransactionClient = this.prisma,
  ): Table {
    return db[kind] as unknown as Table;
  }

  private record(
    tx: Prisma.TransactionClient,
    kind: LookupKind,
    verb: string,
    entityId: string,
    change: { before?: object | null; after?: object },
  ): Promise<void> {
    return this.audit.record(
      { action: `${kind}.${verb}`, entityType: kind, entityId, ...change },
      tx,
    );
  }

  /** Replaces a program's related rows with just their names. */
  private toDto<K extends LookupKind>(row: object): LookupTypes[K]['row'] {
    const { department, level, ...fields } = row as {
      department?: { name: string } | null;
      level?: { name: string };
    };
    return (
      level
        ? {
            ...fields,
            levelName: level.name,
            departmentName: department?.name ?? null,
          }
        : fields
    ) as LookupTypes[K]['row'];
  }
}
