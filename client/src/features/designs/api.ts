import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCan } from '@/features/auth/current-user';
import { api } from '@/lib/api/client';
import { downloadFile } from '@/lib/api/download';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type Design = Schemas['DesignDto'];
export type DesignValues = Schemas['UpdateDesignDto'];
export type DesignKind = Design['kind'];

const DESIGNS_KEY = ['designs'];

export function useDesigns() {
  const can = useCan();
  return useQuery({
    queryKey: [...DESIGNS_KEY, 'list'],
    queryFn: async () => (await api.get<Design[]>('/designs')).data,
    enabled: can('design.manage'),
  });
}

export const usePlaceholders = () =>
  useQuery({
    queryKey: [...DESIGNS_KEY, 'placeholders'],
    queryFn: async () => (await api.get<Schemas['PlaceholderGroupDto'][]>('/designs/placeholders')).data,
    staleTime: Infinity,
  });

/** A picture made by the same program that makes the PDF, so it looks the same. */
export const useDesignPreview = ({ id, updatedAt }: Design) =>
  useQuery({
    queryKey: ['design-previews', id, updatedAt],
    queryFn: async () => (await api.get<Blob>(`/designs/${id}/preview`, { responseType: 'blob' })).data,
    staleTime: 5 * 60_000,
    retry: false,
  });

function toForm(file: File, fields: Record<string, string> = {}): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  form.set('file', file);
  return form;
}

export const importDesign = async (name: string, kind: DesignKind, file: File) =>
  (await api.post<Design>('/designs', toForm(file, { name, kind }))).data;

export const updateDesign = async (id: string, values: DesignValues) =>
  (await api.put<Design>(`/designs/${id}`, values)).data;

export function useRefreshDesigns() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: DESIGNS_KEY });
}

export function useReplaceDesignFile(id: string) {
  const refresh = useRefreshDesigns();
  return useMutation({
    mutationFn: async (file: File) => (await api.put<Design>(`/designs/${id}/file`, toForm(file))).data,
    onSuccess: () => {
      toast.success('Design replaced');
      return refresh();
    },
  });
}

export function useDeleteDesign() {
  const refresh = useRefreshDesigns();
  return useMutation({
    mutationFn: (design: Design) => api.delete(`/designs/${design.id}`),
    onSuccess: (_response, design) => toast.success(`${design.name} deleted`),
    onSettled: refresh,
  });
}

export const useDownloadDesign = () => useMutation({ mutationFn: (id: string) => downloadFile(`/designs/${id}/file`) });
