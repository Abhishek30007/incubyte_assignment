import { formatPrice, rupeesToPaise } from '../money';

describe('formatPrice', () => {
  it.each([
    [123450, '₹1,234.50'],
    [150000, '₹1,500.00'],
    [5, '₹0.05'],
    [100000000, '₹10,00,000.00'],
  ])('formats %i paise as %s', (paise, expected) => {
    expect(formatPrice(paise)).toBe(expected);
  });

  it('shows Free for 0 paise', () => {
    expect(formatPrice(0)).toBe('Free');
  });
});

describe('rupeesToPaise', () => {
  it.each([
    ['1500', 150000],
    ['1500.5', 150050],
    ['1234.56', 123456],
    ['0', 0],
    [' 99 ', 9900],
  ])('converts %p rupees to %i paise', (input, expected) => {
    expect(rupeesToPaise(input)).toBe(expected);
  });

  it.each(['', 'abc', '-5', '1.234', '1,500', '1e3'])('returns null for %p', (input) => {
    expect(rupeesToPaise(input)).toBeNull();
  });
});
