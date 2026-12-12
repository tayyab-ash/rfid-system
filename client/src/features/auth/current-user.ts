import { createContext, useContext } from 'react';
import type { components } from '@/lib/api/schema';
import type { Me } from './api';

/** Filled by RequireAuth, so screens inside it never see a missing user. */
export const CurrentUserContext = createContext<Me | null>(null);

export function useCurrentUser(): Me {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error('useCurrentUser must be used inside RequireAuth');
  return user;
}

/** Every permission the API knows, taken from its generated types. */
export type Permission = components['schemas']['SaveRoleDto']['permissions'][number];

/** For hiding what a user cannot use. The API enforces it either way. */
export function useCan(): (permission: Permission) => boolean {
  const { permissions } = useCurrentUser();
  return (permission) => permissions.includes(permission);
}
