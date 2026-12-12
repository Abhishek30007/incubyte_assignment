import {
  EMPTY_FILTERS,
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  toApiQuery,
  validateFilters,
} from '../searchFilters';

describe('search filters', () => {
  it('reads filter values from URL params, ignoring unknown ones', () => {
    const params = new URLSearchParams('name=rock&category=concert&minPrice=500&sort=price');

    expect(filtersFromParams(params)).toEqual({
      ...EMPTY_FILTERS,
      name: 'rock',
      category: 'concert',
      minPrice: '500',
    });
  });

  it('writes only non-blank, trimmed values back to URL params', () => {
    const params = filtersToParams({
      ...EMPTY_FILTERS,
      name: '  rock ',
      venue: '   ',
      from: '2027-01-10',
    });

    expect(params.toString()).toBe('name=rock&from=2027-01-10');
  });

  it('knows whether any filter is active', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, venue: ' ' })).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, category: 'sports' })).toBe(true);
  });

  it('converts values to the API query: trimmed text, local day bounds, prices in paise', () => {
    const query = toApiQuery({
      name: ' rock ',
      venue: 'mumbai',
      category: 'concert',
      from: '2027-01-10',
      to: '2027-01-12',
      minPrice: '500',
      maxPrice: '1500.50',
    });

    expect(query).toEqual({
      name: 'rock',
      venue: 'mumbai',
      category: 'concert',
      from: '2027-01-09T18:30:00.000Z',
      to: '2027-01-12T18:29:59.999Z',
      minPricePaise: '50000',
      maxPricePaise: '150050',
    });
  });

  it('leaves blank values out of the API query', () => {
    expect(toApiQuery({ ...EMPTY_FILTERS, name: 'jazz' })).toEqual({ name: 'jazz' });
  });

  describe('validation', () => {
    it('accepts empty and consistent filters', () => {
      expect(validateFilters(EMPTY_FILTERS)).toEqual({});
      expect(
        validateFilters({
          ...EMPTY_FILTERS,
          from: '2027-01-10',
          to: '2027-01-10',
          minPrice: '100',
          maxPrice: '100',
        }),
      ).toEqual({});
    });

    it('flags prices that are not plain rupee amounts', () => {
      expect(validateFilters({ ...EMPTY_FILTERS, minPrice: 'abc', maxPrice: '-1' })).toEqual({
        minPrice: 'Enter a valid amount',
        maxPrice: 'Enter a valid amount',
      });
    });

    it('flags a max price below the min price', () => {
      expect(validateFilters({ ...EMPTY_FILTERS, minPrice: '500', maxPrice: '100' })).toEqual({
        maxPrice: 'Max price must be at least the min price',
      });
    });

    it('flags an end date before the start date', () => {
      expect(validateFilters({ ...EMPTY_FILTERS, from: '2027-01-12', to: '2027-01-10' })).toEqual({
        to: 'End date must be on or after the start date',
      });
    });
  });
});
