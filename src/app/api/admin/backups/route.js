import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { createDatabaseBackup } from '../../../../lib/server/backupService.js';
import { query } from '../../../../lib/server/db.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const res = await query(
      `SELECT id, backup_type, status, record_counts, file_size_bytes, error_message, created_by, created_at
       FROM backup_logs
       ORDER BY created_at DESC
       LIMIT 50`
    );
    return jsonOk({ backups: res.rows });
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
