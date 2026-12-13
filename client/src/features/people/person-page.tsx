import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FileButton } from '@/components/shared/file-button';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/auth/current-user';
import { PersonCards } from '@/features/cards/person-cards';
import type { PersonType } from '@/features/person-types/api';
import { formatDateTime } from '@/lib/format';
import { IMAGE_TYPES } from '@/lib/image-types';
import {
  useChangePhoto,
  useDeletePerson,
  usePerson,
  usePersonHistory,
  useSetBlocked,
  type Person,
  type PersonEvent,
} from './api';
import { BlockDialog } from './block-dialog';
import { displayCustomField, displayField, fieldLabel, visibleFields } from './fields';
import { PersonForm } from './person-form';
import { PersonPhoto } from './person-photo';
import { PersonState } from './person-state';
import { WithPersonType } from './with-person-type';

export function PersonPage() {
  const { id = '' } = useParams();
  return <WithPersonType permission="person.read">{(type) => <Loader key={id} id={id} type={type} />}</WithPersonType>;
}

function Loader({ id, type }: { id: string; type: PersonType }) {
  const person = usePerson(id);
  if (person.data) return <Profile person={person.data} type={type} />;
  if (person.isError) return <ErrorState error={person.error} onRetry={() => void person.refetch()} />;
  return <Skeleton className="h-96" />;
}

function Profile({ person, type }: { person: Person; type: PersonType }) {
  const can = useCan();
  const navigate = useNavigate();
  const setBlocked = useSetBlocked();
  const remove = useDeletePerson();
  const [open, setOpen] = useState<'edit' | 'block' | 'delete' | null>(null);
  const close = () => setOpen(null);
  const canManage = can('person.manage', type.id);

  const details = [
    ...visibleFields(type).map(({ field, label }) => ({ label, value: displayField(person, field) })),
    ...type.customFields.map((custom) => ({ label: custom.label, value: displayCustomField(person, custom) })),
  ];

  return (
    <>
      <PageHeader
        title={person.fullName}
        actions={
          <>
            {can('scan.read', type.id) && (
              <Link to={`/scans?personId=${person.id}`} className={buttonVariants({ variant: 'ghost' })}>
                Gate scans
              </Link>
            )}
            {can('person.delete', type.id) && (
              <Button variant="ghost" onClick={() => setOpen('delete')}>
                Delete
              </Button>
            )}
            {can('person.block', type.id) &&
              (person.state === 'blocked' ? (
                <Button
                  variant="outline"
                  disabled={setBlocked.isPending}
                  onClick={() => setBlocked.mutate({ ids: [person.id], blocked: false })}
                >
                  Unblock
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setOpen('block')}>
                  Block
                </Button>
              ))}
            {canManage && <Button onClick={() => setOpen('edit')}>Edit</Button>}
          </>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[15rem_1fr_18rem]">
        <PhotoPanel person={person} canManage={canManage} />
        <div className="space-y-6">
          {can('card.read', type.id) && <PersonCards person={person} />}
          <section aria-label="Details" className="bg-card rounded-lg border">
            <dl className="divide-y text-sm">
              <DetailRow label="Status">
                <PersonState state={person.state} />
                {person.blockReason && (
                  <span className="text-muted-foreground block text-xs">{person.blockReason}</span>
                )}
              </DetailRow>
              {details.map(({ label, value }) => (
                <DetailRow key={label} label={label}>
                  {value ?? <span className="text-muted-foreground">Not set</span>}
                </DetailRow>
              ))}
            </dl>
          </section>
        </div>
        <History personId={person.id} type={type} />
      </div>

      {open === 'edit' && <PersonForm type={type} person={person} onClose={close} />}
      {open === 'block' && <BlockDialog ids={[person.id]} title={`Block ${person.fullName}?`} onClose={close} />}
      <ConfirmDialog
        open={open === 'delete'}
        title={`Delete ${person.fullName}?`}
        description="Their details and photo are removed for good. To only stop their access, block them instead."
        confirmLabel={`Delete ${type.name.toLowerCase()}`}
        isPending={remove.isPending}
        onConfirm={() =>
          remove.mutate(person, { onSuccess: () => navigate(`/people/${type.key}`, { replace: true }), onError: close })
        }
        onClose={close}
      />
    </>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-2.5 sm:grid-cols-[10rem_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words tabular-nums">{children}</dd>
    </div>
  );
}

function PhotoPanel({ person, canManage }: { person: Person; canManage: boolean }) {
  const change = useChangePhoto(person.id);
  return (
    <section aria-label="Photo" className="max-w-60">
      <PersonPhoto person={person} className="aspect-4/5 w-full text-5xl" />
      {canManage && (
        <div className="mt-2 flex gap-2">
          <FileButton
            variant="outline"
            className="flex-1"
            accept={IMAGE_TYPES}
            disabled={change.isPending}
            onFile={(file) => change.mutate(file)}
          >
            {person.photoVersion ? 'Replace photo' : 'Add photo'}
          </FileButton>
          {person.photoVersion && (
            <Button variant="ghost" disabled={change.isPending} onClick={() => change.mutate(null)}>
              Remove
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

const EVENTS: Record<string, string> = {
  'person.created': 'Added',
  'person.updated': 'Edited',
  'person.blocked': 'Blocked',
  'person.unblocked': 'Unblocked',
  'person.photo_added': 'Photo added',
  'person.photo_removed': 'Photo removed',
};

function History({ personId, type }: { personId: string; type: PersonType }) {
  const history = usePersonHistory(personId);
  const describe = ({ changedFields }: PersonEvent) =>
    [...new Set(changedFields.map((name) => fieldLabel(type, name)))].join(', ');
  return (
    <section aria-label="History">
      <h2 className="mb-3 text-sm font-semibold">History</h2>
      {history.isPending && <Skeleton className="h-24" />}
      {history.isError && <ErrorState error={history.error} onRetry={() => void history.refetch()} />}
      <ol className="space-y-3 border-s ps-4 text-xs">
        {history.data?.map((event) => (
          <li key={event.id}>
            <p className="font-medium">{EVENTS[event.action] ?? event.action}</p>
            {event.changedFields.length > 0 && <p>{describe(event)}</p>}
            <p className="text-muted-foreground">
              {event.actorName && `${event.actorName}, `}
              {formatDateTime(event.createdAt)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
