import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { query, withTransaction } from '../../../../../lib/server/db.js';
import { recordAuditLog } from '../../../../../lib/server/audit.js';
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

    const [custRes, vehiclesRes, invoicesRes] = await Promise.all([
      query('SELECT * FROM customers WHERE id = $1 AND is_deleted = FALSE LIMIT 1', [custId]),
      query('SELECT * FROM vehicles WHERE customer_id = $1 AND is_deleted = FALSE ORDER BY id ASC', [custId]),
      query(
        `SELECT id, invoice_no, invoice_date, vehicle_reg_no, vehicle_model, subtotal, discount, grand_total, payment_status
         FROM invoices WHERE customer_id = $1 AND is_deleted = FALSE ORDER BY invoice_date DESC`,
        [custId]
      ),
    ]);

    if (!custRes.rows[0]) return jsonError('Customer not found.', 404);

    return jsonOk({
      customer: custRes.rows[0],
      vehicles: vehiclesRes.rows,
      invoices: invoicesRes.rows,
    });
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

    const updated = await withTransaction(async (client) => {
      const res = await client.query(
        'UPDATE customers SET name = $1, mobile = $2, notes = $3, updated_at = NOW() WHERE id = $4 AND is_deleted = FALSE RETURNING *',
        [name, phoneCheck.normalized || mobile, notes, custId]
      );
      if (!res.rows[0]) return null;

      if (regNo) {
        const existingVeh = await client.query(
          'SELECT id FROM vehicles WHERE customer_id = $1 AND UPPER(reg_no) = UPPER($2) AND is_deleted = FALSE LIMIT 1',
          [custId, regNo]
        );
        if (!existingVeh.rows[0]) {
          await client.query(
            'INSERT INTO vehicles (customer_id, reg_no, model) VALUES ($1, $2, $3)',
            [custId, regNo, model]
          );
        } else if (model) {
          await client.query(
            'UPDATE vehicles SET model = $1, updated_at = NOW() WHERE id = $2',
            [model, existingVeh.rows[0].id]
          );
        }
      }

      await recordAuditLog(client, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'UPDATE_CUSTOMER',
        entityType: 'customer',
        entityId: custId,
        details: { name },
        ipAddress: getClientIp(request),
      });

      return res.rows[0];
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

    const deleted = await withTransaction(async (client) => {
      // Soft-delete preserves historical invoice snapshots & references safely
      const res = await client.query(
        'UPDATE customers SET is_deleted = TRUE, deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND is_deleted = FALSE RETURNING *',
        [custId]
      );
      if (!res.rows[0]) return null;

      await client.query(
        'UPDATE vehicles SET is_deleted = TRUE, updated_at = NOW() WHERE customer_id = $1',
        [custId]
      );

      await recordAuditLog(client, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'DELETE_CUSTOMER',
        entityType: 'customer',
        entityId: custId,
        details: { name: res.rows[0].name },
        ipAddress: getClientIp(request),
      });

      return res.rows[0];
    });

    if (!deleted) return jsonError('Customer not found.', 404);
    return jsonOk({ customer: deleted });
  } catch (err) {
    return handleApiError(err, 'Failed to delete customer.');
  }
}
