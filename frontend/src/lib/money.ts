const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

/** Formats integer paise as ₹ (e.g. 123450 -> "₹1,234.50"); 0 is shown as "Free". */
export const formatPrice = (paise: number): string =>
  paise === 0 ? 'Free' : rupees.format(paise / 100);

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
