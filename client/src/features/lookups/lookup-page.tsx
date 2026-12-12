import { useState } from 'react';
import { Plus } from 'lucide-react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { RowMenu } from '@/components/shared/row-menu';
import { StatusBadge } from '@/components/shared/status-badge';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useDeleteLookup, useLookups, type LookupItem } from './api';
import type { LookupConfig } from './config';
import { LookupForm } from './lookup-form';

/** The screen for departments, programs, levels and sessions, driven by `config`. */
export function LookupPage({ config }: { config: LookupConfig }) {
  const { path, title, singular } = config;
  const [params, setParams] = useTableParams({ sort: 'name', order: 'asc', filters: ['q', 'isActive'] as const });
  const items = useLookups(path, params);
  const remove = useDeleteLookup(path);
  const [editing, setEditing] = useState<LookupItem | 'new' | null>(null);
  const [deleting, setDeleting] = useState<LookupItem | null>(null);

  const columns: DataColumn<LookupItem>[] = [
    {
      id: 'name',
      header: 'Name',
      sortable: true,
      enableHiding: false,
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
  ];
  if (config.hasCode) columns.push({ id: 'code', header: 'Code', cell: ({ row }) => row.original.code });
  if (config.hasLevelAndDepartment) {
    columns.push(
      { id: 'level', header: 'Level', cell: ({ row }) => row.original.levelName },
      {
        id: 'department',
        header: 'Department',
        cell: ({ row }) => row.original.departmentName ?? <span className="text-muted-foreground">No department</span>,
      },
    );
  }
  columns.push(
    {
      id: 'isActive',
      header: 'Status',
      cell: ({ row }) =>
        row.original.isActive ? (
          <StatusBadge tone="success">Active</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">Inactive</StatusBadge>
        ),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      cell: ({ row }) => (
        <RowMenu label={`Actions for ${row.original.name}`}>
          <DropdownMenuItem onClick={() => setEditing(row.original)}>Edit</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(row.original)}>
            Delete
          </DropdownMenuItem>
        </RowMenu>
      ),
    },
  );

  return (
    <>
      <PageHeader
        title={title}
        description={config.description}
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Add {singular}
          </Button>
        }
      />
      <DataTable
        tableId={path}
        label={title}
        columns={columns}
        getRowId={(item) => item.id}
        data={items.data}
        error={items.error}
        isFetching={items.isFetching}
        onRetry={() => void items.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          params.q || params.isActive
            ? { title: 'Nothing matches', description: 'Try another search or clear the filter.' }
            : { title: `No ${title.toLowerCase()} yet`, description: `Add the first ${singular} to get started.` }
        }
        toolbar={
          <>
            <SearchBox label={`Search ${title.toLowerCase()}`} value={params.q} onChange={(q) => setParams({ q })} />
            <FilterSelect
              label="Active and inactive"
              value={params.isActive}
              options={[
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Inactive' },
              ]}
              onChange={(isActive) => setParams({ isActive })}
            />
          </>
        }
      />
      {editing && (
        <LookupForm config={config} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.name}?`}
        description="This cannot be undone. To keep existing records as they are, make it inactive instead."
        confirmLabel={`Delete ${singular}`}
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
