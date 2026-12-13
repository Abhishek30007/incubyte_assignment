import { useCallback, useEffect, useState } from 'react';
import { fetchEvents } from '../api/events';
import { useAuth } from '../auth/AuthContext';
import { messageFor } from '../lib/errors';
import type { EventDto } from '../types';

interface Result {
  key: string;
  events: EventDto[];
  error: string | null;
}

export interface EventsState {
  loading: boolean;
  events: EventDto[];
  error: string | null;
  reload(): void;
  /** Applies a seat count returned by the API (e.g. after booking) to the loaded event. */
  updateSeats(eventId: string, seatsAvailable: number): void;
}

/** Loads events for an API query; loading is derived from whether the latest result matches. */
export function useEvents(query: Record<string, string>): EventsState {
  const { api } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const queryKey = JSON.stringify(query);
  const key = `${queryKey}#${attempt}`;

  useEffect(() => {
    let current = true;
    fetchEvents(api, JSON.parse(queryKey) as Record<string, string>)
      .then((events) => current && setResult({ key, events, error: null }))
      .catch(
        (error: unknown) => current && setResult({ key, events: [], error: messageFor(error) }),
      );
    return () => {
      current = false;
    };
  }, [api, key, queryKey]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const updateSeats = useCallback(
    (eventId: string, seatsAvailable: number) =>
      setResult(
        (current) =>
          current && {
            ...current,
            events: current.events.map((event) =>
              event.id === eventId ? { ...event, seatsAvailable } : event,
            ),
          },
      ),
    [],
  );
  const loaded = result?.key === key ? result : null;
  return {
    loading: !loaded,
    events: loaded?.events ?? [],
    error: loaded?.error ?? null,
    reload,
    updateSeats,
  };
}
