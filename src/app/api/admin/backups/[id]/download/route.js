import { NextResponse } from 'next/server';
import { requireAdmin } from '../../../../../../lib/server/auth.js';
import { getBackupSnapshotById } from '../../../../../../lib/server/backupService.js';
import { handleApiError, jsonError } from '../../../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const auth = await requireAdmin(request, ['admin']);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { id } = await context.params;
    const found = await getBackupSnapshotById(id);
    if (!found) {
      return jsonError('Backup snapshot not found.', 404);
    }

    const dateTag = new Date(found.entry.created_at).toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(found.snapshot, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="honda-tech-backup-${found.entry.id}-${dateTag}.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err, 'Failed to download backup.');
  }
}
