import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { loginRequest, registerRequest } from '../api/auth';
import { createApiClient, type ApiClient } from '../api/client';
import { API_URL } from '../config';
import type { User } from '../types';
import { readSession, saveSession, type Session } from './session';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  /** API client that always sends the current token. */
  api: ApiClient;
  login(email: string, password: string): Promise<void>;
  register(name: string, email: string, password: string): Promise<void>;
  logout(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  baseUrl?: string;
}

export function AuthProvider({ children, baseUrl = API_URL }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(readSession);
  const token = session?.token ?? null;

  const changeSession = useCallback((next: Session | null) => {
    saveSession(next);
    setSession(next);
  }, []);

  const logout = useCallback(() => changeSession(null), [changeSession]);

  const api = useMemo(
    () => createApiClient({ baseUrl, getToken: () => token, onUnauthorized: logout }),
    [baseUrl, token, logout],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      token,
      api,
      login: async (email, password) => changeSession(await loginRequest(api, email, password)),
      register: async (name, email, password) =>
        changeSession(await registerRequest(api, name, email, password)),
      logout,
    }),
    [session, token, api, changeSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
