import type { Prisma, Voucher } from '../../../generated/prisma/client';
import { fromDbDate } from '../../common/dates';
import type { CardDto, CardPersonDto, CardVoucherDto } from './dto/card.dto';

export const PERSON_SELECT = {
  id: true,
  typeId: true,
  fullName: true,
  identifier: true,
  photoVersion: true,
  department: { select: { name: true } },
} satisfies Prisma.PersonSelect;

const USER_NAME = { select: { firstName: true, lastName: true } };

export const CARD_INCLUDE = {
  person: { select: PERSON_SELECT },
  cardType: { select: { id: true, name: true } },
  requestedBy: USER_NAME,
  voucher: true,
} satisfies Prisma.CardInclude;

type CardRow = Prisma.CardGetPayload<{ include: typeof CARD_INCLUDE }>;

export const toPersonDto = ({
  department,
  ...person
}: CardRow['person']): CardPersonDto => ({
  ...person,
  departmentName: department?.name ?? null,
});

export const formatVoucherNumber = (number: number): string =>
  `INV-${String(number).padStart(6, '0')}`;

/** Understands "INV-000123", "inv123" and "123". */
export function parseVoucherNumber(text: string): number | null {
  const digits = /^(?:inv)?[\s-]*0*(\d{1,9})$/i.exec(text.trim());
  return digits ? Number(digits[1]) : null;
}

export const toVoucherDto = (voucher: Voucher): CardVoucherDto => ({
  id: voucher.id,
  number: formatVoucherNumber(voucher.number),
  amount: voucher.amount.toNumber(),
  currency: voucher.currency,
  status: voucher.status,
});

export const toFullName = (
  user: { firstName: string; lastName: string } | null,
): string | null => user && `${user.firstName} ${user.lastName}`;

/** Who did what an entry of the audit log says. Null for the system. */
export const toActorName = (entry: {
  actor: { firstName: string; lastName: string } | null;
  byCardholder: boolean;
}): string | null =>
  entry.byCardholder ? 'Cardholder' : toFullName(entry.actor);

export const toCardDto = (row: CardRow): CardDto => ({
  id: row.id,
  cardNumber: row.cardNumber,
  status: row.status,
  priority: row.priority,
  reprintCause: row.reprintCause,
  notes: row.notes,
  rfidNumber: row.rfidNumber,
  validTill: fromDbDate(row.validTill),
  person: toPersonDto(row.person),
  cardType: row.cardType,
  requestedByName: toFullName(row.requestedBy),
  voucher: row.voucher && toVoucherDto(row.voucher),
  downloadedAt: row.downloadedAt,
  printedAt: row.printedAt,
  assignedAt: row.assignedAt,
  deliveredAt: row.deliveredAt,
  closedAt: row.closedAt,
  createdAt: row.createdAt,
});
