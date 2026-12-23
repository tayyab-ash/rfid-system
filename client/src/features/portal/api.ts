import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, PORTAL_SIGNED_OUT, toApiError } from '@/lib/api/client';
import { downloadFile } from '@/lib/api/download';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type Cardholder = Schemas['PortalMeDto'];
export type MyCard = Schemas['PortalCardDto'];
export type ReprintCause = Schemas['PortalReprintDto']['cause'];
export type PortalSignIn = Schemas['PortalSignInDto'];
export type PortalCodeSent = Schemas['PortalCodeSentDto'];

const PORTAL_KEY = ['portal', 'me'];
const PHOTO_KEY = ['portal', 'photo'];

/** The cardholder, or null when nobody is signed in. */
const cardholderQuery = queryOptions({
  queryKey: PORTAL_KEY,
  queryFn: async (): Promise<Cardholder | null> => {
    try {
      return (await api.get<Cardholder>('/my')).data;
    } catch (error) {
      if (toApiError(error).code === PORTAL_SIGNED_OUT) return null;
      throw error;
    }
  },
});

export const useCardholder = () => useQuery(cardholderQuery);

export const sendPortalCode = async (body: PortalSignIn) => (await api.post<PortalCodeSent>('/my/sign-in', body)).data;

export const useSendPortalCode = () =>
  useMutation({
    mutationFn: sendPortalCode,
    meta: { handlesError: true },
  });

/** On a shared computer, the photo of one person must not be shown to the next. */
const forgetPhotos = (client: QueryClient) => client.removeQueries({ queryKey: PHOTO_KEY });

export function useVerifyPortalCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (otp: string) => api.post('/my/verify-code', { otp }),
    onSuccess: () => {
      forgetPhotos(client);
      return client.fetchQuery({ ...cardholderQuery, staleTime: 0 });
    },
    meta: { handlesError: true },
  });
}

export function useSignOutOfPortal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post('/my/sign-out'),
    onSuccess: () => {
      client.setQueryData(PORTAL_KEY, null);
      forgetPhotos(client);
    },
    onError: (error) => signOutIfOver(client, error),
  });
}

/** Returns to the sign-in form when the session ended in the meantime. */
function signOutIfOver(client: QueryClient, error: Error): void {
  if (toApiError(error).code === PORTAL_SIGNED_OUT) client.setQueryData(PORTAL_KEY, null);
}

/** Every change answers with how things are now. */
function useChange<Input>(change: (input: Input) => Promise<{ data: Cardholder }>, message: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => (await change(input)).data,
    onSuccess: (cardholder) => {
      client.setQueryData(PORTAL_KEY, cardholder);
      toast.success(message);
    },
    onError: (error) => {
      signOutIfOver(client, error);
      // The card may have changed at the card office
      return client.invalidateQueries({ queryKey: PORTAL_KEY });
    },
  });
}

export const useReportLost = () =>
  useChange((cardId: string) => api.post<Cardholder>(`/my/cards/${cardId}/lost`), 'Your card no longer works');

export const useRequestReprint = () =>
  useChange(
    ({ cardId, cause }: { cardId: string; cause: ReprintCause }) =>
      api.post<Cardholder>(`/my/cards/${cardId}/reprint`, { cause }),
    'New card requested',
  );

export const useSendPhoto = () =>
  useChange((photo: File) => {
    const body = new FormData();
    body.set('file', photo);
    return api.put<Cardholder>('/my/photo', body);
  }, 'Photo sent for approval');

/** The photo in use, or the one that waits for approval. */
export const useMyPhoto = (which: 'current' | 'waiting', version: string | null) =>
  useQuery({
    queryKey: [...PHOTO_KEY, version],
    queryFn: async () =>
      (
        await api.get<Blob>(which === 'current' ? '/my/photo' : '/my/photo/waiting', {
          params: { v: version },
          responseType: 'blob',
        })
      ).data,
    enabled: version !== null,
    staleTime: Infinity,
  });

export function useDownloadVoucher() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => downloadFile(`/my/vouchers/${id}/pdf`),
    onError: (error) => signOutIfOver(client, error),
  });
}
