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
}

interface TokenServiceOptions {
  secret: string;
  expiresIn: StringValue;
  clock: Clock;
}

export function createJwtTokenService({
  secret,
  expiresIn,
  clock,
}: TokenServiceOptions): TokenService {
  return {
    issue: ({ userId, role }) =>
      jwt.sign({ role, iat: Math.floor(clock.now().getTime() / 1000) }, secret, {
        algorithm: 'HS256',
        subject: userId,
        expiresIn,
      }),
  };
}
