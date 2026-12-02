-- HONDA TECH Two-Wheeler Workshop Billing Management System
-- PostgreSQL / Supabase Migration 001: Core Relational Schema (10 Tables)

-- 1. admin_users
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(80) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. customers
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  mobile VARCHAR(20),
  notes TEXT DEFAULT '',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_mobile ON customers (mobile);
CREATE INDEX IF NOT EXISTS idx_customers_active ON customers (is_deleted, name);

-- 3. vehicles
CREATE TABLE IF NOT EXISTS vehicles (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  reg_no VARCHAR(40) NOT NULL,
  model VARCHAR(120) DEFAULT '',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_reg_no ON vehicles (reg_no);
CREATE INDEX IF NOT EXISTS idx_vehicles_customer ON vehicles (customer_id);

-- 4. service_categories
CREATE TABLE IF NOT EXISTS service_categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. services
CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY,
  category_id INTEGER REFERENCES service_categories(id) ON DELETE SET NULL,
  name VARCHAR(150) NOT NULL,
  default_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (default_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_services_active ON services (is_deleted, is_active, sort_order);

-- 6. invoices
CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  invoice_no VARCHAR(60) NOT NULL UNIQUE,
  invoice_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
  customer_name_snapshot VARCHAR(150) NOT NULL,
  customer_mobile_snapshot VARCHAR(20) DEFAULT '',
  vehicle_reg_no VARCHAR(40) DEFAULT '',
  vehicle_model VARCHAR(120) DEFAULT '',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
  discount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (discount >= 0),
  grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (grand_total >= 0),
  payment_status VARCHAR(30) NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'pending', 'partial')),
  payment_method VARCHAR(30) NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'card', 'other')),
  notes TEXT DEFAULT '',
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices (invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_deleted ON invoices (is_deleted, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices (customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_veh_reg ON invoices (vehicle_reg_no);

-- 7. invoice_items
CREATE TABLE IF NOT EXISTS invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
  line_no INTEGER NOT NULL DEFAULT 1,
  particulars VARCHAR(200) NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL DEFAULT 1.00 CHECK (quantity > 0),
  rate NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (rate >= 0),
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items (invoice_id, line_no);

-- 8. workshop_settings
CREATE TABLE IF NOT EXISTS workshop_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  shop_name VARCHAR(120) NOT NULL DEFAULT 'HONDA TECH',
  shop_subtitle VARCHAR(160) NOT NULL DEFAULT 'TWO WHEELER SERVICE CENTRE',
  badge_text VARCHAR(120) NOT NULL DEFAULT 'ESTD 1997 • Pathanamthitta',
  address TEXT NOT NULL DEFAULT 'Thazhevettipram, Pathanamthitta, Keralam',
  phone VARCHAR(40) NOT NULL DEFAULT '+91 94470 00000',
  logo_data TEXT DEFAULT '',
  invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'HT-',
  next_invoice_number INTEGER NOT NULL DEFAULT 1001 CHECK (next_invoice_number >= 1),
  default_discount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (default_discount >= 0),
  tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00 CHECK (tax_rate >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
  actor_username VARCHAR(80) NOT NULL DEFAULT 'system',
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(80) DEFAULT '',
  details JSONB DEFAULT '{}'::jsonb,
  ip_address VARCHAR(80) DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);

-- 10. backup_logs
CREATE TABLE IF NOT EXISTS backup_logs (
  id SERIAL PRIMARY KEY,
  backup_type VARCHAR(30) NOT NULL DEFAULT 'manual' CHECK (backup_type IN ('manual', 'scheduled', 'restore')),
  status VARCHAR(30) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed')),
  record_counts JSONB DEFAULT '{}'::jsonb,
  payload JSONB,
  file_size_bytes INTEGER NOT NULL DEFAULT 0,
  error_message TEXT DEFAULT '',
  created_by VARCHAR(80) NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_backup_logs_created ON backup_logs (created_at DESC);

-- Enable Row-Level Security (blocks unauthenticated PostgREST access while server-side PostgreSQL connections continue working)
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE workshop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_logs ENABLE ROW LEVEL SECURITY;

-- Default Workshop Settings Seed
INSERT INTO workshop_settings (
  id, shop_name, shop_subtitle, badge_text, address, phone, invoice_prefix, next_invoice_number
)
VALUES (
  1,
  'HONDA TECH',
  'TWO WHEELER SERVICE CENTRE',
  'ESTD 1997 • Pathanamthitta',
  'Thazhevettipram, Pathanamthitta, Keralam',
  '+91 94470 00000',
  'HT-',
  1001
)
ON CONFLICT (id) DO NOTHING;

-- Default Service Categories Seed
INSERT INTO service_categories (name, sort_order, is_active)
VALUES
  ('General Service & Wash', 1, TRUE),
  ('Engine & Transmission', 2, TRUE),
  ('Brakes, Cables & Electrical', 3, TRUE),
  ('Labour & Diagnostics', 4, TRUE)
ON CONFLICT (name) DO NOTHING;

-- Initial 15 Quick-Add Services Seed (only inserted if services table is empty)
INSERT INTO services (category_id, name, default_price, is_active, is_deleted, sort_order)
SELECT
  c.id,
  v.name,
  v.price,
  TRUE,
  FALSE,
  v.sort_order
FROM (
  VALUES
    ('General Service & Wash', 'Full General Service', 450.00, 1),
    ('Engine & Transmission', 'Engine Oil Change (4T)', 430.00, 2),
    ('Engine & Transmission', 'Scooter Gear Oil', 90.00, 3),
    ('Engine & Transmission', 'V-Belt / Drive Belt', 680.00, 4),
    ('Engine & Transmission', 'Clutch Roller Set', 260.00, 5),
    ('Brakes, Cables & Electrical', 'Brake Shoe / Brake Pad', 220.00, 6),
    ('Engine & Transmission', 'Air Filter Element', 190.00, 7),
    ('Brakes, Cables & Electrical', 'Spark Plug', 130.00, 8),
    ('Engine & Transmission', 'Carburetor / Injector Clean', 250.00, 9),
    ('Engine & Transmission', 'Chain Sprocket Work', 850.00, 10),
    ('Brakes, Cables & Electrical', 'Fork Oil & Seal Work', 480.00, 11),
    ('Brakes, Cables & Electrical', 'Accelerator / Brake Cable', 170.00, 12),
    ('Brakes, Cables & Electrical', 'Battery Charge / Check', 100.00, 13),
    ('General Service & Wash', 'Water Wash & Polish', 160.00, 14),
    ('Labour & Diagnostics', 'Labour Charge', 200.00, 15)
) AS v(category_name, name, price, sort_order)
LEFT JOIN service_categories c ON c.name = v.category_name
WHERE NOT EXISTS (SELECT 1 FROM services LIMIT 1);
