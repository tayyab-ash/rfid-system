import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

type ReasonDialogProps = {
  title: string;
  description: string;
  /** What is asked for. Defaults to an optional reason. */
  label?: string;
  confirmLabel: string;
  variant?: 'default' | 'destructive';
  maxLength?: number;
  isRequired?: boolean;
  isPending: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
};

/** Confirms an action and asks for a short text with it. Render it only while open. */
export function ReasonDialog({
  label = 'Reason (optional)',
  variant = 'destructive',
  maxLength = 300,
  ...props
}: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  return (
    <AlertDialog open onOpenChange={(open) => !open && props.onClose()}>
      <AlertDialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            props.onConfirm(reason);
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{props.title}</AlertDialogTitle>
            <AlertDialogDescription>{props.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="reason">{label}</FieldLabel>
            <Input
              id="reason"
              maxLength={maxLength}
              required={props.isRequired}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button type="submit" variant={variant} disabled={props.isPending}>
              {props.confirmLabel}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
