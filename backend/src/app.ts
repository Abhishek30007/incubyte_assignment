import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Pool } from 'pg';
import type { AppConfig } from './config/env';
import { createAuthController } from './controllers/authController';
import { createBookingController } from './controllers/bookingController';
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
import { createBookingRouter } from './routes/bookingRoutes';
import { createEventRouter } from './routes/eventRoutes';
import { createBcryptPasswordHasher } from './security/passwordHasher';
import { createJwtTokenService } from './security/tokenService';
import { createAuthService } from './services/authService';
import { createBookingService } from './services/bookingService';
import { createEventService } from './services/eventService';

export interface AppDependencies {
  pool: Pool;
  clock: Clock;
  config: Pick<AppConfig, 'jwtSecret' | 'jwtExpiresIn' | 'bcryptCost' | 'corsOrigin'>;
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
  const events = createEventRepository(pool);
  const bookings = createBookingRepository(pool);
  const transaction = createTransactionRunner(pool);
  const eventService = createEventService({ events, bookings, transaction, clock });
  const bookingService = createBookingService({ events, bookings, transaction, clock });

  const app = express();
  app.use(helmet());
  // An allow-list makes cors echo only a matching Origin instead of always sending the configured one.
  app.use(cors({ origin: [config.corsOrigin] }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(createAuthController(authService)));
  const bookingController = createBookingController(bookingService);
  app.use(
    '/api/events',
    createEventRouter(
      { events: createEventController(eventService), bookings: bookingController },
      authenticate,
    ),
  );
  app.use('/api/bookings', createBookingRouter(bookingController, authenticate));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
