import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCan } from '@/features/auth/current-user';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type PersonDraft = components['schemas']['PersonDraftDto'];

const draftsKey = (typeId: string) => ['person-drafts', typeId];

/** People this user started to add and did not save yet. */
export function usePersonDrafts(typeId: string) {
  const can = useCan();
  return useQuery({
    queryKey: draftsKey(typeId),
    queryFn: async () => (await api.get<PersonDraft[]>('/person-drafts', { params: { typeId } })).data,
    enabled: can('person.manage', typeId),
  });
}

export function useDraftActions(typeId: string) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: draftsKey(typeId) });
  return {
    save: async (id: string, values: object) => {
      await api.put(`/person-drafts/${id}`, { typeId, values });
      await refresh();
    },
    remove: async (id: string) => {
      await api.delete(`/person-drafts/${id}`);
      await refresh();
    },
  };
}

/** What a draft is called in lists: the name typed so far. */
export const draftTitle = ({ values }: PersonDraft): string =>
  (typeof values.fullName === 'string' && values.fullName.trim()) || 'No name yet';
