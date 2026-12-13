import { queryOptions, useQuery } from '@tanstack/react-query';
import { useCan } from '@/features/auth/current-user';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type Dashboard = components['schemas']['DashboardDto'];

/** Overviews need no updates by the second, and at a busy gate that would be many. */
const REFRESH_MS = 60_000;

const dashboardQuery = queryOptions({
  queryKey: ['dashboard'],
  queryFn: async () => (await api.get<Dashboard>('/dashboard')).data,
});

export const useDashboard = () => useQuery({ ...dashboardQuery, refetchInterval: REFRESH_MS });

/** How many people of each type there are, by the key of the type. */
export function usePeopleCounts() {
  const can = useCan();
  return useQuery({
    ...dashboardQuery,
    select: ({ people }) => Object.fromEntries((people ?? []).map(({ key, total }) => [key, total])),
    enabled: can('person.read'),
    staleTime: 5 * 60_000,
  });
}
