import { createContext, useContext } from 'react';
import type { Me } from './api';

/** Filled by RequireAuth, so screens inside it never see a missing user. */
export const CurrentUserContext = createContext<Me | null>(null);

export function useCurrentUser(): Me {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error('useCurrentUser must be used inside RequireAuth');
  return user;
}
