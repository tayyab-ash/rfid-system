import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { PersonPhoto } from '@/features/people/person-photo';
import type { Card } from './api';
import { CARD_STATUSES, isUnpaid, PRIORITIES } from './card-labels';

/** "Waiting for payment" is not a status of its own, but it is what people need to know. */
export function CardStatus({ card }: { card: Card }) {
  if (card.status === 'PENDING' && isUnpaid(card)) return <StatusBadge tone="danger">Waiting for payment</StatusBadge>;
  const { label, tone } = CARD_STATUSES[card.status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

/** Only shown when it is out of the ordinary. */
export function PriorityMark({ priority }: { priority: Card['priority'] }) {
  if (priority === 'NORMAL') return null;
  return <Badge variant={priority === 'URGENT' ? 'destructive' : 'secondary'}>{PRIORITIES[priority]}</Badge>;
}

export function CardPerson({ person }: { person: Card['person'] }) {
  return (
    <span className="flex items-center gap-2.5">
      <PersonPhoto person={person} className="size-8 text-[11px]" />
      <span className="min-w-0">
        <span className="block font-medium">{person.fullName}</span>
        <span className="text-muted-foreground block">{person.identifier}</span>
      </span>
    </span>
  );
}
