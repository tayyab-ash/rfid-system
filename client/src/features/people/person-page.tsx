import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { BackButton } from '@/components/shared/back-button';
import { Code } from '@/components/shared/code';
import { FileButton } from '@/components/shared/file-button';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PersonAttendance } from '@/features/attendance/person-attendance';
import { useCan } from '@/features/auth/current-user';
import { PersonCardStatus } from '@/features/cards/card-bits';
import { PersonCards } from '@/features/cards/person-cards';
import { PersonPresence } from '@/features/gate/person-presence';
import type { PersonType } from '@/features/person-types/api';
import { formatDateTime } from '@/lib/format';
import { IMAGE_TYPES } from '@/lib/image-types';
import {
  useChangePhoto,
  useDeletePerson,
  usePerson,
  usePersonHistory,
  usePhoto,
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

// Loaded only when someone crops a photo
const CropPhotoDialog = lazy(async () => ({ default: (await import('./crop-photo-dialog')).CropPhotoDialog }));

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
        isBand
        media={
          <>
            <BackButton fallback={`/people/${type.key}`} />
            <PersonPhoto person={person} className="size-14 text-lg" />
          </>
        }
        title={person.fullName}
        badge={can('card.read', type.id) ? <PersonCardStatus person={person} /> : <PersonState state={person.state} />}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <Code>{person.identifier}</Code>
            {[person.designation ?? person.programName, person.departmentName].filter(Boolean).join(' · ')}
          </span>
        }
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
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section aria-label="Details" className="panel p-6">
            <h2 className="mb-4 text-lg font-semibold">Details</h2>
            {person.blockReason && (
              <p className="bg-destructive-soft text-destructive mb-5 rounded-md px-3 py-2">
                Blocked: {person.blockReason}
              </p>
            )}
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
              {details.map(({ label, value }) => (
                <div key={label} className="min-w-0">
                  <dt className="overline-label">{label}</dt>
                  <dd className="mt-1 break-words tabular-nums">
                    {value ?? <span className="text-subtle">Not set</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          {can('card.read', type.id) && <PersonCards person={person} />}
        </div>
        <div className="space-y-6">
          <PhotoPanel person={person} canManage={canManage} />
          {can('scan.read', type.id) && <PersonPresence personId={person.id} />}
          {can('report.read', type.id) && <PersonAttendance personId={person.id} />}
          <History personId={person.id} type={type} />
        </div>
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

function PhotoPanel({ person, canManage }: { person: Person; canManage: boolean }) {
  const change = useChangePhoto(person.id);
  const current = usePhoto(person);
  const [cropping, setCropping] = useState<Blob | null>(null);
  return (
    <section aria-label="Photo" className="panel p-6">
      <h2 className="mb-4 text-lg font-semibold">Photo</h2>
      <PersonPhoto person={person} className="mx-auto aspect-square w-full max-w-52 rounded-lg text-5xl" />
      {canManage && (
        <div className="mt-4 flex gap-2">
          <FileButton
            variant="outline"
            className="flex-1"
            accept={IMAGE_TYPES}
            disabled={change.isPending}
            onFile={setCropping}
          >
            {person.photoVersion ? 'Replace' : 'Add photo'}
          </FileButton>
          {current.data && (
            <Button variant="outline" disabled={change.isPending} onClick={() => setCropping(current.data)}>
              Crop
            </Button>
          )}
          {person.photoVersion && (
            <Button variant="ghost" disabled={change.isPending} onClick={() => change.mutate(null)}>
              Remove
            </Button>
          )}
        </div>
      )}
      {cropping && (
        <Suspense fallback={null}>
          <CropPhotoDialog
            image={cropping}
            isSaving={change.isPending}
            onSave={(photo) => change.mutate(photo, { onSuccess: () => setCropping(null) })}
            onClose={() => setCropping(null)}
          />
        </Suspense>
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
  'person.photo_submitted': 'New photo sent for approval',
  'person.photo_approved': 'New photo approved',
  'person.photo_refused': 'New photo refused',
};

function History({ personId, type }: { personId: string; type: PersonType }) {
  const history = usePersonHistory(personId);
  const describe = ({ changedFields }: PersonEvent) =>
    [...new Set(changedFields.map((name) => fieldLabel(type, name)))].join(', ');
  return (
    <section aria-label="History" className="panel p-6">
      <h2 className="mb-4 text-lg font-semibold">History</h2>
      {history.isPending && <Skeleton className="h-24" />}
      {history.isError && <ErrorState error={history.error} onRetry={() => void history.refetch()} />}
      <ol className="space-y-4">
        {history.data?.map((event) => (
          <li
            key={event.id}
            className="before:bg-primary relative ps-5 before:absolute before:start-0 before:top-1.5 before:size-2 before:rounded-full"
          >
            <p className="font-medium">{EVENTS[event.action] ?? event.action}</p>
            {event.changedFields.length > 0 && <p>{describe(event)}</p>}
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
