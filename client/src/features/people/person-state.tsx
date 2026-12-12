import { StatusBadge } from '@/components/shared/status-badge';
import { PERSON_STATES } from './person-states';
import type { Person } from './api';

export function PersonState({ state }: { state: Person['state'] }) {
  const { label, tone } = PERSON_STATES[state];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
