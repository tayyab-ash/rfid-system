import type { Person } from '@/features/people/api';
import { daysAgo, formatDate } from '@/lib/format';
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
  EXPIRED: 'The card expired',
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

/** A card in use whose last valid day has passed. */
export const isExpired = ({ status, validTill }: Card): boolean =>
  (status === 'ASSIGNED' || status === 'DELIVERED') && !!validTill && validTill < daysAgo(0);

/** Where the newest card of someone is, as the people list shows it. */
export const CARD_SUMMARIES: Record<NonNullable<Person['cardStatus']>, { label: string; tone: StatusTone }> = {
  NONE: { label: 'Not requested yet', tone: 'neutral' },
  // A cancelled card does not count: the one before it, or none, is shown
  PENDING: CARD_STATUSES.PENDING,
  PRINTED: CARD_STATUSES.PRINTED,
  ASSIGNED: CARD_STATUSES.ASSIGNED,
  DELIVERED: CARD_STATUSES.DELIVERED,
  LOST: CARD_STATUSES.LOST,
  EXPIRED: { label: 'Expired', tone: 'warning' },
};

type StatusTone = 'success' | 'warning' | 'info' | 'danger' | 'neutral';

/** The year a session such as "2025-2029" ends, as the API reads it: its last day, or null. */
export function sessionEnd(name: string | null): string | null {
  const year = name && /(\d{4})\D*$/.exec(name)?.[1];
  return year ? `${year}-12-31` : null;
}

export const isUnpaid = ({ voucher }: Card): boolean => voucher?.status === 'PENDING';

export const formatMoney = ({ amount, currency }: { amount: number; currency: string }): string =>
  `${currency} ${amount.toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 })}`;

/** The API checks the same. */
export function checkValidity(value: string, sessionLastDay: string | null): true | string {
  if (value < daysAgo(0)) return 'Choose a day that is not in the past';
  if (sessionLastDay && value > sessionLastDay) {
    return `Choose a day no later than ${formatDate(sessionLastDay)}, when the session ends`;
  }
  return true;
}
