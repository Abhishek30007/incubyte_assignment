import type { StringValue } from 'ms';
import { z } from 'zod';
import { formatIssues } from '../validation/formatIssues';

const isDuration = (value: unknown): value is StringValue =>
  typeof value === 'string' && /^\d+\s?(ms|s|m|h|d|w|y)?$/i.test(value);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z
    .custom<StringValue>(isDuration, 'JWT_EXPIRES_IN must be a duration such as 24h')
    .default('24h'),
  BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(10),
  CORS_ORIGIN: z.string().min(1),
});

export interface AppConfig {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: StringValue;
  bcryptCost: number;
  corsOrigin: string;
}

export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment configuration — ${formatIssues(result.error.issues)}`);
  }
  const parsed = result.data;
  return {
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    jwtSecret: parsed.JWT_SECRET,
    jwtExpiresIn: parsed.JWT_EXPIRES_IN,
    bcryptCost: parsed.BCRYPT_COST,
    corsOrigin: parsed.CORS_ORIGIN,
  };
}
