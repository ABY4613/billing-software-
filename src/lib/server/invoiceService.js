import {
  calculateInvoiceTotals,
  formatInvoiceNumber,
  normalizeVehicleReg,
  roundCurrency,
} from '../../utils/formatters.js';
import { validateBillForSave } from '../../utils/validators.js';
import { appendAuditLog } from './audit.js';
import { getStore } from './store.js';

function createHttpError(message, statusCode, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.extra = extra;
  return err;
}

function resolveCustomerAndVehicle(store, state, { custName, custPhone, vehNo, vehModel }) {
  const cleanName = String(custName || '').trim();
  const cleanPhone = String(custPhone || '').trim();
  const cleanVehNo = normalizeVehicleReg(vehNo);
  const cleanModel = String(vehModel || '').trim();
  const now = new Date().toISOString();

  state.customers = state.customers || [];
  state.vehicles = state.vehicles || [];

  let customer = null;
  if (cleanPhone) {
    customer = state.customers.find(
      (c) => !c.is_deleted && String(c.mobile || '').trim() === cleanPhone
    );
  }
  if (!customer) {
    customer = state.customers.find(
      (c) =>
        !c.is_deleted &&
        String(c.name || '').toLowerCase() === cleanName.toLowerCase() &&
        String(c.mobile || '').trim() === cleanPhone
    );
  }
  if (!customer) {
    customer = {
      id: store.nextId(state, 'customers'),
      name: cleanName,
      mobile: cleanPhone,
      notes: '',
      is_deleted: false,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    };
    state.customers.push(customer);
  }

  let vehicle = null;
  if (cleanVehNo) {
    vehicle = state.vehicles.find(
      (v) => !v.is_deleted && String(v.reg_no || '').toUpperCase() === cleanVehNo.toUpperCase()
    );
    if (vehicle) {
      if (cleanModel && !vehicle.model) {
        vehicle.model = cleanModel;
        vehicle.updated_at = now;
      }
    } else {
      vehicle = {
        id: store.nextId(state, 'vehicles'),
        customer_id: customer.id,
        reg_no: cleanVehNo,
        model: cleanModel,
        is_deleted: false,
        created_at: now,
        updated_at: now,
      };
      state.vehicles.push(vehicle);
    }
  }

  return {
    customerId: customer.id,
    vehicleId: vehicle ? vehicle.id : null,
    cleanName,
    cleanPhone,
    cleanVehNo,
    cleanModel,
  };
}

function buildNextAvailableInvoiceNo(state) {
  const prefix = state.workshop_settings?.invoice_prefix || 'HT-';
  let candidate = Number(state.workshop_settings?.next_invoice_number || 1001);
  const used = new Set((state.invoices || []).map((i) => String(i.invoice_no || '').toLowerCase()));
  while (used.has(formatInvoiceNumber(prefix, candidate).toLowerCase())) {
    candidate += 1;
  }
  return formatInvoiceNumber(prefix, candidate);
}

