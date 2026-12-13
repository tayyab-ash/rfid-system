import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type { CardTypeDto, SaveCardTypeDto } from './dto/card-type.dto';

const INCLUDE = {
  design: { select: { name: true } },
} satisfies Prisma.CardTypeInclude;

const toDto = (
  row: Prisma.CardTypeGetPayload<{ include: typeof INCLUDE }>,
): CardTypeDto => ({
  id: row.id,
  name: row.name,
  personTypeId: row.personTypeId,
  designId: row.designId,
  designName: row.design?.name ?? null,
  reprintFee: row.reprintFee.toNumber(),
  isActive: row.isActive,
});

@Injectable()
export class CardTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<CardTypeDto[]> {
    const rows = await this.prisma.cardType.findMany({
      include: INCLUDE,
      orderBy: { name: 'asc' },
    });
    return rows.map(toDto);
  }

  create(dto: SaveCardTypeDto): Promise<CardTypeDto> {
    return this.prisma.$transaction(async (tx) => {
      await assertCardDesign(tx, dto.designId);
      const row = await tx.cardType.create({ data: dto, include: INCLUDE });
      await this.record(tx, 'created', row.id, { after: dto });
      return toDto(row);
    });
  }

  update(id: string, dto: SaveCardTypeDto): Promise<CardTypeDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.cardType.findUniqueOrThrow({
        where: { id },
        include: { ...INCLUDE, _count: { select: { cards: true } } },
      });
      if (before.personTypeId !== dto.personTypeId && before._count.cards > 0) {
        throw new AppException('VALIDATION_FAILED', undefined, {
          personTypeId: ['Cards of this type exist, so this cannot change'],
        });
      }
      await assertCardDesign(tx, dto.designId);
      const row = await tx.cardType.update({
        where: { id },
        data: dto,
        include: INCLUDE,
      });
      await this.record(tx, 'updated', id, {
        before: toDto(before),
        after: dto,
      });
      return toDto(row);
    });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if ((await tx.card.count({ where: { cardTypeId: id } })) > 0) {
        throw new AppException(
          'CONFLICT',
          'Cards of this type exist. Make it inactive instead.',
        );
      }
      const before = await tx.cardType.delete({
        where: { id },
        include: INCLUDE,
      });
      await this.record(tx, 'deleted', id, { before: toDto(before) });
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    verb: string,
    entityId: string,
    change: { before?: object; after?: object },
  ): Promise<void> {
    return this.audit.record(
      {
        action: `card_type.${verb}`,
        entityType: 'card_type',
        entityId,
        ...change,
      },
      tx,
    );
  }
}

async function assertCardDesign(
  tx: Prisma.TransactionClient,
  designId?: string | null,
): Promise<void> {
  if (!designId) return;
  const design = await tx.design.findUnique({ where: { id: designId } });
  if (design?.kind !== 'CARD') {
    throw new AppException('VALIDATION_FAILED', undefined, {
      designId: ['Choose a card design'],
    });
  }
}
