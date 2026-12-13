import { useState } from 'react';
import { SearchBox } from '@/components/shared/table-filters';
import { ErrorState, MessageState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useCards, type Card } from './api';
import { CardPerson, PriorityMark } from './card-bits';

type WorkQueueProps = {
  status: Card['status'];
  searchLabel: string;
  /** Puts the cursor in the search, for desks that start by scanning a card. */
  startsWithSearch?: boolean;
  empty: { title: string; description: string };
  /** The work for one card. Call `onDone` to move on to the next. */
  children: (card: Card, onDone: () => void) => React.ReactNode;
};

/**
 * A desk for one kind of work: the queue on one side, the current card on the
 * other. The next card is opened by itself.
 */
export function WorkQueue({ status, searchLabel, startsWithSearch, empty, children }: WorkQueueProps) {
  const [q, setQ] = useState('');
  const [chosenId, setChosenId] = useState<string | null>(null);
  /** Hidden at once, so a fast second scan can never hit a finished card. */
  const [doneIds, setDoneIds] = useState<ReadonlySet<string>>(new Set());
  const cards = useCards({ status, q: q || undefined, sort: 'priority', pageSize: 50 });

  const queue = cards.data?.items.filter(({ id }) => !doneIds.has(id)) ?? [];
  const current = queue.find(({ id }) => id === chosenId) ?? queue[0];
  // Stay on this card. The queue updates live, and a more urgent card arriving
  // must not replace the one that is being held to the reader.
  if (current && current.id !== chosenId) setChosenId(current.id);

  if (cards.isLoadingError) return <ErrorState error={cards.error} onRetry={() => void cards.refetch()} />;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
      <section aria-label="Queue" className="bg-card rounded-lg border max-lg:order-2">
        <div className="border-b p-2">
          {/* Starts anew after each card, empty and focused */}
          <SearchBox key={doneIds.size} label={searchLabel} value={q} onChange={setQ} autoFocus={startsWithSearch} />
        </div>
        {cards.isPending && <Skeleton className="m-3 h-40" />}
        <ul className="max-h-[32rem] divide-y overflow-y-auto">
          {queue.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                aria-current={card.id === current?.id}
                onClick={() => setChosenId(card.id)}
                className={cn(
                  'hover:bg-muted focus-visible:ring-ring flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset',
                  card.id === current?.id && 'bg-accent',
                )}
              >
                <CardPerson person={card.person} />
                <PriorityMark priority={card.priority} />
              </button>
            </li>
          ))}
        </ul>
        {cards.data && (
          <p className="text-muted-foreground border-t px-3 py-2 text-xs tabular-nums">
            {Math.max(0, cards.data.total - (cards.data.items.length - queue.length))} waiting
          </p>
        )}
      </section>
      <section aria-label="Current card" aria-live="polite" className="bg-card rounded-lg border">
        {current ? (
          <div key={current.id} className="p-5">
            {children(current, () => {
              setDoneIds((ids) => new Set(ids).add(current.id));
              setChosenId(null);
              setQ('');
            })}
          </div>
        ) : (
          cards.data && (
            <MessageState {...(q ? { title: 'No card matches', description: 'Try another search.' } : empty)} />
          )
        )}
      </section>
    </div>
  );
}
