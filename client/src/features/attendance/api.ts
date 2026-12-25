import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { TableParams } from '@/components/shared/use-table-params';
import { api } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { daysAgo } from '@/lib/format';

type Schemas = components['schemas'];
export type AttendanceDayRow = Schemas['AttendanceDayRowDto'];
export type AttendanceStatus = AttendanceDayRow['status'];
export type AttendancePeriodRow = Schemas['AttendancePeriodRowDto'];
export type Schedule = Schemas['ScheduleDto'];
export type ScheduleValues = Schemas['SaveScheduleDto'];
export type Holiday = Schemas['HolidayDto'];
export type HolidayValues = Schemas['SaveHolidayDto'];

/** New hours or holidays change every report, so all of it shares one key. */
const ATTENDANCE_KEY = ['attendance'];

/** People keep arriving, and time alone makes someone late. */
const REFRESH_MS = 60_000;

export const useAttendanceDay = (params: TableParams<'q' | 'typeId' | 'departmentId' | 'status'> & { date: string }) =>
  useQuery({
    queryKey: [...ATTENDANCE_KEY, 'day', params],
    queryFn: async () => (await api.get<Schemas['AttendanceDayDto']>('/reports/attendance/day', { params })).data,
    placeholderData: keepPreviousData,
    refetchInterval: params.date === daysAgo(0) && REFRESH_MS,
  });

export const useAttendancePeriod = (
  params: TableParams<'q' | 'typeId' | 'departmentId'> & { from: string; to: string },
) =>
  useQuery({
    queryKey: [...ATTENDANCE_KEY, 'period', params],
    queryFn: async () => (await api.get<Schemas['AttendancePeriodDto']>('/reports/attendance/period', { params })).data,
    placeholderData: keepPreviousData,
  });

export const usePersonAttendance = (personId: string, params: { from: string; to: string }) =>
  useQuery({
    queryKey: [...ATTENDANCE_KEY, 'person', personId, params],
    queryFn: async () =>
      (await api.get<Schemas['AttendancePersonDayDto'][]>(`/reports/attendance/people/${personId}`, { params })).data,
  });

export const useSchedules = () =>
  useQuery({
    queryKey: [...ATTENDANCE_KEY, 'schedules'],
    queryFn: async () => (await api.get<Schedule[]>('/attendance-schedules')).data,
  });

export const useHolidays = () =>
  useQuery({
    queryKey: [...ATTENDANCE_KEY, 'holidays'],
    queryFn: async () => (await api.get<Holiday[]>('/holidays')).data,
  });

export const saveSchedule = async (id: string | undefined, values: ScheduleValues) =>
  (
    await (id
      ? api.put<Schedule>(`/attendance-schedules/${id}`, values)
      : api.post<Schedule>('/attendance-schedules', values))
  ).data;

export const saveHoliday = async (id: string | undefined, values: HolidayValues) =>
  (await (id ? api.put<Holiday>(`/holidays/${id}`, values) : api.post<Holiday>('/holidays', values))).data;

export function useRefreshAttendance() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ATTENDANCE_KEY });
}

export function useDeleteSchedule() {
  const refresh = useRefreshAttendance();
  return useMutation({
    mutationFn: (schedule: Schedule) => api.delete(`/attendance-schedules/${schedule.id}`),
    onSuccess: () => toast.success('Working hours deleted'),
    onSettled: refresh,
  });
}

export function useDeleteHoliday() {
  const refresh = useRefreshAttendance();
  return useMutation({
    mutationFn: (holiday: Holiday) => api.delete(`/holidays/${holiday.id}`),
    onSuccess: (_response, holiday) => toast.success(`${holiday.name} deleted`),
    onSettled: refresh,
  });
}
