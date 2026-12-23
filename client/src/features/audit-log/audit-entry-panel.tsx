import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { formatDateTime } from '@/lib/format';
import type { AuditEntry } from './api';
import { actionLabel } from './audit-labels';

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function toText(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'empty';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

/** "createdAt" becomes "Created at". */
const fieldLabel = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export function AuditEntryPanel({ entry, onClose }: { entry: AuditEntry; onClose: () => void }) {
  const { before, after } = entry;
  const changed = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter(
    (key) => !before || !after || !isSame(before[key], after[key]),
  );
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="text-base font-semibold">{actionLabel(entry.action)}</SheetTitle>
          <SheetDescription>
            {entry.actorName ?? 'Nobody signed in'}, {formatDateTime(entry.createdAt)}
          </SheetDescription>
        </SheetHeader>
        <dl className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {changed.length === 0 && <p className="text-muted-foreground">No details were recorded.</p>}
          {changed.map((key) => (
            <div key={key}>
              <dt className="text-muted-foreground">{fieldLabel(key)}</dt>
              {before && after ? (
                <dd className="space-y-0.5 wrap-break-word whitespace-pre-wrap">
                  <del className="text-muted-foreground block">
                    <span className="sr-only">Before: </span>
                    {toText(before[key])}
                  </del>
                  <ins className="block font-medium no-underline">
                    <span className="sr-only">After: </span>
                    {toText(after[key])}
                  </ins>
                </dd>
              ) : (
                <dd className="font-medium wrap-break-word whitespace-pre-wrap">{toText((after ?? before)![key])}</dd>
              )}
            </div>
          ))}
          {entry.entityId && (
            <div className="border-t pt-4">
              <dt className="text-muted-foreground">Record ID</dt>
              <dd className="break-all">{entry.entityId}</dd>
            </div>
          )}
        </dl>
      </SheetContent>
    </Sheet>
  );
}
