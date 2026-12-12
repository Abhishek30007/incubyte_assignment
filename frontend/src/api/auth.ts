import type { AuthResponse } from '../types';
import type { ApiClient } from './client';

export const loginRequest = (api: ApiClient, email: string, password: string) =>
  api.post<AuthResponse>('/api/auth/login', { email, password });

export const registerRequest = (api: ApiClient, name: string, email: string, password: string) =>
  api.post<AuthResponse>('/api/auth/register', { name, email, password });
