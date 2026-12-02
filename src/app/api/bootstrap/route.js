import { NextResponse } from 'next/server';
import { query, isDatabaseConfigured } from '../../../lib/server/db.js';
import { formatInvoiceNumber } from '../../../utils/formatters.js';
import { DEFAULT_SERVICES, DEFAULT_WORKSHOP_SETTINGS } from '../../../constants/defaults.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dbConfigured: false,
      settings: {
        shopName: DEFAULT_WORKSHOP_SETTINGS.shopName,
        shopSubtitle: DEFAULT_WORKSHOP_SETTINGS.shopSubtitle,
        badgeText: DEFAULT_WORKSHOP_SETTINGS.badgeText,
        shopAddress: DEFAULT_WORKSHOP_SETTINGS.shopAddress,
        shopPhone: DEFAULT_WORKSHOP_SETTINGS.shopPhone,
        customLogoData: '',
        invoicePrefix: DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
        nextInvoiceNumber: DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber,
        defaultDiscount: 0,
        taxEnabled: false,
        taxRate: 0,
      },
      services: DEFAULT_SERVICES.map((s, idx) => ({
        id: idx + 1,
        name: s.name,
        rate: s.rate,
        categoryName: 'Workshop',
      })),
      nextInvoiceNo: formatInvoiceNumber(
        DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
        DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber
      ),
    });
  }

  try {
    const [settingsRes, servicesRes] = await Promise.all([
      query('SELECT * FROM workshop_settings WHERE id = 1 LIMIT 1'),
      query(
        `SELECT s.id, s.name, s.default_price, s.sort_order, c.name AS category_name
         FROM services s
         LEFT JOIN service_categories c ON c.id = s.category_id
         WHERE s.is_deleted = FALSE AND s.is_active = TRUE
         ORDER BY s.sort_order ASC, s.id ASC`
      ),
    ]);

    const ws = settingsRes.rows[0];
    const settings = ws
      ? {
          shopName: ws.shop_name,
          shopSubtitle: ws.shop_subtitle,
          badgeText: ws.badge_text,
          shopAddress: ws.address,
          shopPhone: ws.phone,
          customLogoData: ws.logo_data || '',
          invoicePrefix: ws.invoice_prefix,
          nextInvoiceNumber: Number(ws.next_invoice_number) || 1001,
          defaultDiscount: Number(ws.default_discount) || 0,
          taxEnabled: Boolean(ws.tax_enabled),
          taxRate: Number(ws.tax_rate) || 0,
        }
      : DEFAULT_WORKSHOP_SETTINGS;

    // Ensure nextInvoiceNo is unused
    let candidate = settings.nextInvoiceNumber;
    while (true) {
      const candidateStr = formatInvoiceNumber(settings.invoicePrefix, candidate);
      const exists = await query(
        'SELECT 1 FROM invoices WHERE LOWER(invoice_no) = LOWER($1) LIMIT 1',
        [candidateStr]
      );
      if (!exists.rows[0]) break;
      candidate += 1;
    }

    return NextResponse.json({
      dbConfigured: true,
      settings,
      services: servicesRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        rate: Number(r.default_price),
        categoryName: r.category_name || 'General',
      })),
      nextInvoiceNo: formatInvoiceNumber(settings.invoicePrefix, candidate),
    });
  } catch (err) {
    console.error('[GET /api/bootstrap]', err);
    return NextResponse.json(
      { error: 'Failed to load workshop bootstrap data.', dbConfigured: true },
      { status: 500 }
    );
  }
}
