import { ReasonDialog } from '@/components/shared/reason-dialog';
import { useCloseCard, type Card } from './api';

const COPY = {
  lost: {
    title: 'Report this card lost?',
    description: 'It stops working at once. You can then request a reprint from the person’s page.',
    confirmLabel: 'Report lost',
  },
  cancel: {
    title: 'Cancel this request?',
    description: 'The card will not be printed. An unpaid voucher is cancelled too.',
    confirmLabel: 'Cancel request',
  },
};

type CloseCardDialogProps = { card: Card; action: 'lost' | 'cancel'; onClose: () => void };

export function CloseCardDialog({ card, action, onClose }: CloseCardDialogProps) {
  const close = useCloseCard();
  return (
    <ReasonDialog
      {...COPY[action]}
      isPending={close.isPending}
      onConfirm={(reason) => close.mutate({ id: card.id, action, reason }, { onSettled: onClose })}
      onClose={onClose}
    />
  );
}
