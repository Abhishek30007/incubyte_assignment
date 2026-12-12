import type { User } from '../domain/types';
import type { UserRepository } from '../repositories/userRepository';
import type { PasswordHasher } from '../security/passwordHasher';
import type { TokenService } from '../security/tokenService';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface AuthResult {
  token: string;
  user: User;
}

export interface AuthService {
  register(input: RegisterInput): Promise<AuthResult>;
}

interface AuthServiceDependencies {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
}

export function createAuthService({ users, hasher, tokens }: AuthServiceDependencies): AuthService {
  return {
    async register({ name, email, password }) {
      // Duplicate emails surface as a unique violation on users_email_key (race-safe), mapped to 409.
      const user = await users.create({ name, email, passwordHash: await hasher.hash(password) });
      return { token: tokens.issue({ userId: user.id, role: user.role }), user };
    },
  };
}
