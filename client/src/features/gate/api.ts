import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];
export type GateCheck = Schemas['GateCheckDto'];
export type Scan = Schemas['ScanDto'];
export type ScanResult = Scan['result'];
export type ScanFilter = 'q' | 'result' | 'direction' | 'deviceId' | 'personId' | 'from' | 'to';
export type Device = Schemas['DeviceDto'];
export type DeviceValues = Schemas['SaveDeviceDto'];
export type DeviceKey = Schemas['DeviceKeyDto'];
export type GateRules = Schemas['GateSettingsDto'];

const SCANS_KEY = ['scans'];
const DEVICES_KEY = ['devices'];
const GATE_RULES_KEY = ['gate-rules'];

/** Give up rather than leave someone waiting at the gate. */
const CHECK_TIMEOUT_MS = 8000;

export const checkCard = async (values: Schemas['CheckCardDto']) =>
  (await api.post<GateCheck>('/scans', values, { timeout: CHECK_TIMEOUT_MS })).data;

export const useScans = (params: TableParams<ScanFilter>) =>
  useQuery({
    queryKey: [...SCANS_KEY, 'list', params],
    queryFn: async () => (await api.get<Schemas['ScanPageDto']>('/scans', { params })).data,
    placeholderData: keepPreviousData,
  });

export const useDeviceOptions = () =>
  useQuery({
    queryKey: [...SCANS_KEY, 'devices'],
    queryFn: async () => (await api.get<Schemas['DeviceOptionDto'][]>('/scans/devices')).data,
    staleTime: 5 * 60_000,
  });

export const useDevices = () =>
  useQuery({
    queryKey: DEVICES_KEY,
    queryFn: async () => (await api.get<Device[]>('/devices')).data,
  });

export const createDevice = async (values: DeviceValues) => (await api.post<DeviceKey>('/devices', values)).data;

export const updateDevice = async (id: string, values: DeviceValues) =>
  (await api.put<Device>(`/devices/${id}`, values)).data;

export function useRefreshDevices() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: DEVICES_KEY }),
      client.invalidateQueries({ queryKey: [...SCANS_KEY, 'devices'] }),
    ]);
}

export function useReplaceKey() {
  const refresh = useRefreshDevices();
  return useMutation({
    mutationFn: async (device: Device) => (await api.post<DeviceKey>(`/devices/${device.id}/key`)).data,
    onSettled: refresh,
  });
}

export function useDeleteDevice() {
  const refresh = useRefreshDevices();
  return useMutation({
    mutationFn: (device: Device) => api.delete(`/devices/${device.id}`),
    onSuccess: (_response, device) => toast.success(`${device.name} deleted`),
    onSettled: refresh,
  });
}

export const useGateRules = () =>
  useQuery({
    queryKey: GATE_RULES_KEY,
    queryFn: async () => (await api.get<GateRules>('/settings/gate')).data,
  });

export function useSaveGateRules() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (rules: GateRules) => (await api.put<GateRules>('/settings/gate', rules)).data,
    onSuccess: (rules) => {
      client.setQueryData(GATE_RULES_KEY, rules);
      toast.success('Gate rules saved');
    },
  });
}
