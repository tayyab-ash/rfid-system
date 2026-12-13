import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type CardReportRow = Schemas['CardReportRowDto'];
export type CardReportQuery = {
  typeId: string;
  groupBy: 'program' | 'department' | 'session';
  cardTypeId?: string;
  programId?: string;
  departmentId?: string;
  sessionId?: string;
};

export const useCardReport = (params: CardReportQuery) =>
  useQuery({
    queryKey: ['reports', 'cards', params],
    queryFn: async () => (await api.get<CardReportRow[]>('/reports/cards', { params })).data,
    placeholderData: keepPreviousData,
  });

export const usePaymentReport = () =>
  useQuery({
    queryKey: ['reports', 'payments'],
    queryFn: async () => (await api.get<Schemas['PaymentMonthDto'][]>('/reports/payments')).data,
  });

export const useGateReport = (params: { from: string; to: string }) =>
  useQuery({
    queryKey: ['reports', 'gate', params],
    queryFn: async () => (await api.get<Schemas['GateReportDto']>('/reports/gate', { params })).data,
    placeholderData: keepPreviousData,
  });
