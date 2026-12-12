import { useRouteError } from 'react-router-dom';
import { MessageState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';

/** Shown in place of a page that failed to load or render. */
export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <MessageState title="This page could not be shown" description="Reload it to try again. Your saved work is safe.">
      <Button variant="outline" onClick={() => window.location.reload()}>
        Reload page
      </Button>
    </MessageState>
  );
}
