import type { CardStatus, Prisma } from '../../../generated/prisma/client';
import type { Permission } from '../../common/permissions';

/** On its way to its owner. A person can have one such card of each type. */
export const IN_PROGRESS: CardStatus[] = ['PENDING', 'PRINTED', 'ASSIGNED'];

type Step = {
  from: CardStatus[];
  to: CardStatus;
  permission: Permission;
  /** The column that records when it happened. */
  timestamp: 'printedAt' | 'assignedAt' | 'deliveredAt' | 'closedAt';
};

/**
 * Every normal step in the life of a card:
 *
 *   PENDING ─ print ─▶ PRINTED ─ assign ─▶ ASSIGNED ─ deliver ─▶ DELIVERED
 *      └─ cancel ─▶ CANCELLED       (any printed card) ─ lose ─▶ LOST
 *
 * A reprint must also be paid before it can be printed.
 */
export const STEPS = {
  print: {
    from: ['PENDING'],
    to: 'PRINTED',
    permission: 'card.print',
    timestamp: 'printedAt',
  },
  assign: {
    from: ['PRINTED'],
    to: 'ASSIGNED',
    permission: 'card.assign',
    timestamp: 'assignedAt',
  },
  deliver: {
    from: ['ASSIGNED'],
    to: 'DELIVERED',
    permission: 'card.deliver',
    timestamp: 'deliveredAt',
  },
  lose: {
    from: ['PRINTED', 'ASSIGNED', 'DELIVERED'],
    to: 'LOST',
    permission: 'card.request',
    timestamp: 'closedAt',
  },
  cancel: {
    from: ['PENDING'],
    to: 'CANCELLED',
    permission: 'card.request',
    timestamp: 'closedAt',
  },
} satisfies Record<string, Step>;

export type StepName = keyof typeof STEPS;

/** A card that may be printed: waiting, and with nothing left to pay. */
export const PRINTABLE: Prisma.CardWhereInput = {
  status: 'PENDING',
  OR: [{ voucher: null }, { voucher: { status: { not: 'PENDING' } } }],
};

/**
 * Columns that no longer apply after a correction, so that a card moved back
 * to PRINTED does not keep the RFID number it was wrongly given.
 */
export function columnsToClear(
  status: CardStatus,
): Prisma.CardUncheckedUpdateManyInput {
  const open = { closedAt: null };
  switch (status) {
    case 'PENDING':
      return {
        ...open,
        printedAt: null,
        assignedAt: null,
        deliveredAt: null,
        rfidNumber: null,
      };
    case 'PRINTED':
      return { ...open, assignedAt: null, deliveredAt: null, rfidNumber: null };
    case 'ASSIGNED':
      return { ...open, deliveredAt: null };
    case 'DELIVERED':
      return open;
    default:
      return {};
  }
}
