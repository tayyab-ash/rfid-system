import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DayChart } from '@/components/shared/day-chart';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { ErrorState } from '@/components/shared/states';
import { useRowClick } from '@/components/shared/use-row-click';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useCan } from '@/features/auth/current-user';
import { useCards, useQueueCounts, type QueueCounts } from '@/features/cards/api';
import { CardPerson, CardStatus } from '@/features/cards/card-bits';
import { CARD_STATUSES, formatMoney } from '@/features/cards/card-labels';
import { daysAgo, formatDateTime, formatLongDate } from '@/lib/format';
import { useDashboard, type Dashboard } from './api';

/** One page for everyone. What it shows follows from the permissions. */
export function DashboardPage() {
  const can = useCan();
  const dashboard = useDashboard();
  const { data } = dashboard;
  const hasQueues = QUEUES.some(({ permission }) => can(permission));
  return (
    <>
      <PageHeader title="Overview" description={formatLongDate(daysAgo(0))} />
      {dashboard.isPending && <Skeleton className="mb-6 h-80" />}
      {dashboard.isLoadingError && <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />}
      <div className="space-y-6">
        {data && <Stats dashboard={data} />}
        {data && (data.gate || data.cards) && (
          // Panels in a row are as tall as the tallest
          <div className="grid gap-6 lg:grid-cols-3">
            {data.gate && (
              <Panel className="lg:col-span-2">
                <DayChart
                  title="Gate checks in the last 14 days"
                  series={[
                    { label: 'Allowed', color: 'bg-chart-1' },
                    { label: 'Refused', color: 'bg-chart-2' },
                  ]}
                  days={data.gate.map(({ date, allowed, refused }) => ({ date, values: [allowed, refused] }))}
                />
              </Panel>
            )}
            {data.cards && <CardStatuses statuses={data.cards.byStatus} />}
            {data.cards && (
              <Panel className={data.gate ? 'lg:col-span-3' : 'lg:col-span-2'}>
                <DayChart
                  title="Cards requested in the last 30 days"
                  series={[{ label: 'Requested', color: 'bg-chart-1' }]}
                  days={data.cards.requested.map(({ date, count }) => ({ date, values: [count] }))}
                />
              </Panel>
            )}
          </div>
        )}
        {(can('card.read') || hasQueues) && (
          <div className="grid items-start gap-6 lg:grid-cols-3">
            {can('card.read') && <RecentCards />}
            {hasQueues && <WaitingWork />}
          </div>
        )}
      </div>
    </>
  );
}

function Panel({ title, className = '', children }: { title?: string; className?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={`panel flex min-w-0 flex-col p-6 ${className}`}>
      {title && <h2 className="mb-4 text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

function Stats({ dashboard: { people, payments, gate, inside } }: { dashboard: Dashboard }) {
  const today = gate?.at(-1);
  const yesterday = gate?.at(-2);
  const paid = payments?.paidThisMonth ?? [];
  const [feesHidden, setFeesHidden] = useStoredFlag(HIDE_FEES_KEY);
  return (
    <section
      aria-label="Key numbers"
      className="grid gap-4 empty:hidden sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none"
    >
      {people?.slice(0, 3).map(({ id, name, total, expired, blocked }) => (
        <StatCard
          key={id}
          label={name}
          value={total.toLocaleString()}
          caption={`${expired.toLocaleString()} with an expired card · ${blocked.toLocaleString()} blocked`}
        />
      ))}
      {inside !== null && (
        <StatCard
          label="Inside now"
          value={inside.toLocaleString()}
          caption={
            <Link to="/inside" className="underline-offset-4 hover:underline">
              See who is inside
            </Link>
          }
        />
      )}
      {today && yesterday && (
        <StatCard
          label="Refused at the gate today"
          value={today.refused.toLocaleString()}
          delta={{ value: today.refused - yesterday.refused, isGood: today.refused <= yesterday.refused }}
          caption={`vs yesterday · ${today.allowed.toLocaleString()} allowed`}
        />
      )}
      {payments && (
        <StatCard
          label="Reprint fees paid this month"
          value={feesHidden ? '••••••' : paid.length > 0 ? paid.map(formatMoney).join(', ') : '0'}
          action={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={feesHidden ? 'Show the amount' : 'Hide the amount'}
              aria-pressed={feesHidden}
              onClick={() => setFeesHidden(!feesHidden)}
            >
              {feesHidden ? <EyeOff /> : <Eye />}
            </Button>
          }
          caption={`${payments.unpaid.reduce((sum, { count }) => sum + count, 0).toLocaleString()} vouchers not paid yet`}
        />
      )}
    </section>
  );
}

/** Remembered in this browser, so the amount stays hidden when the page opens */
const HIDE_FEES_KEY = 'dashboard.hide-fees';

function useStoredFlag(key: string): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true';
    } catch {
      return false; // storage can be blocked
    }
  });
  const store = (next: boolean) => {
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      // still works for this visit
    }
  };
  return [value, store];
}

