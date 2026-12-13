import { useQuery } from '@tanstack/react-query';
import { useCan } from '@/features/auth/current-user';
import { CARDS_KEY } from '@/features/cards/api';
import { PEOPLE_KEY } from '@/features/people/api';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];

const MIN_LENGTH = 2;
const RESULTS = 5;

/** The best matches among people and cards, as far as the user may see them. */
export function useQuickSearch(q: string) {
  const can = useCan();
  const params = { q, pageSize: RESULTS };
  const isLongEnough = q.length >= MIN_LENGTH;
  const people = useQuery({
    queryKey: [...PEOPLE_KEY, 'search', params],
    queryFn: async () => (await api.get<Schemas['PersonPageDto']>('/people', { params })).data.items,
    enabled: isLongEnough && can('person.read'),
  });
  const cards = useQuery({
    queryKey: [...CARDS_KEY, 'search', params],
    queryFn: async () => (await api.get<Schemas['CardPageDto']>('/cards', { params })).data.items,
    enabled: isLongEnough && can('card.read'),
  });
  return {
    people: people.data ?? [],
    cards: cards.data ?? [],
    isSearching: people.isFetching || cards.isFetching,
    error: people.error ?? cards.error,
  };
}
