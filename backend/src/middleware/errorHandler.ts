import type { ErrorRequestHandler } from 'express';
import { DatabaseError } from 'pg';
import { AppError, errors } from '../domain/errors';

const UNIQUE_VIOLATION = '23505';

const uniqueViolationErrors: Record<string, () => AppError> = {
  users_email_key: errors.emailTaken,
};

/** express.json() rejects an unparsable body with an error typed 'entity.parse.failed'. */
const isJsonParseError = (error: unknown): boolean =>
  error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed';

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (isJsonParseError(error)) return errors.malformedJson();
  if (error instanceof DatabaseError && error.code === UNIQUE_VIOLATION && error.constraint) {
    const mapped = uniqueViolationErrors[error.constraint];
    if (mapped) return mapped();
  }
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
