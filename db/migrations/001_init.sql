-- Restaurant POS: PostgreSQL schema. Paise hamesha integer rupees me.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner', 'cashier')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  perms         JSONB NOT NULL DEFAULT '{}'::jsonb,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

-- 'main' = restaurant settings, 'pin' = maalik ke PIN ka bcrypt hash
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS menu_categories (
  name TEXT PRIMARY KEY,
  sort INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS menu_items (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  category TEXT NOT NULL,
  price    INT NOT NULL CHECK (price >= 0),
  active   BOOLEAN NOT NULL DEFAULT TRUE,
  sort     INT NOT NULL DEFAULT 0
);

-- Roz ka bill counter: YYMMDD -> aakhri number
CREATE TABLE IF NOT EXISTS bill_counters (
  day  TEXT PRIMARY KEY,
  last INT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_no         TEXT UNIQUE,
  type            TEXT NOT NULL CHECK (type IN ('dine_in', 'takeaway')),
  table_id        INT,
  table_name      TEXT,
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'void', 'cancelled')),
  items           JSONB NOT NULL DEFAULT '[]'::jsonb,  -- [{itemId, name, price, qty, note}] us waqt ki price ke saath
  subtotal        INT NOT NULL DEFAULT 0,
  discount        INT NOT NULL DEFAULT 0,
  short_paid      INT NOT NULL DEFAULT 0,
  total           INT NOT NULL DEFAULT 0,
  payments        JSONB NOT NULL DEFAULT '[]'::jsonb,  -- [{method, amount}]
  received        INT NOT NULL DEFAULT 0,
  change          INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at       TIMESTAMPTZ,
  created_by      INT REFERENCES users(id),
  created_by_name TEXT NOT NULL DEFAULT '',
  closed_by       INT REFERENCES users(id),
  void_reason     TEXT,
  voided_at       TIMESTAMPTZ,
  voided_by       INT REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);
CREATE INDEX IF NOT EXISTS orders_closed_at_idx ON orders(closed_at);
-- Ek table par ek hi open order
CREATE UNIQUE INDEX IF NOT EXISTS orders_one_open_per_table
  ON orders(table_id) WHERE status = 'open' AND type = 'dine_in';

-- Bills kabhi delete nahi honge
CREATE OR REPLACE FUNCTION orders_no_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Bills delete nahi ho sakte, sirf void';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS orders_no_delete_trg ON orders;
CREATE TRIGGER orders_no_delete_trg BEFORE DELETE ON orders FOR EACH ROW EXECUTE FUNCTION orders_no_delete();
