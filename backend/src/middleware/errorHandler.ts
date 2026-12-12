import type { ErrorRequestHandler } from 'express';
import { isUniqueViolation } from '../db/pgErrors';
import { AppError, errors } from '../domain/errors';

/** express.json() tags its failures with a `type`, e.g. 'entity.parse.failed' or 'entity.too.large'. */
const hasBodyParserType = (error: unknown, type: string): boolean =>
  error instanceof Error && 'type' in error && error.type === type;

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (hasBodyParserType(error, 'entity.parse.failed')) return errors.malformedJson();
  if (hasBodyParserType(error, 'entity.too.large')) return errors.payloadTooLarge();
  if (isUniqueViolation(error, 'users_email_key')) return errors.emailTaken();
  console.error(error);
  return errors.internal();
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const appError = toAppError(error);
  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details === undefined ? {} : { details: appError.details }),
    },
  });
};
