export const PERSON_STATES = {
  active: { label: 'Active', tone: 'success' },
  expired: { label: 'Expired', tone: 'warning' },
  blocked: { label: 'Blocked', tone: 'danger' },
} as const;

export const PERSON_STATE_OPTIONS = Object.entries(PERSON_STATES).map(([value, { label }]) => ({ value, label }));
