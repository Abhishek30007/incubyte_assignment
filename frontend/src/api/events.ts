import type { EventDto } from '../types';
import type { CreateEventPayload } from '../lib/eventForm';
import type { ApiClient } from './client';

/** Upcoming events: the plain list without filters, the search endpoint with them. */
export async function fetchEvents(
  api: ApiClient,
  query: Record<string, string>,
): Promise<EventDto[]> {
  const hasFilters = Object.keys(query).length > 0;
  const { events } = hasFilters
    ? await api.get<{ events: EventDto[] }>('/api/events/search', query)
    : await api.get<{ events: EventDto[] }>('/api/events');
  return events;
}

export const createEvent = (api: ApiClient, payload: CreateEventPayload) =>
  api.post<EventDto>('/api/events', payload);
