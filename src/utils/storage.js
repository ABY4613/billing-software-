import {
  DEFAULT_SERVICES,
  DEFAULT_WORKSHOP_SETTINGS,
  MAX_SAVED_BILLS,
} from '../constants/defaults.js';

const KEYS = {
  SETTINGS: 'ht_workshop_settings_v1',
  SERVICES: 'ht_workshop_services_v1',
  BILLS: 'ht_saved_bills_v1',
  LEGACY_BILLS: 'ht_savedBills',
  LEGACY_COUNTER: 'ht_invoiceCounter',
  LEGACY_NAME: 'ht_shopName',
  LEGACY_SUBTITLE: 'ht_shopSubtitle',
  LEGACY_ADDRESS: 'ht_shopAddress',
  LEGACY_PHONE: 'ht_shopPhone',
  LEGACY_LOGO: 'ht_customLogoData',
};

function safeReadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err?.name === 'QuotaExceededError'
          ? 'Browser storage is full. Export a backup and remove older bills.'
          : 'Could not write to browser storage.',
    };
  }
}

/**
 * Load workshop settings, migrating any legacy HTML-version keys seamlessly.
 */
export function loadWorkshopSettings() {
  const stored = safeReadJSON(KEYS.SETTINGS, null);
  if (stored && typeof stored === 'object') {
    return {
      ...DEFAULT_WORKSHOP_SETTINGS,
      ...stored,
      nextInvoiceNumber:
        Number.isFinite(Number(stored.nextInvoiceNumber)) && Number(stored.nextInvoiceNumber) > 0
          ? Math.floor(Number(stored.nextInvoiceNumber))
          : DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber,
    };
  }

  // Migrate legacy single-key items if present
  try {
    const legacyCounter = parseInt(localStorage.getItem(KEYS.LEGACY_COUNTER) || '', 10);
    return {
      ...DEFAULT_WORKSHOP_SETTINGS,
      shopName: localStorage.getItem(KEYS.LEGACY_NAME) || DEFAULT_WORKSHOP_SETTINGS.shopName,
      shopSubtitle:
        localStorage.getItem(KEYS.LEGACY_SUBTITLE) || DEFAULT_WORKSHOP_SETTINGS.shopSubtitle,
      shopAddress:
        localStorage.getItem(KEYS.LEGACY_ADDRESS) || DEFAULT_WORKSHOP_SETTINGS.shopAddress,
      shopPhone: localStorage.getItem(KEYS.LEGACY_PHONE) || DEFAULT_WORKSHOP_SETTINGS.shopPhone,
      customLogoData: localStorage.getItem(KEYS.LEGACY_LOGO) || '',
      nextInvoiceNumber:
        Number.isFinite(legacyCounter) && legacyCounter > 0
          ? legacyCounter
          : DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber,
    };
  } catch {
    return { ...DEFAULT_WORKSHOP_SETTINGS };
  }
}

export function saveWorkshopSettings(settings) {
  const clean = {
    ...DEFAULT_WORKSHOP_SETTINGS,
    ...settings,
    shopName: String(settings.shopName || DEFAULT_WORKSHOP_SETTINGS.shopName).trim(),
    shopSubtitle: String(settings.shopSubtitle || DEFAULT_WORKSHOP_SETTINGS.shopSubtitle).trim(),
    shopAddress: String(settings.shopAddress || DEFAULT_WORKSHOP_SETTINGS.shopAddress).trim(),
    shopPhone: String(settings.shopPhone || DEFAULT_WORKSHOP_SETTINGS.shopPhone).trim(),
    badgeText: String(settings.badgeText || DEFAULT_WORKSHOP_SETTINGS.badgeText).trim(),
    invoicePrefix: String(settings.invoicePrefix ?? 'HT-').trim(),
    nextInvoiceNumber: Math.max(1, Math.floor(Number(settings.nextInvoiceNumber) || 1001)),
    customLogoData: String(settings.customLogoData || ''),
  };
  return safeWriteJSON(KEYS.SETTINGS, clean);
}

/**
 * Load quick-add workshop services with validation.
 */
export function loadServices() {
  const stored = safeReadJSON(KEYS.SERVICES, null);
  if (!Array.isArray(stored) || stored.length === 0) {
    return DEFAULT_SERVICES.map((s) => ({ ...s }));
  }

  const valid = stored
    .filter((s) => s && typeof s.name === 'string' && s.name.trim() !== '')
    .map((s, idx) => ({
      id: String(s.id || `svc-${Date.now()}-${idx}`),
      name: s.name.trim(),
      rate: Math.max(0, Number(s.rate) || 0),
    }));

  return valid.length > 0 ? valid : DEFAULT_SERVICES.map((s) => ({ ...s }));
}

export function saveServices(services) {
  const clean = services
    .filter((s) => s && String(s.name || '').trim() !== '')
    .map((s, idx) => ({
      id: String(s.id || `svc-${Date.now()}-${idx}`),
      name: String(s.name).trim(),
      rate: Math.max(0, Number(s.rate) || 0),
    }));
  return safeWriteJSON(KEYS.SERVICES, clean);
}

/**
 * Normalize and validate a bill record object.
 */
export function normalizeSavedBill(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const items = Array.isArray(raw.items)
    ? raw.items
        .filter((i) => i && (String(i.desc || '').trim() !== '' || Number(i.rate) >= 0))
        .map((i) => ({
          desc: String(i.desc || '').trim(),
          qty: Math.max(0.01, Number(i.qty) || 1),
          rate: Math.max(0, Number(i.rate) || 0),
        }))
    : [];

  return {
    id: raw.id || Date.now() + Math.random(),
    invoiceNo: String(raw.invoiceNo || 'HT-1001').trim(),
    date: String(raw.date || '').trim(),
    custName: String(raw.custName || 'Walk-in Customer').trim(),
    vehNo: String(raw.vehNo || '-').trim(),
    vehModel: String(raw.vehModel || '-').trim(),
    custPhone: String(raw.custPhone || '').trim(),
    discount: Math.max(0, Number(raw.discount) || 0),
    subtotal: Number(raw.subtotal) || 0,
    grandTotal: String(raw.grandTotal ?? '0.00'),
    items,
    savedAt: raw.savedAt || new Date().toISOString(),
  };
}

export function loadSavedBills() {
  const stored = safeReadJSON(KEYS.BILLS, null);
  if (Array.isArray(stored)) {
    return stored.map(normalizeSavedBill).filter(Boolean);
  }

  // Fallback migrate legacy bills if present
  const legacy = safeReadJSON(KEYS.LEGACY_BILLS, null);
  if (Array.isArray(legacy)) {
    return legacy.map(normalizeSavedBill).filter(Boolean);
  }

  return [];
}

export function saveBillsList(bills) {
  const clean = bills.slice(0, MAX_SAVED_BILLS).map(normalizeSavedBill).filter(Boolean);
  return safeWriteJSON(KEYS.BILLS, clean);
}

/**
 * Validate imported backup JSON payload.
 */
export function parseBillsBackupJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  const rawBills = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.bills)
      ? parsed.bills
      : null;

  if (!rawBills) {
    throw new Error('Invalid backup file format. Expected a Honda Tech bills backup JSON.');
  }

  const normalized = rawBills.map(normalizeSavedBill).filter(Boolean);
  if (normalized.length === 0 && rawBills.length > 0) {
    throw new Error('No valid bill records found in the selected backup file.');
  }
  return normalized;
}
