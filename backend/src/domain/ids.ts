const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Malformed ids are treated as "not found" (PRD §5), so callers can skip the query. */
export const isUuid = (value: string): boolean => UUID.test(value);
