import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { query } from '../../../../lib/server/db.js';
import { recordAuditLog } from '../../../../lib/server/audit.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const res = await query('SELECT * FROM service_categories ORDER BY sort_order ASC, id ASC');
    return jsonOk({ categories: res.rows });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch categories.');
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const body = await request.json();
    const name = String(body?.name || '').trim();
    const sortOrder = Number.isFinite(Number(body?.sortOrder)) ? Number(body.sortOrder) : 0;
    if (!name) return jsonError('Category name is required.', 400);

    const res = await query(
      'INSERT INTO service_categories (name, sort_order) VALUES ($1, $2) RETURNING *',
      [name, sortOrder]
    );

    await recordAuditLog(null, {
      actorUserId: auth.session.userId,
      actorUsername: auth.session.username,
      action: 'CREATE_CATEGORY',
      entityType: 'service_category',
      entityId: res.rows[0].id,
      details: { name },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ category: res.rows[0] }, 201);
  } catch (err) {
    return handleApiError(err, 'Failed to create category.');
  }
}
