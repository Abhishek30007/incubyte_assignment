import { ApiError } from '../api/client';

/** A message safe to show the user for any thrown value. */
export const messageFor = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
