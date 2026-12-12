import type { RequestHandler } from 'express';
import { errors } from '../domain/errors';
import type { Role } from '../domain/types';
import type { UserRepository } from '../repositories/userRepository';
import type { TokenService } from '../security/tokenService';

export interface AuthenticatedUser {
  id: string;
  role: Role;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthenticatedUser;
  }
}

interface AuthenticateDependencies {
  tokens: Pick<TokenService, 'verify'>;
  users: Pick<UserRepository, 'findById'>;
}

const BEARER = /^Bearer (\S+)$/i;

export function createAuthenticate({ tokens, users }: AuthenticateDependencies): RequestHandler {
  return async (req, _res, next) => {
    const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
    const claims = token ? tokens.verify(token) : null;
    const user = claims ? await users.findById(claims.userId) : null;
    if (!user) {
      next(errors.unauthenticated());
      return;
    }
    // Role comes from the database so role changes apply without waiting for token expiry.
    req.user = { id: user.id, role: user.role };
    next();
  };
}
