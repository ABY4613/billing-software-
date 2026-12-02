/**
 * Round a numeric value cleanly to 2 decimal places to avoid floating-point drift.
 */
export function roundCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Format an amount in Indian Numbering System (e.g. 1,250.00).
 */
export function formatINR(value) {
  const safe = roundCurrency(value);
  return safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Compute billing line amount and invoice summary totals.
 */
export function calculateInvoiceTotals(items, discountRaw) {
  let subtotal = 0;
  for (const item of items) {
    const qty = Number(item.qty);
    const rate = Number(item.rate);
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
    const safeRate = Number.isFinite(rate) && rate >= 0 ? rate : 0;
    subtotal = roundCurrency(subtotal + roundCurrency(safeQty * safeRate));
  }

  const parsedDiscount = Number(discountRaw);
  const safeDiscount =
    Number.isFinite(parsedDiscount) && parsedDiscount >= 0
      ? roundCurrency(parsedDiscount)
      : 0;
  const clampedDiscount = Math.min(safeDiscount, subtotal);
  const grandTotal = roundCurrency(Math.max(0, subtotal - clampedDiscount));

  return {
    subtotal,
    discount: safeDiscount,
    appliedDiscount: clampedDiscount,
    discountExceedsSubtotal: safeDiscount > subtotal && subtotal > 0,
    grandTotal,
  };
}

/**
 * Format today's local date as YYYY-MM-DD for HTML date input.
 */
export function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format invoice number from prefix and numeric counter.
 */
export function formatInvoiceNumber(prefix, num) {
  const cleanPrefix = (prefix ?? 'HT-').trim();
  const cleanNum = Number.isFinite(Number(num)) && Number(num) > 0 ? Math.floor(Number(num)) : 1001;
  return `${cleanPrefix}${cleanNum}`;
}

/**
 * Format vehicle registration text into clean uppercase spacing (e.g. "kl03ab1234" -> "KL 03 AB 1234").
 */
export function normalizeVehicleReg(input) {
  const compact = String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!compact) return '';

  // Match standard Indian RTO plate: State(2) + RTO(1-2 digits) + Series(1-3 letters) + Number(1-4 digits)
  const rtoMatch = compact.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  if (rtoMatch) {
    return `${rtoMatch[1]} ${rtoMatch[2]} ${rtoMatch[3]} ${rtoMatch[4]}`;
  }

  // Fallback: separate letter/digit boundaries cleanly
  return String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
