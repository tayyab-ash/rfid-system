import type { AttendanceStatus } from './api';

type Label = { label: string; tone: 'success' | 'warning' | 'info' | 'danger' | 'neutral' };

/** The same words as in exported files. In the order of the filter. */
export const ATTENDANCE: Record<AttendanceStatus, Label> = {
  PRESENT: { label: 'Present', tone: 'success' },
  UNCLEAR: { label: 'Present, arrival not recorded', tone: 'success' },
  LATE: { label: 'Late', tone: 'warning' },
  ABSENT: { label: 'Absent', tone: 'danger' },
  NOT_IN: { label: 'Not in yet', tone: 'info' },
  NO_CARD: { label: 'No usable card', tone: 'neutral' },
  BLOCKED: { label: 'Blocked', tone: 'neutral' },
  DAY_OFF: { label: 'Day off', tone: 'neutral' },
  NO_DATA: { label: 'No data', tone: 'neutral' },
};

export const ATTENDANCE_OPTIONS = Object.entries(ATTENDANCE).map(([value, { label }]) => ({ value, label }));

/** From Monday, which the API calls 1. */
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "Mon, Tue, Wed" */
export const describeWeekdays = (days: number[]): string => days.map((day) => WEEKDAYS[day - 1].slice(0, 3)).join(', ');
