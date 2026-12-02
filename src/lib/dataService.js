'use client';

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_SERVICES, DEFAULT_WORKSHOP_SETTINGS } from '../constants/defaults.js';
import {
  calculateInvoiceTotals,
  formatInvoiceNumber,
  normalizeVehicleReg,
  roundCurrency,
} from '../utils/formatters.js';
import { validateBillForSave, validateMobileNumber } from '../utils/validators.js';
import { getFirebaseClients } from './firebaseClient.js';

const DEFAULT_CATEGORIES = [
  { id: 'cat-1', name: 'General Service & Wash', sort_order: 1, is_active: true },
  { id: 'cat-2', name: 'Engine & Transmission', sort_order: 2, is_active: true },
  { id: 'cat-3', name: 'Brakes, Cables & Electrical', sort_order: 3, is_active: true },
  { id: 'cat-4', name: 'Labour & Diagnostics', sort_order: 4, is_active: true },
];

const SERVICE_CAT_MAP = {
  'Full General Service': 'cat-1',
  'Water Wash & Polish': 'cat-1',
  'Engine Oil Change (4T)': 'cat-2',
  'Scooter Gear Oil': 'cat-2',
  'V-Belt / Drive Belt': 'cat-2',
  'Clutch Roller Set': 'cat-2',
  'Air Filter Element': 'cat-2',
  'Carburetor / Injector Clean': 'cat-2',
  'Chain Sprocket Work': 'cat-2',
  'Brake Shoe / Brake Pad': 'cat-3',
  'Spark Plug': 'cat-3',
  'Fork Oil & Seal Work': 'cat-3',
  'Accelerator / Brake Cable': 'cat-3',
  'Battery Charge / Check': 'cat-3',
  'Labour Charge': 'cat-4',
};

export function toInvoiceKey(invoiceNo) {
  return String(invoiceNo || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
}

function makeUid(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getDbOrThrow() {
  const clients = getFirebaseClients();
  if (!clients) {
    throw new Error('Firebase client is not initialized.');
  }
  return clients;
}

function isFirestoreNotReadyError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code.includes('unavailable') ||
    code.includes('failed-precondition') ||
    msg.includes('database') ||
    msg.includes('cloud firestore api') ||
    msg.includes('offline')
  );
}

// ============================================================
// 1. PUBLIC BILLING BOOTSTRAP & COUNTER SAVE
// ============================================================

export async function bootstrapBillingData() {
  const fallbackServices = DEFAULT_SERVICES.map((s, idx) => ({
    id: `svc-${idx + 1}`,
    name: s.name,
    rate: s.rate,
    categoryName: 'Workshop',
  }));

  try {
    const { db } = getDbOrThrow();
    const [settingsSnap, counterSnap, servicesSnap, catsSnap] = await Promise.all([
      getDoc(doc(db, 'workshop_settings', '1')),
      getDoc(doc(db, 'workshop_meta', 'invoice_counter')),
      getDocs(collection(db, 'services')),
      getDocs(collection(db, 'service_categories')),
    ]);

    const ws = settingsSnap.exists() ? settingsSnap.data() : null;
    const counterNum = counterSnap.exists()
      ? Number(counterSnap.data().next_number || 1001)
      : Number(ws?.next_invoice_number || 1001);

    const settings = ws
      ? {
          shopName: ws.shop_name || DEFAULT_WORKSHOP_SETTINGS.shopName,
          shopSubtitle: ws.shop_subtitle || DEFAULT_WORKSHOP_SETTINGS.shopSubtitle,
          badgeText: ws.badge_text ?? DEFAULT_WORKSHOP_SETTINGS.badgeText,
          shopAddress: ws.address || DEFAULT_WORKSHOP_SETTINGS.shopAddress,
          shopPhone: ws.phone || DEFAULT_WORKSHOP_SETTINGS.shopPhone,
          customLogoData: ws.logo_data || '',
          invoicePrefix: ws.invoice_prefix ?? DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
          nextInvoiceNumber: counterNum,
          defaultDiscount: Number(ws.default_discount || 0),
          taxEnabled: Boolean(ws.tax_enabled),
          taxRate: Number(ws.tax_rate || 0),
        }
      : { ...DEFAULT_WORKSHOP_SETTINGS, nextInvoiceNumber: counterNum, defaultDiscount: 0 };

    const catMap = new Map(catsSnap.docs.map((d) => [d.id, d.data().name]));
    const dbServices = servicesSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((s) => !s.is_deleted && s.is_active !== false)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
      .map((s) => ({
        id: s.id,
        name: s.name,
        rate: Number(s.default_price || 0),
        categoryName: catMap.get(s.category_id) || 'Workshop',
      }));

    const localCounter = getLocalNextInvoiceNumber(settings.invoicePrefix, settings.nextInvoiceNumber);
    const effectiveCounter = Math.max(settings.nextInvoiceNumber, localCounter);

    return {
      cloudReady: true,
      settings: { ...settings, nextInvoiceNumber: effectiveCounter },
      services: dbServices.length > 0 ? dbServices : fallbackServices,
      nextInvoiceNo: formatInvoiceNumber(settings.invoicePrefix, effectiveCounter),
    };
  } catch (err) {
    const localNext = getLocalNextInvoiceNumber(
      DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
      DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber
    );
    return {
      cloudReady: false,
      cloudError: isFirestoreNotReadyError(err)
        ? 'Cloud Firestore is not enabled yet in your Firebase project.'
        : err?.message || 'Unable to connect to Firebase Firestore.',
      settings: {
        ...DEFAULT_WORKSHOP_SETTINGS,
        nextInvoiceNumber: localNext,
        defaultDiscount: 0,
      },
      services: fallbackServices,
      nextInvoiceNo: formatInvoiceNumber(DEFAULT_WORKSHOP_SETTINGS.invoicePrefix, localNext),
    };
  }
}

