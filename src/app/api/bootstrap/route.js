import { NextResponse } from 'next/server';
import { getStorageMode, getStore, isDatabaseConfigured } from '../../../lib/server/store.js';
import { formatInvoiceNumber } from '../../../utils/formatters.js';
import { DEFAULT_SERVICES, DEFAULT_WORKSHOP_SETTINGS } from '../../../constants/defaults.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  const storageMode = getStorageMode();
  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dbConfigured: false,
      storageMode,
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
    const store = getStore();
    const state = await store.readState();
    const ws = state.workshop_settings;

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

    const categoriesById = new Map(
      (state.service_categories || []).map((c) => [Number(c.id), c.name])
    );
    const activeServices = (state.services || [])
      .filter((s) => !s.is_deleted && s.is_active)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id)
      .map((s) => ({
        id: s.id,
        name: s.name,
        rate: Number(s.default_price),
        categoryName: categoriesById.get(Number(s.category_id)) || 'General',
      }));

    const usedInvoices = new Set(
      (state.invoices || []).map((i) => String(i.invoice_no || '').toLowerCase())
    );
    let candidate = settings.nextInvoiceNumber;
    while (usedInvoices.has(formatInvoiceNumber(settings.invoicePrefix, candidate).toLowerCase())) {
      candidate += 1;
    }

    return NextResponse.json({
      dbConfigured: true,
      storageMode,
      settings,
      services: activeServices,
      nextInvoiceNo: formatInvoiceNumber(settings.invoicePrefix, candidate),
    });
  } catch (err) {
    console.error('[GET /api/bootstrap]', err);
    return NextResponse.json(
      { error: 'Failed to load workshop bootstrap data.', dbConfigured: true, storageMode },
      { status: 500 }
    );
  }
}
