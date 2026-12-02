import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { query } from '../../../../../lib/server/db.js';
import { recordAuditLog } from '../../../../../lib/server/audit.js';
import { handleApiError, jsonError, jsonOk } from '../../../../../lib/server/http.js';

export async function DELETE(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const catId = Number(id);

    await query('UPDATE services SET category_id = NULL WHERE category_id = $1', [catId]);
    const res = await query('DELETE FROM service_categories WHERE id = $1 RETURNING *', [catId]);
    if (!res.rows[0]) return jsonError('Category not found.', 404);

    await recordAuditLog(null, {
      actorUserId: auth.session.userId,
      actorUsername: auth.session.username,
      action: 'DELETE_CATEGORY',
      entityType: 'service_category',
      entityId: catId,
      details: { name: res.rows[0].name },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ category: res.rows[0] });
  } catch (err) {
    return handleApiError(err, 'Failed to delete category.');
  }
}
