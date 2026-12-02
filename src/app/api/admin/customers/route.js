import { NextResponse } from 'next/server';
import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { query, withTransaction } from '../../../../lib/server/db.js';
import { recordAuditLog } from '../../../../lib/server/audit.js';
import { buildCsv, handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';
import { normalizeVehicleReg } from '../../../../utils/formatters.js';
import { validateMobileNumber } from '../../../../utils/validators.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const format = searchParams.get('format') || 'json';

    const params = [];
    let filterSql = '';
    if (q) {
      params.push(`%${q}%`);
      filterSql = `AND (
        c.name ILIKE $1
        OR COALESCE(c.mobile, '') ILIKE $1
        OR EXISTS (
          SELECT 1 FROM vehicles v WHERE v.customer_id = c.id AND v.is_deleted = FALSE AND v.reg_no ILIKE $1
        )
      )`;
    }

    const res = await query(
      `SELECT c.*,
              COALESCE(
                (SELECT STRING_AGG(DISTINCT v.reg_no, ', ')
                 FROM vehicles v WHERE v.customer_id = c.id AND v.is_deleted = FALSE),
                ''
              ) AS vehicle_numbers,
              COALESCE(
                (SELECT COUNT(*)::int FROM invoices i WHERE i.customer_id = c.id AND i.is_deleted = FALSE),
                0
              ) AS invoice_count,
              COALESCE(
                (SELECT SUM(i.grand_total)::numeric(12,2) FROM invoices i WHERE i.customer_id = c.id AND i.is_deleted = FALSE),
                0
              ) AS total_billed
       FROM customers c
       WHERE c.is_deleted = FALSE ${filterSql}
       ORDER BY c.id DESC
       LIMIT 300`,
      params
    );

    if (format === 'csv') {
      const csv = buildCsv(
        ['ID', 'Name', 'Mobile', 'Vehicles', 'Total Bills', 'Total Billed', 'Notes'],
        res.rows.map((r) => [
          r.id,
          r.name,
          r.mobile || '',
          r.vehicle_numbers,
          r.invoice_count,
          r.total_billed,
          r.notes || '',
        ])
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="honda-tech-customers-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return jsonOk({ customers: res.rows });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch customers.');
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const body = await request.json();
    const name = String(body?.name || '').trim();
    const mobile = String(body?.mobile || '').trim();
    const notes = String(body?.notes || '').trim();
    const regNo = normalizeVehicleReg(body?.regNo || '');
    const model = String(body?.model || '').trim();

    if (!name) return jsonError('Customer name is required.', 400);
    const phoneCheck = validateMobileNumber(mobile, { required: false });
    if (!phoneCheck.valid) return jsonError(phoneCheck.error, 400);

    const created = await withTransaction(async (client) => {
      const custRes = await client.query(
        'INSERT INTO customers (name, mobile, notes) VALUES ($1, $2, $3) RETURNING *',
        [name, phoneCheck.normalized || mobile, notes]
      );
      const customer = custRes.rows[0];

      if (regNo) {
        await client.query(
          'INSERT INTO vehicles (customer_id, reg_no, model) VALUES ($1, $2, $3)',
          [customer.id, regNo, model]
        );
      }

      await recordAuditLog(client, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'CREATE_CUSTOMER',
        entityType: 'customer',
        entityId: customer.id,
        details: { name: customer.name, regNo },
        ipAddress: getClientIp(request),
      });

      return customer;
    });

    return jsonOk({ customer: created }, 201);
  } catch (err) {
    return handleApiError(err, 'Failed to create customer.');
  }
}
