import { getClientIp, requireAdmin } from '../../../../../lib/server/auth.js';
import { handleApiError, jsonError, jsonOk } from '../../../../../lib/server/http.js';
import {
  getInvoiceWithItems,
  softDeleteInvoiceRecord,
  updateInvoiceRecord,
} from '../../../../../lib/server/invoiceService.js';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const invoice = await getInvoiceWithItems(id);
    if (!invoice) return jsonError('Invoice not found.', 404);
    return jsonOk({ invoice });
  } catch (err) {
    return handleApiError(err, 'Failed to load invoice details.');
  }
}

export async function PUT(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const body = await request.json();
    const invoice = await updateInvoiceRecord(id, body, {
      userId: auth.session.userId,
      username: auth.session.username,
      ipAddress: getClientIp(request),
    });
    return jsonOk({ invoice });
  } catch (err) {
    return handleApiError(err, 'Failed to update invoice.');
  }
}

export async function DELETE(request, context) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const { id } = await context.params;
    const invoice = await softDeleteInvoiceRecord(id, {
      userId: auth.session.userId,
      username: auth.session.username,
      ipAddress: getClientIp(request),
    });
    return jsonOk({ invoice });
  } catch (err) {
    return handleApiError(err, 'Failed to delete invoice.');
  }
}
