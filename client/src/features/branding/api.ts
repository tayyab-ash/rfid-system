import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import defaultLogo from '@/assets/rfid-logo.svg';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type Branding = components['schemas']['BrandingDto'];
export type BrandingValues = components['schemas']['SaveBrandingDto'];

const BRANDING_KEY = ['branding'];

export const useBranding = () =>
  useQuery({
    queryKey: BRANDING_KEY,
    queryFn: async () => (await api.get<Branding>('/settings/branding')).data,
    staleTime: 10 * 60_000,
  });

export const logoUrl = (branding: Branding | undefined): string =>
  branding?.logoVersion ? `${api.defaults.baseURL}/settings/branding/logo?v=${branding.logoVersion}` : defaultLogo;

export const saveBranding = async (values: BrandingValues) =>
  (await api.put<Branding>('/settings/branding', values)).data;

/** Shows the new branding everywhere at once. */
export function useApplyBranding() {
  const client = useQueryClient();
  return (branding: Branding) => client.setQueryData(BRANDING_KEY, branding);
}

/** Uploads a logo, or removes it when given null. */
export function useChangeLogo() {
  const apply = useApplyBranding();
  return useMutation({
    mutationFn: async (file: File | null) => {
      if (!file) return (await api.delete<Branding>('/settings/branding/logo')).data;
      const body = new FormData();
      body.set('file', file);
      return (await api.put<Branding>('/settings/branding/logo', body)).data;
    },
    onSuccess: (branding) => {
      apply(branding);
      toast.success(branding.logoVersion ? 'Logo updated' : 'Logo removed');
    },
  });
}
