import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api/client';
import { ME_KEY } from '@/lib/api/query-client';
import type { components } from '@/lib/api/schema';

export type Me = components['schemas']['MeDto'];
export type OtpSent = components['schemas']['OtpSentDto'];
type SignIn = components['schemas']['SignInDto'];

/** The signed-in user, or null when nobody is signed in. */
const meQuery = queryOptions({
  queryKey: ME_KEY,
  queryFn: async (): Promise<Me | null> => {
    try {
      return (await api.get<Me>('/auth/me')).data;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
  staleTime: 5 * 60_000,
});

export const useMe = () => useQuery(meQuery);

export const useSignIn = () =>
  useMutation({
    mutationFn: async (body: SignIn) => (await api.post<OtpSent>('/auth/sign-in', body)).data,
    meta: { handlesError: true },
  });

export const useResendCode = () =>
  useMutation({
    mutationFn: async () => (await api.post<OtpSent>('/auth/resend-otp')).data,
    meta: { handlesError: true },
  });

/** Nothing one user loaded may stay in memory for the next one. */
const forgetLoadedData = (client: QueryClient) =>
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== ME_KEY[0] && queryKey[0] !== 'branding' });

export function useVerifyCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (otp: string) => api.post('/auth/verify-otp', { otp }),
    onSuccess: () => {
      // Someone else's session may have expired in this tab without signing out
      forgetLoadedData(client);
      return client.fetchQuery({ ...meQuery, staleTime: 0 });
    },
    meta: { handlesError: true },
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/auth/sign-out'),
    onSuccess: () => {
      client.setQueryData(ME_KEY, null);
      forgetLoadedData(client);
    },
  });
}

export const useForgotPassword = () =>
  useMutation({
    mutationFn: (body: components['schemas']['ForgotPasswordDto']) => api.post('/auth/forgot-password', body),
    meta: { handlesError: true },
  });
