import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { restoreDatabaseBackup } from '../../../../../lib/server/backupService.js';
import { handleApiError, jsonError, jsonOk } from '../../../../../lib/server/http.js';

export async function POST(request) {
  try {
    const auth = await requireAdmin(request, ['admin']);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const body = await request.json();
    const mode = body?.mode === 'replace' ? 'replace' : 'merge';
    const confirmOverwrite = Boolean(body?.confirmOverwrite);
    const payload = body?.snapshot || body?.payload || body;

    const result = await restoreDatabaseBackup(payload, {
      mode,
      confirmOverwrite,
      actorUserId: auth.session.userId,
      actorUsername: auth.session.username,
      ipAddress: getClientIp(request),
    });

    return jsonOk({ result });
  } catch (err) {
    if (err?.message?.includes('Backup file')) {
      return jsonError(err.message, 400);
    }
    return handleApiError(err, 'Backup restore failed.');
  }
}
