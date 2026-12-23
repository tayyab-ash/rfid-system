const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso));

const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

export const formatTime = (iso: string): string => time.format(new Date(iso));

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

/** For calendar dates such as "2026-01-31", which have no time zone. */
export const formatDate = (iso: string): string => date.format(new Date(`${iso}T00:00:00Z`));

const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** For a month such as "2026-01". */
export const formatMonth = (yearMonth: string): string => month.format(new Date(`${yearMonth}-01T00:00:00Z`));

/** The calendar date of today, or some days before it, as "YYYY-MM-DD". */
export function daysAgo(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() - days);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

const longDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** "Monday, 14 December" */
export const formatLongDate = (iso: string): string => longDate.format(new Date(`${iso}T00:00:00Z`));

/** "8 h 30 min" */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = `${minutes % 60} min`;
  return hours > 0 ? `${hours.toLocaleString()} h ${rest}` : rest;
}
