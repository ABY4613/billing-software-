import React, { useState } from 'react';
import { Pencil, Plus, Wrench, X } from 'lucide-react';

export function QuickAddServices({
  services,
  onSelectService,
  onAddService,
  onOpenSettingsServices,
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRate, setNewRate] = useState('');
  const [formError, setFormError] = useState('');

  const handleQuickCreate = (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    const parsedRate = Number(newRate);
    if (!trimmed) {
      setFormError('Enter a service or spare part name.');
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      setFormError('Enter a valid non-negative price.');
      return;
    }
    onAddService({ name: trimmed, rate: parsedRate });
    setNewName('');
    setNewRate('');
    setFormError('');
    setShowAddForm(false);
  };

  return (
    <div className="no-print bg-slate-900 rounded-2xl p-4 mb-5 shadow-xl border border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-red-500 shrink-0" />
          <span>Honda Tech Quick-Add Works &amp; Scooter Spares (1-Click Add)</span>
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setFormError('');
            }}
            className="text-xs font-bold text-amber-300 bg-slate-950 hover:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-amber-500/30 flex items-center gap-1 cursor-pointer transition"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAddForm ? 'Close' : 'Add Service'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettingsServices}
            className="text-xs font-bold text-slate-300 bg-slate-950 hover:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-700 flex items-center gap-1 cursor-pointer transition"
            title="Edit or reorder preset services and prices"
          >
            <Pencil className="w-3 h-3 text-amber-400" />
            <span>Edit Prices</span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleQuickCreate}
          className="mb-3 p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="Service or spare name (e.g. Rear Tyre Tube)"
            className="flex-1 bg-slate-900 px-3 py-2 rounded-lg border border-slate-700 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="number"
            min="0"
            step="any"
            value={newRate}
            onChange={(e) => {
              setNewRate(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="Price (₹)"
            className="w-full sm:w-32 bg-slate-900 px-3 py-2 rounded-lg border border-slate-700 text-sm font-bold text-amber-400 focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm px-4 py-2 rounded-lg cursor-pointer transition"
          >
            Save Preset
          </button>
          {formError && <p className="text-xs text-red-400 font-semibold sm:ml-2">{formError}</p>}
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {services.map((service) => (
          <button
            key={service.id}
            type="button"
            onClick={() => onSelectService(service)}
            className="group text-xs sm:text-sm bg-slate-950 hover:bg-amber-500 hover:text-slate-950 text-slate-200 font-bold px-3.5 py-2 rounded-xl border border-slate-800 hover:border-amber-400 transition flex items-center gap-1.5 cursor-pointer"
          >
            <span className="text-amber-400 group-hover:text-slate-950">+</span>
            <span>{service.name}</span>
            <span className="text-[11px] opacity-75 font-semibold">(₹{service.rate})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
