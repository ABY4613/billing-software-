import { checkRateLimit, getClientIp, getSessionFromRequest } from '../../../lib/server/auth.js';
import { handleApiError, jsonError, jsonOk } from '../../../lib/server/http.js';
import { createInvoiceRecord } from '../../../lib/server/invoiceService.js';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`create-bill:${ip}`, { maxRequests: 60, windowMs: 60_000 });
    if (!rate.allowed) {
      return jsonError('Too many requests. Please wait a moment and try again.', 429);
    }

    const body = await request.json();
    const session = await getSessionFromRequest(request);
    const invoice = await createInvoiceRecord(body, {
      userId: session?.userId || null,
      username: session?.username || 'counter',
      ipAddress: ip,
    });

    return jsonOk({ invoice }, 201);
  } catch (err) {
    return handleApiError(err, 'Failed to save invoice.');
  }
}
