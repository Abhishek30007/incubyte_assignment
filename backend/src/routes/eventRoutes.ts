import { Router, type RequestHandler } from 'express';
import type { EventController } from '../controllers/eventController';
import { requireRole } from '../middleware/requireRole';
import { validateBody, validateQuery } from '../middleware/validate';
import {
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from '../validation/eventSchemas';

export function createEventRouter(
  controller: EventController,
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
  return router;
}
