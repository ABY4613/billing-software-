'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Eye,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatINR, roundCurrency } from '../../utils/formatters.js';

export function AdminBillsTab({ onReprintInvoice, onNotify }) {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    q: '',
    invoiceNo: '',
    customer: '',
    vehicleNo: '',
    dateFrom: '',
    dateTo: '',
    deleted: 'active',
  });
  const [detailInvoice, setDetailInvoice] = useState(null);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });
      const res = await fetch(`/api/admin/invoices?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setInvoices(data.invoices || []);
      else onNotify(data.error || 'Failed to load invoices', 'error');
    } catch {
      onNotify('Network error loading invoices.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filters, onNotify]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const openDetails = async (id, forEdit = false) => {
    try {
      const res = await fetch(`/api/admin/invoices/${id}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Failed to load invoice', 'error');
        return;
      }
      if (forEdit) {
        const inv = data.invoice;
        setEditingInvoice({
          id: inv.id,
          invoiceNo: inv.invoice_no,
          billDate: new Date(inv.invoice_date).toISOString().slice(0, 10),
          custName: inv.customer_name_snapshot,
          custPhone: inv.customer_mobile_snapshot || '',
          vehNo: inv.vehicle_reg_no || '',
          vehModel: inv.vehicle_model || '',
          discount: String(inv.discount || 0),
          paymentStatus: inv.payment_status || 'paid',
          paymentMethod: inv.payment_method || 'cash',
          notes: inv.notes || '',
          items: (inv.items || []).map((it) => ({
            id: it.id,
            serviceId: it.service_id,
            desc: it.particulars,
            qty: String(it.quantity),
            rate: String(it.rate),
          })),
        });
      } else {
        setDetailInvoice(data.invoice);
      }
    } catch {
      onNotify('Error loading invoice details.', 'error');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingInvoice) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/invoices/${editingInvoice.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingInvoice),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not update invoice.', 'error');
        return;
      }
      setEditingInvoice(null);
      onNotify(`Updated invoice ${data.invoice.invoice_no}.`, 'success');
      fetchInvoices();
    } catch {
      onNotify('Network error updating invoice.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSoftDelete = async (id) => {
    try {
      const res = await fetch(`/api/admin/invoices/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Delete failed', 'error');
        return;
      }
      setConfirmDeleteId(null);
      onNotify(`Moved ${data.invoice.invoice_no} to deleted archive.`, 'success');
      fetchInvoices();
    } catch {
      onNotify('Error deleting invoice.', 'error');
    }
  };

  const handleRestore = async (id) => {
    try {
      const res = await fetch(`/api/admin/invoices/${id}/restore`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Restore failed', 'error');
        return;
      }
      onNotify(`Restored invoice ${data.invoice.invoice_no}.`, 'success');
      fetchInvoices();
    } catch {
      onNotify('Error restoring invoice.', 'error');
    }
  };

  const handleReprintClick = async (id, format) => {
    const res = await fetch(`/api/admin/invoices/${id}`, { cache: 'no-store' });
    const data = await res.json();
    if (res.ok && data.invoice) {
      onReprintInvoice(data.invoice, format);
    }
  };

  const exportCsvUrl = () => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    params.set('format', 'csv');
    return `/api/admin/invoices?${params.toString()}`;
  };

  return (
    <div className="space-y-4">
      {/* Filters Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
            Bill Management &amp; Search
          </h2>
          <a
            href={exportCsvUrl()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              placeholder="Quick search all fields..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <input
            type="text"
            value={filters.invoiceNo}
            onChange={(e) => setFilters((f) => ({ ...f, invoiceNo: e.target.value }))}
            placeholder="Filter by Invoice No (e.g. HT-1001)"
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="text"
            value={filters.customer}
            onChange={(e) => setFilters((f) => ({ ...f, customer: e.target.value }))}
            placeholder="Filter by Customer / Mobile"
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="text"
            value={filters.vehicleNo}
            onChange={(e) => setFilters((f) => ({ ...f, vehicleNo: e.target.value }))}
            placeholder="Filter by Vehicle Reg No"
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-amber-500"
          />
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400">From:</span>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400">To:</span>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <select
            value={filters.deleted}
            onChange={(e) => setFilters((f) => ({ ...f, deleted: e.target.value }))}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-amber-300 font-bold focus:outline-none focus:border-amber-500"
          >
            <option value="active">Active Bills</option>
            <option value="deleted">Deleted Bills (Trash)</option>
            <option value="all">All Bills</option>
          </select>
          <button
            type="button"
            onClick={() =>
              setFilters({
                q: '',
                invoiceNo: '',
                customer: '',
                vehicleNo: '',
                dateFrom: '',
                dateTo: '',
                deleted: 'active',
              })
            }
            className="bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* Invoices List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-950 text-amber-400 uppercase text-[11px] tracking-wider border-b border-slate-800">
                <th className="py-3 px-3">Invoice</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Vehicle</th>
                <th className="py-3 px-3 text-right">Total (₹)</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No invoices found matching current filters.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-extrabold text-amber-400 whitespace-nowrap">
                      {inv.invoice_no}
                      {inv.is_deleted && (
                        <span className="ml-1.5 text-[10px] bg-red-600/20 text-red-400 px-1.5 py-0.5 rounded">
                          Deleted
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                      {new Date(inv.invoice_date).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-white">{inv.customer_name_snapshot}</div>
                      {inv.customer_mobile_snapshot && (
                        <div className="text-[11px] text-slate-400">
                          {inv.customer_mobile_snapshot}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-amber-300">{inv.vehicle_reg_no || '-'}</div>
                      <div className="text-[11px] text-slate-400">{inv.vehicle_model || ''}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-black text-white whitespace-nowrap">
                      ₹{formatINR(inv.grand_total)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                        {inv.payment_status} ({inv.payment_method})
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetails(inv.id, false)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                          title="View Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReprintClick(inv.id, 'a4')}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 cursor-pointer"
                          title="Reprint A4 Invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {!inv.is_deleted ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openDetails(inv.id, true)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-400 cursor-pointer"
                              title="Edit Bill"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === inv.id ? (
                              <button
                                type="button"
                                onClick={() => handleSoftDelete(inv.id)}
                                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(inv.id)}
                                className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-400 hover:text-white cursor-pointer"
                                title="Delete Bill"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRestore(inv.id)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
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

      {/* Complete Bill Detail Modal */}
      {detailInvoice && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-5 sm:p-6 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  Invoice {detailInvoice.invoice_no}
                </h3>
                <p className="text-xs text-slate-400">
                  {new Date(detailInvoice.invoice_date).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailInvoice(null)}
                className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                <div>
                  <span className="text-xs text-slate-400 block">Customer</span>
                  <strong className="text-white">{detailInvoice.customer_name_snapshot}</strong>
                  {detailInvoice.customer_mobile_snapshot && (
                    <span className="block text-xs text-slate-300">
                      {detailInvoice.customer_mobile_snapshot}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Vehicle</span>
                  <strong className="text-amber-400">
                    {detailInvoice.vehicle_reg_no || '-'}
                  </strong>
                  <span className="block text-xs text-slate-300">
                    {detailInvoice.vehicle_model || '-'}
                  </span>
                </div>
              </div>

              <table className="w-full border-collapse border border-slate-800 text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-950 text-amber-400">
                    <th className="p-2 border border-slate-800 text-center">Sl.</th>
                    <th className="p-2 border border-slate-800 text-left">Particulars</th>
                    <th className="p-2 border border-slate-800 text-center">Qty</th>
                    <th className="p-2 border border-slate-800 text-right">Rate</th>
                    <th className="p-2 border border-slate-800 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailInvoice.items || []).map((it, idx) => (
                    <tr key={it.id || idx}>
                      <td className="p-2 border border-slate-800 text-center">{idx + 1}</td>
                      <td className="p-2 border border-slate-800 font-semibold text-white">
                        {it.particulars}
                      </td>
                      <td className="p-2 border border-slate-800 text-center">{it.quantity}</td>
                      <td className="p-2 border border-slate-800 text-right">₹{formatINR(it.rate)}</td>
                      <td className="p-2 border border-slate-800 text-right font-bold">
                        ₹{formatINR(it.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-1 text-right">
                <div className="text-slate-300">Subtotal: ₹{formatINR(detailInvoice.subtotal)}</div>
                <div className="text-slate-300">Discount: ₹{formatINR(detailInvoice.discount)}</div>
                <div className="text-lg font-black text-amber-400">
                  Grand Total: ₹{formatINR(detailInvoice.grand_total)}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const inv = detailInvoice;
                  setDetailInvoice(null);
                  onReprintInvoice(inv, 'receipt');
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-amber-400" />
                <span>Print 80mm Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const inv = detailInvoice;
                  setDetailInvoice(null);
                  onReprintInvoice(inv, 'a4');
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print A4 Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Bill Modal */}
      {editingInvoice && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full p-5 sm:p-6 max-h-[92vh] flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 className="text-lg font-extrabold text-white">
                Edit Invoice {editingInvoice.invoiceNo}
              </h3>
              <button
                type="button"
                onClick={() => setEditingInvoice(null)}
                className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-4 pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Invoice No</label>
                  <input
                    type="text"
                    required
                    value={editingInvoice.invoiceNo}
                    onChange={(e) =>
                      setEditingInvoice((p) => ({ ...p, invoiceNo: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={editingInvoice.billDate}
                    onChange={(e) =>
                      setEditingInvoice((p) => ({ ...p, billDate: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Payment Status / Method
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={editingInvoice.paymentStatus}
                      onChange={(e) =>
                        setEditingInvoice((p) => ({ ...p, paymentStatus: e.target.value }))
                      }
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
                    >
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                      <option value="partial">Partial</option>
                    </select>
                    <select
                      value={editingInvoice.paymentMethod}
                      onChange={(e) =>
                        setEditingInvoice((p) => ({ ...p, paymentMethod: e.target.value }))
                      }
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Customer Name</label>
                  <input
                    type="text"
                    required
                    value={editingInvoice.custName}
                    onChange={(e) =>
                      setEditingInvoice((p) => ({ ...p, custName: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Mobile</label>
                  <input
                    type="text"
                    value={editingInvoice.custPhone}
                    onChange={(e) =>
                      setEditingInvoice((p) => ({ ...p, custPhone: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Vehicle Reg &amp; Model</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={editingInvoice.vehNo}
                      onChange={(e) =>
                        setEditingInvoice((p) => ({ ...p, vehNo: e.target.value.toUpperCase() }))
                      }
                      placeholder="KL 03..."
                      className="w-1/2 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-amber-300"
                    />
                    <input
                      type="text"
                      value={editingInvoice.vehModel}
                      onChange={(e) =>
                        setEditingInvoice((p) => ({ ...p, vehModel: e.target.value }))
                      }
                      placeholder="Model"
                      className="w-1/2 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Editable Line Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-amber-400">Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingInvoice((p) => ({
                        ...p,
                        items: [
                          ...p.items,
                          { id: Date.now(), serviceId: null, desc: '', qty: '1', rate: '0' },
                        ],
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
                {editingInvoice.items.map((item, idx) => (
                  <div key={item.id || idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      value={item.desc}
                      onChange={(e) =>
                        setEditingInvoice((p) => ({
                          ...p,
                          items: p.items.map((r, i) =>
                            i === idx ? { ...r, desc: e.target.value } : r
                          ),
                        }))
                      }
                      placeholder="Service / spare"
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={item.qty}
                      onChange={(e) =>
                        setEditingInvoice((p) => ({
                          ...p,
                          items: p.items.map((r, i) =>
                            i === idx ? { ...r, qty: e.target.value } : r
                          ),
                        }))
                      }
                      className="w-16 text-center bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={item.rate}
                      onChange={(e) =>
                        setEditingInvoice((p) => ({
                          ...p,
                          items: p.items.map((r, i) =>
                            i === idx ? { ...r, rate: e.target.value } : r
                          ),
                        }))
                      }
                      className="w-24 text-right bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-amber-400"
                    />
                    <span className="w-20 text-right text-xs font-bold text-slate-200">
                      ₹{formatINR(roundCurrency((Number(item.qty) || 0) * (Number(item.rate) || 0)))}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingInvoice((p) => ({
                          ...p,
                          items:
                            p.items.length > 1
                              ? p.items.filter((_, i) => i !== idx)
                              : p.items,
                        }))
                      }
                      className="p-1.5 rounded-lg bg-red-950/60 text-red-400 hover:bg-red-600 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <label className="text-xs font-bold text-slate-300">Discount (₹):</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={editingInvoice.discount}
                  onChange={(e) =>
                    setEditingInvoice((p) => ({ ...p, discount: e.target.value }))
                  }
                  className="w-28 text-right bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm font-bold text-white"
                />
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingInvoice(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-sm font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
