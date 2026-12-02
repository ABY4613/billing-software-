import { getClientIp, requireAdmin } from '../../../../../../lib/server/auth.js';
import { handleApiError, jsonError, jsonOk } from '../../../../../../lib/server/http.js';
import { restoreInvoiceRecord } from '../../../../../../lib/server/invoiceService.js';

export async function POST(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const invoice = await restoreInvoiceRecord(id, {
      userId: auth.session.userId,
      username: auth.session.username,
      ipAddress: getClientIp(request),
    });
    return jsonOk({ invoice });
  } catch (err) {
    return handleApiError(err, 'Failed to restore invoice.');
  }
}
