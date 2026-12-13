import { ReasonDialog } from '@/components/shared/reason-dialog';
import { useSetBlocked } from './api';

type BlockDialogProps = { ids: string[]; title: string; onClose: () => void; onDone?: () => void };

/** Asks for a reason and blocks. Render it only while open. */
export function BlockDialog({ ids, title, onClose, onDone }: BlockDialogProps) {
  const setBlocked = useSetBlocked();
  return (
    <ReasonDialog
      title={title}
      description="Their cards stop working until you unblock them."
      confirmLabel="Block"
      isPending={setBlocked.isPending}
      onConfirm={(reason) =>
        setBlocked.mutate({ ids, blocked: true, reason }, { onSuccess: onDone, onSettled: onClose })
      }
      onClose={onClose}
    />
  );
}
