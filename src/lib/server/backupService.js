import { appendAuditLog } from './audit.js';
import { getStore } from './store.js';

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
  const store = getStore();
  try {
    const state = await store.readState();
    const workshopSettingsArr = state.workshop_settings
      ? Array.isArray(state.workshop_settings)
        ? state.workshop_settings
        : [state.workshop_settings]
      : [];

    const snapshot = {
      schemaVersion: 2,
      app: 'HONDA TECH Workshop Billing System',
      createdAt: new Date().toISOString(),
      backupType,
      tables: {
        customers: [...(state.customers || [])].sort((a, b) => a.id - b.id),
        vehicles: [...(state.vehicles || [])].sort((a, b) => a.id - b.id),
        service_categories: [...(state.service_categories || [])].sort((a, b) => a.id - b.id),
        services: [...(state.services || [])].sort((a, b) => a.id - b.id),
        invoices: [...(state.invoices || [])].sort((a, b) => a.id - b.id),
        invoice_items: [...(state.invoice_items || [])].sort((a, b) => a.id - b.id),
        workshop_settings: workshopSettingsArr,
      },
    };

    const recordCounts = {
      customers: snapshot.tables.customers.length,
      vehicles: snapshot.tables.vehicles.length,
      service_categories: snapshot.tables.service_categories.length,
      services: snapshot.tables.services.length,
      invoices: snapshot.tables.invoices.length,
      invoice_items: snapshot.tables.invoice_items.length,
      workshop_settings: snapshot.tables.workshop_settings.length,
    };

    const serialized = JSON.stringify(snapshot);
    const fileSizeBytes = Buffer.byteLength(serialized, 'utf8');
    const usesChunks = typeof store.saveBackupChunks === 'function';

    const log = await store.mutate(async (draft) => {
      draft.backup_logs = draft.backup_logs || [];
      const id = store.nextId(draft, 'backup_logs');
      const entry = {
        id,
        backup_type: backupType,
        status: 'completed',
        record_counts: recordCounts,
        file_size_bytes: fileSizeBytes,
        error_message: '',
        created_by: createdBy,
        created_at: new Date().toISOString(),
        ...(usesChunks ? { chunked: true } : { payload: snapshot }),
      };
      draft.backup_logs.push(entry);

      appendAuditLog(store, draft, {
        actorUsername: createdBy,
        action: 'CREATE_BACKUP',
        entityType: 'backup',
        entityId: id,
        details: { backup_type: backupType, record_counts: recordCounts, file_size_bytes: fileSizeBytes },
        ipAddress,
      });

      const { payload: _omit, ...metaOnly } = entry;
      return metaOnly;
    });

    if (usesChunks) {
      await store.saveBackupChunks(log.id, serialized);
    }

    return { log, snapshot };
  } catch (err) {
    try {
      await store.mutate(async (draft) => {
        draft.backup_logs = draft.backup_logs || [];
        const id = store.nextId(draft, 'backup_logs');
        draft.backup_logs.push({
          id,
          backup_type: backupType,
          status: 'failed',
          record_counts: {},
          file_size_bytes: 0,
          error_message: err?.message || 'Unknown backup error',
          created_by: createdBy,
          created_at: new Date().toISOString(),
        });
      });
    } catch {
      // ignore secondary log write errors
    }
    throw err;
  }
}

export async function getBackupSnapshotById(backupId) {
  const id = Number(backupId);
  const store = getStore();
  const state = await store.readState();
  const entry = (state.backup_logs || []).find((b) => Number(b.id) === id);
  if (!entry) return null;

  if (entry.payload) {
    return { entry, snapshot: entry.payload };
  }

  if (entry.chunked && typeof store.loadBackupChunks === 'function') {
    const jsonText = await store.loadBackupChunks(id);
    if (jsonText) {
      return { entry, snapshot: JSON.parse(jsonText) };
    }
  }
  return null;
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

function mergeByKey(existingArr, incomingArr, keyFn) {
  const existingKeys = new Set(existingArr.map(keyFn));
  const merged = [...existingArr];
  for (const item of incomingArr) {
    const k = keyFn(item);
    if (!existingKeys.has(k)) {
      existingKeys.add(k);
      merged.push(item);
    }
  }
  return merged;
}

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

  const store = getStore();
  return store.mutate(async (state) => {
    if (mode === 'replace') {
      state.customers = [...tables.customers];
      state.vehicles = [...tables.vehicles];
      state.service_categories = [...tables.service_categories];
      state.services = [...tables.services];
      state.invoices = [...tables.invoices];
      state.invoice_items = [...tables.invoice_items];
      if (tables.workshop_settings[0]) {
        state.workshop_settings = { ...tables.workshop_settings[0], id: 1 };
      }
    } else {
      state.service_categories = mergeByKey(
        state.service_categories || [],
        tables.service_categories,
        (x) => String(x.id)
      );
      state.services = mergeByKey(state.services || [], tables.services, (x) => String(x.id));
      state.customers = mergeByKey(state.customers || [], tables.customers, (x) => String(x.id));
      state.vehicles = mergeByKey(state.vehicles || [], tables.vehicles, (x) => String(x.id));
      state.invoices = mergeByKey(
        state.invoices || [],
        tables.invoices,
        (x) => String(x.invoice_no || x.id).toLowerCase()
      );
      const validInvoiceIds = new Set(state.invoices.map((i) => Number(i.id)));
      state.invoice_items = mergeByKey(
        state.invoice_items || [],
        tables.invoice_items.filter((it) => validInvoiceIds.has(Number(it.invoice_id))),
        (x) => String(x.id)
      );
    }

    const restoredCounts = {
      customers: tables.customers.length,
      vehicles: tables.vehicles.length,
      services: tables.services.length,
      invoices: tables.invoices.length,
      invoice_items: tables.invoice_items.length,
    };

    state.backup_logs = state.backup_logs || [];
    const logId = store.nextId(state, 'backup_logs');
    state.backup_logs.push({
      id: logId,
      backup_type: 'restore',
      status: 'completed',
      record_counts: { mode, ...restoredCounts },
      file_size_bytes: 0,
      error_message: '',
      created_by: actorUsername,
      created_at: new Date().toISOString(),
    });

    appendAuditLog(store, state, {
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
