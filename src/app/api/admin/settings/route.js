import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../lib/server/audit.js';
import { getStore } from '../../../../lib/server/store.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const store = getStore();
    const state = await store.readState();
    return jsonOk({ settings: state.workshop_settings || null });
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

    const store = getStore();
    const settings = await store.mutate(async (state) => {
      state.workshop_settings = {
        id: 1,
        shop_name: shopName,
        shop_subtitle: shopSubtitle,
        badge_text: badgeText,
        address,
        phone,
        logo_data: logoData,
        invoice_prefix: invoicePrefix,
        next_invoice_number: nextInvoiceNumber,
        default_discount: Number(defaultDiscount.toFixed(2)),
        tax_enabled: taxEnabled,
        tax_rate: Number(taxRate.toFixed(2)),
        updated_at: new Date().toISOString(),
      };

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'UPDATE_SETTINGS',
        entityType: 'workshop_settings',
        entityId: 1,
        details: { shopName, invoicePrefix, nextInvoiceNumber },
        ipAddress: getClientIp(request),
      });

      return state.workshop_settings;
    });

    return jsonOk({ settings });
  } catch (err) {
    return handleApiError(err, 'Failed to update workshop settings.');
  }
}
