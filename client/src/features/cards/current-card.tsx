import { PersonPhoto } from '@/features/people/person-photo';
import type { Card } from './api';
import { PriorityMark } from './card-bits';

/** The card being worked on, large enough to compare with the one in hand. */
export function CurrentCard({ card, children }: { card: Card; children: React.ReactNode }) {
  const { person } = card;
  const facts = [
    ['Card', card.cardType.name + (card.reprintCause ? ', reprint' : '')],
    ['Card number', card.cardNumber],
    ['Department', person.departmentName],
    ['RFID number', card.rfidNumber],
  ].filter((fact): fact is [string, string] => !!fact[1]);
  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      <PersonPhoto person={person} className="aspect-square w-36 self-start rounded-lg text-4xl" />
      <div className="min-w-0 flex-1 space-y-5">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
            {person.fullName} <PriorityMark priority={card.priority} />
          </h2>
          <p className="text-muted-foreground mt-0.5 font-mono text-xs">{person.identifier}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </div>
  );
}
