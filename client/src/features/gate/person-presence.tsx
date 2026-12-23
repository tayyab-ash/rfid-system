import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime } from '@/lib/format';
import { usePersonPresence } from './presence-api';

/** Whether someone is inside, on their own page. Hidden while no gate ever recorded it. */
export function PersonPresence({ personId }: { personId: string }) {
  const { data, isPending } = usePersonPresence(personId);
  if (isPending) return <Skeleton className="h-24" />;
  if (!data?.enteredAt && !data?.lastLeftAt) return null;
  return (
    <section aria-label="At the gate" className="panel p-6">
      <h2 className="mb-4 text-lg font-semibold">At the gate</h2>
      <dl className="space-y-4">
        {data.enteredAt && (
          <div>
            <dt className="overline-label">Inside since</dt>
            <dd className="mt-1 tabular-nums">{formatDateTime(data.enteredAt)}</dd>
          </div>
        )}
        {data.lastLeftAt && (
          <div>
            <dt className="overline-label">Last left</dt>
            <dd className="mt-1 tabular-nums">{formatDateTime(data.lastLeftAt)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