const LOCAL_BILLS_KEY = 'ht_offline_bills_v1';
const LOCAL_COUNTER_KEY = 'ht_offline_counter_v1';

export function getLocalSavedBills() {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_BILLS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getLocalNextInvoiceNumber(prefix, defaultNum = 1001) {
  if (typeof window === 'undefined') return defaultNum;
  try {
    const stored = parseInt(localStorage.getItem(LOCAL_COUNTER_KEY) || '', 10);
    let candidate = Number.isFinite(stored) && stored > 0 ? stored : defaultNum;
    const used = new Set(
      getLocalSavedBills().map((b) => String(b.invoice_no || '').toLowerCase())
    );
    while (used.has(formatInvoiceNumber(prefix, candidate).toLowerCase())) {
      candidate += 1;
    }
    return candidate;
  } catch {
    return defaultNum;
  }
}

export function saveLocalBillFallback(payload, prefix = 'HT-') {
  const validation = validateBillForSave({
    invoiceNo: payload.invoiceNo,
    billDate: payload.billDate,
    custName: payload.custName,
    custPhone: payload.custPhone,
    vehNo: payload.vehNo,
    items: payload.items,
  });
  if (!validation.isValid) {
    const err = new Error(Object.values(validation.errors)[0] || 'Invalid invoice data.');
    err.errors = validation.errors;
    throw err;
  }

  const cleanInvoiceNo = String(payload.invoiceNo).trim();
  const existing = getLocalSavedBills();
  const duplicate = existing.find(
    (b) => String(b.invoice_no || '').toLowerCase() === cleanInvoiceNo.toLowerCase()
  );
  if (duplicate) {
    const nextNum = getLocalNextInvoiceNumber(prefix, 1001);
    const err = new Error(`Invoice "${cleanInvoiceNo}" already exists locally.`);
    err.code = 'DUPLICATE_INVOICE_NO';
    err.suggestedInvoiceNo = formatInvoiceNumber(prefix, nextNum);
    throw err;
  }

  const totals = calculateInvoiceTotals(validation.activeItems, Number(payload.discount || 0));
  const now = new Date().toISOString();
  const record = {
    id: `local-${Date.now()}`,
    invoice_no: cleanInvoiceNo,
    invoice_date: payload.billDate || now.slice(0, 10),
    customer_name_snapshot: String(payload.custName || '').trim(),
    customer_mobile_snapshot: String(payload.custPhone || '').trim(),
    vehicle_reg_no: normalizeVehicleReg(payload.vehNo),
    vehicle_model: String(payload.vehModel || '').trim(),
    subtotal: Number(totals.subtotal.toFixed(2)),
    discount: Number(totals.appliedDiscount.toFixed(2)),
    grand_total: Number(totals.grandTotal.toFixed(2)),
    payment_method: payload.paymentMethod || 'cash',
    items: validation.activeItems.map((it, idx) => {
      const qty = roundCurrency(Number(it.qty) || 1);
      const rate = roundCurrency(Number(it.rate) || 0);
      return {
        line_no: idx + 1,
        particulars: String(it.desc).trim(),
        quantity: Number(qty.toFixed(2)),
        rate: Number(rate.toFixed(2)),
        amount: Number(roundCurrency(qty * rate).toFixed(2)),
      };
    }),
    created_at: now,
  };

  const nextList = [record, ...existing].slice(0, 300);
  localStorage.setItem(LOCAL_BILLS_KEY, JSON.stringify(nextList));
  const matchNum = cleanInvoiceNo.match(/(\d+)$/);
  if (matchNum) {
    localStorage.setItem(LOCAL_COUNTER_KEY, String(parseInt(matchNum[1], 10) + 1));
  }
  return record;
}

export function deleteLocalSavedBill(id) {
  const next = getLocalSavedBills().filter((b) => b.id !== id);
  localStorage.setItem(LOCAL_BILLS_KEY, JSON.stringify(next));
  return next;
}

export async function saveCounterBill(payload) {
  const validation = validateBillForSave({
    invoiceNo: payload.invoiceNo,
    billDate: payload.billDate,
    custName: payload.custName,
    custPhone: payload.custPhone,
    vehNo: payload.vehNo,
    items: payload.items,
  });

  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Invalid invoice data.';
    const err = new Error(firstMsg);
    err.errors = validation.errors;
    throw err;
  }

  const discountRaw = Number(payload.discount || 0);
  if (!Number.isFinite(discountRaw) || discountRaw < 0) {
    throw new Error('Discount cannot be negative.');
  }

  const cleanInvoiceNo = String(payload.invoiceNo).trim();
  const invoiceKey = toInvoiceKey(cleanInvoiceNo);
  const totals = calculateInvoiceTotals(validation.activeItems, discountRaw);
  const cleanName = String(payload.custName || '').trim();
  const cleanPhone = String(payload.custPhone || '').trim();
  const cleanVehNo = normalizeVehicleReg(payload.vehNo);
  const cleanModel = String(payload.vehModel || '').trim();
  const paymentMethod = ['cash', 'upi', 'card', 'other'].includes(payload.paymentMethod)
    ? payload.paymentMethod
    : 'cash';

  const { db } = getDbOrThrow();

  const savedInvoice = await runTransaction(db, async (tx) => {
    const invRef = doc(db, 'invoices', invoiceKey);
    const counterRef = doc(db, 'workshop_meta', 'invoice_counter');
    const settingsRef = doc(db, 'workshop_settings', '1');

    const [invSnap, counterSnap, settingsSnap] = await Promise.all([
      tx.get(invRef),
      tx.get(counterRef),
      tx.get(settingsRef),
    ]);

    const prefix = settingsSnap.exists()
      ? settingsSnap.data().invoice_prefix || 'HT-'
      : DEFAULT_WORKSHOP_SETTINGS.invoicePrefix;
    const currentCounter = counterSnap.exists()
      ? Number(counterSnap.data().next_number || 1001)
      : 1001;

    if (invSnap.exists()) {
      const err = new Error(`Invoice "${cleanInvoiceNo}" already exists.`);
      err.code = 'DUPLICATE_INVOICE_NO';
      err.suggestedInvoiceNo = formatInvoiceNumber(prefix, currentCounter + 1);
      throw err;
    }

    const now = new Date().toISOString();
    const invoiceDateObj = payload.billDate
      ? new Date(`${payload.billDate}T${new Date().toTimeString().slice(0, 8)}`)
      : new Date();
    const invoiceDateIso = Number.isNaN(invoiceDateObj.getTime())
      ? now
      : invoiceDateObj.toISOString();

    const customerId = makeUid('cust');
    const vehicleId = cleanVehNo ? makeUid('veh') : '';

    const items = validation.activeItems.map((item, idx) => {
      const qty = roundCurrency(Number(item.qty) || 1);
      const rate = roundCurrency(Number(item.rate) || 0);
      const amount = roundCurrency(qty * rate);
      return {
        line_no: idx + 1,
        service_id: item.serviceId || '',
        particulars: String(item.desc).trim(),
        quantity: Number(qty.toFixed(2)),
        rate: Number(rate.toFixed(2)),
        amount: Number(amount.toFixed(2)),
      };
    });

    const record = {
      id: invoiceKey,
      invoice_no: cleanInvoiceNo,
      invoice_date: invoiceDateIso,
      customer_id: customerId,
      vehicle_id: vehicleId,
      customer_name_snapshot: cleanName,
      customer_mobile_snapshot: cleanPhone,
      vehicle_reg_no: cleanVehNo,
      vehicle_model: cleanModel,
      subtotal: Number(totals.subtotal.toFixed(2)),
      discount: Number(totals.appliedDiscount.toFixed(2)),
      grand_total: Number(totals.grandTotal.toFixed(2)),
      payment_status: 'paid',
      payment_method: paymentMethod,
      notes: String(payload.notes || '').trim(),
      items,
      is_deleted: false,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    };

    tx.set(invRef, record);

    const expectedCurrent = formatInvoiceNumber(prefix, currentCounter);
    const nextNum =
      cleanInvoiceNo.toLowerCase() === expectedCurrent.toLowerCase()
        ? currentCounter + 1
        : currentCounter;
    tx.set(counterRef, { next_number: nextNum, updated_at: now }, { merge: true });

    // Create customer, vehicle & audit entries cleanly
    tx.set(doc(db, 'customers', customerId), {
      id: customerId,
      name: cleanName,
      mobile: cleanPhone,
      notes: '',
      is_deleted: false,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    });

    if (cleanVehNo && vehicleId) {
      tx.set(doc(db, 'vehicles', vehicleId), {
        id: vehicleId,
        customer_id: customerId,
        reg_no: cleanVehNo,
        model: cleanModel,
        is_deleted: false,
        created_at: now,
        updated_at: now,
      });
    }

    const auditId = makeUid('aud');
    tx.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      actor_username: 'counter',
      action: 'CREATE_INVOICE',
      entity_type: 'invoice',
      entity_id: invoiceKey,
      details: {
        invoice_no: cleanInvoiceNo,
        grand_total: record.grand_total,
        item_count: items.length,
      },
      created_at: now,
    });

    return record;
  });

  return savedInvoice;
}

