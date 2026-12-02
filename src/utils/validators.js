/**
 * Validate an Indian mobile number (accepts 10 digits or +91 / 0 prefix).
 * Returns { valid, normalized, error }.
 */
export function validateMobileNumber(rawValue, { required = false } = {}) {
  const raw = String(rawValue || '').trim();
  if (!raw) {
    if (required) {
      return { valid: false, normalized: '', error: 'Customer mobile number is required.' };
    }
    return { valid: true, normalized: '', error: '' };
  }

  const digitsOnly = raw.replace(/\D/g, '');
  let local10 = digitsOnly;

  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    local10 = digitsOnly.slice(2);
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
    local10 = digitsOnly.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(local10)) {
    return {
      valid: false,
      normalized: raw,
      error: 'Enter a valid 10-digit Indian mobile number (starts with 6-9).',
    };
  }

  return { valid: true, normalized: local10, error: '' };
}

/**
 * Validate customer, vehicle, and invoice fields before saving/printing.
 */
export function validateBillForSave({ invoiceNo, billDate, custName, custPhone, vehNo, items }) {
  const errors = {};

  if (!String(invoiceNo || '').trim()) {
    errors.invoiceNo = 'Invoice number is required.';
  }
  if (!String(billDate || '').trim()) {
    errors.billDate = 'Invoice date is required.';
  }
  if (!String(custName || '').trim()) {
    errors.custName = 'Customer name is required.';
  }

  const phoneCheck = validateMobileNumber(custPhone, { required: false });
  if (!phoneCheck.valid) {
    errors.custPhone = phoneCheck.error;
  }

  const activeItems = (items || []).filter(
    (item) => String(item.desc || '').trim() !== '' || (item.rate !== '' && Number(item.rate) > 0)
  );

  if (activeItems.length === 0) {
    errors.items = 'Add at least one service or spare part item to the bill.';
  } else {
    for (const item of activeItems) {
      if (!String(item.desc || '').trim()) {
        errors.items = 'Every billed row must have a service or spare part description.';
        break;
      }
      const qty = Number(item.qty);
      const rate = Number(item.rate);
      if (!Number.isFinite(qty) || qty <= 0) {
        errors.items = `Invalid quantity for "${item.desc}". Quantity must be greater than 0.`;
        break;
      }
      if (!Number.isFinite(rate) || rate < 0) {
        errors.items = `Invalid rate for "${item.desc}". Rate cannot be negative.`;
        break;
      }
    }
  }

  if (vehNo && String(vehNo).trim().length < 4) {
    errors.vehNo = 'Vehicle registration looks too short (e.g. KL 03 AB 1234).';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    activeItems,
  };
}

/**
 * Detect whether a bill matches an already-saved invoice number or identical content.
 */
export function findDuplicateBill(savedBills, currentSnapshot) {
  const normInv = String(currentSnapshot.invoiceNo || '').trim().toLowerCase();
  const byInvoice = savedBills.find(
    (bill) => String(bill.invoiceNo || '').trim().toLowerCase() === normInv
  );

  if (byInvoice) {
    return { type: 'invoice_exists', existingBill: byInvoice };
  }

  const signature = buildBillContentSignature(currentSnapshot);
  const byContent = savedBills.find((bill) => buildBillContentSignature(bill) === signature);
  if (byContent) {
    return { type: 'identical_content', existingBill: byContent };
  }

  return null;
}

function buildBillContentSignature(bill) {
  const itemsSig = (bill.items || [])
    .map((i) => `${String(i.desc || '').trim().toLowerCase()}|${Number(i.qty)}|${Number(i.rate)}`)
    .join(';');
  return [
    String(bill.date || ''),
    String(bill.custName || '').trim().toLowerCase(),
    String(bill.vehNo || '').trim().toLowerCase(),
    String(bill.custPhone || '').trim(),
    String(Number(bill.discount || 0)),
    itemsSig,
  ].join('::');
}
