import { useState } from 'react';
import { Plus } from 'lucide-react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { RowMenu } from '@/components/shared/row-menu';
import { ErrorState, MessageState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { usePersonTypes } from '@/features/person-types/api';
import { daysAgo, formatDate } from '@/lib/format';
import { useDeleteHoliday, useDeleteSchedule, useHolidays, useSchedules, type Holiday, type Schedule } from './api';
import { describeWeekdays } from './attendance-labels';
import { HolidayForm } from './holiday-form';
import { ScheduleForm } from './schedule-form';

export function AttendanceSetupPage() {
  return (
    <>
      <PageHeader
        title="Attendance setup"
        description="When people are expected. Attendance is worked out from the scans at the gates."
      />
      <div className="space-y-6">
        <Schedules />
        <Holidays />
      </div>
    </>
  );
}

/** Whether these hours apply today. The list has the newest of each type first. */
function ScheduleState({ schedule, all }: { schedule: Schedule; all: Schedule[] }) {
  const today = daysAgo(0);
  if (schedule.startsOn > today) return <StatusBadge tone="info">Starts later</StatusBadge>;
  const current = all.find(({ typeId, startsOn }) => typeId === schedule.typeId && startsOn <= today);
  if (current?.id !== schedule.id) return <StatusBadge tone="neutral">Ended</StatusBadge>;
  return <StatusBadge tone="success">In use</StatusBadge>;
}

function Schedules() {
  const schedules = useSchedules();
  const types = usePersonTypes();
  const remove = useDeleteSchedule();
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Schedule | null>(null);
  const nameOf = (typeId: string) => types.data?.find(({ id }) => id === typeId)?.pluralName ?? '…';

  return (
    <section aria-label="Working hours" className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div>
          <h2 className="text-lg font-semibold">Working hours</h2>
          <p className="text-muted-foreground text-xs">
            Attendance is only kept for person types with working hours. When hours change, as in Ramadan, add new ones:
            past days then stay as they were.
          </p>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus /> Add working hours
        </Button>
      </div>
      {schedules.isPending && <Skeleton className="m-4 h-24" />}
      {schedules.isLoadingError && <ErrorState error={schedules.error} onRetry={() => void schedules.refetch()} />}
      {schedules.data?.length === 0 && (
        <MessageState title="No working hours yet" description="Add them to start keeping attendance." />
      )}
      {!!schedules.data?.length && (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {['For', 'First day', 'Working days', 'Starts at', 'Grace', 'Status'].map((title) => (
                <TableHead key={title}>{title}</TableHead>
              ))}
              <TableHead aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {schedules.data.map((schedule) => {
              const isOff = schedule.weekdays.length === 0;
              return (
                <TableRow key={schedule.id} className="tabular-nums">
                  <TableCell className="font-medium">{nameOf(schedule.typeId)}</TableCell>
                  <TableCell>{formatDate(schedule.startsOn)}</TableCell>
                  <TableCell>{isOff ? 'None, attendance is off' : describeWeekdays(schedule.weekdays)}</TableCell>
                  <TableCell>{!isOff && schedule.startTime}</TableCell>
                  <TableCell>{!isOff && `${schedule.graceMinutes} min`}</TableCell>
                  <TableCell>
                    <ScheduleState schedule={schedule} all={schedules.data} />
                  </TableCell>
                  <TableCell>
                    <RowMenu label={`Actions for ${nameOf(schedule.typeId)} from ${formatDate(schedule.startsOn)}`}>
                      <DropdownMenuItem onClick={() => setEditing(schedule)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={() => setDeleting(schedule)}>
                        Delete
                      </DropdownMenuItem>
                    </RowMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {editing && (
        <ScheduleForm
          schedule={editing === 'new' ? null : editing}
          types={types.data ?? []}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete these hours for ${deleting && nameOf(deleting.typeId)}?`}
        description="This also changes the attendance of past days. To stop from today on, add hours without working days instead."
        confirmLabel="Delete working hours"
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </section>
  );
}

function Holidays() {
  const holidays = useHolidays();
  const remove = useDeleteHoliday();
  const [editing, setEditing] = useState<Holiday | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Holiday | null>(null);

  return (
    <section aria-label="Holidays" className="panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div>
          <h2 className="text-lg font-semibold">Holidays</h2>
          <p className="text-muted-foreground text-xs">Days off for everyone.</p>
        </div>
        <Button variant="outline" onClick={() => setEditing('new')}>
          <Plus /> Add holiday
        </Button>
      </div>
      {holidays.isPending && <Skeleton className="m-4 h-24" />}
      {holidays.isLoadingError && <ErrorState error={holidays.error} onRetry={() => void holidays.refetch()} />}
      {holidays.data?.length === 0 && (
        <MessageState title="No holidays yet" description="Without them, people count as absent on public holidays." />
      )}
      {!!holidays.data?.length && (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead>First day</TableHead>
              <TableHead>Last day</TableHead>
              <TableHead aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {holidays.data.map((holiday) => (
              <TableRow key={holiday.id} className="tabular-nums">
                <TableCell className="font-medium">{holiday.name}</TableCell>
                <TableCell>{formatDate(holiday.startsOn)}</TableCell>
                <TableCell>{formatDate(holiday.endsOn)}</TableCell>
                <TableCell>
                  <RowMenu label={`Actions for ${holiday.name}`}>
                    <DropdownMenuItem onClick={() => setEditing(holiday)}>Edit</DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(holiday)}>
                      Delete
                    </DropdownMenuItem>
                  </RowMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {editing && <HolidayForm holiday={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.name}?`}
        description="People who did not come on these days then count as absent."
        confirmLabel="Delete holiday"
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </section>
  );
}
