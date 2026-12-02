import { requireAdmin } from '../../../../lib/server/auth.js';
import { getStorageMode, getStore } from '../../../../lib/server/store.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const store = getStore();
    const state = await store.readState();

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);

    const activeInvoices = (state.invoices || [])
      .filter((i) => !i.is_deleted)
      .sort((a, b) => String(b.invoice_date).localeCompare(String(a.invoice_date)) || b.id - a.id);

    const todayInvoices = activeInvoices.filter(
      (i) => String(i.invoice_date || '').slice(0, 10) === todayStr
    );
    const monthlyInvoices = activeInvoices.filter(
      (i) => String(i.invoice_date || '').slice(0, 7) === monthPrefix
    );

    const sumTotal = (arr) =>
      arr.reduce((acc, inv) => acc + (Number(inv.grand_total) || 0), 0);

    const totalCustomers = (state.customers || []).filter((c) => !c.is_deleted).length;
    const totalServices = (state.services || []).filter((s) => !s.is_deleted && s.is_active).length;

    const backupsSorted = [...(state.backup_logs || [])].sort((a, b) =>
      String(b.created_at).localeCompare(String(a.created_at))
    );
    const failedBackups = backupsSorted.filter((b) => b.status === 'failed').slice(0, 3);
    const lastBackup =
      backupsSorted.find(
        (b) => b.status === 'completed' && (b.backup_type === 'manual' || b.backup_type === 'scheduled')
      ) || null;

    return jsonOk({
      storageMode: getStorageMode(),
      stats: {
        totalBills: activeInvoices.length,
        totalRevenue: sumTotal(activeInvoices),
        todayBills: todayInvoices.length,
        todayRevenue: sumTotal(todayInvoices),
        monthlyBills: monthlyInvoices.length,
        monthlyRevenue: sumTotal(monthlyInvoices),
        totalCustomers,
        totalServices,
      },
      recentInvoices: activeInvoices.slice(0, 10),
      failedBackups,
      lastBackup,
    });
  } catch (err) {
    return handleApiError(err, 'Failed to load dashboard metrics.');
  }
}
