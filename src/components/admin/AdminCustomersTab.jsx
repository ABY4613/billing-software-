'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatINR } from '../../utils/formatters.js';

export function AdminCustomersTab({ onNotify }) {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [formState, setFormState] = useState(null); // null or { id?, name, mobile, regNo, model, notes }
  const [historyData, setHistoryData] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = search ? `?q=${encodeURIComponent(search)}` : '';
      const res = await fetch(`/api/admin/customers${params}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setCustomers(data.customers || []);
      else onNotify(data.error || 'Failed to load customers.', 'error');
    } catch {
      onNotify('Network error loading customers.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, onNotify]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (!formState) return;
    const isEdit = Boolean(formState.id);
    const url = isEdit ? `/api/admin/customers/${formState.id}` : '/api/admin/customers';
    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formState),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || 'Could not save customer.', 'error');
      return;
    }
    setFormState(null);
    onNotify(isEdit ? 'Customer updated.' : 'Customer added.', 'success');
    fetchCustomers();
  };

  const handleDeleteCustomer = async (id) => {
    const res = await fetch(`/api/admin/customers/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || 'Delete failed.', 'error');
      return;
    }
    setConfirmDeleteId(null);
    onNotify('Customer removed safely (historical invoices preserved).', 'success');
    fetchCustomers();
  };

  const openCustomerHistory = async (id) => {
    const res = await fetch(`/api/admin/customers/${id}`, { cache: 'no-store' });
    const data = await res.json();
    if (res.ok) setHistoryData(data);
    else onNotify(data.error || 'Failed to load history.', 'error');
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name, mobile, or vehicle reg..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/admin/customers?format=csv"
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
          <button
            type="button"
            onClick={() =>
              setFormState({ name: '', mobile: '', regNo: '', model: '', notes: '' })
            }
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-950 text-amber-400 uppercase text-[11px] border-b border-slate-800">
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Mobile</th>
                <th className="py-3 px-3">Vehicles</th>
                <th className="py-3 px-3 text-center">Bills</th>
                <th className="py-3 px-3 text-right">Total Billed</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No customers found.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-bold text-white">{c.name}</td>
                    <td className="py-3 px-3 text-slate-300">{c.mobile || '-'}</td>
                    <td className="py-3 px-3 text-amber-300 font-semibold">
                      {c.vehicle_numbers || '-'}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-200">
                      {c.invoice_count}
                    </td>
                    <td className="py-3 px-3 text-right font-black text-amber-400">
                      ₹{formatINR(c.total_billed)}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openCustomerHistory(c.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          title="Billing History"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFormState({
                              id: c.id,
                              name: c.name,
                              mobile: c.mobile || '',
                              regNo: '',
                              model: '',
                              notes: c.notes || '',
                            })
                          }
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-400 cursor-pointer"
                          title="Edit Customer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === c.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(c.id)}
                            className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(c.id)}
                            className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-400 hover:text-white cursor-pointer"
                            title="Delete Customer Safely"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Customer Modal */}
      {formState && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveCustomer}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-base font-extrabold text-white">
                {formState.id ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setFormState(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Name *</label>
              <input
                type="text"
                required
                value={formState.name}
                onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Mobile Number</label>
              <input
                type="tel"
                value={formState.mobile}
                onChange={(e) => setFormState((s) => ({ ...s, mobile: e.target.value }))}
                placeholder="10-digit Indian mobile"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  {formState.id ? 'Add Vehicle Reg No' : 'Vehicle Reg No'}
                </label>
                <input
                  type="text"
                  value={formState.regNo}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, regNo: e.target.value.toUpperCase() }))
                  }
                  placeholder="KL 03 AB 1234"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-amber-300"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Model</label>
                <input
                  type="text"
                  value={formState.model}
                  onChange={(e) => setFormState((s) => ({ ...s, model: e.target.value }))}
                  placeholder="Activa 6G"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Notes</label>
              <textarea
                rows={2}
                value={formState.notes}
                onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormState(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer Billing History Modal */}
      {historyData && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-5 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  {historyData.customer.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Mobile: {historyData.customer.mobile || '-'} • Vehicles:{' '}
                  {(historyData.vehicles || []).map((v) => `${v.reg_no} (${v.model || '-'})`).join(', ') || 'None'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 space-y-2">
              {(historyData.invoices || []).length === 0 ? (
                <p className="text-sm text-slate-400 py-6 text-center">No invoices for this customer yet.</p>
              ) : (
                historyData.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center justify-between text-xs sm:text-sm"
                  >
                    <div>
                      <span className="font-extrabold text-amber-400">{inv.invoice_no}</span>
                      <span className="text-slate-400 ml-2">
                        {new Date(inv.invoice_date).toLocaleDateString('en-IN')}
                      </span>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {inv.vehicle_reg_no || '-'} ({inv.vehicle_model || '-'})
                      </div>
                    </div>
                    <div className="font-black text-white">₹{formatINR(inv.grand_total)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