// ============================================================
// 2. ADMIN AUTHENTICATION & FIRST-TIME SEEDING
// ============================================================

export function subscribeAdminAuth(callback) {
  const clients = getFirebaseClients();
  if (!clients) {
    callback({ user: null, checking: false });
    return () => {};
  }
  return onAuthStateChanged(clients.auth, async (fbUser) => {
    if (!fbUser) {
      callback({ user: null, checking: false });
      return;
    }
    try {
      const adminSnap = await getDoc(doc(clients.db, 'admins', fbUser.uid));
      if (!adminSnap.exists()) {
        callback({ user: null, checking: false, notAdmin: true });
        return;
      }
      callback({
        user: {
          uid: fbUser.uid,
          email: fbUser.email,
          role: adminSnap.data().role || 'admin',
        },
        checking: false,
      });
    } catch {
      callback({ user: null, checking: false });
    }
  });
}

export async function getAdminSetupStatus() {
  try {
    const { db } = getDbOrThrow();
    const lockSnap = await getDoc(doc(db, 'workshop_meta', 'auth_lock'));
    return { cloudReady: true, needsInitialSetup: !lockSnap.exists() };
  } catch (err) {
    return {
      cloudReady: false,
      needsInitialSetup: false,
      error: err?.message || 'Firestore unavailable.',
    };
  }
}

