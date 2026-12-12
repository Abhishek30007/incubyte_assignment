import { Router, type RequestHandler } from 'express';
import type { EventController } from '../controllers/eventController';
import { requireRole } from '../middleware/requireRole';
import { validateBody } from '../middleware/validate';
import { createEventSchema } from '../validation/eventSchemas';

export function createEventRouter(
  controller: EventController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const adminOnly = [authenticate, requireRole('admin')];
  router.post('/', ...adminOnly, validateBody(createEventSchema), controller.create);
  return router;
}
