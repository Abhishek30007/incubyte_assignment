import { useId, useState, type FormEvent } from 'react';
import { addSeats } from '../api/events';
import { useAuth } from '../auth/AuthContext';
import { messageFor } from '../lib/errors';
import type { EventDto } from '../types';
import { FormField } from './FormField';

const WHOLE_NUMBER = /^\d+$/;
const MAX_SEATS_TO_ADD = 100_000;

const seatsLabel = (seats: number) => `${seats} ${seats === 1 ? 'seat' : 'seats'}`;

interface AddSeatsFormProps {
  event: EventDto;
  /** Called with the updated event and a confirmation message. */
  onAdded(updated: EventDto, message: string): void;
}

export function AddSeatsForm({ event, onAdded }: AddSeatsFormProps) {
  const { api } = useAuth();
  const headingId = useId();
  const [seatsText, setSeatsText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const trimmed = seatsText.trim();
    const seats = WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : 0;
    if (seats < 1 || seats > MAX_SEATS_TO_ADD) {
      setError('Enter a whole number from 1 to 100,000');
      return;
    }
    setError(undefined);
    setPending(true);
    try {
      const updated = await addSeats(api, event.id, seats);
      setSeatsText('');
      onAdded(updated, `Added ${seatsLabel(seats)}.`);
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={headingId} className="mt-8 border-t border-slate-200 pt-6">
      <h2 id={headingId} className="text-lg font-semibold text-slate-900">
        Seats
      </h2>
      <p className="mt-1 text-sm text-slate-600">{seatsLabel(event.seatsAvailable)} available</p>
      <form noValidate onSubmit={handleSubmit} className="mt-4 flex items-start gap-3">
        <FormField
          label="Seats to add"
          inputMode="numeric"
          className="flex-1"
          value={seatsText}
          error={error}
          onChange={(e) => setSeatsText(e.target.value)}
        />
        <button
          type="submit"
          disabled={pending}
          className="mt-6 rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? 'Adding…' : 'Add seats'}
        </button>
      </form>
    </section>
  );
}
