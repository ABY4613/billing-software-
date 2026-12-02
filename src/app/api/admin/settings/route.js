import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { query } from '../../../../lib/server/db.js';
import { recordAuditLog } from '../../../../lib/server/audit.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const res = await query('SELECT * FROM workshop_settings WHERE id = 1 LIMIT 1');
    return jsonOk({ settings: res.rows[0] || null });
  } catch (err) {
    return handleApiError(err, 'Failed to load workshop settings.');
  }
}

export async function PUT(request) {
  try {
    const auth = await requireAdmin(request, ['admin']);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const body = await request.json();

    const shopName = String(body?.shopName || '').trim();
    const shopSubtitle = String(body?.shopSubtitle || '').trim();
    const badgeText = String(body?.badgeText || '').trim();
    const address = String(body?.address || '').trim();
    const phone = String(body?.phone || '').trim();
    const logoData = String(body?.logoData || '');
    const invoicePrefix = String(body?.invoicePrefix ?? 'HT-').trim();
    const nextInvoiceNumber = Math.max(1, Math.floor(Number(body?.nextInvoiceNumber) || 1001));
    const defaultDiscount = Math.max(0, Number(body?.defaultDiscount) || 0);
    const taxEnabled = Boolean(body?.taxEnabled);
    const taxRate = Math.max(0, Math.min(100, Number(body?.taxRate) || 0));

    if (!shopName) return jsonError('Workshop name is required.', 400);

    const res = await query(
      `UPDATE workshop_settings SET
        shop_name = $1,
        shop_subtitle = $2,
        badge_text = $3,
        address = $4,
        phone = $5,
        logo_data = $6,
        invoice_prefix = $7,
        next_invoice_number = $8,
        default_discount = $9,
        tax_enabled = $10,
        tax_rate = $11,
        updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [
        shopName,
        shopSubtitle,
        badgeText,
        address,
        phone,
        logoData,
        invoicePrefix,
        nextInvoiceNumber,
        defaultDiscount.toFixed(2),
        taxEnabled,
        taxRate.toFixed(2),
      ]
    );

    await recordAuditLog(null, {
      actorUserId: auth.session.userId,
      actorUsername: auth.session.username,
      action: 'UPDATE_SETTINGS',
      entityType: 'workshop_settings',
      entityId: 1,
      details: { shopName, invoicePrefix, nextInvoiceNumber },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ settings: res.rows[0] });
  } catch (err) {
    return handleApiError(err, 'Failed to update workshop settings.');
  }
}
