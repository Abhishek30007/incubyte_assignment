import { useCallback, useEffect, useState } from 'react';
import { fetchMyBookings } from '../api/bookings';
import { useAuth } from '../auth/AuthContext';
import { messageFor } from '../lib/errors';
import type { BookingDto } from '../types';

interface Result {
  attempt: number;
  bookings: BookingDto[];
  error: string | null;
}

export interface MyBookingsState {
  loading: boolean;
  bookings: BookingDto[];
  error: string | null;
  reload(): void;
}

/** Loads the caller's bookings; loading is derived from whether the latest attempt has answered. */
export function useMyBookings(): MyBookingsState {
  const { api } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let current = true;
    fetchMyBookings(api)
      .then((bookings) => current && setResult({ attempt, bookings, error: null }))
      .catch(
        (error: unknown) =>
          current && setResult({ attempt, bookings: [], error: messageFor(error) }),
      );
    return () => {
      current = false;
    };
  }, [api, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const loaded = result?.attempt === attempt ? result : null;
  return {
    loading: !loaded,
    bookings: loaded?.bookings ?? [],
    error: loaded?.error ?? null,
    reload,
  };
}
