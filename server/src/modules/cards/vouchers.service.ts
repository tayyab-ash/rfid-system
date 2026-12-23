import { Injectable, StreamableFile } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import {
  assertCan,
  AuthUser,
  Cardholder,
  limitedTo,
  permittedTypes,
} from '../../common/auth-user';
import { startOfDay, toPrintDate, today } from '../../common/dates';
import { AppException } from '../../common/errors/app.exception';
import {
  ExportFormat,
  ExportService,
} from '../../common/export/export.service';
import { matchesText, toSkipTake } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { DesignsService } from '../designs/designs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import {
  formatVoucherNumber,
  parseVoucherNumber,
  PERSON_SELECT,
  toFullName,
  toPersonDto,
  toVoucherDto,
} from './card-mapping';
import { PRINT_INCLUDE } from './card-values';
import { VOUCHER_COLUMNS } from './export-columns';
import { CardEmailsService } from './card-emails.service';
import { CardsService } from './cards.service';
import type {
  PayVoucherDto,
  VoucherDto,
  VoucherPageDto,
  VoucherQueryDto,
} from './dto/voucher.dto';

const INCLUDE = {
  receivedBy: { select: { firstName: true, lastName: true } },
  card: {
    include: {
      person: { select: PERSON_SELECT },
      cardType: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.VoucherInclude;

const toDto = (
  row: Prisma.VoucherGetPayload<{ include: typeof INCLUDE }>,
): VoucherDto => ({
  ...toVoucherDto(row),
  reference: row.reference,
  paidAt: row.paidAt,
  receivedByName: toFullName(row.receivedBy),
  createdAt: row.createdAt,
  person: toPersonDto(row.card.person),
  cardType: row.card.cardType,
  cardId: row.card.id,
  cardNumber: row.card.cardNumber,
  cardStatus: row.card.status,
});

@Injectable()
export class VouchersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cards: CardsService,
    private readonly designs: DesignsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly exports: ExportService,
    private readonly emails: CardEmailsService,
  ) {}

  async list(actor: AuthUser, query: VoucherQueryDto): Promise<VoucherPageDto> {
    const permitted = permittedTypes(actor, 'payment.manage');
    const number = query.q ? parseVoucherNumber(query.q) : null;
    const words = (query.q ?? '').split(/\s+/).filter(Boolean);
    const where: Prisma.VoucherWhereInput = {
      status: query.status,
      ...((query.paidFrom || query.paidTo) && {
        paidAt: {
          gte: query.paidFrom && startOfDay(query.paidFrom),
          lt: query.paidTo && startOfDay(query.paidTo, 1),
        },
      }),
      ...(permitted !== 'all' && {
        card: { person: { typeId: { in: permitted } } },
      }),
      ...(words.length > 0 && {
        OR: [
          ...(number ? [{ number }] : []),
          matchesText(query.q, ['reference']),
          {
            AND: words.map((word) => ({
              card: {
                OR: [
                  matchesText(word, ['cardNumber']),
                  { person: matchesText(word, ['fullName', 'identifier']) },
                ],
              },
            })),
          },
        ],
      }),
    };
    const direction =
      query.sort === 'paidAt'
        ? ({ sort: query.order, nulls: 'last' } as const)
        : query.order;
    const [rows, summary] = await Promise.all([
      this.prisma.voucher.findMany({
        where,
        include: INCLUDE,
        orderBy: [{ [query.sort]: direction }, { id: 'asc' }],
        ...toSkipTake(query),
      }),
      this.prisma.voucher.aggregate({
        where,
        _count: true,
        _sum: { amount: true },
      }),
    ]);
    return {
      items: rows.map(toDto),
      total: summary._count,
      totalAmount: summary._sum.amount?.toNumber() ?? 0,
    };
  }

  export(
    actor: AuthUser,
    query: VoucherQueryDto,
    format: ExportFormat,
  ): Promise<StreamableFile> {
    const limited = limitedTo(actor, 'data.export');
    return this.exports.fromList({
      name: 'payments',
      format,
      query,
      list: (page) => this.list(limited, page),
      columns: VOUCHER_COLUMNS,
    });
  }

  /** Records a payment, which lets the card be printed. */
  pay(actor: AuthUser, id: string, dto: PayVoucherDto): Promise<VoucherDto> {
    return this.prisma.$transaction(async (tx) => {
      const voucher = await tx.voucher.findUnique({
        where: { id },
        include: INCLUDE,
      });
      if (!voucher) throw new AppException('NOT_FOUND');
      assertCan(actor, 'payment.manage', voucher.card.person.typeId);

      const reference = dto.reference ?? null;
      // Only one of two people can record the same payment
      const { count } = await tx.voucher.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'PAID',
          reference,
          paidAt: new Date(),
          receivedById: actor.id,
        },
      });
      if (count === 0) {
        throw new AppException(
          'CONFLICT',
          'This voucher is already paid or was cancelled.',
        );
      }
      await this.audit.record(
        {
          action: 'card.paid',
          entityType: 'card',
          entityId: voucher.card.id,
          after: {
            note: [formatVoucherNumber(voucher.number), reference]
              .filter(Boolean)
              .join(', '),
          },
        },
        tx,
      );
      const { card } = voucher;
      await this.notifications.notifyUser(tx, card.requestedById, {
        kind: 'REPRINT_PAID',
        subject: card.person.fullName,
        entityId: card.id,
      });
      await this.emails.queue(tx, [card.id], 'PAID');
      if (card.priority === 'URGENT') {
        await this.cards.notifyUrgent(tx, card.id, card.person);
      }
      return toDto(
        await tx.voucher.findUniqueOrThrow({ where: { id }, include: INCLUDE }),
      );
    });
  }

  /** For those who hand it out, and for those who collect the money. */
  async printFile(
    actor: AuthUser | Cardholder,
    id: string,
  ): Promise<{ fileName: string; data: Buffer }> {
    const voucher = await this.prisma.voucher.findUnique({
      where: { id },
      include: { card: { include: PRINT_INCLUDE } },
    });
    if (!voucher) throw new AppException('NOT_FOUND');
    const { person } = voucher.card;
    if ('personId' in actor) {
      if (actor.personId !== person.id) throw new AppException('NOT_FOUND');
    } else if (!canSeeVoucher(actor, person.typeId)) {
      throw new AppException('FORBIDDEN');
    }

    const { voucherDesignId } = await this.settings.getPayments();
    const design =
      (voucherDesignId &&
        (await this.prisma.design.findFirst({
          where: { id: voucherDesignId, kind: 'VOUCHER' },
        }))) ||
      (await this.prisma.design.findFirst({
        where: { kind: 'VOUCHER' },
        orderBy: { createdAt: 'asc' },
      }));
    if (!design) {
      throw new AppException(
        'CONFLICT',
        'There is no voucher design yet. Import one under Designs.',
      );
    }
    const { values, photo } = await this.cards.toCopy(voucher.card);
    const number = formatVoucherNumber(voucher.number);
    const data = await this.designs.print(design, [
      {
        photo,
        values: {
          ...values,
          'voucher.number': number,
          'voucher.amount': formatAmount(voucher.amount),
          // As it was when the voucher was made
          'voucher.currency': voucher.currency,
          'voucher.date': toPrintDate(today(voucher.createdAt)),
        },
      },
    ]);
    return { fileName: `${number}.pdf`, data };
  }
}

const canSeeVoucher = (actor: AuthUser, typeId: string): boolean =>
  (['card.request', 'payment.manage'] as const).some((permission) => {
    const types = permittedTypes(actor, permission);
    return types === 'all' || types.includes(typeId);
  });

/** "1,500" or "1,500.50" */
const formatAmount = (amount: Prisma.Decimal): string =>
  amount.toNumber().toLocaleString('en', {
    minimumFractionDigits: amount.isInteger() ? 0 : 2,
  });
