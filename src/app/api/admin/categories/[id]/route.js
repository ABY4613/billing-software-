import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../../lib/server/audit.js';
import { getStore } from '../../../../../lib/server/store.js';
import { handleApiError, jsonError, jsonOk } from '../../../../../lib/server/http.js';

export async function DELETE(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const catId = Number(id);

    const store = getStore();
    const deleted = await store.mutate(async (state) => {
      const idx = (state.service_categories || []).findIndex((c) => Number(c.id) === catId);
      if (idx === -1) return null;

      const [removed] = state.service_categories.splice(idx, 1);
      for (const s of state.services || []) {
        if (Number(s.category_id) === catId) {
          s.category_id = null;
        }
      }

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'DELETE_CATEGORY',
        entityType: 'service_category',
        entityId: catId,
        details: { name: removed.name },
        ipAddress: getClientIp(request),
      });

      return removed;
    });

    if (!deleted) return jsonError('Category not found.', 404);
    return jsonOk({ category: deleted });
  } catch (err) {
    return handleApiError(err, 'Failed to delete category.');
  }
}
