import { Link } from 'react-router-dom';
import { DayChart } from '@/components/shared/day-chart';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan, useCurrentUser } from '@/features/auth/current-user';
import { useQueueCounts, type QueueCounts } from '@/features/cards/api';
import { CARD_STATUSES, formatMoney } from '@/features/cards/card-labels';
import { cn } from '@/lib/utils';
import { useDashboard, type Dashboard } from './api';

/** One page for everyone. What it shows follows from the permissions. */
export function DashboardPage() {
  const { firstName } = useCurrentUser();
  const dashboard = useDashboard();
  return (
    <>
      <PageHeader title={`Welcome, ${firstName}`} description="What waits for you, and how things are going." />
      <div className="space-y-6">
        <WaitingWork />
        {dashboard.data && <Overview dashboard={dashboard.data} />}
        {dashboard.isPending && <Skeleton className="h-96" />}
        {dashboard.isLoadingError && <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />}
      </div>
    </>
  );
}

const QUEUES = [
  { key: 'print', permission: 'card.print', path: '/print-queue', label: 'to print' },
  { key: 'assign', permission: 'card.assign', path: '/assign-rfid', label: 'need an RFID number' },
  { key: 'deliver', permission: 'card.deliver', path: '/delivery', label: 'ready for delivery' },
  { key: 'pay', permission: 'payment.manage', path: '/payments?status=PENDING', label: 'reprints not paid' },
] as const satisfies { key: keyof QueueCounts; [key: string]: string }[];

function WaitingWork() {
  const can = useCan();
  const { data: counts } = useQueueCounts();
  const queues = QUEUES.filter(({ permission }) => can(permission));
  if (queues.length === 0) return null;
  return (
    <section aria-label="Waiting for you" className="bg-card grid rounded-lg border sm:auto-cols-fr sm:grid-flow-col">
      {queues.map(({ key, path, label }) => (
        <Link
          key={key}
          to={path}
          className="hover:bg-muted focus-visible:ring-ring px-4 py-3 outline-none first:rounded-s-lg last:rounded-e-lg focus-visible:ring-2 max-sm:border-b max-sm:last:border-b-0 sm:border-e sm:last:border-e-0"
        >
          <span className="block text-2xl font-semibold tabular-nums">{counts?.[key].toLocaleString() ?? '–'}</span>
          <span className="text-muted-foreground text-xs">{label}</span>
        </Link>
      ))}
    </section>
  );
}

function Overview({ dashboard: { people, cards, payments, gate } }: { dashboard: Dashboard }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {cards && <CardStatuses statuses={cards.byStatus} />}
      {cards && (
        <Panel>
          <DayChart
            title="Cards requested in the last 30 days"
            series={[{ label: 'Requested', color: 'bg-chart-1' }]}
            days={cards.requested.map(({ date, count }) => ({ date, values: [count] }))}
          />
        </Panel>
      )}
      {gate && (
        <Panel>
          <DayChart
            title="Gate checks in the last 14 days"
            series={[
              { label: 'Allowed', color: 'bg-chart-1' },
              { label: 'Refused', color: 'bg-chart-2' },
            ]}
            days={gate.map(({ date, allowed, refused }) => ({ date, values: [allowed, refused] }))}
          />
        </Panel>
      )}
      {people && people.length > 0 && <People types={people} />}
      {payments && <Payments payments={payments} />}
    </div>
  );
}

function Panel({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="bg-card min-w-0 rounded-lg border p-4">
      {title && <h2 className="mb-3 text-sm font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

const STATUS_ORDER = Object.keys(CARD_STATUSES) as (keyof typeof CARD_STATUSES)[];

function CardStatuses({ statuses }: { statuses: NonNullable<Dashboard['cards']>['byStatus'] }) {
  const countOf = (status: string) => statuses.find((entry) => entry.status === status)?.count ?? 0;
  const highest = Math.max(1, ...statuses.map(({ count }) => count));
  return (
    <Panel title="Cards by status">
      <ul>
        {STATUS_ORDER.map((status) => (
          <li key={status}>
            <Link
              to={`/cards?status=${status}`}
              className="hover:bg-muted focus-visible:ring-ring -mx-2 grid grid-cols-[8rem_1fr_auto] items-center gap-3 rounded-md px-2 py-1.5 text-xs outline-none focus-visible:ring-2"
            >
              <span>{CARD_STATUSES[status].label}</span>
              <span
                aria-hidden
                className={cn('bg-chart-1 h-3 rounded-e-sm', countOf(status) > 0 && 'min-w-0.5')}
                style={{ width: `${(countOf(status) / highest) * 100}%` }}
              />
              <span className="font-medium tabular-nums">{countOf(status).toLocaleString()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function People({ types }: { types: NonNullable<Dashboard['people']> }) {
  const cell = (key: string, count: number, state = '') => (
    <td className="py-2 text-end tabular-nums">
      {count > 0 ? (
        <Link to={`/people/${key}${state}`} className="font-medium underline-offset-4 hover:underline">
          {count.toLocaleString()}
        </Link>
      ) : (
        <span className="text-muted-foreground">0</span>
      )}
    </td>
  );
  return (
    <Panel title="People">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th className="pb-1 text-start font-normal">Type</th>
            <th className="pb-1 text-end font-normal">All</th>
            <th className="pb-1 text-end font-normal">Expired</th>
            <th className="pb-1 text-end font-normal">Blocked</th>
          </tr>
        </thead>
        <tbody>
          {types.map(({ id, key, name, total, expired, blocked }) => (
            <tr key={id} className="border-t">
              <td className="py-2">{name}</td>
              {cell(key, total)}
              {cell(key, expired, '?state=expired')}
              {cell(key, blocked, '?state=blocked')}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Payments({ payments: { unpaid, paidThisMonth } }: { payments: NonNullable<Dashboard['payments']> }) {
  const rows = [
    { label: 'Paid this month', amounts: paidThisMonth },
    { label: 'Not paid yet', amounts: unpaid },
  ];
  return (
    <Panel title="Reprint payments">
      <dl className="grid grid-cols-2 gap-4">
        {rows.map(({ label, amounts }) => (
          <div key={label}>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            {amounts.length === 0 && <dd className="text-2xl font-semibold">0</dd>}
            {amounts.map((money) => (
              <dd key={money.currency}>
                <span className="block text-2xl font-semibold tabular-nums">{formatMoney(money)}</span>
                <span className="text-muted-foreground text-xs">
                  {money.count === 1 ? '1 voucher' : `${money.count.toLocaleString()} vouchers`}
                </span>
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </Panel>
  );
}
