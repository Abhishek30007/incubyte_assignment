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
