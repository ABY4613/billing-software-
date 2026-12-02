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

export function AdminBackupTab({ onNotify }) {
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
      const [bRes, aRes] = await Promise.all([
        fetch('/api/admin/backups', { cache: 'no-store' }),
        fetch('/api/admin/audit-logs', { cache: 'no-store' }),
      ]);
      const bData = await bRes.json();
      const aData = await aRes.json();
      if (bRes.ok) setBackups(bData.backups || []);
      if (aRes.ok) setAuditLogs(aData.logs || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBackupData();
  }, [fetchBackupData]);

  const handleManualBackup = async () => {
    setCreating(true);
    try {
      const res = await fetch('/api/admin/backups', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Backup failed.', 'error');
        return;
      }
      onNotify('Full database backup created successfully.', 'success');
      fetchBackupData();
    } finally {
      setCreating(false);
    }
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
      onNotify('Tick the overwrite confirmation box before replacing existing database records.', 'error');
      return;
    }
    setRestoring(true);
    try {
      const res = await fetch('/api/admin/backups/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: restoreMode,
          confirmOverwrite,
          snapshot: restorePreview.payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Restore failed.', 'error');
        return;
      }
      setRestorePreview(null);
      onNotify('Database backup restored safely inside a transaction!', 'success');
      fetchBackupData();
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

      {/* Actions & Exports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
                Database Backups &amp; Exports
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Scheduled daily backups run automatically via Vercel Cron (<code className="text-slate-300">0 2 * * *</code> UTC) on Vercel Free Hobby tier, and manual snapshots can be created anytime.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleManualBackup}
              disabled={creating}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <DatabaseBackup className="w-4 h-4" />
              <span>{creating ? 'Creating Backup...' : 'Run Manual Backup Now'}</span>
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
            <a
              href="/api/admin/invoices?format=csv"
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-emerald-400 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Invoices CSV</span>
            </a>
            <a
              href="/api/admin/customers?format=csv"
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-emerald-400 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Customers CSV</span>
            </a>
            <a
              href="/api/admin/services?format=csv"
              className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-emerald-400 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Services CSV</span>
            </a>
          </div>
        </div>

        {/* Backup & Recovery Procedure Guide */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2 text-xs text-slate-300">
          <div className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
            Backup &amp; Recovery Procedure
          </div>
          <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
            <li>
              <strong>Create &amp; Download:</strong> Click <em>Run Manual Backup Now</em> and download the complete JSON snapshot to offline storage.
            </li>
            <li>
              <strong>Automated Schedule:</strong> Vercel Cron calls <code className="text-amber-300">/api/cron/backup</code> daily using <code className="text-amber-300">CRON_SECRET</code>.
            </li>
            <li>
              <strong>Safe Merge Restore:</strong> By default, restore validates the JSON structure and inserts only missing records without overwriting active bills.
            </li>
            <li>
              <strong>Full Overwrite Restore:</strong> Only use <em>Overwrite &amp; Replace</em> after explicit confirmation when recovering from catastrophic data loss.
            </li>
          </ol>
        </div>
      </div>

      {/* Restore Confirmation Card */}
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
                <strong className="text-red-300">Overwrite Replace:</strong> Replaces current tables with this exact snapshot.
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
              <span>I confirm I want to overwrite existing database records with this backup.</span>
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

      {/* Backup History Table */}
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
                    No backups recorded yet. Click &quot;Run Manual Backup Now&quot; to create your first snapshot.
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
                        <a
                          href={`/api/admin/backups/${b.id}/download`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 text-xs font-bold transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </a>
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

      {/* Audit Trail */}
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
