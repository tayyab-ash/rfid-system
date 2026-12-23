import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { BackButton } from '@/components/shared/back-button';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/auth/current-user';
import { PersonPhoto } from '@/features/people/person-photo';
import { usePersonTypes } from '@/features/person-types/api';
import { formatDateTime } from '@/lib/format';
import { useCard, useCardHistory, useDownloadVoucher, type Card } from './api';
import { CardStatus, PriorityMark } from './card-bits';
import { CARD_EVENTS, formatMoney, REPRINT_CAUSES } from './card-labels';
import { CloseCardDialog } from './close-card-dialog';
import { CorrectStatusForm } from './correct-status-form';

export function CardPage() {
  const { id = '' } = useParams();
  const card = useCard(id);
  if (card.data) return <CardDetails key={id} card={card.data} />;
  if (card.isError) return <ErrorState error={card.error} onRetry={() => void card.refetch()} />;
  return <Skeleton className="h-96" />;
}

const VOUCHER_STATUS = { PENDING: 'not paid', PAID: 'paid', CANCELLED: 'cancelled' };

function CardDetails({ card }: { card: Card }) {
  const can = useCan();
  const { data: types } = usePersonTypes();
  const downloadVoucher = useDownloadVoucher();
  const [open, setOpen] = useState<'lost' | 'cancel' | 'correct' | null>(null);
  const { person, voucher } = card;
  const typeKey = types?.find(({ id }) => id === person.typeId)?.key;
  const canRequest = can('card.request', person.typeId);

  const facts: [string, React.ReactNode][] = [
    ['Status', <CardStatus key="status" card={card} />],
    ['Card number', card.cardNumber],
    ['RFID number', card.rfidNumber],
    ['Reprint because', card.reprintCause && REPRINT_CAUSES[card.reprintCause]],
    ['Reprint fee', voucher && `${formatMoney(voucher)}, ${VOUCHER_STATUS[voucher.status]} (${voucher.number})`],
    ['Requested by', card.requestedByName],
    ['Notes', card.notes],
  ];

  return (
    <>
      <PageHeader
        media={<BackButton fallback="/cards" />}
        title={card.cardType.name}
        actions={
          <>
            {voucher && (canRequest || can('payment.manage', person.typeId)) && (
              <Button
                variant="outline"
                disabled={downloadVoucher.isPending}
                onClick={() => downloadVoucher.mutate(voucher.id)}
              >
                <FileDown /> Voucher
              </Button>
            )}
            {can('card.override', person.typeId) && (
              <Button variant="outline" onClick={() => setOpen('correct')}>
                Correct status
              </Button>
            )}
            {canRequest && card.status === 'PENDING' && (
              <Button variant="outline" onClick={() => setOpen('cancel')}>
                Cancel request
              </Button>
            )}
            {canRequest && ['PRINTED', 'ASSIGNED', 'DELIVERED'].includes(card.status) && (
              <Button variant="outline" onClick={() => setOpen('lost')}>
                Report lost
              </Button>
            )}
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <section aria-label="Details" className="panel">
          <div className="flex items-center gap-4 border-b p-6">
            <PersonPhoto person={person} className="size-16 text-xl" />
            <div>
              {typeKey && can('person.read', person.typeId) ? (
                <Link
                  to={`/people/${typeKey}/${person.id}`}
                  className="text-base font-semibold underline-offset-4 hover:underline"
                >
                  {person.fullName}
                </Link>
              ) : (
                <span className="text-base font-semibold">{person.fullName}</span>
              )}
              <p className="text-muted-foreground text-sm">
                {[person.identifier, person.departmentName].filter(Boolean).join(', ')}
              </p>
            </div>
            <div className="ms-auto">
              <PriorityMark priority={card.priority} />
            </div>
          </div>
          <dl className="divide-y text-sm">
            {facts.map(
              ([label, value]) =>
                value && (
                  <div key={label} className="grid gap-1 px-6 py-3 sm:grid-cols-[10rem_1fr]">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="min-w-0 wrap-break-word tabular-nums">{value}</dd>
                  </div>
                ),
            )}
          </dl>
        </section>
        <CardHistory id={card.id} />
      </div>
      {(open === 'lost' || open === 'cancel') && (
        <CloseCardDialog card={card} action={open} onClose={() => setOpen(null)} />
      )}
      {open === 'correct' && <CorrectStatusForm card={card} onClose={() => setOpen(null)} />}
    </>
  );
}

function CardHistory({ id }: { id: string }) {
  const history = useCardHistory(id);
  return (
    <section aria-label="History" className="panel p-6">
      <h2 className="mb-4 text-lg font-semibold">History</h2>
      {history.isPending && <Skeleton className="h-24" />}
      {history.isError && <ErrorState error={history.error} onRetry={() => void history.refetch()} />}
      <ol className="space-y-4">
        {history.data?.map((event) => (
          <li
            key={event.id}
            className="before:bg-primary relative ps-5 before:absolute before:inset-s-0 before:top-1.5 before:size-2 before:rounded-full"
          >
            <p className="font-medium">{CARD_EVENTS[event.action] ?? event.action}</p>
            {event.note && <p>{event.note}</p>}
            <p className="text-subtle text-xs">
              {event.actorName && `${event.actorName}, `}
              {formatDateTime(event.createdAt)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
