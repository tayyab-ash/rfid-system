import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { useTableParams } from '@/components/shared/use-table-params';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { useRevokeSession, useSessions, type Session } from './api';
import { describeDevice } from './describe-device';

export function SessionsPage() {
  const [params, setParams] = useTableParams({ sort: 'rotatedAt', order: 'desc' });
  const [selected, setSelected] = useState<Session | null>(null);
  const sessions = useSessions(params);
  const revoke = useRevokeSession();

  const columns: DataColumn<Session>[] = [
    {
      id: 'device',
      header: 'Device',
      enableHiding: false,
      cell: ({ row }) => (
        <span className="flex items-center gap-2 font-medium">
          {describeDevice(row.original.userAgent)}
          {row.original.isCurrent && <Badge variant="secondary">This device</Badge>}
        </span>
      ),
    },
    {
      id: 'ipAddress',
      header: 'IP address',
      cell: ({ row }) => row.original.ipAddress ?? 'Unknown',
    },
    { id: 'createdAt', header: 'Signed in', sortable: true, cell: ({ row }) => formatDateTime(row.original.createdAt) },
    {
      id: 'rotatedAt',
      header: 'Last active',
      sortable: true,
      cell: ({ row }) => formatDateTime(row.original.lastActiveAt),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      cell: ({ row }) =>
        !row.original.isCurrent && (
          <div className="text-end">
            <Button variant="outline" size="sm" onClick={() => setSelected(row.original)}>
              Sign out
            </Button>
          </div>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="Signed-in devices" description="Sign out any device you don't recognize." />
      <DataTable
        tableId="sessions"
        label="Signed-in devices"
        columns={columns}
        getRowId={(session) => session.id}
        data={sessions.data}
        error={sessions.error}
        isFetching={sessions.isFetching}
        onRetry={() => void sessions.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={{ title: 'No devices on this page', description: 'Go back to the first page to see them.' }}
      />
      <ConfirmDialog
        open={!!selected}
        title="Sign out this device?"
        description={`${describeDevice(selected?.userAgent ?? null)} will need to sign in again.`}
        confirmLabel="Sign out device"
        isPending={revoke.isPending}
        onConfirm={() => selected && revoke.mutate(selected.id, { onSettled: () => setSelected(null) })}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
