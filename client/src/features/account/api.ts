import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type Session = components['schemas']['SessionDto'];
type SessionPage = components['schemas']['SessionPageDto'];

export const SESSIONS_KEY = ['account', 'sessions'];

export const useSessions = (params: TableParams) =>
  useQuery({
    queryKey: [...SESSIONS_KEY, params],
    queryFn: async () => (await api.get<SessionPage>('/auth/sessions', { params })).data,
    placeholderData: keepPreviousData,
  });

export function useRevokeSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/auth/sessions/${id}`),
    onSuccess: () => toast.success('Device signed out'),
    onSettled: () => client.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
}
