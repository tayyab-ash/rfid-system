import { useState } from 'react';
import { Code } from '@/components/shared/code';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { formatMoney } from '@/features/cards/card-labels';
import { formatDate } from '@/lib/format';
import {
  useDownloadVoucher,
  useReportLost,
  useRequestReprint,
  type Cardholder,
  type MyCard,
  type ReprintCause,
} from './api';

type Status = { label: string; tone: 'success' | 'warning' | 'info' | 'danger' | 'neutral'; text: string };

const STATUSES: Record<MyCard['status'], Status> = {
  PENDING: { label: 'Being printed', tone: 'info', text: 'Your card is waiting to be printed.' },
  PRINTED: { label: 'Being prepared', tone: 'info', text: 'Your card is printed and is being set up for the gates.' },
  ASSIGNED: { label: 'Ready to collect', tone: 'success', text: 'Collect your card from the card office.' },
  DELIVERED: { label: 'In use', tone: 'success', text: '' },
  LOST: {
    label: 'No longer works',
    tone: 'danger',
    text: 'If you found this card again, only the card office can make it work.',
  },
};

function statusOf(card: MyCard): Status {
  if (card.status === 'PENDING' && card.voucher?.status === 'PENDING') {
    return {
      label: 'Waiting for payment',
      tone: 'warning',
      text: 'Pay the fee as the voucher says. Your card is printed once the card office has recorded the payment.',
    };
  }
  if (card.isExpired && (card.status === 'DELIVERED' || card.status === 'ASSIGNED')) {
    return { label: 'Expired', tone: 'warning', text: 'This card no longer lets you in.' };
  }
  return STATUSES[card.status];
}

export function MyCardPanel({ card, cardholder }: { card: MyCard; cardholder: Cardholder }) {
  const [open, setOpen] = useState<'lost' | 'reprint' | null>(null);
  const reportLost = useReportLost();
  const download = useDownloadVoucher();
  const close = () => setOpen(null);

  const { label, tone, text } = statusOf(card);
  const unpaid = card.voucher?.status === 'PENDING' ? card.voucher : null;
  const isOver = card.status === 'LOST' || card.isExpired;
  // The page already says so to those who are blocked
  const problem = isOver && !cardholder.isBlocked ? cardholder.reprintProblem : null;

  return (
    <section aria-label={card.cardTypeName} className="panel p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{card.cardTypeName}</h2>
        <StatusBadge tone={tone}>{label}</StatusBadge>
      </div>
      {text && <p className="text-muted-foreground mt-1">{text}</p>}
      <dl className="mt-4 grid grid-cols-2 gap-4">
        <Detail label="Card number">
          <Code>{card.cardNumber}</Code>
        </Detail>
        <Detail label="Valid until">{card.validTill ? formatDate(card.validTill) : 'No end date'}</Detail>
        {unpaid && <Detail label="Fee">{formatMoney(unpaid)}</Detail>}
        {unpaid && (
          <Detail label="Voucher">
            <Code>{unpaid.number}</Code>
          </Detail>
        )}
      </dl>
      {problem && <p className="text-muted-foreground mt-4">{problem}</p>}
      <div className="mt-5 flex flex-wrap gap-2 empty:hidden">
        {unpaid && (
          <Button disabled={download.isPending} onClick={() => download.mutate(unpaid.id)}>
            {download.isPending ? 'Preparing…' : 'Download voucher'}
          </Button>
        )}
        {card.reprintCauses.length > 0 && (
          <Button variant={isOver ? 'default' : 'outline'} onClick={() => setOpen('reprint')}>
            Request a new card
          </Button>
        )}
        {card.canReportLost && (
          <Button variant="outline" onClick={() => setOpen('lost')}>
            Report lost
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={open === 'lost'}
        title="Report this card as lost?"
        description="It stops working at every gate at once. If you find it again, only the card office can make it work."
        confirmLabel="Report lost"
        isPending={reportLost.isPending}
        onConfirm={() => reportLost.mutate(card.id, { onSettled: close })}
        onClose={close}
      />
      {open === 'reprint' && <ReprintDialog card={card} currency={cardholder.currency} onClose={close} />}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="overline-label">{label}</dt>
      <dd className="mt-1 break-words tabular-nums">{children}</dd>
    </div>
  );
}

const CAUSES: Record<ReprintCause, string> = {
  LOST: 'I lost my card',
  DAMAGED: 'My card is damaged',
  EXPIRED: 'My card expired',
};

function ReprintDialog({ card, currency, onClose }: { card: MyCard; currency: string; onClose: () => void }) {
  const [cause, setCause] = useState(card.reprintCauses[0]);
  const request = useRequestReprint();
  const stillWorks = card.status === 'DELIVERED' && !card.isExpired;
  return (
    <Dialog title="Request a new card" size="md" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          request.mutate({ cardId: card.id, cause }, { onSettled: onClose });
        }}
      >
        <Field>
          <FieldLabel htmlFor="cause">Reason</FieldLabel>
          <NativeSelect
            id="cause"
            className="w-full"
            value={cause}
            onChange={(event) => setCause(event.target.value as ReprintCause)}
          >
            {card.reprintCauses.map((one) => (
              <NativeSelectOption key={one} value={one}>
                {CAUSES[one]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <p>
          {card.reprintFee > 0 ? (
            <>
              The fee is <strong>{formatMoney({ amount: card.reprintFee, currency })}</strong>. You get a voucher to pay
              it, and your card is printed after that.
            </>
          ) : (
            'There is no fee.'
          )}
        </p>
        {stillWorks && (
          <p className="bg-warning-soft text-warning rounded-md px-3 py-2.5">
            Your current card stops working as soon as you confirm, before you have the new one.
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={request.isPending}>
            {request.isPending ? 'Requesting…' : 'Request new card'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
