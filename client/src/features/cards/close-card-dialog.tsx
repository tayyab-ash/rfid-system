import { ReasonDialog } from '@/components/shared/reason-dialog';
import { useCloseCard, type Card } from './api';

const COPY = {
  lost: {
    title: 'Report this card lost?',
    label: 'Reason (optional)',
    isRequired: false,
    description: 'It stops working at once. You can then request a reprint from the person’s page.',
    confirmLabel: 'Report lost',
  },
  cancel: {
    title: 'Cancel this request?',
    label: 'Reason, shown to the cardholder',
    isRequired: true,
    description:
      'The card will not be printed. An unpaid voucher is cancelled too. Cardholders who can use the self-service portal see your reason there and get it by email.',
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
