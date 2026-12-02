import { requireAdmin } from '../../../../lib/server/auth.js';
import { query } from '../../../../lib/server/db.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const res = await query(
      'SELECT id, actor_username, action, entity_type, entity_id, details, ip_address, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 100'
    );
    return jsonOk({ logs: res.rows });
  } catch (err) {
    return handleApiError(err, 'Failed to load audit logs.');
  }
}
