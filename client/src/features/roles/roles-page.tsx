import { Fragment, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { RowMenu } from '@/components/shared/row-menu';
import { ErrorState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useCan } from '@/features/auth/current-user';
import { useDeleteRole, useRoles, type Role, type RoleList } from './api';
import { RoleForm } from './role-form';

export function RolesPage() {
  const can = useCan();
  const roles = useRoles();
  const remove = useDeleteRole();
  const [editing, setEditing] = useState<Role | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);

  return (
    <>
      <PageHeader
        title="Roles"
        description="What each group of people can see and do. A person can have several roles."
        actions={
          can('role.manage') && (
            <Button onClick={() => setEditing('new')}>
              <Plus /> New role
            </Button>
          )
        }
      />
      {roles.isPending && <Skeleton className="h-96" />}
      {roles.isLoadingError && <ErrorState error={roles.error} onRetry={() => void roles.refetch()} />}
      {roles.data && <RoleMatrix list={roles.data} onEdit={setEditing} onDelete={setDeleting} />}

      {editing && roles.data && (
        <RoleForm role={editing === 'new' ? null : editing} list={roles.data} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.name}?`}
        description="This cannot be undone."
        confirmLabel="Delete role"
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

type RoleMatrixProps = { list: RoleList; onEdit: (role: Role) => void; onDelete: (role: Role) => void };

/** Roles as rows and permissions as columns, grouped by area. */
function RoleMatrix({ list, onEdit, onDelete }: RoleMatrixProps) {
  const canManage = useCan()('role.manage');
  return (
    <section aria-label="Roles and permissions" className="bg-card rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead rowSpan={2} className="bg-card sticky inset-s-0 z-1 min-w-52 px-3 align-bottom">
              Role
            </TableHead>
            {list.groups.map((group) => (
              <TableHead
                key={group.title}
                scope="colgroup"
                colSpan={group.permissions.length}
                className="text-muted-foreground border-s px-3"
              >
                {group.title}
              </TableHead>
            ))}
            {canManage && <TableHead rowSpan={2} aria-label="Actions" className="bg-card sticky inset-e-0" />}
          </TableRow>
          <TableRow className="hover:bg-transparent">
            {list.groups.map((group) => (
              <Fragment key={group.title}>
                {group.permissions.map((permission, index) => (
                  <TableHead
                    key={permission.key}
                    scope="col"
                    className={`h-auto max-w-32 px-3 py-2 align-bottom font-normal whitespace-normal ${index === 0 ? 'border-s' : ''}`}
                  >
                    {permission.label}
                  </TableHead>
                ))}
              </Fragment>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.roles.map((role) => (
            <TableRow key={role.id} className="group">
              <TableHead
                scope="row"
                className="bg-card group-hover:bg-muted sticky inset-s-0 h-auto max-w-72 px-3 py-2.5 whitespace-normal"
              >
                {role.name}
                <span className="text-muted-foreground block font-normal">
                  {role.userCount === 1 ? '1 person' : `${role.userCount} people`}
                </span>
              </TableHead>
              {list.groups.map((group) => (
                <Fragment key={group.title}>
                  {group.permissions.map((permission, index) => (
                    <TableCell key={permission.key} className={`px-3 ${index === 0 ? 'border-s' : ''}`}>
                      <PermissionCell role={role} permission={permission.key} personTypes={list.personTypes} />
                    </TableCell>
                  ))}
                </Fragment>
              ))}
              {canManage && (
                <TableCell className="bg-card group-hover:bg-muted sticky inset-e-0 pe-3">
                  {!role.isSuper && (
                    <RowMenu label={`Actions for ${role.name}`}>
                      <DropdownMenuItem onClick={() => onEdit(role)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        disabled={role.userCount > 0}
                        onClick={() => onDelete(role)}
                      >
                        Delete
                      </DropdownMenuItem>
                    </RowMenu>
                  )}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

type PermissionCellProps = { role: Role; permission: string; personTypes: RoleList['personTypes'] };

function PermissionCell({ role, permission, personTypes }: PermissionCellProps) {
  if (role.permissions.includes(permission)) {
    return <Check aria-label="Allowed" className="text-success size-4" />;
  }
  const limitedTo = personTypes.filter(({ id }) => role.permissions.includes(`${permission}:${id}`));
  if (limitedTo.length > 0) {
    return (
      <span className="text-success font-medium whitespace-normal">
        {limitedTo.map(({ pluralName }) => pluralName).join(', ')}
      </span>
    );
  }
  return (
    <span className="text-muted-foreground/60" aria-label="Not allowed">
      –
    </span>
  );
}
