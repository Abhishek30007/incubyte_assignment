import { z } from 'zod';
import { CATEGORIES } from '../domain/types';

const label = z.string().trim().min(1).max(150);

const editableEventFields = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,20}$/, 'Code must be 3-20 letters, digits or hyphens'),
  name: label,
  venue: label,
  category: z.enum(CATEGORIES),
  startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  pricePaise: z.int().min(0).max(10_000_000),
};

export const createEventSchema = z.strictObject({
  ...editableEventFields,
  seatsAvailable: z.int().min(0).max(100_000),
});

export const updateEventSchema = z.strictObject(editableEventFields);

export type CreateEventInput = z.output<typeof createEventSchema>;
export type UpdateEventInput = z.output<typeof updateEventSchema>;
