import type { Request, Response } from 'express';
import { AppError } from '../../../src/domain/errors';
import type { Role } from '../../../src/domain/types';
import { requireRole } from '../../../src/middleware/requireRole';

const USER_ID = '6f1c2b52-8f0e-4a8e-9a4b-1f2d3c4b5a69';

function run(required: Role, user?: { id: string; role: Role }) {
  const req = (user === undefined ? {} : { user }) as Request;
  const next = jest.fn((_error?: unknown) => undefined);
  requireRole(required)(req, {} as Response, next);
  return next;
}

function expectError(next: jest.Mock, code: string, status: number) {
  expect(next).toHaveBeenCalledTimes(1);
  const [error] = next.mock.calls[0] ?? [];
  expect(error).toBeInstanceOf(AppError);
  expect(error).toMatchObject({ code, status });
}

describe('requireRole middleware', () => {
  it('lets an admin through an admin-only route', () => {
    const next = run('admin', { id: USER_ID, role: 'admin' });

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects a user on an admin-only route with 403 FORBIDDEN (BR-6.1)', () => {
    const next = run('admin', { id: USER_ID, role: 'user' });

    expectError(next, 'FORBIDDEN', 403);
  });

  it('lets a user through a route requiring the user role', () => {
    const next = run('user', { id: USER_ID, role: 'user' });

    expect(next).toHaveBeenCalledWith();
  });

  it('responds 401 UNAUTHENTICATED, not 403, when no user is authenticated (FR-AUTH-4)', () => {
    const next = run('admin');

    expectError(next, 'UNAUTHENTICATED', 401);
  });
});
