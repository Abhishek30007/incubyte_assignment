import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchFilters } from '../SearchFilters';
import { EMPTY_FILTERS, type FilterValues } from '../../lib/searchFilters';

function renderFilters(initialValues: FilterValues = EMPTY_FILTERS) {
  const onApply = vi.fn();
  const onClear = vi.fn();
  render(<SearchFilters initialValues={initialValues} onApply={onApply} onClear={onClear} />);
  return { onApply, onClear };
}

const form = () => screen.getByRole('search', { name: 'Search events' });

describe('SearchFilters (FE-4)', () => {
  it('renders labelled filters, including every category', () => {
    renderFilters();

    for (const label of [
      'Name',
      'Venue',
      'Category',
      'From',
      'To',
      'Min price (₹)',
      'Max price (₹)',
    ]) {
      expect(within(form()).getByLabelText(label)).toBeInTheDocument();
    }
    const options = within(screen.getByLabelText('Category')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'All categories',
      'Concert',
      'Conference',
      'Sports',
      'Theatre',
      'Comedy',
      'Festival',
      'Other',
    ]);
    expect(screen.getByLabelText('From')).toHaveAttribute('type', 'date');
  });

  it('starts from the given values (e.g. from the URL)', () => {
    renderFilters({ ...EMPTY_FILTERS, name: 'rock', category: 'concert', maxPrice: '2000' });

    expect(screen.getByLabelText('Name')).toHaveValue('rock');
    expect(screen.getByLabelText('Category')).toHaveValue('concert');
    expect(screen.getByLabelText('Max price (₹)')).toHaveValue('2000');
  });

  it('applies the entered filters', async () => {
    const { onApply } = renderFilters();

    await userEvent.type(screen.getByLabelText('Venue'), 'mumbai');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'sports');
    await userEvent.type(screen.getByLabelText('From'), '2027-01-10');
    await userEvent.type(screen.getByLabelText('Min price (₹)'), '500');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(onApply).toHaveBeenCalledWith({
      ...EMPTY_FILTERS,
      venue: 'mumbai',
      category: 'sports',
      from: '2027-01-10',
      minPrice: '500',
    });
  });

  it('shows validation errors on the fields instead of applying', async () => {
    const { onApply } = renderFilters();

    await userEvent.type(screen.getByLabelText('Min price (₹)'), '900');
    await userEvent.type(screen.getByLabelText('Max price (₹)'), '100');
    await userEvent.type(screen.getByLabelText('From'), '2027-01-12');
    await userEvent.type(screen.getByLabelText('To'), '2027-01-10');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(screen.getByLabelText('Max price (₹)')).toHaveAccessibleDescription(
      'Max price must be at least the min price',
    );
    expect(screen.getByLabelText('To')).toHaveAccessibleDescription(
      'End date must be on or after the start date',
    );
    expect(onApply).not.toHaveBeenCalled();
  });

  it('clears every field and reports it', async () => {
    const { onClear } = renderFilters({ ...EMPTY_FILTERS, name: 'rock', category: 'concert' });

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Category')).toHaveValue('');
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
