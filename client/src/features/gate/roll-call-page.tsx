import { Printer } from 'lucide-react';
import { BackButton } from '@/components/shared/back-button';
import { ErrorState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useBranding } from '@/features/branding/api';
import { formatDateTime } from '@/lib/format';
import { useRollCall, type Presence } from './presence-api';

/** In the order of the API, which sorts by department and name. */
function byDepartment(people: Presence[]): Map<string, Presence[]> {
  const groups = new Map<string, Presence[]>();
  for (const one of people) {
    const name = one.person.departmentName ?? 'No department';
    groups.set(name, [...(groups.get(name) ?? []), one]);
  }
  return groups;
}

/** Everyone inside, on paper, with a box to tick at the assembly point. */
export function RollCallPage() {
  const rollCall = useRollCall();
  const { data: branding } = useBranding();
  const { data } = rollCall;
  // A list fetched before is not good enough to print
  const isReady = !!data && !rollCall.isError && !rollCall.isFetching;

  return (
    <main className="mx-auto min-h-svh max-w-4xl bg-white p-6 text-sm text-black print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackButton fallback="/inside" />
        <div className="flex gap-3">
          <Button variant="outline" disabled={rollCall.isFetching} onClick={() => void rollCall.refetch()}>
            {rollCall.isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Button disabled={!isReady} onClick={() => window.print()}>
            <Printer /> Print
          </Button>
        </div>
      </div>
      {rollCall.isPending && <Skeleton className="h-96" />}
      {rollCall.isError && <ErrorState error={rollCall.error} onRetry={() => void rollCall.refetch()} />}
      {data && !rollCall.isError && (
        <>
          <h1 className="text-2xl font-semibold">Evacuation list</h1>
          <p className="mt-1">
            {branding?.name && `${branding.name}. `}
            {data.people.length.toLocaleString()} {data.people.length === 1 ? 'person' : 'people'} inside at{' '}
            {formatDateTime(data.createdAt)}
          </p>
          <p className="mt-1">
            Made from gate scans. Visitors, and anyone who came in without scanning a card, are not on it.
          </p>
          {!data.isComplete && (
            <p role="note" className="mt-3 border-2 border-black p-2 font-semibold">
              Not everyone may be on this list. It only has the types of people you are allowed to see.
            </p>
          )}
          {[...byDepartment(data.people)].map(([department, people]) => (
            <section key={department} aria-label={department} className="mt-6">
              <h2 className="mb-1 break-after-avoid text-base font-semibold">
                {department} ({people.length.toLocaleString()})
              </h2>
              <table className="w-full table-fixed border-collapse">
                <thead>
                  <tr className="border-b-2 border-black text-start">
                    <th className="w-12 py-1 text-start font-medium">Safe</th>
                    <th className="py-1 text-start font-medium">Name</th>
                    <th className="w-1/5 py-1 text-start font-medium">ID</th>
                    <th className="w-1/5 py-1 text-start font-medium">Phone</th>
                    <th className="w-1/4 py-1 text-start font-medium">Inside since</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map(({ id, person, phone, enteredAt }) => (
                    <tr key={id} className="break-inside-avoid border-b border-neutral-400">
                      <td className="py-1.5">
                        <span aria-hidden className="block size-4 border border-black" />
                      </td>
                      <td className="py-1.5 pe-2 break-words">{person.fullName}</td>
                      <td className="py-1.5 pe-2 break-words">{person.identifier}</td>
                      <td className="py-1.5 pe-2 break-words">{phone}</td>
                      <td className="py-1.5">{formatDateTime(enteredAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </>
      )}
    </main>
  );
}
