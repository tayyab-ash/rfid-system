import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ErrorState, FullPageSpinner } from '@/components/shared/states';
import { LiveUpdates } from '@/features/live/live-updates';
import { useMe } from './api';
import { CurrentUserContext } from './current-user';

export function RequireAuth() {
  const me = useMe();
  const { pathname, search } = useLocation();

  if (me.isPending) return <FullPageSpinner />;
  if (me.data) {
    return (
      <CurrentUserContext value={me.data}>
        <LiveUpdates />
        <Outlet />
      </CurrentUserContext>
    );
  }
  if (me.isError) {
    return (
      <main className="grid min-h-svh place-items-center p-6">
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </main>
    );
  }
  const next = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
  return <Navigate to={`/sign-in${next}`} replace />;
}
