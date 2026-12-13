import { useId, useState, type FormEvent } from 'react';
import { bookEvent } from '../api/bookings';
import { useAuth } from '../auth/AuthContext';
import { messageFor } from '../lib/errors';
import { formatPrice } from '../lib/money';
import { formatEventDate } from '../lib/time';
import type { BookingResult, EventDto } from '../types';
import { Dialog } from './Dialog';

const WHOLE_NUMBER = /^\d+$/;

interface BookingDialogProps {
  event: EventDto;
  onClose(): void;
  onBooked(result: BookingResult): void;
}

const stepperButton =
  'h-10 w-10 rounded-md border border-slate-300 text-lg font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40';

export function BookingDialog({ event, onClose, onBooked }: BookingDialogProps) {
  const { api } = useAuth();
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [ticketsText, setTicketsText] = useState('1');
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const maxTickets = event.seatsAvailable;
  const tickets = WHOLE_NUMBER.test(ticketsText) ? Number(ticketsText) : 0;
  const valid = tickets >= 1 && tickets <= maxTickets;

  function changeTickets(text: string) {
    setTicketsText(text);
    setQuantityError(null);
  }

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!valid) {
      setQuantityError(`Choose between 1 and ${maxTickets} tickets.`);
      return;
    }
    setPending(true);
    setApiError(null);
    try {
      onBooked(await bookEvent(api, event.id, tickets));
    } catch (error) {
      setApiError(messageFor(error));
      setPending(false);
    }
  }

  return (
    <Dialog title={`Book ${event.name}`} onClose={onClose}>
      <p className="mt-1 text-sm text-slate-600">
        {event.venue} · <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
      </p>
      <p className="mt-1 text-sm text-slate-600">
        {event.pricePaise === 0 ? 'Free' : `${formatPrice(event.pricePaise)} per ticket`}
      </p>
      <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-5">
        <div>
          <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
            Tickets
          </label>
          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              aria-label="Decrease tickets"
              disabled={tickets <= 1}
              onClick={() => changeTickets(String(Math.min(tickets - 1, maxTickets)))}
              className={stepperButton}
            >
              −
            </button>
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={1}
              max={maxTickets}
              data-autofocus
              value={ticketsText}
              onChange={(e) => changeTickets(e.target.value)}
              aria-invalid={quantityError ? true : undefined}
              aria-describedby={quantityError ? errorId : undefined}
              className={`h-10 w-20 rounded-md border px-3 text-center text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                quantityError ? 'border-red-500' : 'border-slate-300'
              }`}
            />
            <button
              type="button"
              aria-label="Increase tickets"
              disabled={tickets >= maxTickets}
              onClick={() => changeTickets(String(Math.max(tickets + 1, 1)))}
              className={stepperButton}
            >
              +
            </button>
          </div>
          {quantityError && (
            <p id={errorId} className="mt-1 text-sm text-red-600">
              {quantityError}
            </p>
          )}
        </div>
        <p className="flex items-baseline justify-between border-t border-slate-200 pt-4">
          <span className="text-sm font-medium text-slate-700">Total</span>
          <output aria-label="Total" aria-live="polite" className="text-xl font-semibold">
            {valid ? formatPrice(event.pricePaise * tickets) : '—'}
          </output>
        </p>
        {apiError && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {apiError}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? 'Booking…' : 'Confirm booking'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
