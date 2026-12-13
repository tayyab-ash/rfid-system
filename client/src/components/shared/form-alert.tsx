import { CircleAlert } from 'lucide-react';

/** The error that applies to a whole form rather than one field. */
export function FormAlert({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <div role="alert" className="bg-destructive-soft text-destructive flex gap-2 rounded-md px-3 py-2.5 text-sm">
      <CircleAlert className="size-4 shrink-0 translate-y-0.5" />
      {error.message}
    </div>
  );
}
