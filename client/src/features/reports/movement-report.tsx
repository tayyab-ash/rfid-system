import { Link } from 'react-router-dom';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { DayChart, HourChart } from '@/components/shared/day-chart';
import { ExportMenu } from '@/components/shared/export-menu';
import { ErrorState } from '@/components/shared/states';
import { DateFilter, FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/auth/current-user';
import { usePermittedTypes } from '@/features/person-types/api';
import { daysAgo, formatDuration } from '@/lib/format';
import { useMovementReport, useTimeInside, type TimeInside } from './api';

const FILTERS = ['q', 'typeId', 'from', 'to'] as const;

const SERIES = [
  { label: 'In', color: 'bg-chart-1' as const },
  { label: 'Out', color: 'bg-chart-2' as const },
];

/** People going in and out, and how long they stayed. */
export function MovementReport() {
  const can = useCan();
  const types = usePermittedTypes('report.read');
  const [params, setParams] = useTableParams({ sort: 'minutes', order: 'desc', filters: FILTERS });
  const from = params.from ?? daysAgo(29);
  const to = params.to ?? daysAgo(0);
  const query = { ...params, from, to };
  const report = useMovementReport({ from, to });
  const people = useTimeInside(query);

  const columns: DataColumn<TimeInside>[] = [
    {
      id: 'fullName',
      header: 'Person',
      sortable: true,
      enableHiding: false,
      isRowHeader: true,
      cell: ({ row: { original: person } }) => {
        const name = (
          <>
            <span className="block font-medium">{person.fullName}</span>
            <span className="text-muted-foreground block font-mono text-[0.75rem] leading-4">{person.identifier}</span>
          </>
        );
        return can('scan.read', person.typeId) ? (
          <Link
            to={`/scans?personId=${person.id}&from=${from}&to=${to}`}
            className="block underline-offset-4 hover:underline"
          >
            {name}
          </Link>
        ) : (
          name
        );
      },
    },
    { id: 'department', header: 'Department', cell: ({ row }) => row.original.departmentName },
    { id: 'visits', header: 'Visits', sortable: true, cell: ({ row }) => row.original.visits.toLocaleString() },
    {
      id: 'minutes',
      header: 'Time inside',
      sortable: true,
      cell: ({ row: { original: person } }) => (
        <>
          {formatDuration(person.minutes)}
          {person.isInside && <span className="text-muted-foreground block text-xs">Inside now, not counted yet</span>}
        </>
      ),
    },
    {
      id: 'missedExits',
      header: 'No exit scan',
      sortable: true,
      cell: ({ row }) => row.original.missedExits.toLocaleString(),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <DateFilter label="From" value={from} onChange={(value) => setParams({ from: value })} />
        <DateFilter label="To" value={to} onChange={(value) => setParams({ to: value })} />
      </div>
      {report.isPending && <Skeleton className="h-64" />}
      {report.isError && <ErrorState error={report.error} onRetry={() => void report.refetch()} />}
      {report.data && !report.isError && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-label="In and out for each day" className="panel flex min-w-0 flex-col p-4">
            <DayChart
              title="In and out for each day"
              series={SERIES}
              days={report.data.days.map(({ date, entries, exits }) => ({ date, values: [entries, exits] }))}
            />
          </section>
          <section aria-label="Busiest hours" className="panel flex min-w-0 flex-col p-4">
            <HourChart
              title="Busiest hours"
              series={SERIES}
              hours={report.data.hours.map(({ hour, entries, exits }) => ({ hour, values: [entries, exits] }))}
            />
          </section>
        </div>
      )}
      <section aria-label="Time inside for each person">
        <h2 className="text-lg font-semibold">Time inside for each person</h2>
        <p className="text-muted-foreground mb-3 text-xs">
          Visits without an exit scan are counted, but add no time, because nobody knows when they ended.
        </p>
        <DataTable
          tableId="time-inside"
          label="Time inside"
          columns={columns}
          getRowId={(person) => person.id}
          data={people.data}
          error={people.error}
          isFetching={people.isFetching}
          onRetry={() => void people.refetch()}
          params={query}
          onParamsChange={setParams}
          empty={
            params.q || params.typeId
              ? { title: 'Nobody matches', description: 'Try another name or clear a filter.' }
              : {
                  title: 'Nobody came in',
                  description: 'This needs a gate that is set to entry, or to entry and exit.',
                }
          }
          tools={can('data.export') && <ExportMenu path="/reports/time-inside" params={query} />}
          toolbar={
            <>
              <SearchBox label="Search name or ID" value={params.q} onChange={(q) => setParams({ q })} />
              {types.length > 1 && (
                <FilterSelect
                  label="All types"
                  value={params.typeId}
                  options={types.map(({ id, pluralName }) => ({ value: id, label: pluralName }))}
                  onChange={(typeId) => setParams({ typeId })}
                />
              )}
            </>
          }
        />
      </section>
    </div>
  );
}
