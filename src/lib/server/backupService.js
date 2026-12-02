import { query, withTransaction } from './db.js';
import { recordAuditLog } from './audit.js';

const REQUIRED_BACKUP_TABLES = [
  'customers',
  'vehicles',
  'service_categories',
  'services',
  'invoices',
  'invoice_items',
  'workshop_settings',
];

export async function createDatabaseBackup({ backupType = 'manual', createdBy = 'admin', ipAddress = '' }) {
  try {
    const [customers, vehicles, serviceCategories, services, invoices, invoiceItems, workshopSettings] =
      await Promise.all([
        query('SELECT * FROM customers ORDER BY id ASC'),
        query('SELECT * FROM vehicles ORDER BY id ASC'),
        query('SELECT * FROM service_categories ORDER BY id ASC'),
        query('SELECT * FROM services ORDER BY id ASC'),
        query('SELECT * FROM invoices ORDER BY id ASC'),
        query('SELECT * FROM invoice_items ORDER BY id ASC'),
        query('SELECT * FROM workshop_settings ORDER BY id ASC'),
      ]);

    const snapshot = {
      schemaVersion: 1,
      app: 'HONDA TECH Workshop Billing System',
      createdAt: new Date().toISOString(),
      backupType,
      tables: {
        customers: customers.rows,
        vehicles: vehicles.rows,
        service_categories: serviceCategories.rows,
        services: services.rows,
        invoices: invoices.rows,
        invoice_items: invoiceItems.rows,
        workshop_settings: workshopSettings.rows,
      },
    };

    const recordCounts = {
      customers: customers.rows.length,
      vehicles: vehicles.rows.length,
      service_categories: serviceCategories.rows.length,
      services: services.rows.length,
      invoices: invoices.rows.length,
      invoice_items: invoiceItems.rows.length,
      workshop_settings: workshopSettings.rows.length,
    };

    const serialized = JSON.stringify(snapshot);
    const fileSizeBytes = Buffer.byteLength(serialized, 'utf8');

    const logRes = await query(
      `INSERT INTO backup_logs (backup_type, status, record_counts, payload, file_size_bytes, created_by)
       VALUES ($1, 'completed', $2::jsonb, $3::jsonb, $4, $5)
       RETURNING id, backup_type, status, record_counts, file_size_bytes, created_by, created_at`,
      [backupType, JSON.stringify(recordCounts), serialized, fileSizeBytes, createdBy]
    );

    await recordAuditLog(null, {
      actorUsername: createdBy,
      action: 'CREATE_BACKUP',
      entityType: 'backup',
      entityId: logRes.rows[0].id,
      details: { backup_type: backupType, record_counts: recordCounts, file_size_bytes: fileSizeBytes },
      ipAddress,
    });

    return { log: logRes.rows[0], snapshot };
  } catch (err) {
    try {
      await query(
        `INSERT INTO backup_logs (backup_type, status, error_message, created_by)
         VALUES ($1, 'failed', $2, $3)`,
        [backupType, err?.message || 'Unknown backup error', createdBy]
      );
    } catch {
      // ignore secondary log failure
    }
    throw err;
  }
}

export function validateBackupPayload(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup file must be a valid JSON object.');
  }
  const tables = raw.tables;
  if (!tables || typeof tables !== 'object') {
    throw new Error('Backup file is missing "tables" payload.');
  }
  for (const table of REQUIRED_BACKUP_TABLES) {
    if (!Array.isArray(tables[table])) {
      throw new Error(`Backup file is missing array for table "${table}".`);
    }
  }
  return tables;
}

async function syncSerialSequence(client, tableName) {
  await client.query(
    `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${tableName}), 1), true)`,
    [tableName]
  );
}

/**
 * Restore validated backup into PostgreSQL inside a single ACID transaction.
 * mode: 'replace' (clears business tables and restores exact snapshot)
 *       or 'merge' (inserts missing IDs/records without deleting existing ones)
 */
