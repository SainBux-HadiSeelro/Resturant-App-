-- Udhar (Due): customer ke naam par baqi raqam aur baad me us ki wasooli
CREATE TABLE IF NOT EXISTS customers (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL CHECK (btrim(name) <> ''),
  phone      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_phone_key ON customers(phone) WHERE phone IS NOT NULL;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS due_customer_id INT REFERENCES customers(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS due_amount INT NOT NULL DEFAULT 0 CHECK (due_amount >= 0);
-- Udhar hamesha kisi customer ke naam par
ALTER TABLE orders ADD CONSTRAINT orders_due_needs_customer CHECK (due_amount = 0 OR due_customer_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS orders_due_customer_idx ON orders(due_customer_id) WHERE due_customer_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS due_payments (
  id          BIGSERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  amount      INT NOT NULL CHECK (amount > 0),
  method      TEXT NOT NULL CHECK (method IN ('cash', 'online')),
  note        TEXT NOT NULL DEFAULT '',
  created_by  INT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS due_payments_customer_idx ON due_payments(customer_id);
CREATE INDEX IF NOT EXISTS due_payments_created_idx ON due_payments(created_at);
