import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type Role = Schemas['RoleDto'];
export type RoleList = Schemas['RoleListDto'];
export type RoleValues = Schemas['SaveRoleDto'];

const ROLES_KEY = ['roles'];

export const useRoles = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: ROLES_KEY,
    queryFn: async () => (await api.get<RoleList>('/roles')).data,
    enabled,
  });

export const saveRole = async (id: string | undefined, values: RoleValues) =>
  (await (id ? api.put<Role>(`/roles/${id}`, values) : api.post<Role>('/roles', values))).data;

export function useRefreshRoles() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ROLES_KEY }),
      // Role names and choices also appear on the users page
      client.invalidateQueries({ queryKey: ['users'] }),
    ]);
}

export function useDeleteRole() {
  const refresh = useRefreshRoles();
  return useMutation({
    mutationFn: (role: Role) => api.delete(`/roles/${role.id}`),
    onSuccess: (_response, role) => toast.success(`${role.name} deleted`),
    onSettled: refresh,
  });
}
