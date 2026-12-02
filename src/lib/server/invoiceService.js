import { calculateInvoiceTotals, formatInvoiceNumber, normalizeVehicleReg, roundCurrency } from '../../utils/formatters.js';
import { validateBillForSave } from '../../utils/validators.js';
import { withTransaction, query } from './db.js';
import { recordAuditLog } from './audit.js';

function createHttpError(message, statusCode, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.extra = extra;
  return err;
}

/**
 * Find or create customer & vehicle inside an active DB transaction.
 */
async function resolveCustomerAndVehicle(client, { custName, custPhone, vehNo, vehModel }) {
  const cleanName = String(custName || '').trim();
  const cleanPhone = String(custPhone || '').trim();
  const cleanVehNo = normalizeVehicleReg(vehNo);
  const cleanModel = String(vehModel || '').trim();

  let customerId = null;
  if (cleanPhone) {
    const byPhone = await client.query(
      'SELECT id FROM customers WHERE mobile = $1 AND is_deleted = FALSE ORDER BY id ASC LIMIT 1',
      [cleanPhone]
    );
    if (byPhone.rows[0]) {
      customerId = byPhone.rows[0].id;
    }
  }

  if (!customerId) {
    const byName = await client.query(
      'SELECT id FROM customers WHERE LOWER(name) = LOWER($1) AND COALESCE(mobile, \'\') = $2 AND is_deleted = FALSE LIMIT 1',
      [cleanName, cleanPhone]
    );
    if (byName.rows[0]) {
      customerId = byName.rows[0].id;
    }
  }

  if (!customerId) {
    const insertedCust = await client.query(
      'INSERT INTO customers (name, mobile) VALUES ($1, $2) RETURNING id',
      [cleanName, cleanPhone]
    );
    customerId = insertedCust.rows[0].id;
  }

  let vehicleId = null;
  if (cleanVehNo) {
    const existingVeh = await client.query(
      'SELECT id, model FROM vehicles WHERE UPPER(reg_no) = UPPER($1) AND is_deleted = FALSE LIMIT 1',
      [cleanVehNo]
    );
    if (existingVeh.rows[0]) {
      vehicleId = existingVeh.rows[0].id;
      if (cleanModel && !existingVeh.rows[0].model) {
        await client.query(
          'UPDATE vehicles SET model = $1, updated_at = NOW() WHERE id = $2',
          [cleanModel, vehicleId]
        );
      }
    } else {
      const insertedVeh = await client.query(
        'INSERT INTO vehicles (customer_id, reg_no, model) VALUES ($1, $2, $3) RETURNING id',
        [customerId, cleanVehNo, cleanModel]
      );
      vehicleId = insertedVeh.rows[0].id;
    }
  }

  return { customerId, vehicleId, cleanName, cleanPhone, cleanVehNo, cleanModel };
}

/**
 * Create a new invoice inside a PostgreSQL transaction with duplicate protection & historical snapshots.
 */
