import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCan, type Permission } from '@/features/auth/current-user';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type PersonType = Schemas['PersonTypeDto'];
export type PersonTypeValues = Schemas['SavePersonTypeDto'];
export type FieldSetting = Schemas['FieldSettingDto'];
export type CustomField = Schemas['CustomFieldDto'];

const PERSON_TYPES_KEY = ['person-types'];

export const usePersonTypes = () =>
  useQuery({
    queryKey: PERSON_TYPES_KEY,
    queryFn: async () => (await api.get<PersonType[]>('/person-types')).data,
    staleTime: 5 * 60_000,
  });

/** Active types for which the user has this permission. */
export function usePermittedTypes(permission: Permission): PersonType[] {
  const can = useCan();
  const { data } = usePersonTypes();
  return (data ?? []).filter((type) => type.isActive && can(permission, type.id));
}

export const savePersonType = async (id: string | undefined, values: PersonTypeValues) =>
  (await (id ? api.put<PersonType>(`/person-types/${id}`, values) : api.post<PersonType>('/person-types', values)))
    .data;

export function useRefreshPersonTypes() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: PERSON_TYPES_KEY }),
      // Roles can be limited to person types and show their names
      client.invalidateQueries({ queryKey: ['roles'] }),
    ]);
}

export function useDeletePersonType() {
  const refresh = useRefreshPersonTypes();
  return useMutation({
    mutationFn: (type: PersonType) => api.delete(`/person-types/${type.id}`),
    onSuccess: (_response, type) => toast.success(`${type.pluralName} deleted`),
    onSettled: refresh,
  });
}
