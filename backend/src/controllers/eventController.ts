import type { Request, Response } from 'express';
import type { Event } from '../domain/types';
import type { EventService } from '../services/eventService';
import type {
  AddSeatsInput,
  CreateEventInput,
  SearchEventsInput,
  UpdateEventInput,
} from '../validation/eventSchemas';

export const toEventDto = (event: Event) => ({
  id: event.id,
  code: event.code,
  name: event.name,
  venue: event.venue,
  category: event.category,
  startsAt: event.startsAt.toISOString(),
  pricePaise: event.pricePaise,
  seatsAvailable: event.seatsAvailable,
  createdAt: event.createdAt.toISOString(),
  updatedAt: event.updatedAt.toISOString(),
});

export function createEventController(events: EventService) {
  return {
    async list(_req: Request, res: Response): Promise<void> {
      const upcoming = await events.listUpcoming();
      res.json({ events: upcoming.map(toEventDto) });
    },

    async search(
      req: Request<object, unknown, unknown, SearchEventsInput>,
      res: Response,
    ): Promise<void> {
      const matches = await events.search(req.query);
      res.json({ events: matches.map(toEventDto) });
    },

    async create(req: Request<object, unknown, CreateEventInput>, res: Response): Promise<void> {
      res.status(201).json(toEventDto(await events.create(req.body)));
    },

    async update(
      req: Request<{ id: string }, unknown, UpdateEventInput>,
      res: Response,
    ): Promise<void> {
      res.json(toEventDto(await events.update(req.params.id, req.body)));
    },

    async addSeats(
      req: Request<{ id: string }, unknown, AddSeatsInput>,
      res: Response,
    ): Promise<void> {
      res.json(toEventDto(await events.addSeats(req.params.id, req.body)));
    },

    async remove(req: Request<{ id: string }>, res: Response): Promise<void> {
      await events.delete(req.params.id);
      res.status(204).end();
    },
  };
}

export type EventController = ReturnType<typeof createEventController>;
