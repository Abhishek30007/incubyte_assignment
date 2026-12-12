import { DatabaseError } from 'pg';

const UNIQUE_VIOLATION = '23505';

export const isUniqueViolation = (error: unknown, constraint: string): boolean =>
  error instanceof DatabaseError &&
  error.code === UNIQUE_VIOLATION &&
  error.constraint === constraint;
