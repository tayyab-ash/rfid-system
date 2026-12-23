import { useState } from 'react';
import { Code } from '@/components/shared/code';
import { PageHeader } from '@/components/shared/page-header';
import { Pager } from '@/components/shared/pager';
import { ReasonDialog } from '@/components/shared/reason-dialog';
import { ErrorState, MessageState } from '@/components/shared/states';
import { SearchBox } from '@/components/shared/table-filters';
import { useTableParams } from '@/components/shared/use-table-params';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PersonPhoto, PhotoOrInitials } from '@/features/people/person-photo';
import { formatDateTime } from '@/lib/format';
import { useDecide, usePhotoSubmissions, useSubmittedPhoto, type PhotoSubmission } from './api';

/** Photos that cardholders sent in, each beside the one in use. */
export function PhotoApprovalsPage() {
  const [{ page, pageSize, q }, setParams] = useTableParams({
    sort: 'createdAt',
    order: 'asc',
    filters: ['q'] as const,
  });
  const submissions = usePhotoSubmissions({ page, pageSize, q });
  const { data } = submissions;
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  return (
    <>
      <PageHeader
        title="Photos to approve"
        description="Sent in by cardholders. The current photo stays in use until you approve the new one."
      />
      <div className="space-y-4">
        <SearchBox label="Search by name or ID" value={q} onChange={(text) => setParams({ q: text })} />
        {submissions.isPending && <Skeleton className="h-72" />}
        {submissions.isLoadingError && (
          <ErrorState error={submissions.error} onRetry={() => void submissions.refetch()} />
        )}
        {data?.items.length === 0 &&
          (page > 1 ? (
            <MessageState title="Nothing left on this page">
              <Button variant="outline" onClick={() => setParams({ page: 1 })}>
                Go to the first page
              </Button>
            </MessageState>
          ) : (
            <MessageState
              title={q ? 'Nothing matches' : 'No photos are waiting'}
              description={q ? 'Try another search.' : 'New ones show here as soon as they are sent.'}
            />
          ))}
        <ul aria-label="Photos to approve" className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
          {data?.items.map((submission) => (
            <Submission key={`${submission.person.id} ${submission.version}`} submission={submission} />
          ))}
        </ul>
        {pageCount > 1 && <Pager page={page} pageCount={pageCount} onChange={(next) => setParams({ page: next })} />}
      </div>
    </>
  );
}

function Submission({ submission }: { submission: PhotoSubmission }) {
  const { person, typeName, createdAt } = submission;
  const photo = useSubmittedPhoto(submission);
  const decide = useDecide(submission);
  const [isRefusing, setRefusing] = useState(false);
  const shape = 'aspect-square w-full rounded-lg text-4xl';
  return (
    <li className="panel p-6">
      <h2 className="text-lg font-semibold">{person.fullName}</h2>
      <p className="text-muted-foreground">
        {typeName} <Code>{person.identifier}</Code>
        {person.departmentName && `, ${person.departmentName}`}
      </p>
      <div className="my-4 grid grid-cols-2 gap-4">
        <figure>
          <PersonPhoto person={person} className={shape} />
          <figcaption className="text-muted-foreground mt-1 text-xs">
            {person.photoVersion ? 'In use' : 'No photo yet'}
          </figcaption>
        </figure>
        <figure>
          {photo.isError ? (
            <ErrorState error={photo.error} onRetry={() => void photo.refetch()} />
          ) : photo.data ? (
            <PhotoOrInitials photo={photo.data} name={person.fullName} className={shape} />
          ) : (
            <Skeleton className={shape} />
          )}
          <figcaption className="text-muted-foreground mt-1 text-xs">New, sent {formatDateTime(createdAt)}</figcaption>
        </figure>
      </div>
      <div className="flex gap-2">
        <Button
          // Nobody should approve what they have not seen
          disabled={!photo.data || decide.isPending}
          aria-label={`Approve the photo of ${person.fullName}`}
          onClick={() => decide.mutate(null)}
        >
          Approve
        </Button>
        <Button
          variant="outline"
          disabled={decide.isPending}
          aria-label={`Refuse the photo of ${person.fullName}`}
          onClick={() => setRefusing(true)}
        >
          Refuse
        </Button>
      </div>
      {isRefusing && (
        <ReasonDialog
          title={`Refuse the photo of ${person.fullName}?`}
          description="They get your reason by email and can send another photo."
          label="What is wrong with it?"
          confirmLabel="Refuse photo"
          isRequired
          isPending={decide.isPending}
          onConfirm={(reason) => decide.mutate(reason, { onSettled: () => setRefusing(false) })}
          onClose={() => setRefusing(false)}
        />
      )}
    </li>
  );
}
