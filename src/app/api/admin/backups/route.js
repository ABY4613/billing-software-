import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { createDatabaseBackup } from '../../../../lib/server/backupService.js';
import { getStore } from '../../../../lib/server/store.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const store = getStore();
    const state = await store.readState();
    const backups = [...(state.backup_logs || [])]
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || b.id - a.id)
      .slice(0, 50)
      .map(({ payload: _omit, ...meta }) => meta);

    return jsonOk({ backups });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch backup history.');
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request, ['admin']);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const result = await createDatabaseBackup({
      backupType: 'manual',
      createdBy: auth.session.username,
      ipAddress: getClientIp(request),
    });

    return jsonOk({ backup: result.log, snapshot: result.snapshot }, 201);
  } catch (err) {
    return handleApiError(err, 'Manual backup failed.');
  }
}
