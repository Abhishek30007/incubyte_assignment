const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const wholeRupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/**
 * Formats integer paise as ₹: "₹1,234.50", or "₹1,500" when there are no paise.
 * 0 is shown as "Free".
 */
export function formatPrice(paise: number): string {
  if (paise === 0) return 'Free';
  return (paise % 100 === 0 ? wholeRupees : rupees).format(paise / 100);
}

const RUPEE_AMOUNT = /^\d+(\.\d{1,2})?$/;

/** Parses a rupee amount typed by the user into paise, or null if it isn't a plain amount. */
export function rupeesToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!RUPEE_AMOUNT.test(trimmed)) return null;
  return Math.round(Number(trimmed) * 100);
}

/** Paise as a plain rupee amount for an input (150000 -> "1500", 150050 -> "1500.50"). */
export const paiseToRupeesInput = (paise: number): string =>
  paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
