import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type AuditEntry = components['schemas']['AuditEntryDto'];
export type AuditFilter = 'q' | 'entityType' | 'actorId' | 'from' | 'to';

export const useAuditLog = (params: TableParams<AuditFilter>) =>
  useQuery({
    queryKey: ['audit-log', params],
    queryFn: async () => (await api.get<components['schemas']['AuditLogPageDto']>('/audit-log', { params })).data,
    placeholderData: keepPreviousData,
  });
