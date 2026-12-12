import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api/client';

export function FullPageSpinner() {
  return (
    <div role="status" aria-label="Loading" className="grid min-h-svh place-items-center">
      <Loader2 className="text-muted-foreground size-6 animate-spin" />
    </div>
  );
}

type StateProps = { title: string; description?: string; children?: React.ReactNode };

/** Used for empty lists, missing pages and refused access. */
export function MessageState({ title, description, children }: StateProps) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-1 px-4 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="text-muted-foreground text-xs">{description}</p>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { message, requestId } = toApiError(error);
  return (
    <MessageState title={message} description={requestId && `Reference: ${requestId}`}>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </MessageState>
  );
}
