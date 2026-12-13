import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { createEvent, updateEvent } from '../api/events';
import { useAuth } from '../auth/AuthContext';
import { AddSeatsForm } from '../components/AddSeatsForm';
import { DeleteEventSection } from '../components/DeleteEventSection';
import { EventForm } from '../components/EventForm';
import { LoadError } from '../components/LoadError';
import { Toast } from '../components/Toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useEvents } from '../hooks/useEvents';
import {
  EMPTY_EVENT_FORM,
  eventToFormValues,
  toCreatePayload,
  toUpdatePayload,
  type EventFormValues,
} from '../lib/eventForm';
import type { EventDto } from '../types';

const NO_FILTERS = {};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">{title}</h1>
      {children}
    </section>
  );
}

function CreateEvent() {
  useDocumentTitle('New event');
  const { api } = useAuth();
  const navigate = useNavigate();

  async function create(values: EventFormValues) {
    const event = await createEvent(api, toCreatePayload(values));
    navigate('/', { state: { toast: `Event ${event.name} created.` } });
  }

  return (
    <Panel title="New event">
      <EventForm
        initialValues={EMPTY_EVENT_FORM}
        includeSeats
        submitLabel="Create event"
        onSubmit={create}
      />
    </Panel>
  );
}

interface EditEventFormProps {
  event: EventDto;
  onSeatsChanged(seatsAvailable: number): void;
}

function EditEventForm({ event, onSeatsChanged }: EditEventFormProps) {
  const { api } = useAuth();
  const navigate = useNavigate();
  const [toast, setToast] = useState<string | null>(null);

  async function save(values: EventFormValues) {
    const updated = await updateEvent(api, event.id, toUpdatePayload(values));
    navigate('/', { state: { toast: `Event ${updated.name} updated.` } });
  }

  return (
    <Panel title="Edit event">
      <EventForm
        initialValues={eventToFormValues(event)}
        includeSeats={false}
        submitLabel="Save changes"
        onSubmit={save}
      />
      <AddSeatsForm
        event={event}
        onAdded={(updated, message) => {
          onSeatsChanged(updated.seatsAvailable);
          setToast(message);
        }}
      />
      <DeleteEventSection
        event={event}
        onDeleted={() => navigate('/', { state: { toast: `Event ${event.name} deleted.` } })}
      />
      <Toast message={toast} onDismiss={() => setToast(null)} />
    </Panel>
  );
}

/** Only upcoming events are editable, so the event is looked up in the upcoming list. */
function EditEvent({ eventId }: { eventId: string }) {
  useDocumentTitle('Edit event');
  const { loading, events, error, reload, updateSeats } = useEvents(NO_FILTERS);
  const event = events.find((candidate) => candidate.id === eventId);

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading event"
        className="mx-auto h-96 w-full max-w-2xl animate-pulse rounded-xl border border-slate-200 bg-white"
      />
    );
  }
  if (error) {
    return <LoadError title="Couldn't load the event." message={error} onRetry={reload} />;
  }
  if (!event) {
    return (
      <section className="py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Event not found</h1>
        <p className="mt-2 text-slate-600">It may have started already or been deleted.</p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          Back to events
        </Link>
      </section>
    );
  }
  return (
    <EditEventForm
      event={event}
      onSeatsChanged={(seatsAvailable) => updateSeats(event.id, seatsAvailable)}
    />
  );
}

export function AdminEventFormPage() {
  const { id } = useParams();
  return id ? <EditEvent eventId={id} /> : <CreateEvent />;
}