export async function createInvoiceRecord(payload, actor = { userId: null, username: 'counter', ipAddress: '' }) {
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

  return withTransaction(async (client) => {
    const dup = await client.query(
      'SELECT id, invoice_no FROM invoices WHERE LOWER(invoice_no) = LOWER($1) LIMIT 1',
      [cleanInvoiceNo]
    );
    if (dup.rows[0]) {
      const settingsRes = await client.query(
        'SELECT invoice_prefix, next_invoice_number FROM workshop_settings WHERE id = 1'
      );
      const prefix = settingsRes.rows[0]?.invoice_prefix || 'HT-';
      let nextNum = Number(settingsRes.rows[0]?.next_invoice_number || 1001);
      while (true) {
        const candidate = formatInvoiceNumber(prefix, nextNum);
        const exists = await client.query(
          'SELECT 1 FROM invoices WHERE LOWER(invoice_no) = LOWER($1) LIMIT 1',
          [candidate]
        );
        if (!exists.rows[0]) break;
        nextNum += 1;
      }
      throw createHttpError(`Invoice number "${cleanInvoiceNo}" already exists.`, 409, {
        code: 'DUPLICATE_INVOICE_NO',
        suggestedInvoiceNo: formatInvoiceNumber(prefix, nextNum),
      });
    }

    const { customerId, vehicleId, cleanName, cleanPhone, cleanVehNo, cleanModel } =
      await resolveCustomerAndVehicle(client, payload);

    const invoiceDateValue = payload.billDate
      ? new Date(`${payload.billDate}T${new Date().toTimeString().slice(0, 8)}`)
      : new Date();
    const safeInvoiceDate = Number.isNaN(invoiceDateValue.getTime())
      ? new Date()
      : invoiceDateValue;

    const invInsert = await client.query(
      `INSERT INTO invoices (
        invoice_no, invoice_date, customer_id, vehicle_id,
        customer_name_snapshot, customer_mobile_snapshot,
        vehicle_reg_no, vehicle_model,
        subtotal, discount, grand_total,
        payment_status, payment_method, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      RETURNING *`,
      [
        cleanInvoiceNo,
        safeInvoiceDate.toISOString(),
        customerId,
        vehicleId,
        cleanName,
        cleanPhone,
        cleanVehNo,
        cleanModel,
        totals.subtotal.toFixed(2),
        totals.appliedDiscount.toFixed(2),
        totals.grandTotal.toFixed(2),
        paymentStatus,
        paymentMethod,
        String(payload.notes || '').trim(),
      ]
    );

    const invoice = invInsert.rows[0];
    const insertedItems = [];

    for (let i = 0; i < validation.activeItems.length; i += 1) {
      const item = validation.activeItems[i];
      const qty = roundCurrency(Number(item.qty) || 1);
      const rate = roundCurrency(Number(item.rate) || 0);
      const amount = roundCurrency(qty * rate);
      const serviceId = item.serviceId ? Number(item.serviceId) : null;

      const itemRes = await client.query(
        `INSERT INTO invoice_items (invoice_id, service_id, line_no, particulars, quantity, rate, amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          invoice.id,
          Number.isFinite(serviceId) ? serviceId : null,
          i + 1,
          String(item.desc).trim(),
          qty.toFixed(2),
          rate.toFixed(2),
          amount.toFixed(2),
        ]
      );
      insertedItems.push(itemRes.rows[0]);
    }

    // Advance next_invoice_number if used
    const settingsRes = await client.query(
      'SELECT invoice_prefix, next_invoice_number FROM workshop_settings WHERE id = 1'
    );
    if (settingsRes.rows[0]) {
      const expected = formatInvoiceNumber(
        settingsRes.rows[0].invoice_prefix,
        settingsRes.rows[0].next_invoice_number
      );
      if (cleanInvoiceNo.toLowerCase() === expected.toLowerCase()) {
        await client.query(
          'UPDATE workshop_settings SET next_invoice_number = next_invoice_number + 1, updated_at = NOW() WHERE id = 1'
        );
      }
    }

    await recordAuditLog(client, {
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

/**
 * Update an existing invoice transactionally from the admin dashboard.
 */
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

  return withTransaction(async (client) => {
    const existing = await client.query('SELECT * FROM invoices WHERE id = $1 LIMIT 1', [id]);
    if (!existing.rows[0]) {
      throw createHttpError('Invoice not found.', 404);
    }

    const cleanInvoiceNo = String(payload.invoiceNo).trim();
    const dup = await client.query(
      'SELECT id FROM invoices WHERE LOWER(invoice_no) = LOWER($1) AND id <> $2 LIMIT 1',
      [cleanInvoiceNo, id]
    );
    if (dup.rows[0]) {
      throw createHttpError(`Another invoice already uses number "${cleanInvoiceNo}".`, 409);
    }

    const { customerId, vehicleId, cleanName, cleanPhone, cleanVehNo, cleanModel } =
      await resolveCustomerAndVehicle(client, payload);

    const paymentStatus = ['paid', 'pending', 'partial'].includes(payload.paymentStatus)
      ? payload.paymentStatus
      : existing.rows[0].payment_status;
    const paymentMethod = ['cash', 'upi', 'card', 'other'].includes(payload.paymentMethod)
      ? payload.paymentMethod
      : existing.rows[0].payment_method;

    const invDate = payload.billDate
      ? new Date(`${payload.billDate}T12:00:00Z`).toISOString()
      : existing.rows[0].invoice_date;

    const updatedInv = await client.query(
      `UPDATE invoices SET
        invoice_no = $1,
        invoice_date = $2,
        customer_id = $3,
        vehicle_id = $4,
        customer_name_snapshot = $5,
        customer_mobile_snapshot = $6,
        vehicle_reg_no = $7,
        vehicle_model = $8,
        subtotal = $9,
        discount = $10,
        grand_total = $11,
        payment_status = $12,
        payment_method = $13,
        notes = $14,
        updated_at = NOW()
      WHERE id = $15
      RETURNING *`,
      [
        cleanInvoiceNo,
        invDate,
        customerId,
        vehicleId,
        cleanName,
        cleanPhone,
        cleanVehNo,
        cleanModel,
        totals.subtotal.toFixed(2),
        totals.appliedDiscount.toFixed(2),
        totals.grandTotal.toFixed(2),
        paymentStatus,
        paymentMethod,
        String(payload.notes || '').trim(),
        id,
      ]
    );

    await client.query('DELETE FROM invoice_items WHERE invoice_id = $1', [id]);
    const items = [];
    for (let i = 0; i < validation.activeItems.length; i += 1) {
      const item = validation.activeItems[i];
      const qty = roundCurrency(Number(item.qty) || 1);
      const rate = roundCurrency(Number(item.rate) || 0);
      const amount = roundCurrency(qty * rate);
      const res = await client.query(
        `INSERT INTO invoice_items (invoice_id, service_id, line_no, particulars, quantity, rate, amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          id,
          item.serviceId ? Number(item.serviceId) : null,
          i + 1,
          String(item.desc).trim(),
          qty.toFixed(2),
          rate.toFixed(2),
          amount.toFixed(2),
        ]
      );
      items.push(res.rows[0]);
    }

    await recordAuditLog(client, {
      actorUserId: actor.userId,
      actorUsername: actor.username,
      action: 'UPDATE_INVOICE',
      entityType: 'invoice',
      entityId: id,
      details: {
        invoice_no: cleanInvoiceNo,
        previous_total: existing.rows[0].grand_total,
        new_total: totals.grandTotal.toFixed(2),
      },
      ipAddress: actor.ipAddress || '',
    });

    return { ...updatedInv.rows[0], items };
  });
}

