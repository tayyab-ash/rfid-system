import type { Device, Scan } from './api';

export type GateMode = Device['mode'];
export type Direction = NonNullable<Scan['direction']>;

/** What a scan at a gate means. */
export const GATE_MODES = {
  CHECK: { label: 'Check only', hint: 'Checks the card. Does not record who is inside.' },
  ENTRY: { label: 'Entry', hint: 'Every accepted card means someone came in.' },
  EXIT: {
    label: 'Exit',
    hint: 'Every accepted card means someone left. Blocked people and expired cards are let out too.',
  },
  BOTH: {
    label: 'Entry and exit',
    hint: 'A scan of someone who is inside means leaving. If they forgot to scan out before, their next scan coming in also counts as leaving, and passes even when blocked. Use separate gates where that matters.',
  },
} as const satisfies Record<GateMode, { label: string; hint: string }>;

export const MODE_KEYS = Object.keys(GATE_MODES) as GateMode[];

export const DIRECTIONS = {
  ENTRY: { label: 'In', done: 'Entered' },
  EXIT: { label: 'Out', done: 'Left' },
} as const satisfies Record<Direction, { label: string; done: string }>;

export const DIRECTION_OPTIONS = Object.entries(DIRECTIONS).map(([value, { label }]) => ({ value, label }));
