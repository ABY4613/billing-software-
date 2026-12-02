import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { newDb } from 'pg-mem';
import { setTestPool } from '../src/lib/server/db.js';
import {
  createInvoiceRecord,
  restoreInvoiceRecord,
  softDeleteInvoiceRecord,
  updateInvoiceRecord,
} from '../src/lib/server/invoiceService.js';
import {
  createDatabaseBackup,
  restoreDatabaseBackup,
  validateBackupPayload,
} from '../src/lib/server/backupService.js';

async function setupInMemoryPostgres() {
  const mem = newDb({ autoCreateForeignKeyIndices: true });

  // Register pg_get_serial_sequence & setval helpers if needed by restore
  mem.public.registerFunction({
    name: 'pg_get_serial_sequence',
    args: ['text', 'text'],
    returns: 'text',
    implementation: (tbl) => `${tbl}_id_seq`,
  });
  mem.public.registerFunction({
    name: 'setval',
    args: ['text', 'int4', 'bool'],
    returns: 'int4',
    implementation: (_seq, val) => val,
  });

  const sqlPath = path.resolve('supabase/migrations/001_initial_schema.sql');
  const rawSql = await fs.readFile(sqlPath, 'utf8');
  // Strip RLS statements unsupported by pg-mem while keeping all 10 tables, checks, FKs & seeds
  const memSafeSql = rawSql
    .replace(/ALTER TABLE .* ENABLE ROW LEVEL SECURITY;/g, '')
    .replace(/CHECK \(id = 1\)/g, '');

  mem.public.none(memSafeSql);

  const pgAdapter = mem.adapters.createPg();
  const pool = new pgAdapter.Pool();
  setTestPool(pool);
  return { mem, pool };
}

test('PostgreSQL transactional invoices, historical snapshots, soft delete/restore, and backup/restore', async () => {
  const { pool } = await setupInMemoryPostgres();

  // 1. Verify initial 15 services seeded
  const svcRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM services');
  assert.equal(svcRes.rows[0].cnt, 15);

  // 2. Create invoice inside transaction
  const inv1 = await createInvoiceRecord({
    invoiceNo: 'HT-1001',
    billDate: '2026-12-02',
    custName: 'Arjun Nair',
    custPhone: '9876543210',
    vehNo: 'kl 03 ab 4321',
    vehModel: 'Activa 6G',
    discount: 50,
    items: [
      { serviceId: 1, desc: 'Full General Service', qty: 1, rate: 450 },
      { serviceId: 2, desc: 'Engine Oil Change (4T)', qty: 2, rate: 430 },
    ],
  });

  assert.equal(inv1.invoice_no, 'HT-1001');
  assert.equal(Number(inv1.subtotal), 1310);
  assert.equal(Number(inv1.discount), 50);
  assert.equal(Number(inv1.grand_total), 1260);
  assert.equal(inv1.items.length, 2);

  // Verify next_invoice_number incremented to 1002
  const wsRes = await pool.query('SELECT next_invoice_number FROM workshop_settings WHERE id = 1');
  assert.equal(wsRes.rows[0].next_invoice_number, 1002);

  // 3. Duplicate invoice number must reject with 409 and suggestedInvoiceNo
  await assert.rejects(
    () =>
      createInvoiceRecord({
        invoiceNo: 'HT-1001',
        billDate: '2026-12-02',
        custName: 'Another Customer',
        items: [{ desc: 'Spark Plug', qty: 1, rate: 130 }],
      }),
    (err) => err.statusCode === 409 && err.extra?.suggestedInvoiceNo === 'HT-1002'
  );

  // 4. Changing service price in catalog must NOT alter historical invoice item rates
  await pool.query('UPDATE services SET default_price = 999 WHERE id = 1');
  const histItemRes = await pool.query(
    'SELECT rate FROM invoice_items WHERE invoice_id = $1 AND line_no = 1',
    [inv1.id]
  );
  assert.equal(Number(histItemRes.rows[0].rate), 450);

  // 5. Update invoice from admin
  const updated = await updateInvoiceRecord(
    inv1.id,
    {
      invoiceNo: 'HT-1001',
      billDate: '2026-12-02',
      custName: 'Arjun Nair',
      custPhone: '9876543210',
      vehNo: 'KL 03 AB 4321',
      vehModel: 'Activa 6G',
      discount: 100,
      items: [{ serviceId: 1, desc: 'Full General Service', qty: 1, rate: 500 }],
    },
    { userId: null, username: 'admin', ipAddress: '127.0.0.1' }
  );
  assert.equal(Number(updated.grand_total), 400);

  // 6. Soft delete & restore invoice
  const deleted = await softDeleteInvoiceRecord(inv1.id, { userId: null, username: 'admin' });
  assert.equal(deleted.is_deleted, true);

  const restored = await restoreInvoiceRecord(inv1.id, { userId: null, username: 'admin' });
  assert.equal(restored.is_deleted, false);

  // 7. Create backup & verify payload
  const { log, snapshot } = await createDatabaseBackup({
    backupType: 'manual',
    createdBy: 'admin',
  });
  assert.equal(log.status, 'completed');
  assert.equal(snapshot.tables.invoices.length, 1);

  // Invalid backup payload must throw
  assert.throws(() => validateBackupPayload({ invalid: true }), /missing "tables"/i);

  // 8. Overwrite restore requires explicit confirmation
  await assert.rejects(
    () =>
      restoreDatabaseBackup(snapshot, {
        mode: 'replace',
        confirmOverwrite: false,
        actorUsername: 'admin',
      }),
    /requires explicit confirmation/i
  );

  // 9. Safe merge restore succeeds
  const restoreRes = await restoreDatabaseBackup(snapshot, {
    mode: 'merge',
    confirmOverwrite: false,
    actorUsername: 'admin',
  });
  assert.equal(restoreRes.restoredCounts.invoices, 1);

  // 10. Audit log recorded actions
  const auditRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM audit_logs');
  assert.ok(auditRes.rows[0].cnt >= 5);
});
