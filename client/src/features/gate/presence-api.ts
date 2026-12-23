import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type Presence = Schemas['PresenceDto'];
export type PresenceFilter = 'q' | 'typeId' | 'departmentId';

const PRESENCE_KEY = ['presence'];

/** People drop off the list by themselves after some hours, which no scan announces. */
const REFRESH_MS = 60_000;

export const usePresence = (params: TableParams<PresenceFilter>) =>
  useQuery({
    queryKey: [...PRESENCE_KEY, 'list', params],
    queryFn: async () => (await api.get<Schemas['PresencePageDto']>('/presence', { params })).data,
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });

/** Always asks the server again, because an old list is dangerous in an evacuation. */
export const useRollCall = () =>
  useQuery({
    queryKey: [...PRESENCE_KEY, 'roll-call'],
    queryFn: async () => (await api.get<Schemas['RollCallDto']>('/presence/roll-call')).data,
    staleTime: 0,
    gcTime: 0,
  });

export const usePersonPresence = (personId: string) =>
  useQuery({
    queryKey: [...PRESENCE_KEY, 'person', personId],
    queryFn: async () => (await api.get<Schemas['PersonPresenceDto']>(`/presence/people/${personId}`)).data,
  });
