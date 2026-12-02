import { DEFAULT_SERVICES, DEFAULT_WORKSHOP_SETTINGS } from '../../constants/defaults.js';

export const DEFAULT_CATEGORIES = [
  { id: 1, name: 'General Service & Wash', sort_order: 1, is_active: true },
  { id: 2, name: 'Engine & Transmission', sort_order: 2, is_active: true },
  { id: 3, name: 'Brakes, Cables & Electrical', sort_order: 3, is_active: true },
  { id: 4, name: 'Labour & Diagnostics', sort_order: 4, is_active: true },
];

const CATEGORY_FOR_SERVICE = {
  'Full General Service': 1,
  'Water Wash & Polish': 1,
  'Engine Oil Change (4T)': 2,
  'Scooter Gear Oil': 2,
  'V-Belt / Drive Belt': 2,
  'Clutch Roller Set': 2,
  'Air Filter Element': 2,
  'Carburetor / Injector Clean': 2,
  'Chain Sprocket Work': 2,
  'Brake Shoe / Brake Pad': 3,
  'Spark Plug': 3,
  'Fork Oil & Seal Work': 3,
  'Accelerator / Brake Cable': 3,
  'Battery Charge / Check': 3,
  'Labour Charge': 4,
};

export function createSeedState() {
  const now = new Date().toISOString();
  return {
    counters: {
      admin_users: 0,
      customers: 0,
      vehicles: 0,
      service_categories: DEFAULT_CATEGORIES.length,
      services: DEFAULT_SERVICES.length,
      invoices: 0,
      invoice_items: 0,
      audit_logs: 0,
      backup_logs: 0,
    },
    admin_users: [],
    customers: [],
    vehicles: [],
    service_categories: DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      created_at: now,
      updated_at: now,
    })),
    services: DEFAULT_SERVICES.map((s, idx) => ({
      id: idx + 1,
      category_id: CATEGORY_FOR_SERVICE[s.name] || 1,
      name: s.name,
      default_price: Number(s.rate),
      is_active: true,
      is_deleted: false,
      sort_order: idx + 1,
      created_at: now,
      updated_at: now,
    })),
    invoices: [],
    invoice_items: [],
    workshop_settings: {
      id: 1,
      shop_name: DEFAULT_WORKSHOP_SETTINGS.shopName,
      shop_subtitle: DEFAULT_WORKSHOP_SETTINGS.shopSubtitle,
      badge_text: DEFAULT_WORKSHOP_SETTINGS.badgeText,
      address: DEFAULT_WORKSHOP_SETTINGS.shopAddress,
      phone: DEFAULT_WORKSHOP_SETTINGS.shopPhone,
      logo_data: '',
      invoice_prefix: DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
      next_invoice_number: DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber,
      default_discount: 0,
      tax_enabled: false,
      tax_rate: 0,
      updated_at: now,
    },
    audit_logs: [],
    backup_logs: [],
  };
}
