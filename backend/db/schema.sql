-- ============================================================
-- Clinic Pharmacy Stock Management - PostgreSQL Schema
-- 100% traceability: batch-level inventory with audit trail
-- ============================================================

-- Enable UUID generation (require pgcrypto)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------
-- users
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  email         VARCHAR(150) UNIQUE,
  role          VARCHAR(20) NOT NULL DEFAULT 'Staff' CHECK (role IN ('Admin','Pharmacist','Staff')),
  status        VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Inactive','Locked')),
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until     TIMESTAMPTZ,
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- medicines
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medicines (
  id                   SERIAL PRIMARY KEY,
  medicine_name        VARCHAR(255) NOT NULL,
  generic_name         VARCHAR(255),
  category             VARCHAR(100),
  dosage_form          VARCHAR(100),
  manufacturer         VARCHAR(255),
  hsn_code             VARCHAR(50),
  gst_rate             NUMERIC(5,2) NOT NULL DEFAULT 0,
  storage_requirements VARCHAR(50) DEFAULT 'Room Temp',
  barcode              VARCHAR(100),
  sku                  VARCHAR(100),
  reorder_level        INT NOT NULL DEFAULT 0,
  status               VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Discontinued')),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_medicines_name ON medicines (medicine_name);
CREATE INDEX IF NOT EXISTS idx_medicines_sku  ON medicines (sku);
CREATE INDEX IF NOT EXISTS idx_medicines_barcode ON medicines (barcode);

-- ------------------------------------------------------------
-- batches
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS batches (
  id                  SERIAL PRIMARY KEY,
  medicine_id         INT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  batch_number        VARCHAR(100) NOT NULL,
  manufacturing_date  DATE,
  expiry_date         DATE NOT NULL,
  purchase_price      NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price       NUMERIC(12,2) NOT NULL DEFAULT 0,
  quantity_received   INT NOT NULL DEFAULT 0,
  quantity_available  INT NOT NULL DEFAULT 0,
  quantity_reserved   INT NOT NULL DEFAULT 0,
  supplier_name       VARCHAR(255),
  supplier_contact    VARCHAR(100),
  purchase_invoice_no VARCHAR(100),
  purchase_date       DATE,
  shelf_location      VARCHAR(100),
  status              VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Expired','Recalled','Depleted')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (medicine_id, batch_number)
);
CREATE INDEX IF NOT EXISTS idx_batches_medicine ON batches (medicine_id);
CREATE INDEX IF NOT EXISTS idx_batches_expiry   ON batches (expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_batchno  ON batches (batch_number);

-- ------------------------------------------------------------
-- suppliers
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
  id             SERIAL PRIMARY KEY,
  supplier_name  VARCHAR(255) NOT NULL,
  contact_person VARCHAR(150),
  phone          VARCHAR(50),
  email          VARCHAR(150),
  address        TEXT,
  gst_number     VARCHAR(50),
  payment_terms  VARCHAR(100),
  status         VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Inactive')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- purchase_orders (Procurement)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS purchase_orders (
  id                SERIAL PRIMARY KEY,
  po_number         VARCHAR(50) UNIQUE NOT NULL,
  supplier_id       INT REFERENCES suppliers(id),
  supplier_name     VARCHAR(255),
  status            VARCHAR(30) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Issued','Received','Cancelled')),
  order_date        DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date     DATE,
  total_amount      NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes             TEXT,
  created_by        INT REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id          SERIAL PRIMARY KEY,
  po_id       INT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  medicine_id INT REFERENCES medicines(id),
  medicine_name VARCHAR(255),
  quantity    INT NOT NULL DEFAULT 0,
  unit_price  NUMERIC(12,2) NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------
-- sales
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sales (
  id              SERIAL PRIMARY KEY,
  invoice_number  VARCHAR(50) UNIQUE NOT NULL,
  invoice_date    TIMESTAMPTZ NOT NULL DEFAULT now(),
  patient_name    VARCHAR(150),
  prescription_id VARCHAR(100),
  total_amount    NUMERIC(12,2) NOT NULL DEFAULT 0,
  gst_amount      NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount        NUMERIC(12,2) NOT NULL DEFAULT 0,
  net_amount      NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_mode    VARCHAR(30) NOT NULL DEFAULT 'Cash' CHECK (payment_mode IN ('Cash','Card','UPI','Online','Insurance')),
  user_id         INT REFERENCES users(id),
  status          VARCHAR(20) NOT NULL DEFAULT 'Completed',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sales_invoice ON sales (invoice_number);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales (invoice_date);

CREATE TABLE IF NOT EXISTS sale_items (
  id             SERIAL PRIMARY KEY,
  sale_id        INT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  medicine_id    INT REFERENCES medicines(id),
  batch_id       INT REFERENCES batches(id),
  medicine_name  VARCHAR(255),
  batch_number   VARCHAR(100),
  quantity       INT NOT NULL DEFAULT 0,
  price_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0,
  gst_rate       NUMERIC(5,2) NOT NULL DEFAULT 0,
  gst_amount     NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount   NUMERIC(12,2) NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------
-- returns (customer returns)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS returns (
  id            SERIAL PRIMARY KEY,
  return_number VARCHAR(50) UNIQUE NOT NULL,
  sale_id       INT REFERENCES sales(id),
  return_date   TIMESTAMPTZ NOT NULL DEFAULT now(),
  reason        VARCHAR(255) NOT NULL,
  total_amount  NUMERIC(12,2) NOT NULL DEFAULT 0,
  user_id       INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS return_items (
  id          SERIAL PRIMARY KEY,
  return_id   INT NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  sale_item_id INT REFERENCES sale_items(id),
  medicine_id INT REFERENCES medicines(id),
  batch_id    INT REFERENCES batches(id),
  medicine_name VARCHAR(255),
  batch_number  VARCHAR(100),
  quantity    INT NOT NULL DEFAULT 0,
  price_per_unit NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount  NUMERIC(12,2) NOT NULL DEFAULT 0
);

-- ------------------------------------------------------------
-- transactions (immutable audit trail - 100% traceability)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id                 SERIAL PRIMARY KEY,
  transaction_type   VARCHAR(30) NOT NULL CHECK (transaction_type IN ('Purchase','Sale','Return','Adjustment','Transfer','Expiry','Import','Reserve','PO')),
  medicine_id        INT REFERENCES medicines(id),
  batch_id           INT REFERENCES batches(id),
  medicine_name      VARCHAR(255),
  batch_number       VARCHAR(100),
  quantity_changed   INT NOT NULL DEFAULT 0,
  previous_quantity  INT,
  new_quantity       INT,
  transaction_date   TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id            INT REFERENCES users(id),
  user_name          VARCHAR(150),
  reason             TEXT,
  reference_document VARCHAR(150),
  sale_id            INT,
  ip_address         VARCHAR(64)
);
CREATE INDEX IF NOT EXISTS idx_transactions_batch ON transactions (batch_id);
CREATE INDEX IF NOT EXISTS idx_transactions_medicine ON transactions (medicine_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (transaction_date);

-- ------------------------------------------------------------
-- login_attempts (security)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS login_attempts (
  id           SERIAL PRIMARY KEY,
  username     VARCHAR(100) NOT NULL,
  ip_address   VARCHAR(64),
  success      BOOLEAN NOT NULL DEFAULT FALSE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_user ON login_attempts (username, attempted_at);

-- ------------------------------------------------------------
-- settings
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
  key        VARCHAR(100) PRIMARY KEY,
  value      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- notifications
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id          SERIAL PRIMARY KEY,
  type        VARCHAR(50),
  message     TEXT NOT NULL,
  is_read     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- seed default admin + settings
-- ------------------------------------------------------------
-- Default password: Admin@123 (bcrypt hash generated at runtime - see init.js)
