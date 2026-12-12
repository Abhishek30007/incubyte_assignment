import bcrypt from 'bcrypt';

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
}

export function createBcryptPasswordHasher(cost: number): PasswordHasher {
  return { hash: (plain) => bcrypt.hash(plain, cost) };
}
