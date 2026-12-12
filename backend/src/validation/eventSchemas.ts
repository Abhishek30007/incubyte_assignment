import { z } from 'zod';
import { CATEGORIES } from '../domain/types';

const label = z.string().trim().min(1).max(150);

const isoDateTime = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

/** Query strings are parsed strictly: digits only, no sign, decimals, exponent or padding. */
const nonNegativeIntegerString = z
  .string()
  .regex(/^\d+$/, 'Must be a non-negative integer')
  .transform(Number)
  .pipe(z.int());

const editableEventFields = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, 'Code must be 3-20 letters, digits or hyphens'),
  name: label,
  venue: label,
  category: z.enum(CATEGORIES),
  startsAt: isoDateTime,
  pricePaise: z.int().min(0).max(10_000_000),
};

export const createEventSchema = z.strictObject({
  ...editableEventFields,
  seatsAvailable: z.int().min(0).max(100_000),
});

export const updateEventSchema = z.strictObject(editableEventFields);

export const searchEventsSchema = z
  .strictObject({
    name: label.optional(),
    venue: label.optional(),
    category: z.enum(CATEGORIES).optional(),
    from: isoDateTime.optional(),
    to: isoDateTime.optional(),
    minPricePaise: nonNegativeIntegerString.optional(),
    maxPricePaise: nonNegativeIntegerString.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: 'from must not be after to',
    path: ['from'],
  })
  .refine(
    ({ minPricePaise, maxPricePaise }) =>
      minPricePaise === undefined || maxPricePaise === undefined || minPricePaise <= maxPricePaise,
    { message: 'minPricePaise must not exceed maxPricePaise', path: ['minPricePaise'] },
  );

export const addSeatsSchema = z.strictObject({
  seats: z.int().min(1).max(100_000),
});

export type CreateEventInput = z.output<typeof createEventSchema>;
export type UpdateEventInput = z.output<typeof updateEventSchema>;
export type AddSeatsInput = z.output<typeof addSeatsSchema>;
export type SearchEventsInput = z.output<typeof searchEventsSchema>;
