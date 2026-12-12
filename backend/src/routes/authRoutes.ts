import { Router } from 'express';
import type { AuthController } from '../controllers/authController';
import { validateBody } from '../middleware/validate';
import { registerSchema } from '../validation/authSchemas';

export function createAuthRouter(controller: AuthController): Router {
  const router = Router();
  router.post('/register', validateBody(registerSchema), controller.register);
  return router;
}
