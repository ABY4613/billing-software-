'use client';

import React from 'react';
import { FilePlus2, Printer, Save } from 'lucide-react';

export function BottomActionBar({
  printFormat,
  onPrintFormatChange,
  onNewBill,
  onSaveBill,
  onPrintInvoice,
  isSaving = false,
}) {
  return (
    <div className="no-print mt-6 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 bg-slate-900 p-4 rounded-2xl shadow-xl border border-slate-800">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="text-xs text-slate-400 flex items-center gap-2">
          <Printer className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong className="text-slate-200">Ink-Saver Print:</strong> Screen stays dark; paper prints crisp white.
          </span>
        </div>

        <div className="inline-flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onPrintFormatChange('a4')}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              printFormat === 'a4'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            A4 Paper
          </button>
          <button
            type="button"
            onClick={() => onPrintFormatChange('receipt')}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
              printFormat === 'receipt'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            80mm Receipt
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 justify-end">
        <button
          type="button"
          onClick={onNewBill}
          disabled={isSaving}
          className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold px-5 py-3 rounded-xl transition cursor-pointer text-sm disabled:opacity-50"
        >
          <FilePlus2 className="w-4 h-4 text-amber-400" />
          <span>New Bill</span>
        </button>

        <button
          type="button"
          onClick={onSaveBill}
          disabled={isSaving}
          className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-5 py-3 rounded-xl shadow-md transition cursor-pointer text-sm disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Saving...' : 'Save Bill'}</span>
        </button>

        <button
          type="button"
          onClick={onPrintInvoice}
          disabled={isSaving}
          className="w-full sm:w-auto flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-7 py-3 rounded-xl shadow-lg shadow-amber-500/20 transition cursor-pointer text-base disabled:opacity-50"
        >
          <Printer className="w-5 h-5" />
          <span>Print {printFormat === 'receipt' ? '80mm Receipt' : 'A4 Invoice'}</span>
        </button>
      </div>
    </div>
  );
}
