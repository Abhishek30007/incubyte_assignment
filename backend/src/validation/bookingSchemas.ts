import { z } from 'zod';

export const bookTicketsSchema = z.strictObject({
  tickets: z.int().min(1),
});

export type BookTicketsInput = z.output<typeof bookTicketsSchema>;
