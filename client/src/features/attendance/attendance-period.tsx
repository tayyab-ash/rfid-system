import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { ExportMenu } from '@/components/shared/export-menu';
import { DateFilter } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { useCan } from '@/features/auth/current-user';
import { PersonCell } from '@/features/reports/person-cell';
import { daysAgo } from '@/lib/format';
import { useAttendancePeriod, type AttendancePeriodRow } from './api';
import { AttendanceFilters } from './attendance-filters';

const FILTERS = ['q', 'typeId', 'departmentId', 'from', 'to'] as const;

/** On how many days each person was present, late or absent. */
export function AttendancePeriod() {
  const can = useCan();
  const [params, setParams] = useTableParams({ sort: 'absent', order: 'desc', filters: FILTERS });
  const from = params.from ?? daysAgo(29);
  const to = params.to ?? daysAgo(0);
  const query = { ...params, from, to };
  const people = useAttendancePeriod(query);

  const columns: DataColumn<AttendancePeriodRow>[] = [
    {
      id: 'fullName',
      header: 'Person',
      sortable: true,
      enableHiding: false,
      isRowHeader: true,
      cell: ({ row }) => <PersonCell person={row.original} from={from} to={to} />,
    },
    { id: 'department', header: 'Department', cell: ({ row }) => row.original.departmentName },
    { id: 'present', header: 'Present', sortable: true, cell: ({ row }) => row.original.present },
    { id: 'late', header: 'Late', sortable: true, cell: ({ row }) => row.original.late },
    { id: 'absent', header: 'Absent', sortable: true, cell: ({ row }) => row.original.absent },
    { id: 'notCounted', header: 'Not counted', cell: ({ row }) => row.original.notCounted },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <DateFilter label="From" value={from} onChange={(value) => setParams({ from: value })} />
        <DateFilter label="To" value={to} onChange={(value) => setParams({ to: value })} />
      </div>
      <p className="text-muted-foreground text-xs">
        Working days only, up to 92 days at a time. Late days are not part of the present days. “Not counted” are days
        without a usable card, without scan data, or of someone who is blocked now.
      </p>
      <DataTable
        tableId="attendance-period"
        label="Attendance over the period"
        columns={columns}
        getRowId={(row) => row.id}
        data={people.data}
        error={people.error}
        isFetching={people.isFetching}
        onRetry={() => void people.refetch()}
        params={query}
        onParamsChange={setParams}
        empty={
          params.q || params.typeId || params.departmentId
            ? { title: 'Nobody matches', description: 'Try another name or clear a filter.' }
            : {
                title: 'No attendance in this period',
                description: 'It is kept from the day working hours start, which are set under Attendance setup.',
              }
        }
        tools={can('data.export') && <ExportMenu path="/reports/attendance/period" params={query} />}
        toolbar={<AttendanceFilters params={params} onChange={setParams} />}
      />
    </div>
  );
}
