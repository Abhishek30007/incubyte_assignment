import jwt from 'jsonwebtoken';
import type { StringValue } from 'ms';
import type { Clock } from '../domain/clock';
import type { Role } from '../domain/types';

export interface TokenClaims {
  userId: string;
  role: Role;
}

export interface TokenService {
  issue(claims: TokenClaims): string;
  /** Returns the claims of a valid, unexpired token, or null. */
  verify(token: string): TokenClaims | null;
}

interface TokenServiceOptions {
  secret: string;
  expiresIn: StringValue;
  clock: Clock;
}

const isRole = (value: unknown): value is Role => value === 'user' || value === 'admin';

export function createJwtTokenService({
  secret,
  expiresIn,
  clock,
}: TokenServiceOptions): TokenService {
  const nowInSeconds = () => Math.floor(clock.now().getTime() / 1000);

  return {
    issue: ({ userId, role }) =>
      jwt.sign({ role, iat: nowInSeconds() }, secret, {
        algorithm: 'HS256',
        subject: userId,
        expiresIn,
      }),

    verify(token) {
      try {
        const payload = jwt.verify(token, secret, {
          algorithms: ['HS256'],
          clockTimestamp: nowInSeconds(),
        });
        if (typeof payload === 'string' || !payload.sub || !isRole(payload.role)) return null;
        return { userId: payload.sub, role: payload.role };
      } catch {
        return null;
      }
    },
  };
}
