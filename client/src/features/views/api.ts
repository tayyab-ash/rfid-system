import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type View = components['schemas']['ViewDto'];
type ViewValues = components['schemas']['SaveViewDto'];

const VIEWS_KEY = ['views'];

export const useViews = (table: string) =>
  useQuery({
    queryKey: VIEWS_KEY,
    queryFn: async () => (await api.get<View[]>('/views')).data,
    select: (views) => views.filter((view) => view.table === table),
    staleTime: 5 * 60_000,
  });

export function useSaveView() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (values: ViewValues) => (await api.post<View>('/views', values)).data,
    onSuccess: ({ name }) => toast.success(`View "${name}" saved`),
    onSettled: () => client.invalidateQueries({ queryKey: VIEWS_KEY }),
  });
}

export function useDeleteView() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: View) => api.delete(`/views/${id}`),
    onSuccess: (_response, { name }) => toast.success(`View "${name}" deleted`),
    onSettled: () => client.invalidateQueries({ queryKey: VIEWS_KEY }),
  });
}
