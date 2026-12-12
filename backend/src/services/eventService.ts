import { isUniqueViolation } from '../db/pgErrors';
import type { TransactionRunner } from '../db/transaction';
import type { Clock } from '../domain/clock';
import { errors } from '../domain/errors';
import type { Event } from '../domain/types';
import type { EventRepository } from '../repositories/eventRepository';
import type { CreateEventInput, UpdateEventInput } from '../validation/eventSchemas';

export interface EventService {
  create(input: CreateEventInput): Promise<Event>;
  update(id: string, input: UpdateEventInput): Promise<Event>;
}

interface EventServiceDependencies {
  events: EventRepository;
  transaction: TransactionRunner;
  clock: Clock;
}

/** The unique constraint is the race-safe guard; translate it so the message names the code. */
async function guardDuplicateCode<T>(code: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error, 'events_code_key')) throw errors.duplicateEventCode(code);
    throw error;
  }
}

export function createEventService({
  events,
  transaction,
  clock,
}: EventServiceDependencies): EventService {
  return {
    async create(input) {
      const now = clock.now();
      if (input.startsAt <= now) throw errors.eventInPast();
      return guardDuplicateCode(input.code, () => events.create(input, now));
    },

    update(id, input) {
      return transaction(async (db) => {
        const current = await events.findByIdForUpdate(id, db);
        if (!current) throw errors.eventNotFound();
        const now = clock.now();
        if (current.startsAt <= now) throw errors.eventStarted();
        if (input.startsAt <= now) throw errors.eventInPast();
        return guardDuplicateCode(input.code, () => events.update(id, input, now, db));
      });
    },
  };
}
