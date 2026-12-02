import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../../lib/server/audit.js';
import { getStore } from '../../../../../lib/server/store.js';
import { handleApiError, jsonError, jsonOk } from '../../../../../lib/server/http.js';
import { normalizeVehicleReg } from '../../../../../utils/formatters.js';
import { validateMobileNumber } from '../../../../../utils/validators.js';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const custId = Number(id);

    const store = getStore();
    const state = await store.readState();
    const customer = (state.customers || []).find(
      (c) => Number(c.id) === custId && !c.is_deleted
    );
    if (!customer) return jsonError('Customer not found.', 404);

    const vehicles = (state.vehicles || []).filter(
      (v) => Number(v.customer_id) === custId && !v.is_deleted
    );
    const invoices = (state.invoices || [])
      .filter((i) => Number(i.customer_id) === custId && !i.is_deleted)
      .sort((a, b) => String(b.invoice_date).localeCompare(String(a.invoice_date)));

    return jsonOk({ customer, vehicles, invoices });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch customer details.');
  }
}

export async function PUT(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const custId = Number(id);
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
    const updated = await store.mutate(async (state) => {
      const customer = (state.customers || []).find(
        (c) => Number(c.id) === custId && !c.is_deleted
      );
      if (!customer) return null;

      const now = new Date().toISOString();
      customer.name = name;
      customer.mobile = phoneCheck.normalized || mobile;
      customer.notes = notes;
      customer.updated_at = now;

      if (regNo) {
        state.vehicles = state.vehicles || [];
        const existingVeh = state.vehicles.find(
          (v) =>
            Number(v.customer_id) === custId &&
            !v.is_deleted &&
            String(v.reg_no || '').toUpperCase() === regNo.toUpperCase()
        );
        if (!existingVeh) {
          state.vehicles.push({
            id: store.nextId(state, 'vehicles'),
            customer_id: custId,
            reg_no: regNo,
            model,
            is_deleted: false,
            created_at: now,
            updated_at: now,
          });
        } else if (model) {
          existingVeh.model = model;
          existingVeh.updated_at = now;
        }
      }

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'UPDATE_CUSTOMER',
        entityType: 'customer',
        entityId: custId,
        details: { name },
        ipAddress: getClientIp(request),
      });

      return customer;
    });

    if (!updated) return jsonError('Customer not found.', 404);
    return jsonOk({ customer: updated });
  } catch (err) {
    return handleApiError(err, 'Failed to update customer.');
  }
}

export async function DELETE(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const custId = Number(id);

    const store = getStore();
    const deleted = await store.mutate(async (state) => {
      const customer = (state.customers || []).find(
        (c) => Number(c.id) === custId && !c.is_deleted
      );
      if (!customer) return null;

      const now = new Date().toISOString();
      customer.is_deleted = true;
      customer.deleted_at = now;
      customer.updated_at = now;

      for (const v of state.vehicles || []) {
        if (Number(v.customer_id) === custId) {
          v.is_deleted = true;
          v.updated_at = now;
        }
      }

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'DELETE_CUSTOMER',
        entityType: 'customer',
        entityId: custId,
        details: { name: customer.name },
        ipAddress: getClientIp(request),
      });

      return customer;
    });

    if (!deleted) return jsonError('Customer not found.', 404);
    return jsonOk({ customer: deleted });
  } catch (err) {
    return handleApiError(err, 'Failed to delete customer.');
  }
}
