import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../lib/server/auth.js';
import { getStore } from '../../../../lib/server/store.js';
import { buildCsv, handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const invoiceNo = (searchParams.get('invoiceNo') || '').trim().toLowerCase();
    const customer = (searchParams.get('customer') || '').trim().toLowerCase();
    const vehicleNo = (searchParams.get('vehicleNo') || '').trim().toLowerCase();
    const dateFrom = (searchParams.get('dateFrom') || '').trim();
    const dateTo = (searchParams.get('dateTo') || '').trim();
    const deletedMode = searchParams.get('deleted') || 'active';
    const format = searchParams.get('format') || 'json';

    const store = getStore();
    const state = await store.readState();
    const itemCounts = new Map();
    for (const item of state.invoice_items || []) {
      const invId = Number(item.invoice_id);
      itemCounts.set(invId, (itemCounts.get(invId) || 0) + 1);
    }

    const filtered = (state.invoices || [])
      .filter((inv) => {
        if (deletedMode === 'active' && inv.is_deleted) return false;
        if (deletedMode === 'deleted' && !inv.is_deleted) return false;
        if (q) {
          const hay = [
            inv.invoice_no,
            inv.customer_name_snapshot,
            inv.customer_mobile_snapshot,
            inv.vehicle_reg_no,
            inv.vehicle_model,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (invoiceNo && !String(inv.invoice_no || '').toLowerCase().includes(invoiceNo)) {
          return false;
        }
        if (customer) {
          const hay = `${inv.customer_name_snapshot || ''} ${inv.customer_mobile_snapshot || ''}`.toLowerCase();
          if (!hay.includes(customer)) return false;
        }
        if (vehicleNo && !String(inv.vehicle_reg_no || '').toLowerCase().includes(vehicleNo)) {
          return false;
        }
        const invDay = String(inv.invoice_date || '').slice(0, 10);
        if (dateFrom && invDay < dateFrom) return false;
        if (dateTo && invDay > dateTo) return false;
        return true;
      })
      .sort((a, b) => String(b.invoice_date).localeCompare(String(a.invoice_date)) || b.id - a.id)
      .slice(0, 300)
      .map((inv) => ({
        ...inv,
        item_count: itemCounts.get(Number(inv.id)) || 0,
      }));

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
        filtered.map((r) => [
          r.invoice_no,
          String(r.invoice_date || '').slice(0, 10),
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

    return jsonOk({ invoices: filtered });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch invoices.');
  }
}
