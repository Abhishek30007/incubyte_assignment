import type { core } from 'zod';

/** One-line summary of zod issues, naming each failing field, for startup/CLI errors. */
export function formatIssues(issues: core.$ZodIssue[]): string {
  return issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
}
