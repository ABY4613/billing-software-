'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  createFirestoreBackup,
  downloadFirestoreBackup,
  listBackupsAndAudits,
  listCustomers,
  listInvoices,
  listServices,
  restoreFirestoreBackup,
  triggerCsvDownload,
} from '../../lib/dataService.js';

function downloadJsonFile(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminBackupTab({ userEmail, onNotify }) {
  const [backups, setBackups] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoreMode, setRestoreMode] = useState('merge');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef(null);

  const fetchBackupData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listBackupsAndAudits();
      setBackups(data.backups || []);
      setAuditLogs(data.auditLogs || []);
    } catch (err) {
      onNotify(err?.message || 'Failed to load backup history.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    fetchBackupData();
  }, [fetchBackupData]);

  const handleManualBackup = async () => {
    setCreating(true);
    try {
      const snapshot = await createFirestoreBackup(userEmail);
      downloadJsonFile(
        `honda-tech-firestore-backup-${new Date().toISOString().slice(0, 10)}.json`,
        snapshot
      );
      onNotify('Full Firebase Firestore backup created & downloaded!', 'success');
      fetchBackupData();
    } catch (err) {
      onNotify(err?.message || 'Backup failed.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadSnapshot = async (backupId) => {
    try {
      const snapshot = await downloadFirestoreBackup(backupId);
      downloadJsonFile(`honda-tech-backup-${backupId}.json`, snapshot);
    } catch (err) {
      onNotify(err?.message || 'Could not download snapshot.', 'error');
    }
  };

  const handleExportInvoicesCsv = async () => {
    const rows = await listInvoices({ deleted: 'all' });
    triggerCsvDownload(
      `honda-tech-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Invoice No', 'Date', 'Customer', 'Mobile', 'Vehicle Reg', 'Subtotal', 'Discount', 'Grand Total'],
      rows.map((r) => [
        r.invoice_no,
        String(r.invoice_date || '').slice(0, 10),
        r.customer_name_snapshot,
        r.customer_mobile_snapshot,
        r.vehicle_reg_no,
        r.subtotal,
        r.discount,
        r.grand_total,
      ])
    );
  };

  const handleExportCustomersCsv = async () => {
    const rows = await listCustomers('');
    triggerCsvDownload(
      `honda-tech-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Name', 'Mobile', 'Vehicles', 'Total Bills', 'Total Billed'],
      rows.map((r) => [r.name, r.mobile || '', r.vehicle_numbers, r.invoice_count, r.total_billed])
    );
  };

  const handleExportServicesCsv = async () => {
    const { services } = await listServices('', 'all');
    triggerCsvDownload(
      `honda-tech-services-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Name', 'Category', 'Default Price', 'Active'],
      services.map((s) => [s.name, s.category_name, s.default_price, s.is_active ? 'Yes' : 'No'])
    );
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || ''));
        if (!parsed?.tables || !Array.isArray(parsed.tables.invoices)) {
          onNotify('Invalid backup file: missing HONDA TECH tables structure.', 'error');
          return;
        }
        setRestorePreview({
          fileName: file.name,
          createdAt: parsed.createdAt || 'Unknown',
          counts: {
            invoices: parsed.tables.invoices.length,
            customers: parsed.tables.customers?.length || 0,
            services: parsed.tables.services?.length || 0,
          },
          payload: parsed,
        });
        setRestoreMode('merge');
        setConfirmOverwrite(false);
      } catch {
        onNotify('Invalid JSON file. Please select a valid HONDA TECH backup file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview) return;
    if (restoreMode === 'replace' && !confirmOverwrite) {
      onNotify('Tick the overwrite confirmation box before replacing existing records.', 'error');
      return;
    }
    setRestoring(true);
    try {
      await restoreFirestoreBackup(
        restorePreview.payload,
        { mode: restoreMode, confirmOverwrite },
        userEmail
      );
      setRestorePreview(null);
      onNotify('Database backup restored safely!', 'success');
      fetchBackupData();
    } catch (err) {
      onNotify(err?.message || 'Restore failed.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  const failedBackups = backups.filter((b) => b.status === 'failed');

  return (
    <div className="space-y-5">
      {failedBackups.length > 0 && (
        <div className="rounded-2xl bg-red-950/60 border border-red-700/70 p-4 text-xs sm:text-sm text-red-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-extrabold">Backup Failure Alert</div>
            <p className="mt-0.5">
              Most recent failed backup ({new Date(failedBackups[0].created_at).toLocaleString('en-IN')}):{' '}
              {failedBackups[0].error_message || 'Unknown error'}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
              Firestore Backups &amp; Exports (Free Spark Tier)
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Create and download a complete JSON backup of your Firestore database anytime, or export CSV sheets for Excel.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleManualBackup}
              disabled={creating}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <DatabaseBackup className="w-4 h-4" />
              <span>{creating ? 'Creating Backup...' : 'Run Manual Backup & Download'}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-amber-400" />
              <span>Restore from Backup JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>

          <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportInvoicesCsv}
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Invoices CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportCustomersCsv}
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Customers CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportServicesCsv}
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Services CSV</span>
            </button>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2 text-xs text-slate-300">
          <div className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
            Backup &amp; Recovery Procedure
          </div>
          <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
            <li>
              <strong>Create &amp; Save:</strong> Click <em>Run Manual Backup &amp; Download</em> at end of day to store a snapshot in Firestore and download a local JSON copy to your PC/Drive.
            </li>
            <li>
              <strong>Free Spark Tier Note:</strong> Firebase Spark (free plan) does not run server cron functions; downloading a daily backup from here keeps an offline copy at zero cost.
            </li>
            <li>
              <strong>Safe Merge Restore:</strong> Validates the JSON structure and inserts only missing records without deleting existing bills.
            </li>
            <li>
              <strong>Overwrite Restore:</strong> Replaces Firestore collections only after explicit confirmation.
            </li>
          </ol>
        </div>
      </div>

      {restorePreview && (
        <div className="bg-slate-900 border-2 border-amber-500/60 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-400 font-extrabold text-sm">
            <ShieldAlert className="w-5 h-5" />
            <span>Validate &amp; Restore Backup: {restorePreview.fileName}</span>
          </div>
          <p className="text-xs text-slate-300">
            Snapshot date: <strong>{restorePreview.createdAt}</strong> • Contains{' '}
            <strong>{restorePreview.counts.invoices}</strong> invoices,{' '}
            <strong>{restorePreview.counts.customers}</strong> customers,{' '}
            <strong>{restorePreview.counts.services}</strong> services.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 text-xs">
            <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-3 cursor-pointer flex-1">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'merge'}
                onChange={() => {
                  setRestoreMode('merge');
                  setConfirmOverwrite(false);
                }}
                className="accent-amber-500"
              />
              <span>
                <strong>Safe Merge (Recommended):</strong> Adds missing records without deleting existing bills.
              </span>
            </label>
            <label className="flex items-center gap-2 bg-slate-950 border border-red-900/60 rounded-xl p-3 cursor-pointer flex-1">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'replace'}
                onChange={() => setRestoreMode('replace')}
                className="accent-red-500"
              />
              <span>
                <strong className="text-red-300">Overwrite Replace:</strong> Replaces current collections with this exact snapshot.
              </span>
            </label>
          </div>

          {restoreMode === 'replace' && (
            <label className="flex items-center gap-2 text-xs text-red-300 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={confirmOverwrite}
                onChange={(e) => setConfirmOverwrite(e.target.checked)}
                className="accent-red-500"
              />
              <span>I confirm I want to overwrite existing Firestore records with this backup.</span>
            </label>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRestorePreview(null)}
              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={restoring}
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {restoring ? 'Restoring...' : 'Confirm Restore'}
            </button>
          </div>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
            Backup History
          </h3>
          <button
            type="button"
            onClick={fetchBackupData}
            className="text-xs font-bold text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-950 text-amber-400 uppercase text-[11px] border-b border-slate-800">
                <th className="py-2.5 px-3">Date &amp; Time</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Records</th>
                <th className="py-2.5 px-3 text-right">Size</th>
                <th className="py-2.5 px-3 text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    Loading backup history...
                  </td>
                </tr>
              ) : backups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No backups recorded yet.
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                      {new Date(b.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 uppercase text-xs font-bold text-white">
                      {b.backup_type}
                    </td>
                    <td className="py-2.5 px-3">
                      {b.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 text-xs font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Completed</span>
                        </span>
                      ) : (
                        <span className="text-red-400 text-xs font-bold">
                          Failed: {b.error_message}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-300">
                      {b.record_counts
                        ? `Invoices: ${b.record_counts.invoices ?? 0}, Customers: ${b.record_counts.customers ?? 0}, Services: ${b.record_counts.services ?? 0}`
                        : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-xs text-slate-300">
                      {b.file_size_bytes ? `${(b.file_size_bytes / 1024).toFixed(1)} KB` : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {b.backup_type !== 'restore' && b.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadSnapshot(b.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 text-xs font-bold transition cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-800">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
            Recent Security &amp; Audit Logs
          </h3>
        </div>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-950 text-slate-400 uppercase border-b border-slate-800">
                <th className="py-2 px-3">Time</th>
                <th className="py-2 px-3">Actor</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Entity</th>
                <th className="py-2 px-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {auditLogs.slice(0, 30).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2 px-3 font-bold text-white">{log.actor_username}</td>
                  <td className="py-2 px-3 font-bold text-amber-400">{log.action}</td>
                  <td className="py-2 px-3 text-slate-300">
                    {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ''}
                  </td>
                  <td className="py-2 px-3 text-slate-400 font-mono truncate max-w-xs">
                    {JSON.stringify(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
