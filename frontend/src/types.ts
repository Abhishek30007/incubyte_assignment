/** DTOs mirroring the API contract (PRD §6). */

export type Role = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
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

export interface EventDto {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  pricePaise: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}
