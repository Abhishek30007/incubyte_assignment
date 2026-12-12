export type Role = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

export const CATEGORIES = [
  'concert',
  'conference',
  'sports',
  'theatre',
  'comedy',
  'festival',
  'other',
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Event {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: Date;
  pricePaise: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  unitPricePaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
}

export type EventSummary = Pick<Event, 'id' | 'code' | 'name' | 'venue' | 'startsAt'>;

/** A booking as shown to its owner: with its event and whether it can still be cancelled. */
export interface BookingDetails extends Booking {
  event: EventSummary;
  cancellable: boolean;
}
