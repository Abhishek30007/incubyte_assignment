import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { validateEventForm, type EventFormField, type EventFormValues } from '../lib/eventForm';
import { messageFor } from '../lib/errors';
import { categoryLabel } from '../lib/labels';
import type { FieldErrors } from '../lib/validation';
import { CATEGORIES } from '../types';
import { FormField } from './FormField';
import { SelectField } from './SelectField';
import { SubmitButton } from './SubmitButton';

const CATEGORY_OPTIONS = [
  { value: '', label: 'Choose a category' },
  ...CATEGORIES.map((category) => ({ value: category, label: categoryLabel(category) })),
];

/** API conflicts that belong to a single field. */
const FIELD_FOR_CODE: Partial<Record<string, EventFormField>> = {
  DUPLICATE_EVENT_CODE: 'code',
  EVENT_IN_PAST: 'startsAt',
};

interface EventFormProps {
  initialValues: EventFormValues;
  /** Seats are set on create; editing changes them through "Add seats". */
  includeSeats: boolean;
  submitLabel: string;
  /** Saves the values; a thrown ApiError is shown on its field or in an alert. */
  onSubmit(values: EventFormValues): Promise<void>;
}

export function EventForm({ initialValues, includeSeats, submitLabel, onSubmit }: EventFormProps) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<FieldErrors<EventFormField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const bind = (field: EventFormField) => ({
    value: values[field],
    error: errors[field],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [field]: event.target.value })),
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateEventForm(values, { now: Date.now(), includeSeats });
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    setPending(true);
    try {
      await onSubmit(values);
    } catch (error) {
      const field = error instanceof ApiError ? FIELD_FOR_CODE[error.code] : undefined;
      if (field) setErrors({ [field]: messageFor(error) });
      else setFormError(messageFor(error));
      setPending(false);
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      {formError && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2"
        >
          {formError}
        </p>
      )}
      <FormField label="Code" autoCapitalize="characters" {...bind('code')} />
      <SelectField label="Category" options={CATEGORY_OPTIONS} {...bind('category')} />
      <FormField label="Name" className="sm:col-span-2" {...bind('name')} />
      <FormField label="Venue" className="sm:col-span-2" {...bind('venue')} />
      <FormField label="Starts at" type="datetime-local" {...bind('startsAt')} />
      <FormField label="Price (₹)" inputMode="decimal" {...bind('price')} />
      {includeSeats && <FormField label="Seats" inputMode="numeric" {...bind('seats')} />}
      <div className="sm:col-span-2">
        <SubmitButton pending={pending} label={submitLabel} pendingLabel="Saving…" />
      </div>
    </form>
  );
}
