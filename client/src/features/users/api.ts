import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type User = Schemas['UserDto'];
export type UserValues = Schemas['SaveUserDto'];
export type UserFilter = 'q' | 'status' | 'roleId';

const USERS_KEY = ['users'];

export const useUsers = (params: TableParams<UserFilter>) =>
  useQuery({
    queryKey: [...USERS_KEY, 'list', params],
    queryFn: async () => (await api.get<Schemas['UserPageDto']>('/users', { params })).data,
    placeholderData: keepPreviousData,
  });

/** Roles the signed-in user may give to others. */
export const useAssignableRoles = () =>
  useQuery({
    queryKey: [...USERS_KEY, 'assignable-roles'],
    queryFn: async () => (await api.get<Schemas['RoleRefDto'][]>('/users/assignable-roles')).data,
  });

export const inviteUser = async (values: UserValues) =>
  (await api.post<Schemas['InvitedUserDto']>('/users', values)).data;

export const updateUser = async (id: string, values: UserValues) => (await api.put<User>(`/users/${id}`, values)).data;

export function useRefreshUsers() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: USERS_KEY });
}

export function useSetUserActive() {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: async ({ user, isActive }: { user: User; isActive: boolean }) =>
      (await api.put<User>(`/users/${user.id}/active`, { isActive })).data,
    onSuccess: (user) => toast.success(`${user.firstName} ${user.lastName} is now ${user.status}`),
    onSettled: refresh,
  });
}

export const useResendInvite = () =>
  useMutation({
    mutationFn: (user: User) => api.post(`/users/${user.id}/invite`),
    onSuccess: (_response, user) => toast.success(`Invite sent to ${user.email}`),
  });
