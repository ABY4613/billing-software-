import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../../lib/server/audit.js';
import { getStore } from '../../../../../lib/server/store.js';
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

    const store = getStore();
    const updated = await store.mutate(async (state) => {
      const svc = (state.services || []).find(
        (s) => Number(s.id) === svcId && !s.is_deleted
      );
      if (!svc) return null;

      svc.category_id = categoryId;
      svc.name = name;
      svc.default_price = Number(defaultPrice.toFixed(2));
      svc.is_active = isActive;
      svc.sort_order = sortOrder;
      svc.updated_at = new Date().toISOString();

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'UPDATE_SERVICE',
        entityType: 'service',
        entityId: svcId,
        details: { name, default_price: svc.default_price, is_active: isActive },
        ipAddress: getClientIp(request),
      });

      return svc;
    });

    if (!updated) return jsonError('Service not found.', 404);
    return jsonOk({ service: updated });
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

    const store = getStore();
    const deleted = await store.mutate(async (state) => {
      const svc = (state.services || []).find(
        (s) => Number(s.id) === svcId && !s.is_deleted
      );
      if (!svc) return null;

      svc.is_deleted = true;
      svc.is_active = false;
      svc.updated_at = new Date().toISOString();

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'DELETE_SERVICE',
        entityType: 'service',
        entityId: svcId,
        details: { name: svc.name },
        ipAddress: getClientIp(request),
      });

      return svc;
    });

    if (!deleted) return jsonError('Service not found.', 404);
    return jsonOk({ service: deleted });
  } catch (err) {
    return handleApiError(err, 'Failed to delete service.');
  }
}
