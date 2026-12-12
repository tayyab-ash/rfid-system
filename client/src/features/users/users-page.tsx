import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable, type DataColumn } from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { RowMenu } from '@/components/shared/row-menu';
import { StatusBadge } from '@/components/shared/status-badge';
import { FilterSelect, SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useCan, useCurrentUser } from '@/features/auth/current-user';
import { useRoles } from '@/features/roles/api';
import { formatDateTime } from '@/lib/format';
import { useResendInvite, useSetUserActive, useUsers, type User } from './api';
import { UserForm } from './user-form';

const STATUS = {
  active: { label: 'Active', tone: 'success' },
  invited: { label: 'Invited', tone: 'warning' },
  disabled: { label: 'Disabled', tone: 'neutral' },
} as const;
const STATUS_OPTIONS = Object.entries(STATUS).map(([value, { label }]) => ({ value, label }));

export function UsersPage() {
  const can = useCan();
  const currentUser = useCurrentUser();
  const [params, setParams] = useTableParams({
    sort: 'createdAt',
    order: 'desc',
    filters: ['q', 'status', 'roleId'] as const,
  });
  const users = useUsers(params);
  const roles = useRoles({ enabled: can('role.read') });
  const setActive = useSetUserActive();
  const resend = useResendInvite();
  /** null: closed, 'new': inviting, a user: editing */
  const [editing, setEditing] = useState<User | 'new' | null>(null);
  const [disabling, setDisabling] = useState<User | null>(null);

  const columns: DataColumn<User>[] = [
    {
      id: 'firstName',
      header: 'Name',
      sortable: true,
      enableHiding: false,
      cell: ({ row: { original: user } }) => (
        <span className="font-medium">
          {user.firstName} {user.lastName}
        </span>
      ),
    },
    { id: 'email', header: 'Email', sortable: true, cell: ({ row }) => row.original.email },
    {
      id: 'roles',
      header: 'Roles',
      cell: ({ row }) =>
        row.original.roles.map((role) => role.name).join(', ') || (
          <span className="text-muted-foreground">No roles</span>
        ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const { label, tone } = STATUS[row.original.status];
        return <StatusBadge tone={tone}>{label}</StatusBadge>;
      },
    },
    {
      id: 'lastLoginAt',
      header: 'Last sign-in',
      sortable: true,
      cell: ({ row: { original: user } }) =>
        user.lastLoginAt ? formatDateTime(user.lastLoginAt) : <span className="text-muted-foreground">Never</span>,
    },
  ];
  if (can('user.manage')) {
    columns.push({
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      cell: ({ row: { original: user } }) =>
        user.canManage && (
          <RowMenu label={`Actions for ${user.firstName} ${user.lastName}`}>
            <DropdownMenuItem onClick={() => setEditing(user)}>Edit</DropdownMenuItem>
            {user.status === 'invited' && (
              <DropdownMenuItem onClick={() => resend.mutate(user)}>Resend invite</DropdownMenuItem>
            )}
            {user.status === 'disabled' && (
              <DropdownMenuItem onClick={() => setActive.mutate({ user, isActive: true })}>Enable</DropdownMenuItem>
            )}
            {user.status !== 'disabled' && user.id !== currentUser.id && (
              <DropdownMenuItem variant="destructive" onClick={() => setDisabling(user)}>
                Disable
              </DropdownMenuItem>
            )}
          </RowMenu>
        ),
    });
  }
  const isFiltered = !!(params.q || params.status || params.roleId);

  return (
    <>
      <PageHeader
        title="Users"
        description="People who can sign in to this system."
        actions={
          can('user.manage') && (
            <Button onClick={() => setEditing('new')}>
              <UserPlus /> Invite user
            </Button>
          )
        }
      />
      <DataTable
        tableId="users"
        label="Users"
        columns={columns}
        getRowId={(user) => user.id}
        data={users.data}
        error={users.error}
        isFetching={users.isFetching}
        onRetry={() => void users.refetch()}
        params={params}
        onParamsChange={setParams}
        empty={
          isFiltered
            ? { title: 'No users match', description: 'Try another search or clear the filters.' }
            : { title: 'No users yet', description: 'Invite the first person to get started.' }
        }
        toolbar={
          <>
            <SearchBox label="Search name, email or phone" value={params.q} onChange={(q) => setParams({ q })} />
            <FilterSelect
              label="All statuses"
              value={params.status}
              options={STATUS_OPTIONS}
              onChange={(status) => setParams({ status })}
            />
            {roles.data && (
              <FilterSelect
                label="All roles"
                value={params.roleId}
                options={roles.data.roles.map((role) => ({ value: role.id, label: role.name }))}
                onChange={(roleId) => setParams({ roleId })}
              />
            )}
          </>
        }
      />
      {editing && <UserForm user={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!disabling}
        title={`Disable ${disabling?.firstName} ${disabling?.lastName}?`}
        description="They are signed out everywhere and cannot sign in until you enable them again."
        confirmLabel="Disable user"
        isPending={setActive.isPending}
        onConfirm={() =>
          disabling && setActive.mutate({ user: disabling, isActive: false }, { onSettled: () => setDisabling(null) })
        }
        onClose={() => setDisabling(null)}
      />
    </>
  );
}
