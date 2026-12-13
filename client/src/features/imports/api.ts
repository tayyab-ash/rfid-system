import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TableParams } from '@/components/shared/use-table-params';
import { PEOPLE_KEY } from '@/features/people/api';
import { api } from '@/lib/api/client';
import { downloadFile } from '@/lib/api/download';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type ImportJob = Schemas['ImportDto'];
export type ImportRow = Schemas['ImportRowDto'];

const jobKey = (id: string) => ['imports', id, 'job'];
/** Progress is announced live. This is for when there is no live connection. */
const POLL_MS = 5000;

export function useUploadImport(typeId: string, onProgress: (percent: number) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.set('typeId', typeId);
      body.set('file', file);
      const response = await api.post<ImportJob>('/imports', body, {
        onUploadProgress: ({ progress = 0 }) => onProgress(Math.round(progress * 100)),
      });
      return response.data;
    },
    onSuccess: (job) => client.setQueryData(jobKey(job.id), job),
    meta: { handlesError: true },
  });
}

/** Refreshes itself while the import is running. */
export const useImportJob = (id: string) =>
  useQuery({
    queryKey: jobKey(id),
    queryFn: async () => (await api.get<ImportJob>(`/imports/${id}`)).data,
    refetchInterval: ({ state }) => (state.data?.status === 'running' ? POLL_MS : false),
  });

/** `status` is part of the key, so the rows reload when the import finishes. */
export const useImportRows = (job: ImportJob, { page, pageSize, state }: TableParams<'state'>) =>
  useQuery({
    queryKey: ['imports', job.id, 'rows', job.status, page, pageSize, state],
    queryFn: async () =>
      (await api.get<Schemas['ImportRowPageDto']>(`/imports/${job.id}/rows`, { params: { page, pageSize, state } }))
        .data,
    placeholderData: keepPreviousData,
  });

export function useStartImport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.post<ImportJob>(`/imports/${id}/start`)).data,
    onSuccess: (job) => {
      client.setQueryData(jobKey(job.id), job);
      return client.invalidateQueries({ queryKey: PEOPLE_KEY, refetchType: 'none' });
    },
  });
}

export const useDiscardImport = () => useMutation({ mutationFn: (id: string) => api.delete(`/imports/${id}`) });

export const useDownloadTemplate = () =>
  useMutation({ mutationFn: (typeId: string) => downloadFile('/imports/template', { params: { typeId } }) });

export const useDownloadProblems = () =>
  useMutation({ mutationFn: (id: string) => downloadFile(`/imports/${id}/problems`) });
