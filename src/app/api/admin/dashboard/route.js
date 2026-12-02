import { requireAdmin } from '../../../../lib/server/auth.js';
import { query } from '../../../../lib/server/db.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const [
      totalsRes,
      todayRes,
      monthRes,
      customersRes,
      servicesRes,
      recentRes,
      failedBackupRes,
      lastBackupRes,
    ] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total_bills, COALESCE(SUM(grand_total), 0)::numeric(12,2) AS total_revenue
         FROM invoices WHERE is_deleted = FALSE`
      ),
      query(
        `SELECT COUNT(*)::int AS today_bills, COALESCE(SUM(grand_total), 0)::numeric(12,2) AS today_revenue
         FROM invoices
         WHERE is_deleted = FALSE AND invoice_date::date = CURRENT_DATE`
      ),
      query(
        `SELECT COUNT(*)::int AS monthly_bills, COALESCE(SUM(grand_total), 0)::numeric(12,2) AS monthly_revenue
         FROM invoices
         WHERE is_deleted = FALSE AND DATE_TRUNC('month', invoice_date) = DATE_TRUNC('month', CURRENT_DATE)`
      ),
      query('SELECT COUNT(*)::int AS total_customers FROM customers WHERE is_deleted = FALSE'),
      query('SELECT COUNT(*)::int AS total_services FROM services WHERE is_deleted = FALSE AND is_active = TRUE'),
      query(
        `SELECT id, invoice_no, invoice_date, customer_name_snapshot, customer_mobile_snapshot,
                vehicle_reg_no, vehicle_model, subtotal, discount, grand_total, payment_status, payment_method
         FROM invoices
         WHERE is_deleted = FALSE
         ORDER BY invoice_date DESC, id DESC
         LIMIT 10`
      ),
      query(
        `SELECT id, backup_type, error_message, created_at
         FROM backup_logs
         WHERE status = 'failed'
         ORDER BY created_at DESC
         LIMIT 3`
      ),
      query(
        `SELECT id, backup_type, status, file_size_bytes, created_at
         FROM backup_logs
         WHERE status = 'completed' AND backup_type IN ('manual', 'scheduled')
         ORDER BY created_at DESC
         LIMIT 1`
      ),
    ]);

    return jsonOk({
      stats: {
        totalBills: totalsRes.rows[0].total_bills,
        totalRevenue: Number(totalsRes.rows[0].total_revenue),
        todayBills: todayRes.rows[0].today_bills,
        todayRevenue: Number(todayRes.rows[0].today_revenue),
        monthlyBills: monthRes.rows[0].monthly_bills,
        monthlyRevenue: Number(monthRes.rows[0].monthly_revenue),
        totalCustomers: customersRes.rows[0].total_customers,
        totalServices: servicesRes.rows[0].total_services,
      },
      recentInvoices: recentRes.rows,
      failedBackups: failedBackupRes.rows,
      lastBackup: lastBackupRes.rows[0] || null,
    });
  } catch (err) {
    return handleApiError(err, 'Failed to load dashboard metrics.');
  }
}