async function initializeOwnerAndSeeds(db, uid, email) {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(doc(db, 'workshop_meta', 'auth_lock'), {
    ownerUid: uid,
    ownerEmail: email.trim(),
    lockedAt: now,
  });
  batch.set(doc(db, 'admins', uid), {
    uid,
    email: email.trim(),
    role: 'admin',
    created_at: now,
  });

  const settingsSnap = await getDoc(doc(db, 'workshop_settings', '1'));
  if (!settingsSnap.exists()) {
    batch.set(doc(db, 'workshop_settings', '1'), {
      id: '1',
      shop_name: DEFAULT_WORKSHOP_SETTINGS.shopName,
      shop_subtitle: DEFAULT_WORKSHOP_SETTINGS.shopSubtitle,
      badge_text: DEFAULT_WORKSHOP_SETTINGS.badgeText,
      address: DEFAULT_WORKSHOP_SETTINGS.shopAddress,
      phone: DEFAULT_WORKSHOP_SETTINGS.shopPhone,
      logo_data: '',
      invoice_prefix: DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
      next_invoice_number: DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber,
      default_discount: 0,
      tax_enabled: false,
      tax_rate: 0,
      updated_at: now,
    });
    batch.set(doc(db, 'workshop_meta', 'invoice_counter'), {
      next_number: DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber,
      updated_at: now,
    });
  }

  const catsSnap = await getDocs(collection(db, 'service_categories'));
  if (catsSnap.empty) {
    for (const cat of DEFAULT_CATEGORIES) {
      batch.set(doc(db, 'service_categories', cat.id), {
        ...cat,
        created_at: now,
        updated_at: now,
      });
    }
  }

  const svcSnap = await getDocs(collection(db, 'services'));
  if (svcSnap.empty) {
    DEFAULT_SERVICES.forEach((s, idx) => {
      const id = `svc-${idx + 1}`;
      batch.set(doc(db, 'services', id), {
        id,
        category_id: SERVICE_CAT_MAP[s.name] || 'cat-1',
        name: s.name,
        default_price: Number(s.rate),
        is_active: true,
        is_deleted: false,
        sort_order: idx + 1,
        created_at: now,
        updated_at: now,
      });
    });
  }

  const auditId = makeUid('aud');
  batch.set(doc(db, 'audit_logs', auditId), {
    id: auditId,
    actor_username: email.trim(),
    action: 'INITIAL_ADMIN_CREATED',
    entity_type: 'admin',
    entity_id: uid,
    details: { email: email.trim() },
    created_at: now,
  });

  await batch.commit();
}

export async function setupInitialAdmin(email, password) {
  const { auth, db } = getDbOrThrow();
  const lockBefore = await getDoc(doc(db, 'workshop_meta', 'auth_lock'));
  if (lockBefore.exists()) {
    throw new Error('An admin account is already configured. Please sign in instead.');
  }

  let cred;
  try {
    cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  } catch (err) {
    if (err?.code === 'auth/email-already-in-use') {
      return signInAdmin(email, password);
    }
    throw err;
  }
  await initializeOwnerAndSeeds(db, cred.user.uid, cred.user.email || email.trim());
  return { uid: cred.user.uid, email: cred.user.email, role: 'admin' };
}

export async function signInAdmin(email, password) {
  const { auth, db } = getDbOrThrow();
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  const adminSnap = await getDoc(doc(db, 'admins', cred.user.uid));
  if (!adminSnap.exists()) {
    // If no admin has been locked yet, promote this first authenticated user cleanly
    const lockSnap = await getDoc(doc(db, 'workshop_meta', 'auth_lock'));
    if (!lockSnap.exists()) {
      await initializeOwnerAndSeeds(db, cred.user.uid, cred.user.email || email.trim());
      return { uid: cred.user.uid, email: cred.user.email, role: 'admin' };
    }
    await signOut(auth);
    throw new Error('This account does not have workshop admin permissions.');
  }
  await setDoc(doc(db, 'audit_logs', makeUid('aud')), {
    actor_username: cred.user.email,
    action: 'LOGIN_SUCCESS',
    entity_type: 'auth',
    entity_id: cred.user.uid,
    details: {},
    created_at: new Date().toISOString(),
  });
  return { uid: cred.user.uid, email: cred.user.email, role: adminSnap.data().role || 'admin' };
}

export async function signOutAdmin() {
  const { auth } = getDbOrThrow();
  await signOut(auth);
}

// ============================================================
// 3. ADMIN DASHBOARD, INVOICES, CUSTOMERS, SERVICES, SETTINGS
// ============================================================

async function writeAudit(db, actorEmail, action, entityType, entityId, details = {}) {
  const id = makeUid('aud');
  await setDoc(doc(db, 'audit_logs', id), {
    id,
    actor_username: actorEmail || 'admin',
    action,
    entity_type: entityType,
    entity_id: String(entityId || ''),
    details,
    created_at: new Date().toISOString(),
  });
}

