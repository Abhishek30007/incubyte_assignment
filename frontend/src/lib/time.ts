const eventDate = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** An ISO instant shown in the viewer's local time zone. */
export const formatEventDate = (iso: string): string => eventDate.format(new Date(iso));

/** An event has started once its start time is reached (PRD §5: starts_at <= now). */
export const isStarted = (startsAt: string, now: number): boolean => Date.parse(startsAt) <= now;

/** "YYYY-MM-DD" (from a date input) -> ISO instant at the start of that local day. */
export const startOfLocalDay = (date: string): string =>
  new Date(`${date}T00:00:00.000`).toISOString();

/** "YYYY-MM-DD" (from a date input) -> ISO instant at the end of that local day. */
export const endOfLocalDay = (date: string): string =>
  new Date(`${date}T23:59:59.999`).toISOString();

const pad = (value: number) => String(value).padStart(2, '0');

/** ISO instant -> "YYYY-MM-DDTHH:mm" in local time, for a datetime-local input. */
export function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** "YYYY-MM-DDTHH:mm" (local) -> epoch ms, or null if it isn't a valid local date/time. */
export function parseLocalDateTime(value: string): number | null {
  if (!LOCAL_DATE_TIME.test(value)) return null;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}
