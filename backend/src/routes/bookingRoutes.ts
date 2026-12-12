import { Router, type RequestHandler } from 'express';
import type { BookingController } from '../controllers/bookingController';

export function createBookingRouter(
  controller: BookingController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.get('/me', authenticate, controller.listMine);
  router.post('/:id/cancel', authenticate, controller.cancel);
  return router;
}
