import type { NextFunction, Request, Response } from 'express';
import { fixedClock } from '../../../src/domain/clock';
import { AppError } from '../../../src/domain/errors';
import type { User } from '../../../src/domain/types';
import { createAuthenticate } from '../../../src/middleware/authenticate';
import { createJwtTokenService } from '../../../src/security/tokenService';

const NOW = new Date('2027-01-01T12:00:00.000Z');
const SECRET = 'unit-test-secret-that-is-at-least-32-chars';

const storedUser: User = {
  id: '6f1c2b52-8f0e-4a8e-9a4b-1f2d3c4b5a69',
  name: 'Priya Sharma',
  email: 'priya@example.com',
  passwordHash: 'irrelevant',
  role: 'user',
  createdAt: NOW,
};

const tokensAt = (instant: Date, secret = SECRET) =>
  createJwtTokenService({ secret, expiresIn: '24h', clock: fixedClock(instant) });

const usersWith = (...users: User[]) => ({
  findById: async (id: string) => users.find((user) => user.id === id) ?? null,
});

const requestWith = (authorization?: string) =>
  ({ headers: authorization === undefined ? {} : { authorization } }) as Request;

async function run(authorization: string | undefined, users = usersWith(storedUser)) {
  const req = requestWith(authorization);
  const next = jest.fn<void, Parameters<NextFunction>>();
  const authenticate = createAuthenticate({ tokens: tokensAt(NOW), users });
  await authenticate(req, {} as Response, next);
  return { req, next };
}

const validToken = () => tokensAt(NOW).issue({ userId: storedUser.id, role: storedUser.role });

function expectUnauthenticated(next: jest.Mock) {
  expect(next).toHaveBeenCalledTimes(1);
  const [error] = next.mock.calls[0] ?? [];
  expect(error).toBeInstanceOf(AppError);
  expect(error).toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
}

describe('authenticate middleware', () => {
  it('sets req.user from a valid Bearer token and calls next without an error', async () => {
    const { req, next } = await run(`Bearer ${validToken()}`);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({ id: storedUser.id, role: 'user' });
  });

  it('accepts the Bearer scheme case-insensitively', async () => {
    const { req, next } = await run(`bearer ${validToken()}`);

    expect(next).toHaveBeenCalledWith();
    expect(req.user?.id).toBe(storedUser.id);
  });

  it('takes the role from the stored user, not from the token', async () => {
    const promoted: User = { ...storedUser, role: 'admin' };

    const { req } = await run(`Bearer ${validToken()}`, usersWith(promoted));

    expect(req.user).toEqual({ id: storedUser.id, role: 'admin' });
  });

  it.each([
    ['no Authorization header', undefined],
    ['an empty Authorization header', ''],
    ['a non-Bearer scheme', `Basic ${Buffer.from('a:b').toString('base64')}`],
    ['Bearer without a token', 'Bearer '],
    ['a malformed token', 'Bearer not.a.jwt'],
  ])('rejects %s with 401 UNAUTHENTICATED', async (_case, authorization) => {
    const { req, next } = await run(authorization);

    expectUnauthenticated(next);
    expect(req.user).toBeUndefined();
  });

  it('rejects a token signed with a different secret', async () => {
    const forged = tokensAt(NOW, 'another-secret-that-is-also-32-chars-long').issue({
      userId: storedUser.id,
      role: 'admin',
    });

    const { next } = await run(`Bearer ${forged}`);

    expectUnauthenticated(next);
  });

  it('rejects a token that expired 24h after it was issued', async () => {
    const issuedADayAgo = new Date(NOW.getTime() - 24 * 60 * 60 * 1000 - 1000);
    const expired = tokensAt(issuedADayAgo).issue({ userId: storedUser.id, role: 'user' });

    const { next } = await run(`Bearer ${expired}`);

    expectUnauthenticated(next);
  });

  it('rejects a valid token whose user no longer exists', async () => {
    const { req, next } = await run(`Bearer ${validToken()}`, usersWith());

    expectUnauthenticated(next);
    expect(req.user).toBeUndefined();
  });
});
