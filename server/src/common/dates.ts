import { ENV } from '../config/env.config';

// Calendar dates (birthdays, expiry) are handled as "YYYY-MM-DD" text. They
// have no time or zone, and a Date object would invite off-by-one-day bugs.

const pad = (value: number): string => String(value).padStart(2, '0');

function toIsoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return isReal && year >= 1900 && year <= 2200
    ? `${year}-${pad(month)}-${pad(day)}`
    : null;
}

/**
 * Reads a date as people write it: 2026-01-31, 2026/1/31, 31/01/2026,
 * 31-1-2026 or 31.01.2026. Day comes before month. Null when it is not one.
 */
export function parseDate(value: string | Date): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // Spreadsheet dates arrive as midnight UTC
    return toIsoDate(
      value.getUTCFullYear(),
      value.getUTCMonth() + 1,
      value.getUTCDate(),
    );
  }
  const text = value.trim();
  const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (yearFirst) {
    const [, year, month, day] = yearFirst.map(Number);
    return toIsoDate(year, month, day);
  }
  const dayFirst = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
  if (dayFirst) {
    const [, day, month, year] = dayFirst.map(Number);
    return toIsoDate(year, month, day);
  }
  return null;
}

/** For writing to a database DATE column. */
export const toDbDate = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

/** For reading from a database DATE column. */
export const fromDbDate = (date: Date | null): string | null =>
  date && date.toISOString().slice(0, 10);

/** Today's date where the organization is. */
export const today = (now = new Date()): string =>
  // The Swedish locale formats dates as YYYY-MM-DD
  new Intl.DateTimeFormat('sv-SE', { timeZone: ENV.TIMEZONE }).format(now);

/** Dates on printed cards and vouchers: "31/01/2026". */
export const toPrintDate = (iso: string | null): string =>
  iso ? iso.split('-').reverse().join('/') : '';

const zonedClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: ENV.TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** How far the organization's clock is ahead of UTC at that moment. */
function zoneOffsetMs(at: Date): number {
  const parts = Object.fromEntries(
    zonedClock.formatToParts(at).map(({ type, value }) => [type, value]),
  );
  const { year, month, day, hour, minute, second } = parts;
  const local = `${year}-${month}-${day}T${hour}:${minute}:${second}Z`;
  return Date.parse(local) - Math.floor(at.getTime() / 1000) * 1000;
}

/**
 * The moment a calendar date begins where the organization is, or the one
 * after it with `daysLater`. For filtering timestamps by date.
 */
export function startOfDay(iso: string, daysLater = 0): Date {
  const midnight = toDbDate(iso);
  midnight.setUTCDate(midnight.getUTCDate() + daysLater);
  // Once more with the result, in case the clocks changed in between
  const guess = new Date(midnight.getTime() - zoneOffsetMs(midnight));
  return new Date(midnight.getTime() - zoneOffsetMs(guess));
}

/** A moment on the organization's clock, for files: "2026-01-31 09:05". */
export function toLocalDateTime(at: Date | null): string {
  if (!at) return '';
  const local = new Date(at.getTime() + zoneOffsetMs(at)).toISOString();
  return local.slice(0, 16).replace('T', ' ');
}

/** The calendar date some days before or after another. */
export function addDays(iso: string, days: number): string {
  const date = toDbDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
