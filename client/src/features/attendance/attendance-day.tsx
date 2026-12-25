import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { ExportMenu } from '@/components/shared/export-menu';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { DateFilter, FilterSelect } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { useCan } from '@/features/auth/current-user';
import { PersonCell } from '@/features/reports/person-cell';
import { daysAgo, formatTime } from '@/lib/format';
import { useAttendanceDay, type AttendanceDayRow, type AttendanceStatus } from './api';
import { AttendanceFilters } from './attendance-filters';
import { ATTENDANCE, ATTENDANCE_OPTIONS } from './attendance-labels';

const FILTERS = ['q', 'typeId', 'departmentId', 'status', 'date'] as const;

/** Who was present, late or absent on one day. */
export function AttendanceDay() {
  const can = useCan();
  const [params, setParams] = useTableParams({ sort: 'fullName', order: 'asc', filters: FILTERS });
  const date = params.date ?? daysAgo(0);
  const query = { ...params, date };
  const day = useAttendanceDay(query);
  const count = (...statuses: AttendanceStatus[]): string =>
    day.data
      ? day.data.counts
          .filter(({ status }) => statuses.includes(status))
          .reduce((total, row) => total + row.count, 0)
          .toLocaleString()
      : '…';

  const columns: DataColumn<AttendanceDayRow>[] = [
    {
      id: 'fullName',
      header: 'Person',
      sortable: true,
      enableHiding: false,
      isRowHeader: true,
      cell: ({ row }) => <PersonCell person={row.original} from={date} to={date} />,
    },
    { id: 'department', header: 'Department', cell: ({ row }) => row.original.departmentName },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const { label, tone } = ATTENDANCE[row.original.status];
        return <StatusBadge tone={tone}>{label}</StatusBadge>;
      },
    },
    {
      id: 'firstAt',
      header: 'First scan',
      sortable: true,
      cell: ({ row }) => row.original.firstAt && formatTime(row.original.firstAt),
    },
  ];

  return (
    <div className="space-y-5">
      <DateFilter label="Day" value={date} onChange={(value) => setParams({ date: value })} />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Present" value={count('PRESENT', 'UNCLEAR')} caption="Not counting those who were late" />
        <StatCard label="Late" value={count('LATE')} />
        <StatCard label="Absent" value={count('ABSENT')} />
        <StatCard label="Not in yet" value={count('NOT_IN')} caption="Still in time today" />
      </div>
      <DataTable
        tableId="attendance-day"
        label="Attendance of the day"
        columns={columns}
        getRowId={(row) => row.id}
        data={day.data}
        error={day.error}
        isFetching={day.isFetching}
        onRetry={() => void day.refetch()}
        params={query}
        onParamsChange={setParams}
        empty={
          params.q || params.typeId || params.departmentId || params.status
            ? { title: 'Nobody matches', description: 'Try another name or clear a filter.' }
            : {
                title: 'No attendance for this day',
                description: 'It is kept from the day working hours start, which are set under Attendance setup.',
              }
        }
        tools={can('data.export') && <ExportMenu path="/reports/attendance/day" params={query} />}
        toolbar={
          <>
            <AttendanceFilters params={params} onChange={setParams} />
            <FilterSelect
              label="Any status"
              value={params.status}
              options={ATTENDANCE_OPTIONS}
              onChange={(status) => setParams({ status })}
            />
          </>
        }
      />
    </div>
  );
}
