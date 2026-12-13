import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TableParams } from '@/components/shared/use-table-params';
import { CARDS_KEY } from '@/features/cards/api';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type Voucher = Schemas['VoucherDto'];
export type BankDetails = Schemas['PaymentSettingsDto'];

const VOUCHERS_KEY = ['vouchers'];
const BANK_DETAILS_KEY = ['bank-details'];

export const useVouchers = (params: TableParams<'q' | 'status' | 'paidFrom' | 'paidTo'>) =>
  useQuery({
    queryKey: [...VOUCHERS_KEY, params],
    queryFn: async () => (await api.get<Schemas['VoucherPageDto']>('/vouchers', { params })).data,
    placeholderData: keepPreviousData,
  });

export function usePayVoucher() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reference }: { id: string; reference: string }) =>
      (await api.post<Voucher>(`/vouchers/${id}/pay`, { reference })).data,
    onSuccess: ({ number }) => toast.success(`${number} paid. The card is now in the print queue.`),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: VOUCHERS_KEY }),
        client.invalidateQueries({ queryKey: CARDS_KEY }),
      ]),
  });
}

export const useBankDetails = () =>
  useQuery({
    queryKey: BANK_DETAILS_KEY,
    queryFn: async () => (await api.get<BankDetails>('/settings/payments')).data,
  });

export const saveBankDetails = async (values: BankDetails) =>
  (await api.put<BankDetails>('/settings/payments', values)).data;

export function useApplyBankDetails() {
  const client = useQueryClient();
  return (details: BankDetails) => client.setQueryData(BANK_DETAILS_KEY, details);
}
