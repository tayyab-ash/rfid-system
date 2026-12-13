import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type LookupPath = 'departments' | 'programs' | 'program-levels' | 'academic-sessions';
export type LookupFilter = 'q' | 'isActive';

/** One shape for all these lists. Programs and departments fill in the optional parts. */
export type LookupItem = Schemas['LookupDto'] & Partial<Schemas['ProgramDto']>;
export type LookupValues = Schemas['SaveLookupDto'] & Partial<Schemas['SaveProgramDto']>;
type LookupPage = { items: LookupItem[]; total: number };

const fetchPage = async (path: LookupPath, params: object) => (await api.get<LookupPage>(`/${path}`, { params })).data;

export const useLookups = (path: LookupPath, params: TableParams<LookupFilter>) =>
  useQuery({
    queryKey: ['lookups', path, params],
    queryFn: () => fetchPage(path, params),
    placeholderData: keepPreviousData,
  });

/** Active entries, for choosing one in a form. */
export const useLookupOptions = (path: LookupPath) =>
  useQuery({
    queryKey: ['lookups', path, 'options'],
    queryFn: async () => (await fetchPage(path, { isActive: true, pageSize: 100, sort: 'name', order: 'asc' })).items,
  });

export const saveLookup = async (path: LookupPath, id: string | undefined, values: LookupValues) =>
  (await (id ? api.put<LookupItem>(`/${path}/${id}`, values) : api.post<LookupItem>(`/${path}`, values))).data;

/** Every entry, active or not, a page at a time. These lists stay short. */
export const useAllLookups = (path: LookupPath) =>
  useQuery({
    queryKey: ['lookups', path, 'all'],
    queryFn: async () => {
      const items: LookupItem[] = [];
      for (let page = 1; ; page++) {
        const result = await fetchPage(path, { page, pageSize: 100, sort: 'name', order: 'asc' });
        items.push(...result.items);
        if (result.items.length === 0 || items.length >= result.total) return items;
      }
    },
  });

export function useRefreshLookups() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['lookups'] });
}

export function useDeleteLookup(path: LookupPath) {
  const refresh = useRefreshLookups();
  return useMutation({
    mutationFn: (item: LookupItem) => api.delete(`/${path}/${item.id}`),
    onSuccess: (_response, item) => toast.success(`${item.name} deleted`),
    onSettled: refresh,
  });
}
