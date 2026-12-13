import { useNavigate } from 'react-router';
import { createEvent } from '../api/events';
import { useAuth } from '../auth/AuthContext';
import { EventForm } from '../components/EventForm';
import { EMPTY_EVENT_FORM, toCreatePayload, type EventFormValues } from '../lib/eventForm';

export function AdminEventFormPage() {
  const { api } = useAuth();
  const navigate = useNavigate();

  async function create(values: EventFormValues) {
    const event = await createEvent(api, toCreatePayload(values));
    navigate('/', { state: { toast: `Event ${event.name} created.` } });
  }

  return (
    <section className="mx-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">New event</h1>
      <EventForm
        initialValues={EMPTY_EVENT_FORM}
        includeSeats
        submitLabel="Create event"
        onSubmit={create}
      />
    </section>
  );
}
