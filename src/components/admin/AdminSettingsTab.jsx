'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Save, Upload } from 'lucide-react';
import { HondaTechLogo } from '../HondaTechLogo.jsx';

export function AdminSettingsTab({ onNotify }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings', { cache: 'no-store' });
    const data = await res.json();
    if (res.ok && data.settings) {
      const ws = data.settings;
      setForm({
        shopName: ws.shop_name,
        shopSubtitle: ws.shop_subtitle,
        badgeText: ws.badge_text,
        address: ws.address,
        phone: ws.phone,
        logoData: ws.logo_data || '',
        invoicePrefix: ws.invoice_prefix,
        nextInvoiceNumber: ws.next_invoice_number,
        defaultDiscount: ws.default_discount,
        taxEnabled: ws.tax_enabled,
        taxRate: ws.tax_rate,
      });
    } else {
      onNotify(data.error || 'Failed to load settings.', 'error');
    }
  }, [onNotify]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      onNotify('Logo image must be smaller than 1.5 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setForm((p) => ({ ...p, logoData: ev.target.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Failed to update settings.', 'error');
        return;
      }
      onNotify('Workshop settings saved to PostgreSQL!', 'success');
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="text-sm text-slate-400 py-8 text-center">Loading workshop settings...</div>;
  }

  return (
    <form
      onSubmit={handleSave}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-950 border border-slate-800 rounded-xl p-4">
        <HondaTechLogo customLogoData={form.logoData} shopName={form.shopName} />
        <div className="space-y-2 text-center sm:text-left">
          <div className="text-xs font-extrabold uppercase text-amber-400">Workshop Logo</div>
          <p className="text-xs text-slate-400">
            Stored in database and shown on both the billing counter and printed invoices.
          </p>
          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
            <label className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>Upload Logo</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
            </label>
            {form.logoData && (
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, logoData: '' }))}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default Crest</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Workshop Name *</label>
          <input
            type="text"
            required
            value={form.shopName}
            onChange={(e) => setForm((p) => ({ ...p, shopName: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Workshop Subtitle</label>
          <input
            type="text"
            value={form.shopSubtitle}
            onChange={(e) => setForm((p) => ({ ...p, shopSubtitle: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-slate-300 mb-1">Address</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Phone Number</label>
          <input
            type="text"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Badge Text</label>
          <input
            type="text"
            value={form.badgeText}
            onChange={(e) => setForm((p) => ({ ...p, badgeText: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Invoice Prefix</label>
          <input
            type="text"
            value={form.invoicePrefix}
            onChange={(e) => setForm((p) => ({ ...p, invoicePrefix: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">
            Next Invoice Number
          </label>
          <input
            type="number"
            min="1"
            value={form.nextInvoiceNumber}
            onChange={(e) => setForm((p) => ({ ...p, nextInvoiceNumber: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">
            Default Discount (₹)
          </label>
          <input
            type="number"
            min="0"
            step="any"
            value={form.defaultDiscount}
            onChange={(e) => setForm((p) => ({ ...p, defaultDiscount: e.target.value }))}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Tax Settings</label>
          <div className="flex items-center gap-3 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2">
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.taxEnabled}
                onChange={(e) => setForm((p) => ({ ...p, taxEnabled: e.target.checked }))}
                className="accent-amber-500"
              />
              <span>Enable Tax (%)</span>
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="any"
              disabled={!form.taxEnabled}
              value={form.taxRate}
              onChange={(e) => setForm((p) => ({ ...p, taxRate: e.target.value }))}
              className="w-20 ml-auto bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-right text-white disabled:opacity-40"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Workshop Settings'}</span>
        </button>
      </div>
    </form>
  );
}