export async function getDashboardStats() {
  const { db } = getDbOrThrow();
  const [invSnap, custSnap, svcSnap, backupSnap] = await Promise.all([
    getDocs(collection(db, 'invoices')),
    getDocs(collection(db, 'customers')),
    getDocs(collection(db, 'services')),
    getDocs(collection(db, 'backup_logs')),
  ]);

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthPrefix = now.toISOString().slice(0, 7);

  const activeInvoices = invSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((i) => !i.is_deleted)
    .sort((a, b) => String(b.invoice_date).localeCompare(String(a.invoice_date)));

  const todayInvoices = activeInvoices.filter(
    (i) => String(i.invoice_date || '').slice(0, 10) === todayStr
  );
  const monthlyInvoices = activeInvoices.filter(
    (i) => String(i.invoice_date || '').slice(0, 7) === monthPrefix
  );
  const sum = (arr) => arr.reduce((acc, i) => acc + (Number(i.grand_total) || 0), 0);

  const backups = backupSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  return {
    stats: {
      totalBills: activeInvoices.length,
      totalRevenue: sum(activeInvoices),
      todayBills: todayInvoices.length,
      todayRevenue: sum(todayInvoices),
      monthlyBills: monthlyInvoices.length,
      monthlyRevenue: sum(monthlyInvoices),
      totalCustomers: custSnap.docs.filter((d) => !d.data().is_deleted).length,
      totalServices: svcSnap.docs.filter((d) => !d.data().is_deleted && d.data().is_active !== false)
        .length,
    },
    recentInvoices: activeInvoices.slice(0, 10),
    lastBackup:
      backups.find((b) => b.status === 'completed' && b.backup_type !== 'restore') || null,
    failedBackups: backups.filter((b) => b.status === 'failed').slice(0, 3),
  };
}

