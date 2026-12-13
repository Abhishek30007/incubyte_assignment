import { useState, type ChangeEvent, type FormEvent } from 'react';
import { categoryLabel } from '../lib/labels';
import { EMPTY_FILTERS, validateFilters, type FilterValues } from '../lib/searchFilters';
import { hasErrors, type FieldErrors } from '../lib/validation';
import { CATEGORIES } from '../types';
import { FormField } from './FormField';
import { SelectField } from './SelectField';

const CATEGORY_OPTIONS = [
  { value: '', label: 'All categories' },
  ...CATEGORIES.map((category) => ({ value: category, label: categoryLabel(category) })),
];

/** Text fields and buttons span both columns on phones; dates and prices sit in pairs. */
const WIDE = 'col-span-2 sm:col-span-1';

interface SearchFiltersProps {
  initialValues: FilterValues;
  onApply(values: FilterValues): void;
  onClear(): void;
}

export function SearchFilters({ initialValues, onApply, onClear }: SearchFiltersProps) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<FieldErrors<keyof FilterValues>>({});

  const update =
    (field: keyof FilterValues) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setValues((current) => ({ ...current, [field]: event.target.value }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateFilters(values);
    setErrors(found);
    if (!hasErrors(found)) onApply(values);
  };

  const handleClear = () => {
    setValues(EMPTY_FILTERS);
    setErrors({});
    onClear();
  };

  return (
    <form
      role="search"
      aria-label="Search events"
      noValidate
      onSubmit={handleSubmit}
      className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:gap-x-4 lg:grid-cols-4"
    >
      <FormField label="Name" value={values.name} onChange={update('name')} className={WIDE} />
      <FormField label="Venue" value={values.venue} onChange={update('venue')} className={WIDE} />
      <SelectField
        label="Category"
        options={CATEGORY_OPTIONS}
        value={values.category}
        onChange={update('category')}
        className={WIDE}
      />
      <FormField label="From" type="date" value={values.from} onChange={update('from')} />
      <FormField
        label="To"
        type="date"
        value={values.to}
        onChange={update('to')}
        error={errors.to}
      />
      <FormField
        label="Min price (₹)"
        inputMode="decimal"
        value={values.minPrice}
        onChange={update('minPrice')}
        error={errors.minPrice}
      />
      <FormField
        label="Max price (₹)"
        inputMode="decimal"
        value={values.maxPrice}
        onChange={update('maxPrice')}
        error={errors.maxPrice}
      />
      <div className={`flex items-end gap-2 ${WIDE}`}>
        <button
          type="submit"
          className="flex-1 rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          Search
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="flex-1 rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          Clear
        </button>
      </div>
    </form>
  );
}
