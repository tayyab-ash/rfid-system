import { Link } from 'react-router-dom';
import { DayChart } from '@/components/shared/day-chart';
import { ErrorState } from '@/components/shared/states';
import { DateFilter } from '@/components/shared/table-filters';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/auth/current-user';
import { SCAN_RESULTS } from '@/features/gate/scan-labels';
import { daysAgo } from '@/lib/format';
import { useGateReport } from './api';
import { useReportParams } from './use-report-params';

export function GateReport() {
  const can = useCan();
  const [param, setParams] = useReportParams();
  const from = param('from') ?? daysAgo(29);
  const to = param('to') ?? daysAgo(0);
  const report = useGateReport({ from, to });
  const refused = report.data?.reasons.reduce((total, { count }) => total + count, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <DateFilter label="From" value={from} onChange={(value) => setParams({ from: value })} />
        <DateFilter label="To" value={to} onChange={(value) => setParams({ to: value })} />
      </div>
      {report.isPending && <Skeleton className="h-64" />}
      {report.isError && <ErrorState error={report.error} onRetry={() => void report.refetch()} />}
      {report.data && !report.isError && (
        <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
          <section aria-label="Checks for each day" className="bg-card min-w-0 rounded-lg border p-4">
            <DayChart
              title="Checks for each day"
              series={[
                { label: 'Allowed', color: 'bg-chart-1' },
                { label: 'Refused', color: 'bg-chart-2' },
              ]}
              days={report.data.days.map((day) => ({ date: day.date, values: [day.allowed, day.refused] }))}
            />
          </section>
          <section aria-label="Why cards were refused" className="bg-card rounded-lg border p-4">
            <h2 className="mb-2 text-sm font-semibold">Why cards were refused</h2>
            {refused === 0 && <p className="text-muted-foreground text-xs">No card was refused in this period.</p>}
            <ul className="divide-y text-xs">
              {report.data.reasons.map(({ result, count }) => (
                <li key={result} className="flex justify-between gap-3 py-2">
                  {can('scan.read') ? (
                    <Link
                      to={`/scans?result=${result}&from=${from}&to=${to}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {SCAN_RESULTS[result].label}
                    </Link>
                  ) : (
                    SCAN_RESULTS[result].label
                  )}
                  <span className="font-medium tabular-nums">{count.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
