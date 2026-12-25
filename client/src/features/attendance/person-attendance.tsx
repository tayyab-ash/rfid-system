import { ErrorState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { daysAgo, formatDate, formatTime } from '@/lib/format';
import { usePersonAttendance, type AttendanceStatus } from './api';
import { ATTENDANCE } from './attendance-labels';

/** The last 30 days of someone, on their own page. Hidden while attendance is not kept for them. */
export function PersonAttendance({ personId }: { personId: string }) {
  const { data, isPending, error, refetch } = usePersonAttendance(personId, { from: daysAgo(29), to: daysAgo(0) });
  if (isPending) return <Skeleton className="h-48" />;
  if (data?.length === 0) return null;
  const days = (data ?? []).filter(({ status }) => status !== 'DAY_OFF');
  const count = (...statuses: AttendanceStatus[]) => days.filter(({ status }) => statuses.includes(status)).length;
  return (
    <section aria-label="Attendance" className="panel p-6">
      <h2 className="text-lg font-semibold">Attendance</h2>
      {error && !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <p className="text-muted-foreground mb-3 text-xs tabular-nums">
            Last 30 days: {count('PRESENT', 'UNCLEAR')} present, {count('LATE')} late, {count('ABSENT')} absent
          </p>
          <ul tabIndex={0} aria-label="Days" className="max-h-80 divide-y overflow-y-auto text-xs">
            {days.map(({ date, status, firstAt }) => (
              <li key={date} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 tabular-nums">
                <span className="w-24">{formatDate(date)}</span>
                <StatusBadge tone={ATTENDANCE[status].tone}>{ATTENDANCE[status].label}</StatusBadge>
                {firstAt && <span className="text-muted-foreground ms-auto">{formatTime(firstAt)}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
