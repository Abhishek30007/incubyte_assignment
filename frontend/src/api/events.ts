import type { EventDto } from '../types';
import type { CreateEventPayload, UpdateEventPayload } from '../lib/eventForm';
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

export const updateEvent = (api: ApiClient, eventId: string, payload: UpdateEventPayload) =>
  api.put<EventDto>(`/api/events/${eventId}`, payload);

export const addSeats = (api: ApiClient, eventId: string, seats: number) =>
  api.post<EventDto>(`/api/events/${eventId}/add-seats`, { seats });

export const deleteEvent = (api: ApiClient, eventId: string) =>
  api.delete(`/api/events/${eventId}`);