const STATUS_ORDER = Object.keys(CARD_STATUSES) as (keyof typeof CARD_STATUSES)[];

function CardStatuses({ statuses }: { statuses: NonNullable<Dashboard['cards']>['byStatus'] }) {
  const countOf = (status: string) => statuses.find((entry) => entry.status === status)?.count ?? 0;
  const highest = Math.max(1, ...statuses.map(({ count }) => count));
  return (
    <Panel title="Cards by status">
      <ul className="space-y-4">
        {STATUS_ORDER.map((status) => (
          <li key={status}>
            <Link to={`/cards?status=${status}`} className="group block rounded-sm text-xs">
              <span className="flex justify-between gap-3">
                <span className="underline-offset-4 group-hover:underline">{CARD_STATUSES[status].label}</span>{' '}
                <span className="text-muted-foreground tabular-nums">{countOf(status).toLocaleString()}</span>
              </span>
              <span aria-hidden className="bg-muted mt-1.5 block h-2 overflow-hidden rounded-full">
                <span
                  className="bg-chart-1 block h-full rounded-full"
                  style={{ width: `${(countOf(status) / highest) * 100}%` }}
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const RECENT = { pageSize: 5, sort: 'createdAt', order: 'desc' };

function RecentCards() {
  const cards = useCards(RECENT);
  const rowClick = useRowClick();
  return (
    <section aria-label="Latest card requests" className="panel min-w-0 overflow-hidden lg:col-span-2">
      <div className="flex items-center justify-between gap-3 px-6 py-4">
        <h2 className="text-lg font-semibold">Latest card requests</h2>
        <Link to="/cards" className="text-primary text-sm font-medium underline-offset-4 hover:underline">
          View all cards
        </Link>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="border-t hover:bg-transparent">
            {['Person', 'Card', 'Status', 'Requested'].map((title) => (
              <TableHead key={title}>{title}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {cards.data?.items.map((card) => (
            <TableRow key={card.id} {...rowClick(`/cards/${card.id}`)}>
              <TableCell isRowHeader>
                <Link to={`/cards/${card.id}`} className="block underline-offset-4 hover:underline">
                  <CardPerson person={card.person} />
                </Link>
              </TableCell>
              <TableCell>{card.cardType.name}</TableCell>
              <TableCell>
                <CardStatus card={card} />
              </TableCell>
              <TableCell className="text-muted-foreground">{formatDateTime(card.createdAt)}</TableCell>
            </TableRow>
          ))}
          {cards.data?.items.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={4} className="text-muted-foreground py-8 text-center">
                No cards requested yet.
              </TableCell>
            </TableRow>
          )}
          {cards.isPending && (
            <TableRow>
              <TableCell colSpan={4}>
                <Skeleton className="h-40" />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}

const QUEUES = [
  { key: 'print', permission: 'card.print', path: '/print-queue', title: 'Cards to print', action: 'Open print queue' },
  {
    key: 'assign',
    permission: 'card.assign',
    path: '/assign-rfid',
    title: 'Cards without an RFID number',
    action: 'Assign numbers',
  },
  {
    key: 'deliver',
    permission: 'card.deliver',
    path: '/delivery',
    title: 'Cards ready for delivery',
    action: 'Hand out cards',
  },
  {
    key: 'pay',
    permission: 'payment.manage',
    path: '/payments?status=PENDING',
    title: 'Reprints not paid',
    action: 'Record payments',
  },
] as const satisfies { key: keyof QueueCounts; [key: string]: string }[];

function WaitingWork() {
  const can = useCan();
  const { data: counts } = useQueueCounts();
  const waiting = QUEUES.filter(({ key, permission }) => can(permission) && !!counts?.[key]);
  return (
    <Panel title="Waiting on you">
      {counts && waiting.length === 0 && <p className="text-muted-foreground text-sm">Nothing. All caught up.</p>}
      {!counts && <Skeleton className="h-24" />}
      <ul className="divide-y">
        {waiting.map(({ key, path, title, action }) => (
          <li key={key} className="space-y-2.5 py-4 first:pt-0 last:pb-0">
            <p className="flex items-center justify-between gap-3 font-medium">
              {title} <Badge variant="saffron">{counts![key].toLocaleString()}</Badge>
            </p>
            <Link to={path} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              {action}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
