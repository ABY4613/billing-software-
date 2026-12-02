import { createDatabaseBackup } from '../../../../lib/server/backupService.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) {
      return jsonError('CRON_SECRET is not configured.', 503);
    }

    const authHeader = request.headers.get('authorization') || '';
    if (authHeader !== `Bearer ${cronSecret}`) {
      return jsonError('Unauthorized cron request.', 401);
    }

    const result = await createDatabaseBackup({
      backupType: 'scheduled',
      createdBy: 'vercel-cron',
      ipAddress: 'cron',
    });

    return jsonOk({ ok: true, backup: result.log });
  } catch (err) {
    return handleApiError(err, 'Scheduled backup failed.');
  }
}
