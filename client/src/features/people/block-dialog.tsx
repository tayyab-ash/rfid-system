import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useSetBlocked } from './api';

type BlockDialogProps = { ids: string[]; title: string; onClose: () => void; onDone?: () => void };

/** Asks for a reason and blocks. Render it only while open. */
export function BlockDialog({ ids, title, onClose, onDone }: BlockDialogProps) {
  const [reason, setReason] = useState('');
  const setBlocked = useSetBlocked();
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setBlocked.mutate({ ids, blocked: true, reason }, { onSuccess: onDone, onSettled: onClose });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>Their cards stop working until you unblock them.</AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="block-reason">Reason (optional)</FieldLabel>
            <Input
              id="block-reason"
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={setBlocked.isPending}>
              Block
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
