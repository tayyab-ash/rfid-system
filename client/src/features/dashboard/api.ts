import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type Dashboard = components['schemas']['DashboardDto'];

/** Overviews need no updates by the second, and at a busy gate that would be many. */
const REFRESH_MS = 60_000;

export const useDashboard = () =>
  useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get<Dashboard>('/dashboard')).data,
    refetchInterval: REFRESH_MS,
  });
