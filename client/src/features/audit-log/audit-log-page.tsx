import { useState } from 'react';
import { X } from 'lucide-react';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { ExportMenu } from '@/components/shared/export-menu';
import { PageHeader } from '@/components/shared/page-header';
import { DateFilter, FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { useHolds } from '@/features/auth/current-user';
import { SavedViews } from '@/features/views/saved-views';
import { formatDateTime } from '@/lib/format';
import { useAuditLog, type AuditEntry } from './api';
import { AuditEntryPanel } from './audit-entry-panel';
import { actionLabel, ENTITY_OPTIONS } from './audit-labels';

const FILTERS = ['q', 'entityType', 'actorId', 'from', 'to'] as const;

export function AuditLogPage() {
  const holds = useHolds();
  const [params, setParams] = useTableParams({ sort: 'createdAt', order: 'desc', filters: FILTERS });
  const log = useAuditLog(params);
  const [opened, setOpened] = useState<AuditEntry | null>(null);

  const columns: DataColumn<AuditEntry>[] = [
    {
      id: 'createdAt',
      header: 'Time',
      sortable: true,
      enableHiding: false,
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      id: 'actor',
      header: 'User',
      cell: ({ row: { original: entry } }) =>
        entry.actorId ? (
          <button
            type="button"
            className="underline-offset-4 hover:underline"
            title="Show only this user"
            onClick={() => setParams({ actorId: entry.actorId! })}
          >
            {entry.actorName}
          </button>
        ) : (
          <span className="text-muted-foreground">Nobody signed in</span>
        ),
    },
    {
      id: 'action',
      header: 'Action',
      enableHiding: false,
      cell: ({ row: { original: entry } }) => (
        <button
          type="button"
          className="text-start font-medium underline-offset-4 hover:underline"
          onClick={() => setOpened(entry)}
        >
          {actionLabel(entry.action)}
        </button>
      ),
    },
    { id: 'ipAddress', header: 'IP address', cell: ({ row }) => row.original.ipAddress },
  ];

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every change, sign-in and export. Entries cannot be edited or deleted."
      />
      <DataTable
        tableId="audit-log"
        label="Audit log"
        columns={columns}
        getRowId={(entry) => entry.id}
        getRowAction={(entry) => () => setOpened(entry)}
        data={log.data}
        error={log.error}
        isFetching={log.isFetching}
        onRetry={() => void log.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={{ title: 'Nothing matches', description: 'Try other dates or clear a filter.' }}
        tools={
          <>
            <SavedViews table="audit-log" />
            {/* The log is about everyone, so a limited permission is not enough */}
            {holds('data.export') && <ExportMenu path="/audit-log" params={params} />}
          </>
        }
        toolbar={
          <>
            <SearchBox label="Search user, action or record ID" value={params.q} onChange={(q) => setParams({ q })} />
            <FilterSelect
              label="Everything"
              value={params.entityType}
              options={ENTITY_OPTIONS}
              onChange={(entityType) => setParams({ entityType })}
            />
            <DateFilter label="From" value={params.from} onChange={(from) => setParams({ from })} />
            <DateFilter label="To" value={params.to} onChange={(to) => setParams({ to })} />
            {params.actorId && (
              <Button variant="secondary" size="sm" onClick={() => setParams({ actorId: '' })}>
                One user only <X aria-label="Show everyone" />
              </Button>
            )}
          </>
        }
      />
      {opened && <AuditEntryPanel entry={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
