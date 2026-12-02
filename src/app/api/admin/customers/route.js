import { NextResponse } from 'next/server';
import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../lib/server/audit.js';
import { getStore } from '../../../../lib/server/store.js';
import { buildCsv, handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';
import { normalizeVehicleReg } from '../../../../utils/formatters.js';
import { validateMobileNumber } from '../../../../utils/validators.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const format = searchParams.get('format') || 'json';

    const store = getStore();
    const state = await store.readState();

    const vehiclesByCust = new Map();
    for (const v of state.vehicles || []) {
      if (v.is_deleted || !v.customer_id) continue;
      const list = vehiclesByCust.get(Number(v.customer_id)) || [];
      if (v.reg_no && !list.includes(v.reg_no)) list.push(v.reg_no);
      vehiclesByCust.set(Number(v.customer_id), list);
    }

    const statsByCust = new Map();
    for (const inv of state.invoices || []) {
      if (inv.is_deleted || !inv.customer_id) continue;
      const cur = statsByCust.get(Number(inv.customer_id)) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += Number(inv.grand_total) || 0;
      statsByCust.set(Number(inv.customer_id), cur);
    }

    const customers = (state.customers || [])
      .filter((c) => !c.is_deleted)
      .map((c) => {
        const vehs = vehiclesByCust.get(Number(c.id)) || [];
        const st = statsByCust.get(Number(c.id)) || { count: 0, total: 0 };
        return {
          ...c,
          vehicle_numbers: vehs.join(', '),
          invoice_count: st.count,
          total_billed: Number(st.total.toFixed(2)),
        };
      })
      .filter((c) => {
        if (!q) return true;
        const hay = `${c.name} ${c.mobile || ''} ${c.vehicle_numbers}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => b.id - a.id)
      .slice(0, 300);

    if (format === 'csv') {
      const csv = buildCsv(
        ['ID', 'Name', 'Mobile', 'Vehicles', 'Total Bills', 'Total Billed', 'Notes'],
        customers.map((r) => [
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

    return jsonOk({ customers });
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

    const store = getStore();
    const created = await store.mutate(async (state) => {
      const now = new Date().toISOString();
      state.customers = state.customers || [];
      state.vehicles = state.vehicles || [];

      const customer = {
        id: store.nextId(state, 'customers'),
        name,
        mobile: phoneCheck.normalized || mobile,
        notes,
        is_deleted: false,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };
      state.customers.push(customer);

      if (regNo) {
        state.vehicles.push({
          id: store.nextId(state, 'vehicles'),
          customer_id: customer.id,
          reg_no: regNo,
          model,
          is_deleted: false,
          created_at: now,
          updated_at: now,
        });
      }

      appendAuditLog(store, state, {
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
