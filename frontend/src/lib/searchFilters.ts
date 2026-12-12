import { rupeesToPaise } from './money';
import { endOfLocalDay, startOfLocalDay } from './time';
import type { FieldErrors } from './validation';

/** Filter form values as typed by the user (and kept in the URL); '' means "not set". */
export interface FilterValues {
  name: string;
  venue: string;
  category: string;
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
}

type FilterField = keyof FilterValues;

const FIELDS: FilterField[] = ['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice'];

export const EMPTY_FILTERS: FilterValues = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
};

export function filtersFromParams(params: URLSearchParams): FilterValues {
  const values = { ...EMPTY_FILTERS };
  for (const field of FIELDS) values[field] = params.get(field) ?? '';
  return values;
}

export function filtersToParams(values: FilterValues): URLSearchParams {
  const params = new URLSearchParams();
  for (const field of FIELDS) {
    const value = values[field].trim();
    if (value) params.set(field, value);
  }
  return params;
}

export const hasActiveFilters = (values: FilterValues): boolean =>
  FIELDS.some((field) => values[field].trim() !== '');

/** API query for GET /api/events/search (FR-EV-3); call only with values that validated. */
export function toApiQuery(values: FilterValues): Record<string, string> {
  const query: Record<string, string> = {};
  const set = (key: string, value: string | number | null) => {
    if (value !== null && value !== '') query[key] = String(value);
  };
  set('name', values.name.trim());
  set('venue', values.venue.trim());
  set('category', values.category);
  set('from', values.from && startOfLocalDay(values.from));
  set('to', values.to && endOfLocalDay(values.to));
  set('minPricePaise', values.minPrice.trim() && rupeesToPaise(values.minPrice));
  set('maxPricePaise', values.maxPrice.trim() && rupeesToPaise(values.maxPrice));
  return query;
}

export function validateFilters(values: FilterValues): FieldErrors<FilterField> {
  const errors: FieldErrors<FilterField> = {};
  const min = values.minPrice.trim() ? rupeesToPaise(values.minPrice) : undefined;
  const max = values.maxPrice.trim() ? rupeesToPaise(values.maxPrice) : undefined;
  if (min === null) errors.minPrice = 'Enter a valid amount';
  if (max === null) errors.maxPrice = 'Enter a valid amount';
  if (typeof min === 'number' && typeof max === 'number' && min > max) {
    errors.maxPrice = 'Max price must be at least the min price';
  }
  // YYYY-MM-DD strings compare correctly as text.
  if (values.from && values.to && values.from > values.to) {
    errors.to = 'End date must be on or after the start date';
  }
  return errors;
}
