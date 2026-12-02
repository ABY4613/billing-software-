import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/server/auth.js';
import { query } from '../../../../../../lib/server/db.js';
import { handleApiError, jsonError } from '../../../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const auth = await requireAdmin(request, ['admin']);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { id } = await context.params;
    const backupId = Number(id);
    const res = await query(
      'SELECT id, payload, created_at FROM backup_logs WHERE id = $1 AND payload IS NOT NULL LIMIT 1',
      [backupId]
    );
    if (!res.rows[0]) {
      return jsonError('Backup snapshot not found.', 404);
    }

    const dateTag = new Date(res.rows[0].created_at).toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(res.rows[0].payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="honda-tech-db-backup-${res.rows[0].id}-${dateTag}.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err, 'Failed to download backup.');
  }
}
