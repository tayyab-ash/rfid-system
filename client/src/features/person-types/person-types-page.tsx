import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { RowMenu } from '@/components/shared/row-menu';
import { ErrorState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { buttonVariants } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useRowClick } from '@/components/shared/use-row-click';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDeletePersonType, usePersonTypes, type PersonType } from './api';

export function PersonTypesPage() {
  const navigate = useNavigate();
  const rowClick = useRowClick();
  const types = usePersonTypes();
  const remove = useDeletePersonType();
  const [deleting, setDeleting] = useState<PersonType | null>(null);

  return (
    <>
      <PageHeader
        title="Person types"
        description="The kinds of people who get cards, and what you record about them."
        actions={
          <Link to="/person-types/new" className={buttonVariants()}>
            <Plus /> Add person type
          </Link>
        }
      />
      {types.isPending && <Skeleton className="h-40" />}
      {types.isLoadingError && <ErrorState error={types.error} onRetry={() => void types.refetch()} />}
      {types.data && (
        <section aria-label="Person types" className="panel">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Fields</TableHead>
                <TableHead>Status</TableHead>
                <TableHead aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.data.map((type) => {
                const labels = [...type.fields.filter(({ use }) => use !== 'hidden'), ...type.customFields].map(
                  ({ label }) => label,
                );
                return (
                  <TableRow key={type.id} {...rowClick(`/person-types/${type.id}`)}>
                    <TableCell className="font-medium">
                      <Link to={`/person-types/${type.id}`} className="underline-offset-4 hover:underline">
                        {type.pluralName}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-xl px-3 whitespace-normal">
                      {labels.join(', ')}
                    </TableCell>
                    <TableCell>
                      {type.isActive ? (
                        <StatusBadge tone="success">Active</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">Inactive</StatusBadge>
                      )}
                    </TableCell>
                    <TableCell>
                      <RowMenu label={`Actions for ${type.pluralName}`}>
                        <DropdownMenuItem onClick={() => void navigate(`/person-types/${type.id}`)}>
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onClick={() => setDeleting(type)}>
                          Delete
                        </DropdownMenuItem>
                      </RowMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>
      )}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.pluralName}?`}
        description="Only possible while there is nobody of this type. This cannot be undone."
        confirmLabel="Delete person type"
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
