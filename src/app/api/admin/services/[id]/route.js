import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { query } from '../../../../../lib/server/db.js';
import { recordAuditLog } from '../../../../../lib/server/audit.js';
import { handleApiError, jsonError, jsonOk } from '../../../../../lib/server/http.js';

export async function PUT(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const svcId = Number(id);
    const body = await request.json();

    const name = String(body?.name || '').trim();
    const defaultPrice = Number(body?.defaultPrice ?? 0);
    const categoryId = body?.categoryId ? Number(body.categoryId) : null;
    const isActive = body?.isActive !== undefined ? Boolean(body.isActive) : true;
    const sortOrder = Number.isFinite(Number(body?.sortOrder)) ? Number(body.sortOrder) : 0;

    if (!name) return jsonError('Service name is required.', 400);
    if (!Number.isFinite(defaultPrice) || defaultPrice < 0) {
      return jsonError('Price must be 0 or greater.', 400);
    }

    const res = await query(
      `UPDATE services
       SET category_id = $1, name = $2, default_price = $3, is_active = $4, sort_order = $5, updated_at = NOW()
       WHERE id = $6 AND is_deleted = FALSE
       RETURNING *`,
      [categoryId, name, defaultPrice.toFixed(2), isActive, sortOrder, svcId]
    );
    if (!res.rows[0]) return jsonError('Service not found.', 404);

    await recordAuditLog(null, {
      actorUserId: auth.session.userId,
      actorUsername: auth.session.username,
      action: 'UPDATE_SERVICE',
      entityType: 'service',
      entityId: svcId,
      details: { name, default_price: defaultPrice.toFixed(2), is_active: isActive },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ service: res.rows[0] });
  } catch (err) {
    return handleApiError(err, 'Failed to update service.');
  }
}

export async function DELETE(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const svcId = Number(id);

    // Soft-delete preserves historical invoice_items references
    const res = await query(
      'UPDATE services SET is_deleted = TRUE, is_active = FALSE, updated_at = NOW() WHERE id = $1 AND is_deleted = FALSE RETURNING *',
      [svcId]
    );
    if (!res.rows[0]) return jsonError('Service not found.', 404);

    await recordAuditLog(null, {
      actorUserId: auth.session.userId,
      actorUsername: auth.session.username,
      action: 'DELETE_SERVICE',
      entityType: 'service',
      entityId: svcId,
      details: { name: res.rows[0].name },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ service: res.rows[0] });
  } catch (err) {
    return handleApiError(err, 'Failed to delete service.');
  }
}
