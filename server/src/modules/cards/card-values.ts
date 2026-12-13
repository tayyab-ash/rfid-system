import type { Prisma } from '../../../generated/prisma/client';
import { fromDbDate, toPrintDate, today } from '../../common/dates';
import type { Values } from '../designs/placeholders';

/** Everything a printed card or voucher can show. */
export const PRINT_INCLUDE = {
  cardType: { include: { design: true } },
  person: { include: { department: true, program: true, session: true } },
} satisfies Prisma.CardInclude;

export type PrintableCard = Prisma.CardGetPayload<{
  include: typeof PRINT_INCLUDE;
}>;

const toInitials = (name: string): string => {
  const words = name.split(' ');
  return [words[0], words.length > 1 ? words[words.length - 1] : '']
    .map((word) => word.charAt(0))
    .join('');
};

const toText = (value: unknown): string => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value === null || value === undefined ? '' : String(value);
};

/** The placeholders in src/modules/designs/placeholders.ts, filled in. */
export function cardValues({ person, ...card }: PrintableCard): Values {
  const date = (value: Date | null): string => toPrintDate(fromDbDate(value));
  const custom = person.customFields as Record<string, unknown>;
  return {
    fullName: person.fullName,
    initials: toInitials(person.fullName),
    identifier: person.identifier,
    nationalId: person.nationalId ?? '',
    guardianName: person.guardianName ?? '',
    designation: person.designation ?? '',
    department: person.department?.name ?? '',
    departmentCode: person.department?.code ?? '',
    program: person.program?.name ?? '',
    programCode: person.program?.code ?? '',
    session: person.session?.name ?? '',
    email: person.email ?? '',
    phone: person.phone ?? '',
    address: person.address ?? '',
    dateOfBirth: date(person.dateOfBirth),
    issueDate: date(person.issueDate),
    // The card's own date. Older cards had none, and used the person's
    validTill: date(card.validTill ?? person.validTill),
    ...Object.fromEntries(
      Object.entries(custom).map(([key, value]) => [
        `custom.${key}`,
        toText(value),
      ]),
    ),
    'card.number': card.cardNumber,
    'card.type': card.cardType.name,
    'card.date': toPrintDate(today(card.createdAt)),
  };
}