export async function listInvoices(filters = {}) {
  const { db } = getDbOrThrow();
  const snap = await getDocs(collection(db, 'invoices'));
  const q = String(filters.q || '').trim().toLowerCase();
  const invoiceNo = String(filters.invoiceNo || '').trim().toLowerCase();
  const customer = String(filters.customer || '').trim().toLowerCase();
  const vehicleNo = String(filters.vehicleNo || '').trim().toLowerCase();
  const dateFrom = String(filters.dateFrom || '').trim();
  const dateTo = String(filters.dateTo || '').trim();
  const deletedMode = filters.deleted || 'active';

  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((inv) => {
      if (deletedMode === 'active' && inv.is_deleted) return false;
      if (deletedMode === 'deleted' && !inv.is_deleted) return false;
      if (q) {
        const hay = [
          inv.invoice_no,
          inv.customer_name_snapshot,
          inv.customer_mobile_snapshot,
          inv.vehicle_reg_no,
          inv.vehicle_model,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (invoiceNo && !String(inv.invoice_no || '').toLowerCase().includes(invoiceNo)) return false;
      if (customer) {
        const hay = `${inv.customer_name_snapshot || ''} ${inv.customer_mobile_snapshot || ''}`.toLowerCase();
        if (!hay.includes(customer)) return false;
      }
      if (vehicleNo && !String(inv.vehicle_reg_no || '').toLowerCase().includes(vehicleNo)) {
        return false;
      }
      const day = String(inv.invoice_date || '').slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      return true;
    })
    .sort((a, b) => String(b.invoice_date).localeCompare(String(a.invoice_date)));
}

export async function getInvoiceById(id) {
  const { db } = getDbOrThrow();
  const snap = await getDoc(doc(db, 'invoices', String(id)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function updateInvoice(id, payload, actorEmail) {
  const validation = validateBillForSave({
    invoiceNo: payload.invoiceNo,
    billDate: payload.billDate,
    custName: payload.custName,
    custPhone: payload.custPhone,
    vehNo: payload.vehNo,
    items: payload.items,
  });
  if (!validation.isValid) {
    throw new Error(Object.values(validation.errors)[0] || 'Invalid invoice payload.');
  }

  const { db } = getDbOrThrow();
  const totals = calculateInvoiceTotals(validation.activeItems, Number(payload.discount || 0));
  const ref = doc(db, 'invoices', String(id));
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Invoice not found.');

  const prev = snap.data();
  const now = new Date().toISOString();
  const items = validation.activeItems.map((it, idx) => {
    const qty = roundCurrency(Number(it.qty) || 1);
    const rate = roundCurrency(Number(it.rate) || 0);
    return {
      line_no: idx + 1,
      service_id: it.serviceId || '',
      particulars: String(it.desc).trim(),
      quantity: Number(qty.toFixed(2)),
      rate: Number(rate.toFixed(2)),
      amount: Number(roundCurrency(qty * rate).toFixed(2)),
    };
  });

  const updated = {
    ...prev,
    invoice_no: String(payload.invoiceNo).trim(),
    invoice_date: payload.billDate
      ? new Date(`${payload.billDate}T12:00:00Z`).toISOString()
      : prev.invoice_date,
    customer_name_snapshot: String(payload.custName).trim(),
    customer_mobile_snapshot: String(payload.custPhone || '').trim(),
    vehicle_reg_no: normalizeVehicleReg(payload.vehNo),
    vehicle_model: String(payload.vehModel || '').trim(),
    subtotal: Number(totals.subtotal.toFixed(2)),
    discount: Number(totals.appliedDiscount.toFixed(2)),
    grand_total: Number(totals.grandTotal.toFixed(2)),
    payment_status: payload.paymentStatus || prev.payment_status,
    payment_method: payload.paymentMethod || prev.payment_method,
    notes: String(payload.notes || '').trim(),
    items,
    updated_at: now,
  };

  await setDoc(ref, updated);
  await writeAudit(db, actorEmail, 'UPDATE_INVOICE', 'invoice', id, {
    invoice_no: updated.invoice_no,
    previous_total: prev.grand_total,
    new_total: updated.grand_total,
  });
  return updated;
}

export async function softDeleteInvoice(id, actorEmail) {
  const { db } = getDbOrThrow();
  const ref = doc(db, 'invoices', String(id));
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Invoice not found.');
  const now = new Date().toISOString();
  await updateDoc(ref, { is_deleted: true, deleted_at: now, updated_at: now });
  await writeAudit(db, actorEmail, 'DELETE_INVOICE', 'invoice', id, {
    invoice_no: snap.data().invoice_no,
  });
}

export async function restoreInvoice(id, actorEmail) {
  const { db } = getDbOrThrow();
  const ref = doc(db, 'invoices', String(id));
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Invoice not found.');
  const now = new Date().toISOString();
  await updateDoc(ref, { is_deleted: false, deleted_at: null, updated_at: now });
  await writeAudit(db, actorEmail, 'RESTORE_INVOICE', 'invoice', id, {
    invoice_no: snap.data().invoice_no,
  });
}

export async function listCustomers(search = '') {
  const { db } = getDbOrThrow();
  const [custSnap, vehSnap, invSnap] = await Promise.all([
    getDocs(collection(db, 'customers')),
    getDocs(collection(db, 'vehicles')),
    getDocs(collection(db, 'invoices')),
  ]);

  const vehByCust = new Map();
  for (const d of vehSnap.docs) {
    const v = d.data();
    if (v.is_deleted || !v.customer_id) continue;
    const arr = vehByCust.get(v.customer_id) || [];
    if (v.reg_no && !arr.includes(v.reg_no)) arr.push(v.reg_no);
    vehByCust.set(v.customer_id, arr);
  }

  const statsByCust = new Map();
  for (const d of invSnap.docs) {
    const inv = d.data();
    if (inv.is_deleted || !inv.customer_id) continue;
    const cur = statsByCust.get(inv.customer_id) || { count: 0, total: 0 };
    cur.count += 1;
    cur.total += Number(inv.grand_total || 0);
    statsByCust.set(inv.customer_id, cur);
  }

  const q = search.trim().toLowerCase();
  return custSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((c) => !c.is_deleted)
    .map((c) => {
      const vehs = vehByCust.get(c.id) || [];
      const st = statsByCust.get(c.id) || { count: 0, total: 0 };
      return {
        ...c,
        vehicle_numbers: vehs.join(', '),
        invoice_count: st.count,
        total_billed: Number(st.total.toFixed(2)),
      };
    })
    .filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.mobile || ''} ${c.vehicle_numbers}`.toLowerCase().includes(q);
    })
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export async function getCustomerDetails(custId) {
  const { db } = getDbOrThrow();
  const [custSnap, vehSnap, invSnap] = await Promise.all([
    getDoc(doc(db, 'customers', String(custId))),
    getDocs(collection(db, 'vehicles')),
    getDocs(collection(db, 'invoices')),
  ]);
  if (!custSnap.exists()) throw new Error('Customer not found.');
  return {
    customer: { id: custSnap.id, ...custSnap.data() },
    vehicles: vehSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((v) => v.customer_id === custId && !v.is_deleted),
    invoices: invSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((i) => i.customer_id === custId && !i.is_deleted)
      .sort((a, b) => String(b.invoice_date).localeCompare(String(a.invoice_date))),
  };
}

export async function saveCustomer(payload, actorEmail) {
  const name = String(payload.name || '').trim();
  const mobile = String(payload.mobile || '').trim();
  if (!name) throw new Error('Customer name is required.');
  const phoneCheck = validateMobileNumber(mobile, { required: false });
  if (!phoneCheck.valid) throw new Error(phoneCheck.error);

  const { db } = getDbOrThrow();
  const now = new Date().toISOString();
  const id = payload.id || makeUid('cust');
  const regNo = normalizeVehicleReg(payload.regNo || '');
  const model = String(payload.model || '').trim();

  await setDoc(
    doc(db, 'customers', id),
    {
      id,
      name,
      mobile: phoneCheck.normalized || mobile,
      notes: String(payload.notes || '').trim(),
      is_deleted: false,
      deleted_at: null,
      ...(payload.id ? {} : { created_at: now }),
      updated_at: now,
    },
    { merge: true }
  );

  if (regNo) {
    const vehId = makeUid('veh');
    await setDoc(doc(db, 'vehicles', vehId), {
      id: vehId,
      customer_id: id,
      reg_no: regNo,
      model,
      is_deleted: false,
      created_at: now,
      updated_at: now,
    });
  }

  await writeAudit(
    db,
    actorEmail,
    payload.id ? 'UPDATE_CUSTOMER' : 'CREATE_CUSTOMER',
    'customer',
    id,
    { name }
  );
}

export async function deleteCustomer(id, actorEmail) {
  const { db } = getDbOrThrow();
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'customers', String(id)), {
    is_deleted: true,
    deleted_at: now,
    updated_at: now,
  });
  await writeAudit(db, actorEmail, 'DELETE_CUSTOMER', 'customer', id);
}

export async function listServices(search = '', categoryId = 'all') {
  const { db } = getDbOrThrow();
  const [svcSnap, catSnap] = await Promise.all([
    getDocs(collection(db, 'services')),
    getDocs(collection(db, 'service_categories')),
  ]);

  const categories = catSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const q = search.trim().toLowerCase();
  const services = svcSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((s) => !s.is_deleted)
    .filter((s) => (!q ? true : String(s.name || '').toLowerCase().includes(q)))
    .filter((s) => (categoryId === 'all' ? true : s.category_id === categoryId))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((s) => ({ ...s, category_name: catMap.get(s.category_id) || '' }));

  return { services, categories };
}

export async function saveService(payload, actorEmail) {
  const name = String(payload.name || '').trim();
  const price = Number(payload.defaultPrice ?? 0);
  if (!name) throw new Error('Service name is required.');
  if (!Number.isFinite(price) || price < 0) throw new Error('Price must be 0 or greater.');

  const { db } = getDbOrThrow();
  const now = new Date().toISOString();
  const id = payload.id || makeUid('svc');

  await setDoc(
    doc(db, 'services', id),
    {
      id,
      category_id: payload.categoryId || '',
      name,
      default_price: Number(price.toFixed(2)),
      is_active: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
      is_deleted: false,
      sort_order: Number(payload.sortOrder || 0),
      ...(payload.id ? {} : { created_at: now }),
      updated_at: now,
    },
    { merge: true }
  );

  await writeAudit(
    db,
    actorEmail,
    payload.id ? 'UPDATE_SERVICE' : 'CREATE_SERVICE',
    'service',
    id,
    { name, default_price: price }
  );
}

export async function deleteService(id, actorEmail) {
  const { db } = getDbOrThrow();
  await updateDoc(doc(db, 'services', String(id)), {
    is_deleted: true,
    is_active: false,
    updated_at: new Date().toISOString(),
  });
  await writeAudit(db, actorEmail, 'DELETE_SERVICE', 'service', id);
}

export async function createCategory(name, sortOrder, actorEmail) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Category name is required.');
  const { db } = getDbOrThrow();
  const id = makeUid('cat');
  const now = new Date().toISOString();
  await setDoc(doc(db, 'service_categories', id), {
    id,
    name: clean,
    sort_order: Number(sortOrder || 0),
    is_active: true,
    created_at: now,
    updated_at: now,
  });
  await writeAudit(db, actorEmail, 'CREATE_CATEGORY', 'service_category', id, { name: clean });
}

export async function deleteCategory(id, actorEmail) {
  const { db } = getDbOrThrow();
  await deleteDoc(doc(db, 'service_categories', String(id)));
  await writeAudit(db, actorEmail, 'DELETE_CATEGORY', 'service_category', id);
}

export async function getAdminSettings() {
  const { db } = getDbOrThrow();
  const [wsSnap, counterSnap] = await Promise.all([
    getDoc(doc(db, 'workshop_settings', '1')),
    getDoc(doc(db, 'workshop_meta', 'invoice_counter')),
  ]);
  const ws = wsSnap.exists() ? wsSnap.data() : {};
  return {
    shopName: ws.shop_name || DEFAULT_WORKSHOP_SETTINGS.shopName,
    shopSubtitle: ws.shop_subtitle || DEFAULT_WORKSHOP_SETTINGS.shopSubtitle,
    badgeText: ws.badge_text ?? DEFAULT_WORKSHOP_SETTINGS.badgeText,
    address: ws.address || DEFAULT_WORKSHOP_SETTINGS.shopAddress,
    phone: ws.phone || DEFAULT_WORKSHOP_SETTINGS.shopPhone,
    logoData: ws.logo_data || '',
    invoicePrefix: ws.invoice_prefix ?? DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
    nextInvoiceNumber: counterSnap.exists()
      ? Number(counterSnap.data().next_number || 1001)
      : Number(ws.next_invoice_number || 1001),
    defaultDiscount: Number(ws.default_discount || 0),
    taxEnabled: Boolean(ws.tax_enabled),
    taxRate: Number(ws.tax_rate || 0),
  };
}

export async function saveAdminSettings(form, actorEmail) {
  if (!String(form.shopName || '').trim()) throw new Error('Workshop name is required.');
  const { db } = getDbOrThrow();
  const now = new Date().toISOString();
  const nextNum = Math.max(1, Math.floor(Number(form.nextInvoiceNumber) || 1001));

  await setDoc(doc(db, 'workshop_settings', '1'), {
    id: '1',
    shop_name: String(form.shopName).trim(),
    shop_subtitle: String(form.shopSubtitle || '').trim(),
    badge_text: String(form.badgeText || '').trim(),
    address: String(form.address || '').trim(),
    phone: String(form.phone || '').trim(),
    logo_data: String(form.logoData || ''),
    invoice_prefix: String(form.invoicePrefix ?? 'HT-').trim(),
    next_invoice_number: nextNum,
    default_discount: Math.max(0, Number(form.defaultDiscount) || 0),
    tax_enabled: Boolean(form.taxEnabled),
    tax_rate: Math.max(0, Math.min(100, Number(form.taxRate) || 0)),
    updated_at: now,
  });

  await setDoc(
    doc(db, 'workshop_meta', 'invoice_counter'),
    { next_number: nextNum, updated_at: now },
    { merge: true }
  );

  await writeAudit(db, actorEmail, 'UPDATE_SETTINGS', 'workshop_settings', '1', {
    shopName: form.shopName,
    nextInvoiceNumber: nextNum,
  });
}

// ============================================================
// 4. BACKUP, RESTORE, AUDIT LOGS & CSV EXPORTS
// ============================================================

const BACKUP_COLLECTIONS = [
  'customers',
  'vehicles',
  'service_categories',
  'services',
  'invoices',
  'workshop_settings',
];

export async function listBackupsAndAudits() {
  const { db } = getDbOrThrow();
  const [bSnap, aSnap] = await Promise.all([
    getDocs(collection(db, 'backup_logs')),
    getDocs(collection(db, 'audit_logs')),
  ]);
  return {
    backups: bSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, 50),
    auditLogs: aSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, 100),
  };
}

export async function createFirestoreBackup(actorEmail) {
  const { db } = getDbOrThrow();
  const backupId = makeUid('bak');
  const now = new Date().toISOString();

  try {
    const snaps = await Promise.all(
      BACKUP_COLLECTIONS.map((col) => getDocs(collection(db, col)))
    );

    const tables = {};
    const recordCounts = {};
    BACKUP_COLLECTIONS.forEach((col, idx) => {
      const rows = snaps[idx].docs.map((d) => ({ id: d.id, ...d.data() }));
      tables[col] = rows;
      recordCounts[col] = rows.length;
    });

    const snapshot = {
      schemaVersion: 3,
      app: 'HONDA TECH Workshop Billing System',
      createdAt: now,
      backupType: 'manual',
      tables,
    };

    const serialized = JSON.stringify(snapshot);
    const fileSizeBytes = new Blob([serialized]).size;

    await setDoc(doc(db, 'backup_logs', backupId), {
      id: backupId,
      backup_type: 'manual',
      status: 'completed',
      record_counts: recordCounts,
      file_size_bytes: fileSizeBytes,
      error_message: '',
      created_by: actorEmail || 'admin',
      created_at: now,
    });

    // Save chunks safely under 650 KB each
    const CHUNK_SIZE = 650_000;
    const totalChunks = Math.ceil(serialized.length / CHUNK_SIZE);
    const batch = writeBatch(db);
    for (let i = 0; i < totalChunks; i += 1) {
      batch.set(doc(db, 'backup_logs', backupId, 'chunks', String(i)), {
        index: i,
        data: serialized.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
      });
    }
    await batch.commit();
    await writeAudit(db, actorEmail, 'CREATE_BACKUP', 'backup', backupId, {
      record_counts: recordCounts,
      file_size_bytes: fileSizeBytes,
    });

    return snapshot;
  } catch (err) {
    try {
      await setDoc(doc(db, 'backup_logs', backupId), {
        id: backupId,
        backup_type: 'manual',
        status: 'failed',
        record_counts: {},
        file_size_bytes: 0,
        error_message: err?.message || 'Backup failed.',
        created_by: actorEmail || 'admin',
        created_at: now,
      });
    } catch {
      // ignore
    }
    throw err;
  }
}

export async function downloadFirestoreBackup(backupId) {
  const { db } = getDbOrThrow();
  const qChunks = query(
    collection(db, 'backup_logs', String(backupId), 'chunks'),
    orderBy('index', 'asc')
  );
  const snap = await getDocs(qChunks);
  if (snap.empty) throw new Error('Backup snapshot payload not found.');
  const jsonText = snap.docs.map((d) => d.data().data).join('');
  return JSON.parse(jsonText);
}

export async function restoreFirestoreBackup(snapshot, { mode = 'merge', confirmOverwrite = false }, actorEmail) {
  if (!snapshot?.tables || typeof snapshot.tables !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  for (const col of BACKUP_COLLECTIONS) {
    if (!Array.isArray(snapshot.tables[col])) {
      throw new Error(`Backup file is missing "${col}" array.`);
    }
  }
  if (mode === 'replace' && !confirmOverwrite) {
    throw new Error('Full overwrite restore requires explicit confirmation.');
  }

  const { db } = getDbOrThrow();
  const ops = [];

  if (mode === 'replace') {
    const existingSnaps = await Promise.all(
      BACKUP_COLLECTIONS.map((col) => getDocs(collection(db, col)))
    );
    existingSnaps.forEach((snap, idx) => {
      const col = BACKUP_COLLECTIONS[idx];
      snap.docs.forEach((d) => {
        ops.push({ type: 'delete', ref: doc(db, col, d.id) });
      });
    });
    for (const col of BACKUP_COLLECTIONS) {
      for (const row of snapshot.tables[col]) {
        const docId = String(row.id || makeUid(col));
        ops.push({ type: 'set', ref: doc(db, col, docId), data: row });
      }
    }
  } else {
    const existingSnaps = await Promise.all(
      BACKUP_COLLECTIONS.map((col) => getDocs(collection(db, col)))
    );
    BACKUP_COLLECTIONS.forEach((col, idx) => {
      const existingIds = new Set(existingSnaps[idx].docs.map((d) => d.id));
      for (const row of snapshot.tables[col]) {
        const docId = String(row.id || makeUid(col));
        if (!existingIds.has(docId)) {
          ops.push({ type: 'set', ref: doc(db, col, docId), data: row });
        }
      }
    });
  }

  // Commit in batches of 450 (Firestore limit is 500)
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + 450)) {
      if (op.type === 'delete') batch.delete(op.ref);
      else batch.set(op.ref, op.data);
    }
    await batch.commit();
  }

  const now = new Date().toISOString();
  const logId = makeUid('bak');
  await setDoc(doc(db, 'backup_logs', logId), {
    id: logId,
    backup_type: 'restore',
    status: 'completed',
    record_counts: {
      mode,
      invoices: snapshot.tables.invoices.length,
      customers: snapshot.tables.customers.length,
      services: snapshot.tables.services.length,
    },
    file_size_bytes: 0,
    error_message: '',
    created_by: actorEmail || 'admin',
    created_at: now,
  });

  await writeAudit(db, actorEmail, 'RESTORE_BACKUP', 'backup', mode, {
    mode,
    invoices: snapshot.tables.invoices.length,
  });
}

export function triggerCsvDownload(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\r\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
