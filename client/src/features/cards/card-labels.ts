import type { Card } from './api';

export const CARD_STATUSES = {
  PENDING: { label: 'To be printed', tone: 'warning' },
  PRINTED: { label: 'Needs RFID', tone: 'warning' },
  ASSIGNED: { label: 'Ready for delivery', tone: 'info' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  LOST: { label: 'Lost', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
} as const;

export const PRIORITIES: Record<Card['priority'], string> = {
  URGENT: 'Urgent',
  HIGH: 'High',
  NORMAL: 'Normal',
  LOW: 'Low',
};

export const REPRINT_CAUSES: Record<NonNullable<Card['reprintCause']>, string> = {
  LOST: 'The card was lost',
  DAMAGED: 'The card is damaged',
  INSTITUTION: 'Our own mistake (no fee)',
};

export const CARD_EVENTS: Record<string, string> = {
  'card.requested': 'Requested',
  'card.paid': 'Reprint paid',
  'card.downloaded': 'Print file downloaded',
  'card.printed': 'Printed',
  'card.rfid_assigned': 'RFID number assigned',
  'card.delivered': 'Delivered',
  'card.lost': 'Reported lost',
  'card.cancelled': 'Cancelled',
  'card.corrected': 'Status corrected',
};

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const STATUS_OPTIONS = Object.entries(CARD_STATUSES).map(([value, { label }]) => ({ value, label }));
export const PRIORITY_OPTIONS = toOptions(PRIORITIES);
export const KIND_OPTIONS = toOptions({ first: 'First cards', reprint: 'Reprints' });

/** Still on its way to its owner. */
export const isInProgress = ({ status }: Card): boolean => ['PENDING', 'PRINTED', 'ASSIGNED'].includes(status);

export const isUnpaid = ({ voucher }: Card): boolean => voucher?.status === 'PENDING';

export const formatMoney = ({ amount, currency }: { amount: number; currency: string }): string =>
  `${currency} ${amount.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 })}`;
