import { Code } from '@/components/shared/code';
import { Button } from '@/components/ui/button';
import { BrandLogo, BrandName } from '@/features/branding/brand';
import { PhotoOrInitials } from '@/features/people/person-photo';
import { formatDate, formatDateTime } from '@/lib/format';
import { useMyPhoto, useSignOutOfPortal, type Cardholder } from './api';
import { MyCardPanel } from './my-card';
import { MyPhoto } from './my-photo';

export function PortalHome({ cardholder }: { cardholder: Cardholder }) {
  const signOut = useSignOutOfPortal();
  const photo = useMyPhoto('current', cardholder.photo.version);
  const current = cardholder.cards.filter(({ isCurrent }) => isCurrent);
  const earlier = cardholder.cards.filter(({ isCurrent }) => !isCurrent);
  const details = [cardholder.programName, cardholder.departmentName, cardholder.sessionName].filter(Boolean);

  return (
    <div className="bg-background min-h-svh">
      <header className="bg-card border-b">
        <div className="mx-auto flex max-w-lg items-center gap-2 px-4 py-3">
          <BrandLogo className="size-7 shrink-0" />
          <BrandName className="min-w-0 flex-1 truncate font-semibold" />
          <Button variant="ghost" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        <div className="flex items-center gap-4 pb-2">
          <PhotoOrInitials photo={photo.data} name={cardholder.fullName} className="size-16 text-xl" />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold break-words">{cardholder.fullName}</h1>
            <p className="text-muted-foreground">
              {cardholder.identifierLabel} <Code>{cardholder.identifier}</Code>
            </p>
            {details.length > 0 && <p className="text-muted-foreground text-xs">{details.join(', ')}</p>}
          </div>
        </div>

        {cardholder.isBlocked && (
          <p role="alert" className="bg-destructive-soft text-destructive rounded-md px-3 py-2.5">
            You are blocked, so your card does not let you in. Please contact the card office.
          </p>
        )}
        {cardholder.cancelledRequests.map(({ id, cardTypeName, reason, cancelledAt }) => (
          <section
            key={id}
            aria-label={`Cancelled request for ${cardTypeName}`}
            className="bg-warning-soft text-warning rounded-md px-4 py-3"
          >
            <h2 className="font-semibold">Your request for a new {cardTypeName} was cancelled</h2>
            <p className="mt-1 break-words">
              {reason ? `Reason: ${reason}` : 'No reason was given. Please ask the card office.'}
            </p>
            <p className="mt-1 text-xs">{formatDateTime(cancelledAt)}</p>
          </section>
        ))}
        {current.map((card) => (
          <MyCardPanel key={card.id} card={card} cardholder={cardholder} />
        ))}
        {current.length === 0 && (
          <section className="panel p-6">
            <h2 className="text-lg font-semibold">No card yet</h2>
            <p className="text-muted-foreground mt-1">The card office requests your first card. It will show here.</p>
          </section>
        )}
        <MyPhoto cardholder={cardholder} />
        {earlier.length > 0 && (
          <section aria-labelledby="earlier" className="panel p-6">
            <h2 id="earlier" className="mb-3 text-lg font-semibold">
              Earlier cards
            </h2>
            <ul className="divide-y">
              {earlier.map((card) => (
                <li key={card.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {card.cardTypeName} <Code>{card.cardNumber}</Code>
                  </span>
                  <span className="text-muted-foreground shrink-0">{formatDate(card.createdAt.slice(0, 10))}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
