import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useRefreshPeople } from '@/features/people/api';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type PhotoSubmission = Schemas['PhotoSubmissionDto'];

const SUBMISSIONS_KEY = ['photo-submissions'];

export const usePhotoSubmissions = (params: { page: number; pageSize: number; q?: string }) =>
  useQuery({
    queryKey: [...SUBMISSIONS_KEY, params],
    queryFn: async () =>
      // Those who waited longest come first
      (await api.get<Schemas['PhotoSubmissionPageDto']>('/photo-submissions', { params: { ...params, order: 'asc' } }))
        .data,
    placeholderData: keepPreviousData,
  });

export const useSubmittedPhoto = ({ person, version }: PhotoSubmission) =>
  useQuery({
    queryKey: ['photos', person.id, version],
    queryFn: async () =>
      (
        await api.get<Blob>(`/photo-submissions/${person.id}/photo`, {
          params: { v: version },
          responseType: 'blob',
        })
      ).data,
    staleTime: Infinity,
  });

/** Approves the photo or, with a reason, refuses it. */
export function useDecide({ person, version }: PhotoSubmission) {
  const client = useQueryClient();
  const refreshPeople = useRefreshPeople();
  return useMutation({
    mutationFn: (reason: string | null) =>
      reason === null
        ? api.post(`/photo-submissions/${person.id}/approve`, { version })
        : api.post(`/photo-submissions/${person.id}/refuse`, { version, reason }),
    onSuccess: (_response, reason) =>
      toast.success(reason === null ? `Photo of ${person.fullName} approved` : `Photo of ${person.fullName} refused`),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: SUBMISSIONS_KEY }), refreshPeople()]),
  });
}
