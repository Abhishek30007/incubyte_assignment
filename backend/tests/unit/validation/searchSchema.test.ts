import { searchEventsSchema } from '../../../src/validation/eventSchemas';

const parse = (query: Record<string, unknown>) => searchEventsSchema.safeParse(query);

describe('searchEventsSchema', () => {
  it('accepts an empty query (no filters)', () => {
    expect(parse({})).toEqual({ success: true, data: {} });
  });

  it('parses every filter into typed values', () => {
    const result = parse({
      name: '  rock ',
      venue: 'mumbai',
      category: 'concert',
      from: '2027-01-01T00:00:00+05:30',
      to: '2027-02-01T00:00:00Z',
      minPricePaise: '0',
      maxPricePaise: '150000',
    });

    expect(result).toEqual({
      success: true,
      data: {
        name: 'rock',
        venue: 'mumbai',
        category: 'concert',
        from: new Date('2026-12-31T18:30:00.000Z'),
        to: new Date('2027-02-01T00:00:00.000Z'),
        minPricePaise: 0,
        maxPricePaise: 150000,
      },
    });
  });

  it('accepts equal bounds (from = to, min = max)', () => {
    const instant = '2027-01-10T14:30:00.000Z';

    expect(
      parse({ from: instant, to: instant, minPricePaise: '100', maxPricePaise: '100' }).success,
    ).toBe(true);
  });

  it.each([
    ['an unknown parameter', { sort: 'price' }],
    ['a blank name', { name: '   ' }],
    ['a repeated name parameter', { name: ['rock', 'jazz'] }],
    ['a blank venue', { venue: '' }],
    ['an unknown category', { category: 'opera' }],
    ['a from that is not a datetime', { from: 'yesterday' }],
    ['a to without an offset', { to: '2027-01-10T14:30:00' }],
    ['a fractional minPricePaise', { minPricePaise: '1.5' }],
    ['a negative minPricePaise', { minPricePaise: '-1' }],
    ['a non-numeric maxPricePaise', { maxPricePaise: 'abc' }],
    ['an empty maxPricePaise', { maxPricePaise: '' }],
    ['an exponent maxPricePaise', { maxPricePaise: '1e3' }],
    ['a padded minPricePaise', { minPricePaise: ' 10' }],
    ['from after to', { from: '2027-02-01T00:00:00Z', to: '2027-01-01T00:00:00Z' }],
    ['minPricePaise above maxPricePaise', { minPricePaise: '200', maxPricePaise: '100' }],
  ])('rejects %s', (_case, query) => {
    expect(parse(query).success).toBe(false);
  });
});
