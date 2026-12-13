import type { Category } from '../types';

export const categoryLabel = (category: Category): string =>
  category.charAt(0).toUpperCase() + category.slice(1);

export const ticketsLabel = (tickets: number): string =>
  `${tickets} ${tickets === 1 ? 'ticket' : 'tickets'}`;
