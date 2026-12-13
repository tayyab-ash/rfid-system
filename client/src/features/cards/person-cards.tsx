import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/auth/current-user';
import type { Person } from '@/features/people/api';
import { formatDateTime } from '@/lib/format';
import { useCards, useDownloadVoucher } from './api';
import { CardStatus } from './card-bits';
import { isUnpaid } from './card-labels';
import { RequestCardForm } from './request-card-form';

/** The cards of one person, on their profile. */
export function PersonCards({ person }: { person: Person }) {
  const can = useCan();
  const cards = useCards({ personId: person.id, pageSize: 100 });
  const downloadVoucher = useDownloadVoucher();
  const [isRequesting, setRequesting] = useState(false);
  const canRequest = can('card.request', person.typeId);

  return (
    <section aria-label="Cards" className="bg-card rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
        <h2 className="text-sm font-semibold">Cards</h2>
        {canRequest && (
          <Button
            size="sm"
            variant="outline"
            disabled={!cards.data || person.state === 'blocked'}
            onClick={() => setRequesting(true)}
          >
            Request card
          </Button>
        )}
      </div>
      {cards.isPending && <Skeleton className="m-4 h-10" />}
      {cards.isLoadingError && <ErrorState error={cards.error} onRetry={() => void cards.refetch()} />}
      {cards.data?.items.length === 0 && <p className="text-muted-foreground px-4 py-3 text-xs">No cards yet.</p>}
      <ul className="divide-y text-xs">
        {cards.data?.items.map((card) => (
          <li key={card.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div>
              <Link to={`/cards/${card.id}`} className="font-medium underline-offset-4 hover:underline">
                {card.cardType.name}
                {card.reprintCause && ' (reprint)'}
              </Link>
              <p className="text-muted-foreground">{formatDateTime(card.createdAt)}</p>
            </div>
            <div className="flex items-center gap-2">
              <CardStatus card={card} />
              {canRequest && isUnpaid(card) && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={downloadVoucher.isPending}
                  onClick={() => downloadVoucher.mutate(card.voucher!.id)}
                >
                  <FileDown /> Voucher
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {isRequesting && cards.data && (
        <RequestCardForm person={person} cards={cards.data.items} onClose={() => setRequesting(false)} />
      )}
    </section>
  );
}
