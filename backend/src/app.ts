import express, { type Express } from 'express';
import type { Pool } from 'pg';
import type { AppConfig } from './config/env';
import { createAuthController } from './controllers/authController';
import { createEventController } from './controllers/eventController';
import type { Clock } from './domain/clock';
import { createAuthenticate } from './middleware/authenticate';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { createTransactionRunner } from './db/transaction';
import { createBookingRepository } from './repositories/bookingRepository';
import { createEventRepository } from './repositories/eventRepository';
import { createUserRepository } from './repositories/userRepository';
import { createAuthRouter } from './routes/authRoutes';
import { createEventRouter } from './routes/eventRoutes';
import { createBcryptPasswordHasher } from './security/passwordHasher';
import { createJwtTokenService } from './security/tokenService';
import { createAuthService } from './services/authService';
import { createEventService } from './services/eventService';

export interface AppDependencies {
  pool: Pool;
  clock: Clock;
  config: Pick<AppConfig, 'jwtSecret' | 'jwtExpiresIn' | 'bcryptCost'>;
}

export function buildApp({ pool, clock, config }: AppDependencies): Express {
  const users = createUserRepository(pool);
  const tokens = createJwtTokenService({
    secret: config.jwtSecret,
    expiresIn: config.jwtExpiresIn,
    clock,
  });
  const authenticate = createAuthenticate({ tokens, users });
  const authService = createAuthService({
    users,
    hasher: createBcryptPasswordHasher(config.bcryptCost),
    tokens,
  });
  const eventService = createEventService({
    events: createEventRepository(pool),
    bookings: createBookingRepository(pool),
    transaction: createTransactionRunner(pool),
    clock,
  });

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(createAuthController(authService)));
  app.use('/api/events', createEventRouter(createEventController(eventService), authenticate));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
