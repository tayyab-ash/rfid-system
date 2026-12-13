import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api/client';
import { downloadFile } from '@/lib/api/download';
import type { components, operations } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type Card = Schemas['CardDto'];
export type CardEvent = Schemas['CardEventDto'];
export type CardQuery = Partial<operations['listCards']['parameters']['query']>;
export type CardFilter = 'q' | 'status' | 'kind' | 'priority' | 'cardTypeId' | 'departmentId';
export type RequestCardValues = Schemas['RequestCardDto'];

export const CARDS_KEY = ['cards'];

export const useCards = (params: object, { enabled = true } = {}) =>
  useQuery({
    queryKey: [...CARDS_KEY, 'list', params],
    queryFn: async () => (await api.get<Schemas['CardPageDto']>('/cards', { params })).data,
    placeholderData: keepPreviousData,
    enabled,
  });

export const useCard = (id: string) =>
  useQuery({
    queryKey: [...CARDS_KEY, 'one', id],
    queryFn: async () => (await api.get<Card>(`/cards/${id}`)).data,
  });

export const useCardHistory = (id: string) =>
  useQuery({
    queryKey: [...CARDS_KEY, 'history', id],
    queryFn: async () => (await api.get<CardEvent[]>(`/cards/${id}/history`)).data,
  });

export type QueueCounts = Schemas['QueueCountsDto'];

export const useQueueCounts = () =>
  useQuery({
    queryKey: [...CARDS_KEY, 'queues'],
    queryFn: async () => (await api.get<QueueCounts>('/cards/queues')).data,
  });

/** Cards and payments depend on each other, so both are loaded again. */
export function useRefreshCards() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: CARDS_KEY }),
      client.invalidateQueries({ queryKey: ['vouchers'] }),
      // The people list shows the status of each one's card
      client.invalidateQueries({ queryKey: ['people'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
}

export const requestCard = async (values: RequestCardValues) => (await api.post<Card>('/cards', values)).data;

export const assignRfid = async (id: string, body: Schemas['AssignRfidDto']) =>
  (await api.post<Card>(`/cards/${id}/rfid`, body)).data;

export const deliverCard = async (id: string, body: Schemas['DeliverCardDto']) =>
  (await api.post<Card>(`/cards/${id}/deliver`, body)).data;

export const overrideCard = async (id: string, body: Schemas['OverrideCardDto']) =>
  (await api.post<Card>(`/cards/${id}/status`, body)).data;

/** Reports a card lost, or cancels a request. */
export function useCloseCard() {
  const refresh = useRefreshCards();
  return useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: 'lost' | 'cancel'; reason: string }) =>
      (await api.post<Card>(`/cards/${id}/${action}`, { reason })).data,
    onSuccess: (_card, { action }) => toast.success(action === 'lost' ? 'Card reported lost' : 'Request cancelled'),
    onSettled: refresh,
  });
}

export function useDownloadPrintFile() {
  const refresh = useRefreshCards();
  return useMutation({
    mutationFn: (ids: string[]) => downloadFile('/cards/print-file', { method: 'POST', data: { ids } }),
    onSettled: refresh,
  });
}

export function useMarkPrinted() {
  const refresh = useRefreshCards();
  return useMutation({
    mutationFn: async (ids: string[]) => (await api.post<Schemas['ChangedCountDto']>('/cards/printed', { ids })).data,
    onSuccess: ({ changed }, ids) => {
      const skipped = ids.length - changed;
      toast.success(`${changed === 1 ? '1 card' : `${changed} cards`} marked as printed`);
      if (skipped > 0) toast.warning(`${skipped} had already changed and were left as they are`);
    },
    onSettled: refresh,
  });
}

export const useDownloadVoucher = () =>
  useMutation({ mutationFn: (voucherId: string) => downloadFile(`/vouchers/${voucherId}/pdf`) });
