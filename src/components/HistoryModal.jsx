import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  History,
  Info,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatINR } from '../utils/formatters.js';

export function HistoryModal({
  isOpen,
  bills,
  onClose,
  onLoadBill,
  onReprintBill,
  onDeleteBill,
  onExportBackup,
  onImportBackup,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef(null);

  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bills.filter((bill) => {
      if (dateFilter && bill.date !== dateFilter) return false;
      if (!q) return true;
      const haystack = [bill.invoiceNo, bill.custName, bill.vehNo, bill.vehModel, bill.custPhone]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bills, searchQuery, dateFilter]);

  if (!isOpen) return null;

  const handleImportChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        onImportBackup(String(ev.target?.result || ''));
      } catch (err) {
        setImportError(err?.message || 'Could not import backup JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="no-print fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="bg-slate-900 rounded-2xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl border border-slate-700 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-amber-400" />
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              Saved Workshop Bills ({bills.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close saved bills modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search, Date Filter & Backup Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-3">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Bill No, Customer, or Vehicle Reg..."
              className="w-full bg-slate-950 pl-9 pr-3 py-2 rounded-xl border border-slate-800 text-xs sm:text-sm font-medium text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="sm:col-span-4 flex items-center gap-1.5">
            <div className="relative flex-1">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full bg-slate-950 pl-9 pr-2 py-2 rounded-xl border border-slate-800 text-xs sm:text-sm font-medium text-white focus:outline-none focus:border-amber-500"
                aria-label="Filter by date"
              />
            </div>
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
                title="Clear date filter"
              >
                Clear
              </button>
            )}
          </div>

          <div className="sm:col-span-2 flex items-center gap-1.5 justify-end">
            <button
              type="button"
              onClick={onExportBackup}
              disabled={bills.length === 0}
              title="Export Saved Bills Backup JSON"
              className="flex-1 sm:flex-initial px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-amber-400 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Restore Bills from Backup JSON"
              className="flex-1 sm:flex-initial px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportChange}
            />
          </div>
        </div>

        {importError && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-red-950/60 border border-red-700/60 text-red-200 text-xs font-semibold">
            {importError}
          </div>
        )}

        {/* Local Storage Clarity Notice */}
        <div className="mb-3 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Bills are saved locally in this browser on this device (they do not auto-sync between
            devices). Use <strong className="text-slate-200">Export</strong> periodically to keep a
            backup file.
          </span>
        </div>

        {/* Bills List */}
        <div className="overflow-y-auto flex-1 space-y-2.5 pr-1">
          {filteredBills.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-sm">
              {bills.length === 0
                ? 'No saved bills yet. Click "Save Bill" or "Print" to store bills automatically.'
                : 'No bills match your search or date filter.'}
            </div>
          ) : (
            filteredBills.map((b) => {
              const isConfirming = confirmDeleteId === b.id;
              return (
                <div
                  key={b.id}
                  className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded">
                        {b.invoiceNo}
                      </span>
                      <span className="text-sm font-extrabold text-white">{b.vehNo || '-'}</span>
                      {b.vehModel && b.vehModel !== '-' && (
                        <span className="text-xs text-slate-400">({b.vehModel})</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Customer: <strong className="text-slate-200">{b.custName}</strong>
                      {b.custPhone ? ` • ${b.custPhone}` : ''} • Date: {b.date || '-'} • Items:{' '}
                      {b.items?.length || 0}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                    <span className="text-base font-black text-amber-400 mr-1">
                      ₹{formatINR(b.grandTotal)}
                    </span>

                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteBill(b.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadBill(b)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => onReprintBill(b)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1 cursor-pointer"
                          title="Load & Reprint Bill"
                        >
                          <Printer className="w-3.5 h-3.5 text-amber-400" />
                          <span>Reprint</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(b.id)}
                          className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-400 hover:text-white cursor-pointer transition"
                          title="Delete Saved Bill"
                          aria-label={`Delete bill ${b.invoiceNo}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-slate-800 flex justify-between items-center gap-2">
          <span className="text-xs text-slate-400">
            Showing {filteredBills.length} of {bills.length} saved bills
          </span>
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
