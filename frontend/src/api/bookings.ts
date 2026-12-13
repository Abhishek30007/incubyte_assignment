import type { BookingResult } from '../types';
import type { ApiClient } from './client';

export const bookEvent = (api: ApiClient, eventId: string, tickets: number) =>
  api.post<BookingResult>(`/api/events/${eventId}/book`, { tickets });
