import { errors } from '../domain/errors';
import type { User } from '../domain/types';
import type { UserRepository } from '../repositories/userRepository';
import type { PasswordHasher } from '../security/passwordHasher';
import type { TokenService } from '../security/tokenService';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  token: string;
  user: User;
}

export interface AuthService {
  register(input: RegisterInput): Promise<AuthResult>;
  login(input: LoginInput): Promise<AuthResult>;
}

interface AuthServiceDependencies {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
}

export function createAuthService({ users, hasher, tokens }: AuthServiceDependencies): AuthService {
  const authResultFor = (user: User): AuthResult => ({
    token: tokens.issue({ userId: user.id, role: user.role }),
    user,
  });

  return {
    async register({ name, email, password }) {
      // Duplicate emails surface as a unique violation on users_email_key (race-safe), mapped to 409.
      const user = await users.create({ name, email, passwordHash: await hasher.hash(password) });
      return authResultFor(user);
    },

    async login({ email, password }) {
      const user = await users.findByEmail(email);
      // Same error for unknown email and wrong password so accounts cannot be enumerated.
      if (!user || !(await hasher.verify(password, user.passwordHash))) {
        throw errors.invalidCredentials();
      }
      return authResultFor(user);
    },
  };
}
