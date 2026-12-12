import type { RequestHandler } from 'express';
import { errors } from '../domain/errors';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(errors.notFound());
};
