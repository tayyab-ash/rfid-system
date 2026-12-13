import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type Person = Schemas['PersonDto'];
export type PersonValues = Schemas['UpdatePersonDto'];
export type PersonEvent = Schemas['PersonEventDto'];
export type PersonFilter = 'q' | 'state' | 'card' | 'cardTypeId' | 'departmentId' | 'programId' | 'sessionId';

export const PEOPLE_KEY = ['people'];

export const usePeople = (typeId: string, params: TableParams<PersonFilter>) =>
  useQuery({
    queryKey: [...PEOPLE_KEY, 'list', typeId, params],
    queryFn: async () => (await api.get<Schemas['PersonPageDto']>('/people', { params: { ...params, typeId } })).data,
    placeholderData: keepPreviousData,
  });

export const usePerson = (id: string) =>
  useQuery({
    queryKey: [...PEOPLE_KEY, 'one', id],
    queryFn: async () => (await api.get<Person>(`/people/${id}`)).data,
  });

export const usePersonHistory = (id: string) =>
  useQuery({
    queryKey: [...PEOPLE_KEY, 'history', id],
    queryFn: async () => (await api.get<PersonEvent[]>(`/people/${id}/history`)).data,
  });

export type PhotoOwner = Pick<Person, 'id' | 'fullName' | 'photoVersion'>;

/** Loaded through the API client, so an expired session is refreshed first. */
export const usePhoto = ({ id, photoVersion }: PhotoOwner) =>
  useQuery({
    queryKey: ['photos', id, photoVersion],
    queryFn: async () =>
      (await api.get<Blob>(`/people/${id}/photo`, { params: { v: photoVersion }, responseType: 'blob' })).data,
    enabled: photoVersion !== null,
    staleTime: Infinity,
  });

export const createPerson = async (typeId: string, values: PersonValues) =>
  (await api.post<Person>('/people', { ...values, typeId })).data;

export const updatePerson = async (id: string, values: PersonValues) =>
  (await api.put<Person>(`/people/${id}`, values)).data;

export function useRefreshPeople() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: PEOPLE_KEY }),
      // Counts in the sidebar
      client.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
}

export function useSetBlocked() {
  const refresh = useRefreshPeople();
  return useMutation({
    mutationFn: async (body: Schemas['SetBlockedDto']) =>
      (await api.post<Schemas['BlockedCountDto']>('/people/blocked', body)).data,
    onSuccess: ({ changed }, { blocked }) => {
      const people = changed === 1 ? '1 person' : `${changed} people`;
      toast.success(`${people} ${blocked ? 'blocked' : 'unblocked'}`);
    },
    onSettled: refresh,
  });
}

export function useDeletePerson() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (person: Person) => api.delete(`/people/${person.id}`),
    onSuccess: (_response, person) => {
      toast.success(`${person.fullName} deleted`);
      client.removeQueries({ queryKey: [...PEOPLE_KEY, 'one', person.id] });
      client.removeQueries({ queryKey: [...PEOPLE_KEY, 'history', person.id] });
      return client.invalidateQueries({ queryKey: [...PEOPLE_KEY, 'list'] });
    },
  });
}

/** Uploads a photo, or removes it when given null. */
export function useChangePhoto(personId: string) {
  const refresh = useRefreshPeople();
  return useMutation({
    mutationFn: async (file: File | null) => {
      if (!file) return api.delete(`/people/${personId}/photo`);
      const body = new FormData();
      body.set('file', file);
      return api.put(`/people/${personId}/photo`, body);
    },
    onSuccess: (_response, file) => {
      toast.success(file ? 'Photo saved' : 'Photo removed');
      return refresh();
    },
  });
}
