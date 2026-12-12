import { z } from 'zod';
import type { PasswordHasher } from '../security/passwordHasher';
import type { UpsertResult, UserRepository } from '../repositories/userRepository';
import { registerSchema } from '../validation/authSchemas';
import { formatIssues } from '../validation/formatIssues';

const ADMIN_NAME = 'Admin';

const adminEnvSchema = z.object({
  ADMIN_EMAIL: registerSchema.shape.email,
  ADMIN_PASSWORD: registerSchema.shape.password,
});

interface SeedAdminDependencies {
  users: Pick<UserRepository, 'upsertAdmin'>;
  hasher: PasswordHasher;
}

export async function seedAdmin(
  { users, hasher }: SeedAdminDependencies,
  env: Record<string, string | undefined>,
): Promise<UpsertResult> {
  const result = adminEnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid admin seed configuration — ${formatIssues(result.error.issues)}`);
  }
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = result.data;
  return users.upsertAdmin({
    name: ADMIN_NAME,
    email,
    passwordHash: await hasher.hash(password),
  });
}