export async function createInvoiceRecord(
  payload,
  actor = { userId: null, username: 'counter', ipAddress: '' }
) {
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
    throw createHttpError(firstMsg, 400, { errors: validation.errors });
  }

  const cleanInvoiceNo = String(payload.invoiceNo).trim();
  const discountRaw = Number(payload.discount || 0);
  if (!Number.isFinite(discountRaw) || discountRaw < 0) {
    throw createHttpError('Discount cannot be negative.', 400);
  }

  const totals = calculateInvoiceTotals(validation.activeItems, discountRaw);
  const paymentStatus = ['paid', 'pending', 'partial'].includes(payload.paymentStatus)
    ? payload.paymentStatus
    : 'paid';
  const paymentMethod = ['cash', 'upi', 'card', 'other'].includes(payload.paymentMethod)
    ? payload.paymentMethod
    : 'cash';

  const store = getStore();
  return store.mutate(async (state) => {
    state.invoices = state.invoices || [];
    state.invoice_items = state.invoice_items || [];

    const dup = state.invoices.find(
      (i) => String(i.invoice_no || '').toLowerCase() === cleanInvoiceNo.toLowerCase()
    );
    if (dup) {
      throw createHttpError(`Invoice number "${cleanInvoiceNo}" already exists.`, 409, {
        code: 'DUPLICATE_INVOICE_NO',
        suggestedInvoiceNo: buildNextAvailableInvoiceNo(state),
      });
    }

    const { customerId, vehicleId, cleanName, cleanPhone, cleanVehNo, cleanModel } =
      resolveCustomerAndVehicle(store, state, payload);

    const now = new Date().toISOString();
    const invoiceDateObj = payload.billDate
      ? new Date(`${payload.billDate}T${new Date().toTimeString().slice(0, 8)}`)
      : new Date();
    const invoiceDateIso = Number.isNaN(invoiceDateObj.getTime())
      ? now
      : invoiceDateObj.toISOString();

    const invoice = {
      id: store.nextId(state, 'invoices'),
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
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      notes: String(payload.notes || '').trim(),
      is_deleted: false,
      deleted_at: null,
      created_at: now,
      updated_at: now,
    };

    state.invoices.push(invoice);

    const insertedItems = [];
    for (let i = 0; i < validation.activeItems.length; i += 1) {
      const item = validation.activeItems[i];
      const qty = roundCurrency(Number(item.qty) || 1);
      const rate = roundCurrency(Number(item.rate) || 0);
      const amount = roundCurrency(qty * rate);
      const serviceId = item.serviceId ? Number(item.serviceId) : null;

      const row = {
        id: store.nextId(state, 'invoice_items'),
        invoice_id: invoice.id,
        service_id: Number.isFinite(serviceId) ? serviceId : null,
        line_no: i + 1,
        particulars: String(item.desc).trim(),
        quantity: Number(qty.toFixed(2)),
        rate: Number(rate.toFixed(2)),
        amount: Number(amount.toFixed(2)),
        created_at: now,
      };
      state.invoice_items.push(row);
      insertedItems.push(row);
    }

    const ws = state.workshop_settings;
    if (ws) {
      const expected = formatInvoiceNumber(ws.invoice_prefix, ws.next_invoice_number);
      if (cleanInvoiceNo.toLowerCase() === expected.toLowerCase()) {
        ws.next_invoice_number = Number(ws.next_invoice_number || 1001) + 1;
        ws.updated_at = now;
      }
    }

    appendAuditLog(store, state, {
      actorUserId: actor.userId,
      actorUsername: actor.username || 'counter',
      action: 'CREATE_INVOICE',
      entityType: 'invoice',
      entityId: invoice.id,
      details: {
        invoice_no: invoice.invoice_no,
        grand_total: invoice.grand_total,
        item_count: insertedItems.length,
      },
      ipAddress: actor.ipAddress || '',
    });

    return { ...invoice, items: insertedItems };
  });
}

