import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { toApiError } from './client';

export const ME_KEY = ['auth', 'me'] as const;

/** Mutations that show their own error, such as forms, set `meta.handlesError`. */
declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { handlesError?: boolean };
  }
}

export function createQueryClient(): QueryClient {
  const onError = (cause: unknown) => {
    // The session is over: RequireAuth sees null and sends the user to sign in
    if (toApiError(cause).code === 'UNAUTHENTICATED') client.setQueryData(ME_KEY, null);
  };

  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({
      onError: (cause, _variables, _result, mutation) => {
        onError(cause);
        if (!mutation.meta?.handlesError) toast.error(toApiError(cause).message);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, cause) => count < 2 && [0, 502, 503, 504].includes(toApiError(cause).status),
      },
    },
  });
  return client;
}
