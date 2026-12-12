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
export type Permission = components['schemas']['PermissionDto']['key'];

/**
 * A permission as given to a role: "person.read" for everyone, or
 * "person.read:<person type id>" for one person type.
 */
export type Grant = string;

/** Whether the signed-in user has exactly this grant, or a wider one. */
export function useHolds(): (grant: Grant) => boolean {
  const { permissions } = useCurrentUser();
  return (grant) => permissions.includes(grant) || permissions.includes(grant.split(':')[0]);
}

/**
 * For hiding what a user cannot use. The API enforces it either way. Without a
 * person type, it answers whether they may do this for at least one type.
 */
export function useCan(): (permission: Permission, personTypeId?: string) => boolean {
  const holds = useHolds();
  const { permissions } = useCurrentUser();
  return (permission, personTypeId) =>
    personTypeId
      ? holds(`${permission}:${personTypeId}`)
      : holds(permission) || permissions.some((grant) => grant.startsWith(`${permission}:`));
}
