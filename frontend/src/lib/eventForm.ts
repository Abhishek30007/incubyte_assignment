import { CATEGORIES, type Category, type EventDto } from '../types';
import { paiseToRupeesInput, rupeesToPaise } from './money';
import { parseLocalDateTime, toLocalDateTimeInput } from './time';
import type { FieldErrors } from './validation';

/** Admin event form values as typed (start is a local datetime-local value, price in ₹). */
export interface EventFormValues {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  price: string;
  seats: string;
}

export type EventFormField = keyof EventFormValues;

export const EMPTY_EVENT_FORM: EventFormValues = {
  code: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  price: '',
  seats: '',
};

const CODE = /^[A-Z0-9-]{3,20}$/;
const WHOLE_NUMBER = /^\d+$/;
const MAX_LABEL = 150;
const MAX_PRICE_PAISE = 10_000_000;
const MAX_SEATS = 100_000;

const isCategory = (value: string): value is Category =>
  (CATEGORIES as readonly string[]).includes(value);

function labelError(value: string, label: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required`;
  if (trimmed.length > MAX_LABEL) return `${label} must be at most ${MAX_LABEL} characters`;
  return undefined;
}

function codeError(code: string): string | undefined {
  const normalised = code.trim().toUpperCase();
  if (!normalised) return 'Code is required';
  if (!CODE.test(normalised)) return 'Code must be 3–20 letters, digits or hyphens';
  return undefined;
}

function startsAtError(startsAt: string, now: number): string | undefined {
  if (!startsAt) return 'Start date and time is required';
  const start = parseLocalDateTime(startsAt);
  if (start === null) return 'Enter a valid date and time';
  if (start <= now) return 'Start must be in the future';
  return undefined;
}

function priceError(price: string): string | undefined {
  if (!price.trim()) return 'Price is required';
  const paise = rupeesToPaise(price);
  if (paise === null) return 'Enter a valid amount';
  if (paise > MAX_PRICE_PAISE) return 'Price must be at most ₹1,00,000';
  return undefined;
}

function seatsError(seats: string): string | undefined {
  const trimmed = seats.trim();
  if (!trimmed) return 'Seats are required';
  if (!WHOLE_NUMBER.test(trimmed)) return 'Enter a whole number';
  if (Number(trimmed) > MAX_SEATS) return 'Seats must be at most 100,000';
  return undefined;
}

interface ValidateOptions {
  now: number;
  /** Seats are set on create only; editing changes them through "Add seats". */
  includeSeats: boolean;
}

/** Client-side checks mirroring the API's create/update event schema (PRD FR-EV-1/4). */
export function validateEventForm(
  values: EventFormValues,
  { now, includeSeats }: ValidateOptions,
): FieldErrors<EventFormField> {
  const errors: FieldErrors<EventFormField> = {
    code: codeError(values.code),
    name: labelError(values.name, 'Name'),
    venue: labelError(values.venue, 'Venue'),
    category: isCategory(values.category) ? undefined : 'Choose a category',
    startsAt: startsAtError(values.startsAt, now),
    price: priceError(values.price),
    seats: includeSeats ? seatsError(values.seats) : undefined,
  };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

export interface UpdateEventPayload {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  pricePaise: number;
}

export interface CreateEventPayload extends UpdateEventPayload {
  seatsAvailable: number;
}

/** Call only with values that validated. */
export function toUpdatePayload(values: EventFormValues): UpdateEventPayload {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    venue: values.venue.trim(),
    category: values.category as Category,
    startsAt: new Date(values.startsAt).toISOString(),
    pricePaise: rupeesToPaise(values.price) ?? 0,
  };
}

/** Call only with values that validated. */
export const toCreatePayload = (values: EventFormValues): CreateEventPayload => ({
  ...toUpdatePayload(values),
  seatsAvailable: Number(values.seats.trim()),
});

export const eventToFormValues = (event: EventDto): EventFormValues => ({
  code: event.code,
  name: event.name,
  venue: event.venue,
  category: event.category,
  startsAt: toLocalDateTimeInput(event.startsAt),
  price: paiseToRupeesInput(event.pricePaise),
  seats: String(event.seatsAvailable),
});
