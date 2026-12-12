import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { errors } from '../domain/errors';

type Source = 'body' | 'query';

function validate(schema: ZodType, source: Source): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      next(errors.validation(result.error.issues));
      return;
    }
    // Express 5 exposes req.query through a getter, so shadow it with an own property.
    Object.defineProperty(req, source, { value: result.data, writable: true, enumerable: true });
    next();
  };
}

export const validateBody = (schema: ZodType): RequestHandler => validate(schema, 'body');

export const validateQuery = (schema: ZodType): RequestHandler => validate(schema, 'query');
