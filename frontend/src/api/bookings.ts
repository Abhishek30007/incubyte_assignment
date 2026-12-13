import type { BookingDto, BookingResult } from '../types';
import type { ApiClient } from './client';

export const bookEvent = (api: ApiClient, eventId: string, tickets: number) =>
  api.post<BookingResult>(`/api/events/${eventId}/book`, { tickets });

/** The caller's bookings, newest first (ordered by the API). */
export async function fetchMyBookings(api: ApiClient): Promise<BookingDto[]> {
  const { bookings } = await api.get<{ bookings: BookingDto[] }>('/api/bookings/me');
  return bookings;
}

export const cancelBooking = (api: ApiClient, bookingId: string) =>
  api.post<BookingResult>(`/api/bookings/${bookingId}/cancel`);
