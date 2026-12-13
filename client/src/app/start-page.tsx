import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { FullPageSpinner } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { usePersonTypes } from '@/features/person-types/api';
import { useNavigation } from './navigation';

const DashboardPage = lazy(async () => ({
  default: (await import('@/features/dashboard/dashboard-page')).DashboardPage,
}));

/** The dashboard, or the first page of someone for whom it would be empty, such as gate staff. */
export function StartPage() {
  const types = usePersonTypes();
  const [group] = useNavigation();
  const [first] = group.items;
  if (first.path === '/') {
    return (
      <Suspense fallback={<Skeleton className="h-96" />}>
        <DashboardPage />
      </Suspense>
    );
  }
  if (types.isPending) return <FullPageSpinner />;
  return <Navigate to={first.path} replace />;
}
