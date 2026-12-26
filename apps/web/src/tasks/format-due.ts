import type { Locale } from '@gaveta/i18n';

const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})/;

/** Formats the calendar day of a due date. It stays in UTC, so no time zone can move the day. */
export function formatDueDate(due: string, locale: Locale): string {
  const [day] = CALENDAR_DAY.exec(due) ?? [];
  const date = new Date(`${day ?? ''}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return due;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}
