import { requireAdmin } from '../../../../lib/server/auth.js';
import { getStore } from '../../../../lib/server/store.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const store = getStore();
    const state = await store.readState();
    const logs = [...(state.audit_logs || [])]
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id)
      .slice(0, 100);
    return jsonOk({ logs });
  } catch (err) {
    return handleApiError(err, 'Failed to load audit logs.');
  }
}
