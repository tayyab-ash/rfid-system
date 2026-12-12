import { CircleAlert } from 'lucide-react';

/** The error that applies to a whole form rather than one field. */
export function FormAlert({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="bg-destructive/8 text-destructive dark:bg-destructive/15 flex gap-2 rounded-md px-3 py-2 text-xs"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      {error.message}
    </div>
  );
}
