import type { RequestHandler } from 'express';
import { errors } from '../domain/errors';
import type { Role } from '../domain/types';

/**
 * Lets the request through only if the logged-in user has the given role.
 * Must run after `authenticate`, which sets req.user.
 */
export function requireRole(role: Role): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(errors.unauthenticated()); // 401: we don't know who you are
      return;
    }
    if (req.user.role !== role) {
      next(errors.forbidden()); // 403: we know you, but you're not allowed
      return;
    }
    next();
  };
}
