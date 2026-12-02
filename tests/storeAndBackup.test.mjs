import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LocalFileStore } from '../src/lib/server/localStore.js';
import { setTestStore } from '../src/lib/server/store.js';
import {
  createInvoiceRecord,
  restoreInvoiceRecord,
  softDeleteInvoiceRecord,
  updateInvoiceRecord,
} from '../src/lib/server/invoiceService.js';
import {
  createDatabaseBackup,
  getBackupSnapshotById,
  restoreDatabaseBackup,
  validateBackupPayload,
} from '../src/lib/server/backupService.js';

test('Store transactions, historical snapshots, soft delete/restore, and backup/restore', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ht-test-'));
  const dbPath = path.join(tempDir, 'test-db.json');
  const store = new LocalFileStore(dbPath);
  setTestStore(store);

  try {
    // 1. Seeded services check
    const initialState = await store.readState();
    assert.equal(initialState.services.length, 15);
    assert.equal(initialState.service_categories.length, 4);

    // 2. Create invoice transactionally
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
    assert.equal(inv1.subtotal, 1310);
    assert.equal(inv1.discount, 50);
    assert.equal(inv1.grand_total, 1260);
    assert.equal(inv1.items.length, 2);

    const afterInv1 = await store.readState();
    assert.equal(afterInv1.workshop_settings.next_invoice_number, 1002);

    // 3. Duplicate invoice number must reject with 409 & suggestedInvoiceNo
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

    // 4. Changing catalog service price must NOT change historical invoice item rates
    await store.mutate(async (s) => {
      s.services[0].default_price = 999;
    });
    const afterPriceEdit = await store.readState();
    const histItem = afterPriceEdit.invoice_items.find(
      (it) => it.invoice_id === inv1.id && it.line_no === 1
    );
    assert.equal(histItem.rate, 450);

    // 5. Update invoice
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
      { userId: 1, username: 'admin', ipAddress: '127.0.0.1' }
    );
    assert.equal(updated.grand_total, 400);

    // 6. Soft delete & restore
    const deleted = await softDeleteInvoiceRecord(inv1.id, { userId: 1, username: 'admin' });
    assert.equal(deleted.is_deleted, true);
    const restored = await restoreInvoiceRecord(inv1.id, { userId: 1, username: 'admin' });
    assert.equal(restored.is_deleted, false);

    // 7. Create backup & retrieve snapshot
    const { log, snapshot } = await createDatabaseBackup({
      backupType: 'manual',
      createdBy: 'admin',
    });
    assert.equal(log.status, 'completed');
    assert.equal(snapshot.tables.invoices.length, 1);

    const fetched = await getBackupSnapshotById(log.id);
    assert.equal(fetched.snapshot.tables.invoices[0].invoice_no, 'HT-1001');

    // 8. Validate & restore checks
    assert.throws(() => validateBackupPayload({ invalid: true }), /missing "tables"/i);
    await assert.rejects(
      () =>
        restoreDatabaseBackup(snapshot, {
          mode: 'replace',
          confirmOverwrite: false,
          actorUsername: 'admin',
        }),
      /requires explicit confirmation/i
    );

    const restoreRes = await restoreDatabaseBackup(snapshot, {
      mode: 'merge',
      confirmOverwrite: false,
      actorUsername: 'admin',
    });
    assert.equal(restoreRes.restoredCounts.invoices, 1);

    const finalState = await store.readState();
    assert.ok(finalState.audit_logs.length >= 5);
  } finally {
    setTestStore(null);
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
