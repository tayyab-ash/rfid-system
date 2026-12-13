import type { ScanResult } from './api';

export const SCAN_RESULTS = {
  VALID: { label: 'Allowed', tone: 'success' },
  UNKNOWN: { label: 'Unknown card', tone: 'danger' },
  LOST: { label: 'Card reported lost', tone: 'danger' },
  CANCELLED: { label: 'Card cancelled', tone: 'danger' },
  NOT_DELIVERED: { label: 'Card not handed over yet', tone: 'warning' },
  BLOCKED: { label: 'Person blocked', tone: 'danger' },
  EXPIRED: { label: 'Validity expired', tone: 'warning' },
} as const satisfies Record<ScanResult, { label: string; tone: string }>;

export const RESULT_OPTIONS = [
  { value: 'VALID', label: 'Allowed' },
  { value: 'REFUSED', label: 'All refused' },
  ...Object.entries(SCAN_RESULTS)
    .filter(([value]) => value !== 'VALID')
    .map(([value, { label }]) => ({ value, label })),
];