export async function updateInvoiceRecord(invoiceId, payload, actor) {
  const id = Number(invoiceId);
  if (!Number.isFinite(id) || id <= 0) {
    throw createHttpError('Invalid invoice ID.', 400);
  }

  const validation = validateBillForSave({
    invoiceNo: payload.invoiceNo,
    billDate: payload.billDate,
    custName: payload.custName,
    custPhone: payload.custPhone,
    vehNo: payload.vehNo,
    items: payload.items,
  });

  if (!validation.isValid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Invalid invoice update payload.';
    throw createHttpError(firstMsg, 400, { errors: validation.errors });
  }

  const totals = calculateInvoiceTotals(validation.activeItems, Number(payload.discount || 0));
  const cleanInvoiceNo = String(payload.invoiceNo).trim();

  const store = getStore();
  return store.mutate(async (state) => {
    const invoice = (state.invoices || []).find((i) => Number(i.id) === id);
    if (!invoice) throw createHttpError('Invoice not found.', 404);

    const dup = (state.invoices || []).find(
      (i) => Number(i.id) !== id && String(i.invoice_no || '').toLowerCase() === cleanInvoiceNo.toLowerCase()
    );
    if (dup) {
      throw createHttpError(`Another invoice already uses number "${cleanInvoiceNo}".`, 409);
    }

    const { customerId, vehicleId, cleanName, cleanPhone, cleanVehNo, cleanModel } =
      resolveCustomerAndVehicle(store, state, payload);

    const previousTotal = invoice.grand_total;
    const now = new Date().toISOString();

    invoice.invoice_no = cleanInvoiceNo;
    invoice.invoice_date = payload.billDate
      ? new Date(`${payload.billDate}T12:00:00Z`).toISOString()
      : invoice.invoice_date;
    invoice.customer_id = customerId;
    invoice.vehicle_id = vehicleId;
    invoice.customer_name_snapshot = cleanName;
    invoice.customer_mobile_snapshot = cleanPhone;
    invoice.vehicle_reg_no = cleanVehNo;
    invoice.vehicle_model = cleanModel;
    invoice.subtotal = Number(totals.subtotal.toFixed(2));
    invoice.discount = Number(totals.appliedDiscount.toFixed(2));
    invoice.grand_total = Number(totals.grandTotal.toFixed(2));
    invoice.payment_status = ['paid', 'pending', 'partial'].includes(payload.paymentStatus)
      ? payload.paymentStatus
      : invoice.payment_status;
    invoice.payment_method = ['cash', 'upi', 'card', 'other'].includes(payload.paymentMethod)
      ? payload.paymentMethod
      : invoice.payment_method;
    invoice.notes = String(payload.notes || '').trim();
    invoice.updated_at = now;

    state.invoice_items = (state.invoice_items || []).filter((it) => Number(it.invoice_id) !== id);
    const updatedItems = [];
    for (let i = 0; i < validation.activeItems.length; i += 1) {
      const item = validation.activeItems[i];
      const qty = roundCurrency(Number(item.qty) || 1);
      const rate = roundCurrency(Number(item.rate) || 0);
      const amount = roundCurrency(qty * rate);
      const row = {
        id: store.nextId(state, 'invoice_items'),
        invoice_id: id,
        service_id: item.serviceId ? Number(item.serviceId) : null,
        line_no: i + 1,
        particulars: String(item.desc).trim(),
        quantity: Number(qty.toFixed(2)),
        rate: Number(rate.toFixed(2)),
        amount: Number(amount.toFixed(2)),
        created_at: now,
      };
      state.invoice_items.push(row);
      updatedItems.push(row);
    }

    appendAuditLog(store, state, {
      actorUserId: actor.userId,
      actorUsername: actor.username,
      action: 'UPDATE_INVOICE',
      entityType: 'invoice',
      entityId: id,
      details: {
        invoice_no: cleanInvoiceNo,
        previous_total: previousTotal,
        new_total: invoice.grand_total,
      },
      ipAddress: actor.ipAddress || '',
    });

    return { ...invoice, items: updatedItems };
  });
}

export async function softDeleteInvoiceRecord(invoiceId, actor) {
  const id = Number(invoiceId);
  const store = getStore();
  return store.mutate(async (state) => {
    const invoice = (state.invoices || []).find((i) => Number(i.id) === id && !i.is_deleted);
    if (!invoice) throw createHttpError('Invoice not found or already deleted.', 404);
    const now = new Date().toISOString();
    invoice.is_deleted = true;
    invoice.deleted_at = now;
    invoice.updated_at = now;

    appendAuditLog(store, state, {
      actorUserId: actor.userId,
      actorUsername: actor.username,
      action: 'DELETE_INVOICE',
      entityType: 'invoice',
      entityId: id,
      details: { invoice_no: invoice.invoice_no },
      ipAddress: actor.ipAddress || '',
    });
    return invoice;
  });
}

export async function restoreInvoiceRecord(invoiceId, actor) {
  const id = Number(invoiceId);
  const store = getStore();
  return store.mutate(async (state) => {
    const invoice = (state.invoices || []).find((i) => Number(i.id) === id && i.is_deleted);
    if (!invoice) throw createHttpError('Deleted invoice not found.', 404);
    const now = new Date().toISOString();
    invoice.is_deleted = false;
    invoice.deleted_at = null;
    invoice.updated_at = now;

    appendAuditLog(store, state, {
      actorUserId: actor.userId,
      actorUsername: actor.username,
      action: 'RESTORE_INVOICE',
      entityType: 'invoice',
      entityId: id,
      details: { invoice_no: invoice.invoice_no },
      ipAddress: actor.ipAddress || '',
    });
    return invoice;
  });
}

export async function getInvoiceWithItems(invoiceId) {
  const id = Number(invoiceId);
  const store = getStore();
  const state = await store.readState();
  const invoice = (state.invoices || []).find((i) => Number(i.id) === id);
  if (!invoice) return null;
  const items = (state.invoice_items || [])
    .filter((it) => Number(it.invoice_id) === id)
    .sort((a, b) => a.line_no - b.line_no || a.id - b.id);
  return { ...invoice, items };
}
