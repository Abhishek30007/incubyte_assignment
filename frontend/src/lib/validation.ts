/** Client-side checks mirroring the API's register/login rules (PRD FR-AUTH-1/2). */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

export function nameError(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Name is required';
  if (trimmed.length > 100) return 'Name must be at most 100 characters';
  return undefined;
}

export function emailError(email: string): string | undefined {
  const trimmed = email.trim();
  if (!trimmed) return 'Email is required';
  if (!EMAIL.test(trimmed)) return 'Enter a valid email address';
  return undefined;
}

export function newPasswordError(password: string): string | undefined {
  if (!password) return 'Password is required';
  if (password.length < 8) return 'Password must be at least 8 characters';
  if (password.length > 72) return 'Password must be at most 72 characters';
  return undefined;
}

export function requiredError(value: string, label: string): string | undefined {
  return value ? undefined : `${label} is required`;
}

export const hasErrors = (errors: Record<string, string | undefined>): boolean =>
  Object.values(errors).some(Boolean);
