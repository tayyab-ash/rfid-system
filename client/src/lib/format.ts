const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso));

const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

export const formatTime = (iso: string): string => time.format(new Date(iso));

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

/** For calendar dates such as "2026-01-31", which have no time zone. */
export const formatDate = (iso: string): string => date.format(new Date(`${iso}T00:00:00Z`));