export async function softDeleteInvoiceRecord(invoiceId, actor) {
  const id = Number(invoiceId);
  return withTransaction(async (client) => {
    const res = await client.query(
      'UPDATE invoices SET is_deleted = TRUE, deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND is_deleted = FALSE RETURNING *',
      [id]
    );
    if (!res.rows[0]) {
      throw createHttpError('Invoice not found or already deleted.', 404);
    }
    await recordAuditLog(client, {
      actorUserId: actor.userId,
      actorUsername: actor.username,
      action: 'DELETE_INVOICE',
      entityType: 'invoice',
      entityId: id,
      details: { invoice_no: res.rows[0].invoice_no },
      ipAddress: actor.ipAddress || '',
    });
    return res.rows[0];
  });
}

export async function restoreInvoiceRecord(invoiceId, actor) {
  const id = Number(invoiceId);
  return withTransaction(async (client) => {
    const res = await client.query(
      'UPDATE invoices SET is_deleted = FALSE, deleted_at = NULL, updated_at = NOW() WHERE id = $1 AND is_deleted = TRUE RETURNING *',
      [id]
    );
    if (!res.rows[0]) {
      throw createHttpError('Deleted invoice not found.', 404);
    }
    await recordAuditLog(client, {
      actorUserId: actor.userId,
      actorUsername: actor.username,
      action: 'RESTORE_INVOICE',
      entityType: 'invoice',
      entityId: id,
      details: { invoice_no: res.rows[0].invoice_no },
      ipAddress: actor.ipAddress || '',
    });
    return res.rows[0];
  });
}

export async function getInvoiceWithItems(invoiceId) {
  const id = Number(invoiceId);
  const invRes = await query('SELECT * FROM invoices WHERE id = $1 LIMIT 1', [id]);
  if (!invRes.rows[0]) return null;
  const itemsRes = await query(
    'SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY line_no ASC, id ASC',
    [id]
  );
  return { ...invRes.rows[0], items: itemsRes.rows };
}
