import { Injectable } from '@nestjs/common';
import type { PersonType, Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AppException, FieldErrors } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type { PersonTypeDto, SavePersonTypeDto } from './dto/person-type.dto';
import { readSettings } from './person-fields';

const toDto = (row: PersonType): PersonTypeDto => ({
  id: row.id,
  key: row.key,
  name: row.name,
  pluralName: row.pluralName,
  isActive: row.isActive,
  hasPortal: row.hasPortal,
  ...readSettings(row),
});

const toSlug = (text: string): string =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'people';

@Injectable()
export class PersonTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<PersonTypeDto[]> {
    const rows = await this.prisma.personType.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toDto);
  }

  async get(
    id: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<PersonTypeDto> {
    const row = await db.personType.findUnique({ where: { id } });
    if (!row) throw new AppException('NOT_FOUND');
    return toDto(row);
  }

  create(dto: SavePersonTypeDto): Promise<PersonTypeDto> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.personType.create({
        data: {
          ...toData(dto),
          key: await this.freeKey(tx, dto.pluralName),
        },
      });
      await this.audit.record(
        {
          action: 'person_type.created',
          entityType: 'person_type',
          entityId: row.id,
          after: dto,
        },
        tx,
      );
      return toDto(row);
    });
  }

  update(id: string, dto: SavePersonTypeDto): Promise<PersonTypeDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.get(id, tx);
      const row = await tx.personType.update({
        where: { id },
        data: toData(dto),
      });
      await this.audit.record(
        {
          action: 'person_type.updated',
          entityType: 'person_type',
          entityId: id,
          before,
          after: dto,
        },
        tx,
      );
      return toDto(row);
    });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const before = await this.get(id, tx);
      if ((await tx.person.count({ where: { typeId: id } })) > 0) {
        throw new AppException(
          'CONFLICT',
          'There are still people of this type. Make it inactive instead.',
        );
      }
      if ((await tx.cardType.count({ where: { personTypeId: id } })) > 0) {
        throw new AppException(
          'CONFLICT',
          'There are still card types for these people. Delete those first.',
        );
      }
      await tx.rolePermission.deleteMany({ where: { scope: id } });
      await tx.personType.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'person_type.deleted',
          entityType: 'person_type',
          entityId: id,
          before,
        },
        tx,
      );
    });
  }

  private async freeKey(
    tx: Prisma.TransactionClient,
    pluralName: string,
  ): Promise<string> {
    const slug = toSlug(pluralName);
    const taken = new Set(
      (
        await tx.personType.findMany({
          where: { key: { startsWith: slug } },
          select: { key: true },
        })
      ).map(({ key }) => key),
    );
    let key = slug;
    for (let count = 2; taken.has(key); count += 1) key = `${slug}-${count}`;
    return key;
  }
}

/** Checks what the DTO's decorators cannot, and shapes the row. */
function toData(
  dto: SavePersonTypeDto,
): Omit<Prisma.PersonTypeUncheckedCreateInput, 'key'> {
  const errors: FieldErrors = {};
  dto.customFields.forEach((field, index) => {
    if (field.type === 'choice' && field.options.length === 0) {
      errors[`customFields.${index}.options`] = ['Add at least one choice'];
    }
  });
  if (Object.keys(errors).length > 0) {
    throw new AppException('VALIDATION_FAILED', undefined, errors);
  }
  return {
    name: dto.name,
    pluralName: dto.pluralName,
    isActive: dto.isActive,
    hasPortal: dto.hasPortal,
    fields: dto.fields.map((setting) => ({
      field: setting.field,
      // Everyone needs an identifier; it is how they are found and imported
      use: setting.field === 'identifier' ? 'required' : setting.use,
      label: setting.label,
      mask: setting.mask || null,
    })),
    customFields: dto.customFields.map((field) => ({
      ...field,
      options: field.type === 'choice' ? field.options : [],
    })),
  };
}