export async function restoreDatabaseBackup(
  rawPayload,
  { mode = 'merge', confirmOverwrite = false, actorUserId = null, actorUsername = 'admin', ipAddress = '' }
) {
  const tables = validateBackupPayload(rawPayload);

  if (mode === 'replace' && !confirmOverwrite) {
    const err = new Error('Full overwrite restore requires explicit confirmation.');
    err.statusCode = 400;
    throw err;
  }

  return withTransaction(async (client) => {
    if (mode === 'replace') {
      await client.query(
        'TRUNCATE TABLE invoice_items, invoices, vehicles, customers, services, service_categories RESTART IDENTITY CASCADE'
      );
    }

    for (const cat of tables.service_categories) {
      await client.query(
        `INSERT INTO service_categories (id, name, sort_order, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, COALESCE($5, NOW()), COALESCE($6, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [cat.id, cat.name, cat.sort_order ?? 0, cat.is_active ?? true, cat.created_at, cat.updated_at]
      );
    }

    for (const svc of tables.services) {
      await client.query(
        `INSERT INTO services (id, category_id, name, default_price, is_active, is_deleted, sort_order, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8, NOW()), COALESCE($9, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          svc.id,
          svc.category_id ?? null,
          svc.name,
          svc.default_price ?? 0,
          svc.is_active ?? true,
          svc.is_deleted ?? false,
          svc.sort_order ?? 0,
          svc.created_at,
          svc.updated_at,
        ]
      );
    }

    for (const cust of tables.customers) {
      await client.query(
        `INSERT INTO customers (id, name, mobile, notes, is_deleted, deleted_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, NOW()), COALESCE($8, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          cust.id,
          cust.name,
          cust.mobile || '',
          cust.notes || '',
          cust.is_deleted ?? false,
          cust.deleted_at || null,
          cust.created_at,
          cust.updated_at,
        ]
      );
    }

    for (const veh of tables.vehicles) {
      await client.query(
        `INSERT INTO vehicles (id, customer_id, reg_no, model, is_deleted, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, COALESCE($6, NOW()), COALESCE($7, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          veh.id,
          veh.customer_id ?? null,
          veh.reg_no,
          veh.model || '',
          veh.is_deleted ?? false,
          veh.created_at,
          veh.updated_at,
        ]
      );
    }

    for (const inv of tables.invoices) {
      await client.query(
        `INSERT INTO invoices (
           id, invoice_no, invoice_date, customer_id, vehicle_id,
           customer_name_snapshot, customer_mobile_snapshot, vehicle_reg_no, vehicle_model,
           subtotal, discount, grand_total, payment_status, payment_method, notes,
           is_deleted, deleted_at, created_at, updated_at
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,COALESCE($18,NOW()),COALESCE($19,NOW())
         )
         ON CONFLICT (invoice_no) DO NOTHING`,
        [
          inv.id,
          inv.invoice_no,
          inv.invoice_date,
          inv.customer_id ?? null,
          inv.vehicle_id ?? null,
          inv.customer_name_snapshot,
          inv.customer_mobile_snapshot || '',
          inv.vehicle_reg_no || '',
          inv.vehicle_model || '',
          inv.subtotal ?? 0,
          inv.discount ?? 0,
          inv.grand_total ?? 0,
          inv.payment_status || 'paid',
          inv.payment_method || 'cash',
          inv.notes || '',
          inv.is_deleted ?? false,
          inv.deleted_at || null,
          inv.created_at,
          inv.updated_at,
        ]
      );
    }

    for (const item of tables.invoice_items) {
      const invExists = await client.query('SELECT 1 FROM invoices WHERE id = $1 LIMIT 1', [
        item.invoice_id,
      ]);
      if (!invExists.rows[0]) continue;
      await client.query(
        `INSERT INTO invoice_items (id, invoice_id, service_id, line_no, particulars, quantity, rate, amount, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9,NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          item.id,
          item.invoice_id,
          item.service_id ?? null,
          item.line_no ?? 1,
          item.particulars,
          item.quantity ?? 1,
          item.rate ?? 0,
          item.amount ?? 0,
          item.created_at,
        ]
      );
    }

    if (tables.workshop_settings[0] && mode === 'replace') {
      const ws = tables.workshop_settings[0];
      await client.query(
        `UPDATE workshop_settings SET
          shop_name = $1, shop_subtitle = $2, badge_text = $3, address = $4,
          phone = $5, logo_data = $6, invoice_prefix = $7, next_invoice_number = $8,
          default_discount = $9, tax_enabled = $10, tax_rate = $11, updated_at = NOW()
         WHERE id = 1`,
        [
          ws.shop_name,
          ws.shop_subtitle,
          ws.badge_text,
          ws.address,
          ws.phone,
          ws.logo_data || '',
          ws.invoice_prefix || 'HT-',
          ws.next_invoice_number ?? 1001,
          ws.default_discount ?? 0,
          ws.tax_enabled ?? false,
          ws.tax_rate ?? 0,
        ]
      );
    }

    // Re-sync sequences after explicit ID inserts
    for (const tbl of ['service_categories', 'services', 'customers', 'vehicles', 'invoices', 'invoice_items']) {
      await syncSerialSequence(client, tbl);
    }

    const restoredCounts = {
      customers: tables.customers.length,
      vehicles: tables.vehicles.length,
      services: tables.services.length,
      invoices: tables.invoices.length,
      invoice_items: tables.invoice_items.length,
    };

    await client.query(
      `INSERT INTO backup_logs (backup_type, status, record_counts, created_by)
       VALUES ('restore', 'completed', $1::jsonb, $2)`,
      [JSON.stringify({ mode, ...restoredCounts }), actorUsername]
    );

    await recordAuditLog(client, {
      actorUserId,
      actorUsername,
      action: 'RESTORE_BACKUP',
      entityType: 'backup',
      entityId: mode,
      details: { mode, ...restoredCounts },
      ipAddress,
    });

    return { mode, restoredCounts };
  });
}
