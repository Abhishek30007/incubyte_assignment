import { useId, useState } from 'react';
import { deleteEvent } from '../api/events';
import { useAuth } from '../auth/AuthContext';
import { messageFor } from '../lib/errors';
import type { EventDto } from '../types';
import { ConfirmDialog } from './ConfirmDialog';

interface DeleteEventSectionProps {
  event: EventDto;
  onDeleted(): void;
}

export function DeleteEventSection({ event, onDeleted }: DeleteEventSectionProps) {
  const { api } = useAuth();
  const headingId = useId();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setConfirming(false);
    setError(null);
  }

  async function confirmDelete() {
    setPending(true);
    setError(null);
    try {
      await deleteEvent(api, event.id);
      onDeleted();
    } catch (failure) {
      setError(messageFor(failure));
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={headingId} className="mt-8 border-t border-slate-200 pt-6">
      <h2 id={headingId} className="text-lg font-semibold text-slate-900">
        Delete event
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Events with confirmed bookings can't be deleted.
      </p>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="mt-4 rounded-md border border-red-300 px-4 py-2 font-medium text-red-700 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
      >
        Delete event
      </button>
      {confirming && (
        <ConfirmDialog
          title="Delete event?"
          message={`${event.name} will be removed permanently. This can't be undone.`}
          confirmLabel="Delete event"
          pendingLabel="Deleting…"
          cancelLabel="Keep event"
          pending={pending}
          error={error}
          onConfirm={() => void confirmDelete()}
          onCancel={close}
        />
      )}
    </section>
  );
}
