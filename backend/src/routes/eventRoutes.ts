import { Router, type RequestHandler } from 'express';
import type { BookingController } from '../controllers/bookingController';
import type { EventController } from '../controllers/eventController';
import { requireRole } from '../middleware/requireRole';
import { validateBody, validateQuery } from '../middleware/validate';
import { bookTicketsSchema } from '../validation/bookingSchemas';
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from '../validation/eventSchemas';

interface EventRouterControllers {
  events: EventController;
  bookings: BookingController;
}

export function createEventRouter(
  { events: controller, bookings }: EventRouterControllers,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const adminOnly = [authenticate, requireRole('admin')];
  router.get('/', authenticate, controller.list);
  // Registered before any /:id route so 'search' is never taken for an id.
  router.get('/search', authenticate, validateQuery(searchEventsSchema), controller.search);
  router.post('/', ...adminOnly, validateBody(createEventSchema), controller.create);
  router.put('/:id', ...adminOnly, validateBody(updateEventSchema), controller.update);
  router.delete('/:id', ...adminOnly, controller.remove);
  router.post('/:id/add-seats', ...adminOnly, validateBody(addSeatsSchema), controller.addSeats);
  router.post('/:id/book', authenticate, validateBody(bookTicketsSchema), bookings.book);
  return router;
}
