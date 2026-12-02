'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  DatabaseBackup,
  FileText,
  LayoutDashboard,
  LogOut,
  Printer,
  Settings,
  Users,
  Wrench,
} from 'lucide-react';
import { AdminBillsTab } from './AdminBillsTab.jsx';
import { AdminCustomersTab } from './AdminCustomersTab.jsx';
import { AdminServicesTab } from './AdminServicesTab.jsx';
import { AdminSettingsTab } from './AdminSettingsTab.jsx';
import { AdminBackupTab } from './AdminBackupTab.jsx';
import { HondaTechLogo } from '../HondaTechLogo.jsx';
import { ReceiptPrintView } from '../ReceiptPrintView.jsx';
import { DEFAULT_WORKSHOP_SETTINGS } from '../../constants/defaults.js';
import { formatINR } from '../../utils/formatters.js';

const TABS = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'bills', label: 'Bills', icon: FileText },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'services', label: 'Services', icon: Wrench },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'backups', label: 'Backup & Restore', icon: DatabaseBackup },
];

export function AdminDashboard({ user, initialTab = 'overview', onLogout }) {
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'overview'
  );
  const [dashboardData, setDashboardData] = useState(null);
  const [workshopSettings, setWorkshopSettings] = useState(DEFAULT_WORKSHOP_SETTINGS);
  const [toast, setToast] = useState(null);
  const [reprintPayload, setReprintPayload] = useState(null);

  const notify = useCallback((message, tone = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadOverview = useCallback(async () => {
    const [dRes, sRes] = await Promise.all([
      fetch('/api/admin/dashboard', { cache: 'no-store' }),
      fetch('/api/admin/settings', { cache: 'no-store' }),
    ]);
    if (dRes.ok) {
      const d = await dRes.json();
      setDashboardData(d);
    }
    if (sRes.ok) {
      const s = await sRes.json();
      if (s.settings) {
        setWorkshopSettings({
          shopName: s.settings.shop_name,
          shopSubtitle: s.settings.shop_subtitle,
          badgeText: s.settings.badge_text,
          shopAddress: s.settings.address,
          shopPhone: s.settings.phone,
          customLogoData: s.settings.logo_data || '',
        });
      }
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'overview') {
      loadOverview();
    }
  }, [activeTab, loadOverview]);

  const handleReprintInvoice = useCallback((invoice, format = 'a4') => {
    document.body.classList.remove('print-a4', 'print-receipt');
    document.body.classList.add(format === 'receipt' ? 'print-receipt' : 'print-a4');

    let styleEl = document.getElementById('ht-dynamic-page-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'ht-dynamic-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      format === 'receipt'
        ? '@media print { @page { size: 80mm auto; margin: 3mm; } }'
        : '@media print { @page { size: A4 portrait; margin: 10mm; } }';

    setReprintPayload({ invoice, format });
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 90);
    });
  }, []);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    onLogout();
  };

  const stats = dashboardData?.stats;

  return (
    <>
      <div className="no-print min-h-screen py-5 px-3 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* Top Admin Header */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-red-600 to-amber-500" />
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                HONDA TECH • Backend Management Dashboard
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">
                Workshop Control Panel
              </h1>
              <p className="text-xs text-slate-400">
                Signed in as <strong className="text-slate-200">{user.username}</strong> ({user.role})
                {dashboardData?.storageMode && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 font-bold text-[10px] uppercase">
                    {dashboardData.storageMode === 'firebase'
                      ? 'Firebase Firestore'
                      : 'Local PC Storage'}
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Billing Counter</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-2">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Toast Feedback */}
          {toast && (
            <div
              className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-bold border ${
                toast.tone === 'error'
                  ? 'bg-red-950/70 border-red-700 text-red-200'
                  : 'bg-emerald-950/70 border-emerald-700 text-emerald-200'
              }`}
            >
              {toast.message}
            </div>
          )}

          {/* Tab Content */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Total Bills</div>
                  <div className="text-2xl font-black text-white mt-1">
                    {stats ? stats.totalBills : '...'}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Today&apos;s Bills</div>
                  <div className="text-2xl font-black text-amber-400 mt-1">
                    {stats ? stats.todayBills : '...'}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Monthly Bills</div>
                  <div className="text-2xl font-black text-white mt-1">
                    {stats ? stats.monthlyBills : '...'}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Total Revenue</div>
                  <div className="text-xl font-black text-emerald-400 mt-1">
                    {stats ? `₹${formatINR(stats.totalRevenue)}` : '...'}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Customers</div>
                  <div className="text-2xl font-black text-white mt-1">
                    {stats ? stats.totalCustomers : '...'}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Active Services</div>
                  <div className="text-2xl font-black text-white mt-1">
                    {stats ? stats.totalServices : '...'}
                  </div>
                </div>
              </div>

              {/* Recent Invoices */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-amber-400">
                    Recent Invoices
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bills')}
                    className="text-xs font-bold text-amber-400 hover:underline cursor-pointer"
                  >
                    Manage All Bills →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-950 text-slate-400 uppercase text-[11px] border-b border-slate-800">
                        <th className="py-2.5 px-3">Invoice</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Vehicle</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                        <th className="py-2.5 px-3 text-right">Reprint</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {(dashboardData?.recentInvoices || []).map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-2.5 px-3 font-extrabold text-amber-400">
                            {inv.invoice_no}
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            {new Date(inv.invoice_date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-white">
                            {inv.customer_name_snapshot}
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            {inv.vehicle_reg_no || '-'} {inv.vehicle_model ? `(${inv.vehicle_model})` : ''}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-white">
                            ₹{formatINR(inv.grand_total)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(`/api/admin/invoices/${inv.id}`);
                                const d = await res.json();
                                if (res.ok && d.invoice) handleReprintInvoice(d.invoice, 'a4');
                              }}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 cursor-pointer"
                              title="Reprint A4 Invoice"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'bills' && (
            <AdminBillsTab onReprintInvoice={handleReprintInvoice} onNotify={notify} />
          )}
          {activeTab === 'customers' && <AdminCustomersTab onNotify={notify} />}
          {activeTab === 'services' && <AdminServicesTab onNotify={notify} />}
          {activeTab === 'settings' && <AdminSettingsTab onNotify={notify} />}
          {activeTab === 'backups' && <AdminBackupTab onNotify={notify} />}
        </div>
      </div>

      {/* Print-only views when reprinting directly from Admin Dashboard */}
      {reprintPayload && (
        <>
          <div className="a4-invoice-sheet hidden bg-white text-slate-900 p-6">
            <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4 mb-5">
              <div className="flex items-center gap-4">
                <HondaTechLogo
                  customLogoData={workshopSettings.customLogoData}
                  shopName={workshopSettings.shopName}
                />
                <div>
                  <h1 className="font-banner text-3xl font-extrabold uppercase text-slate-950">
                    {workshopSettings.shopName}
                  </h1>
                  <div className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
                    {workshopSettings.shopSubtitle}
                  </div>
                  <div className="text-xs text-slate-700 mt-1">{workshopSettings.shopAddress}</div>
                  <div className="text-xs font-bold text-slate-800">Mob: {workshopSettings.shopPhone}</div>
                </div>
              </div>
              <div className="text-right border border-slate-400 rounded-lg p-3">
                <div className="text-xs font-extrabold uppercase">Service / Cash Invoice</div>
                <div className="text-sm font-bold mt-1">Bill No: {reprintPayload.invoice.invoice_no}</div>
                <div className="text-xs mt-1">
                  Date: {new Date(reprintPayload.invoice.invoice_date).toLocaleDateString('en-IN')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 mb-5 text-xs border border-slate-300 rounded-lg p-3 bg-slate-50">
              <div>
                <div className="font-bold uppercase text-slate-500">Customer</div>
                <div className="font-bold text-slate-900">
                  {reprintPayload.invoice.customer_name_snapshot}
                </div>
              </div>
              <div>
                <div className="font-bold uppercase text-slate-500">Vehicle Reg</div>
                <div className="font-bold text-slate-900">
                  {reprintPayload.invoice.vehicle_reg_no || '-'}
                </div>
              </div>
              <div>
                <div className="font-bold uppercase text-slate-500">Model</div>
                <div className="font-bold text-slate-900">
                  {reprintPayload.invoice.vehicle_model || '-'}
                </div>
              </div>
              <div>
                <div className="font-bold uppercase text-slate-500">Mobile</div>
                <div className="font-bold text-slate-900">
                  {reprintPayload.invoice.customer_mobile_snapshot || '-'}
                </div>
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-500 text-sm mb-5">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-500 p-2 text-center w-12">Sl.</th>
                  <th className="border border-slate-500 p-2 text-left">Particulars</th>
                  <th className="border border-slate-500 p-2 text-center w-20">Qty</th>
                  <th className="border border-slate-500 p-2 text-right w-28">Rate (₹)</th>
                  <th className="border border-slate-500 p-2 text-right w-32">Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {(reprintPayload.invoice.items || []).map((it, idx) => (
                  <tr key={it.id || idx}>
                    <td className="border border-slate-500 p-2 text-center">{idx + 1}</td>
                    <td className="border border-slate-500 p-2 font-semibold">{it.particulars}</td>
                    <td className="border border-slate-500 p-2 text-center">{it.quantity}</td>
                    <td className="border border-slate-500 p-2 text-right">{formatINR(it.rate)}</td>
                    <td className="border border-slate-500 p-2 text-right font-bold">
                      {formatINR(it.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="w-72 ml-auto space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <strong>₹ {formatINR(reprintPayload.invoice.subtotal)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Discount:</span>
                <strong>₹ {formatINR(reprintPayload.invoice.discount)}</strong>
              </div>
              <div className="grand-total-print flex justify-between px-3 py-2 rounded font-black text-base">
                <span>GRAND TOTAL:</span>
                <span>₹ {formatINR(reprintPayload.invoice.grand_total)}</span>
              </div>
            </div>

            <div className="flex justify-between items-end mt-16 pt-6 border-t border-slate-400 text-xs font-bold">
              <div className="text-center">
                <div className="w-40 border-b border-slate-500 mb-1" />
                <span>Customer Signature</span>
              </div>
              <div className="text-center text-slate-600">
                {workshopSettings.shopName} • Thank You &amp; Ride Safely!
              </div>
              <div className="text-center">
                <div className="w-48 border-b border-slate-500 mb-1" />
                <span>For {workshopSettings.shopName}</span>
              </div>
            </div>
          </div>

          <ReceiptPrintView
            settings={workshopSettings}
            invoiceNo={reprintPayload.invoice.invoice_no}
            billDate={new Date(reprintPayload.invoice.invoice_date).toISOString().slice(0, 10)}
            customer={{
              custName: reprintPayload.invoice.customer_name_snapshot,
              custPhone: reprintPayload.invoice.customer_mobile_snapshot,
              vehNo: reprintPayload.invoice.vehicle_reg_no,
              vehModel: reprintPayload.invoice.vehicle_model,
            }}
            items={(reprintPayload.invoice.items || []).map((it) => ({
              id: it.id,
              desc: it.particulars,
              qty: it.quantity,
              rate: it.rate,
            }))}
            totals={{
              subtotal: Number(reprintPayload.invoice.subtotal),
              appliedDiscount: Number(reprintPayload.invoice.discount),
              grandTotal: Number(reprintPayload.invoice.grand_total),
            }}
          />
        </>
      )}
    </>
  );
}
