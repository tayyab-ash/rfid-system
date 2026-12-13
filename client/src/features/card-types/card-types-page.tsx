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
import { useCardTypes, useDeleteCardType, type CardType } from './api';
import { CardTypeForm } from './card-type-form';

export function CardTypesPage() {
  const cardTypes = useCardTypes();
  const { data: personTypes } = usePersonTypes();
  const remove = useDeleteCardType();
  const [editing, setEditing] = useState<CardType | 'new' | null>(null);
  const [deleting, setDeleting] = useState<CardType | null>(null);

  return (
    <>
      <PageHeader
        title="Card types"
        description="Which cards people can get, how they look and what a reprint costs."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Add card type
          </Button>
        }
      />
      {cardTypes.isPending && <Skeleton className="h-40" />}
      {cardTypes.isLoadingError && <ErrorState error={cardTypes.error} onRetry={() => void cardTypes.refetch()} />}
      {cardTypes.data && (
        <section aria-label="Card types" className="bg-card rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {['Name', 'For', 'Design', 'Reprint fee', 'Status'].map((title) => (
                  <TableHead key={title} className="px-3">
                    {title}
                  </TableHead>
                ))}
                <TableHead aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {cardTypes.data.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6}>
                    <MessageState title="No card types yet" description="Add one so that cards can be requested." />
                  </TableCell>
                </TableRow>
              )}
              {cardTypes.data.map((type) => (
                <TableRow key={type.id}>
                  <TableCell className="px-3 font-medium">{type.name}</TableCell>
                  <TableCell className="px-3">
                    {personTypes?.find(({ id }) => id === type.personTypeId)?.pluralName}
                  </TableCell>
                  <TableCell className="px-3">
                    {type.designName ?? <span className="text-warning font-medium">Needed before printing</span>}
                  </TableCell>
                  <TableCell className="px-3 tabular-nums">
                    {type.reprintFee > 0 ? type.reprintFee.toLocaleString() : 'Free'}
                  </TableCell>
                  <TableCell className="px-3">
                    <StatusBadge tone={type.isActive ? 'success' : 'neutral'}>
                      {type.isActive ? 'Active' : 'Inactive'}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="px-3">
                    <RowMenu label={`Actions for ${type.name}`}>
                      <DropdownMenuItem onClick={() => setEditing(type)}>Edit</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={() => setDeleting(type)}>
                        Delete
                      </DropdownMenuItem>
                    </RowMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
      {editing && <CardTypeForm cardType={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.name}?`}
        description="Only possible while there are no cards of this type. This cannot be undone."
        confirmLabel="Delete card type"
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting, { onSettled: () => setDeleting(null) })}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
