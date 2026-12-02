'use client';

import React from 'react';
import { AlertTriangle, FilePlus2 } from 'lucide-react';

export function ConfirmModal({
  isOpen,
  variant = 'new-bill',
  title,
  message,
  actions = [],
  onClose,
}) {
  if (!isOpen) return null;

  return (
    <div className="no-print fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-700 text-center">
        <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-3 border border-amber-500/30">
          {variant === 'warning' ? (
            <AlertTriangle className="w-6 h-6" />
          ) : (
            <FilePlus2 className="w-6 h-6" />
          )}
        </div>

        <h3 className="text-lg font-extrabold text-white">{title}</h3>
        <p className="text-sm text-slate-400 mt-1.5 mb-5">{message}</p>

        <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
          {actions.map((action, idx) => (
            <button
              key={idx}
              type="button"
              onClick={action.onClick}
              className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-sm cursor-pointer transition ${
                action.style === 'primary'
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold'
                  : action.style === 'emerald'
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold'
                    : action.style === 'danger'
                      ? 'bg-red-600 hover:bg-red-500 text-white font-extrabold'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
            >
              {action.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
