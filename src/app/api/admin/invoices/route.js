import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/server/auth.js';
import { query } from '../../../../lib/server/db.js';
import { buildCsv, handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const invoiceNo = (searchParams.get('invoiceNo') || '').trim();
    const customer = (searchParams.get('customer') || '').trim();
    const vehicleNo = (searchParams.get('vehicleNo') || '').trim();
    const dateFrom = (searchParams.get('dateFrom') || '').trim();
    const dateTo = (searchParams.get('dateTo') || '').trim();
    const deletedMode = searchParams.get('deleted') || 'active'; // active | deleted | all
    const format = searchParams.get('format') || 'json';

    const where = [];
    const params = [];
    const addParam = (val) => {
      params.push(val);
      return `$${params.length}`;
    };

    if (deletedMode === 'active') where.push('i.is_deleted = FALSE');
    else if (deletedMode === 'deleted') where.push('i.is_deleted = TRUE');

    if (q) {
      const p = addParam(`%${q}%`);
      where.push(
        `(i.invoice_no ILIKE ${p} OR i.customer_name_snapshot ILIKE ${p} OR i.customer_mobile_snapshot ILIKE ${p} OR i.vehicle_reg_no ILIKE ${p} OR i.vehicle_model ILIKE ${p})`
      );
    }
    if (invoiceNo) {
      where.push(`i.invoice_no ILIKE ${addParam(`%${invoiceNo}%`)}`);
    }
    if (customer) {
      const p = addParam(`%${customer}%`);
      where.push(`(i.customer_name_snapshot ILIKE ${p} OR i.customer_mobile_snapshot ILIKE ${p})`);
    }
    if (vehicleNo) {
      where.push(`i.vehicle_reg_no ILIKE ${addParam(`%${vehicleNo}%`)}`);
    }
    if (dateFrom) {
      where.push(`i.invoice_date::date >= ${addParam(dateFrom)}::date`);
    }
    if (dateTo) {
      where.push(`i.invoice_date::date <= ${addParam(dateTo)}::date`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const res = await query(
      `SELECT i.*,
              (SELECT COUNT(*)::int FROM invoice_items ii WHERE ii.invoice_id = i.id) AS item_count
       FROM invoices i
       ${whereSql}
       ORDER BY i.invoice_date DESC, i.id DESC
       LIMIT 300`,
      params
    );

    if (format === 'csv') {
      const csv = buildCsv(
        [
          'Invoice No',
          'Date',
          'Customer Name',
          'Mobile',
          'Vehicle Reg No',
          'Vehicle Model',
          'Subtotal',
          'Discount',
          'Grand Total',
          'Payment Status',
          'Payment Method',
          'Deleted',
        ],
        res.rows.map((r) => [
          r.invoice_no,
          new Date(r.invoice_date).toISOString().slice(0, 10),
          r.customer_name_snapshot,
          r.customer_mobile_snapshot,
          r.vehicle_reg_no,
          r.vehicle_model,
          r.subtotal,
          r.discount,
          r.grand_total,
          r.payment_status,
          r.payment_method,
          r.is_deleted ? 'Yes' : 'No',
        ])
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="honda-tech-invoices-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return jsonOk({ invoices: res.rows });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch invoices.');
  }
}
