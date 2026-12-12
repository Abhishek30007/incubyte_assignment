import { isUniqueViolation } from '../db/pgErrors';
import type { Clock } from '../domain/clock';
import { errors } from '../domain/errors';
import type { Event } from '../domain/types';
import type { EventRepository } from '../repositories/eventRepository';
import type { CreateEventInput } from '../validation/eventSchemas';

export interface EventService {
  create(input: CreateEventInput): Promise<Event>;
}

interface EventServiceDependencies {
  events: EventRepository;
  clock: Clock;
}

export function createEventService({ events, clock }: EventServiceDependencies): EventService {
  return {
    async create(input) {
      const now = clock.now();
      if (input.startsAt <= now) throw errors.eventInPast();
      try {
        return await events.create(input, now);
      } catch (error) {
        // The unique constraint is the race-safe guard; translate it so the message names the code.
        if (isUniqueViolation(error, 'events_code_key'))
          throw errors.duplicateEventCode(input.code);
        throw error;
      }
    },
  };
}
