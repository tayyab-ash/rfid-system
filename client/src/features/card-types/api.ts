import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type CardType = Schemas['CardTypeDto'];
export type CardTypeValues = Schemas['SaveCardTypeDto'];

const CARD_TYPES_KEY = ['card-types'];

export const useCardTypes = () =>
  useQuery({
    queryKey: CARD_TYPES_KEY,
    queryFn: async () => (await api.get<CardType[]>('/card-types')).data,
    staleTime: 5 * 60_000,
  });

export const saveCardType = async (id: string | undefined, values: CardTypeValues) =>
  (await (id ? api.put<CardType>(`/card-types/${id}`, values) : api.post<CardType>('/card-types', values))).data;

export function useRefreshCardTypes() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: CARD_TYPES_KEY }),
      // Designs show which card types use them
      client.invalidateQueries({ queryKey: ['designs'] }),
    ]);
}

export function useDeleteCardType() {
  const refresh = useRefreshCardTypes();
  return useMutation({
    mutationFn: (type: CardType) => api.delete(`/card-types/${type.id}`),
    onSuccess: (_response, type) => toast.success(`${type.name} deleted`),
    onSettled: refresh,
  });
}
