import express, { type Express } from 'express';
import type { Pool } from 'pg';
import type { AppConfig } from './config/env';
import { createAuthController } from './controllers/authController';
import type { Clock } from './domain/clock';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { createUserRepository } from './repositories/userRepository';
import { createAuthRouter } from './routes/authRoutes';
import { createBcryptPasswordHasher } from './security/passwordHasher';
import { createJwtTokenService } from './security/tokenService';
import { createAuthService } from './services/authService';

export interface AppDependencies {
  pool: Pool;
  clock: Clock;
  config: Pick<AppConfig, 'jwtSecret' | 'jwtExpiresIn' | 'bcryptCost'>;
}

export function buildApp({ pool, clock, config }: AppDependencies): Express {
  const authService = createAuthService({
    users: createUserRepository(pool),
    hasher: createBcryptPasswordHasher(config.bcryptCost),
    tokens: createJwtTokenService({
      secret: config.jwtSecret,
      expiresIn: config.jwtExpiresIn,
      clock,
    }),
  });

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(createAuthController(authService)));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
