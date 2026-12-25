-- Restaurant POS: Turso (SQLite) schema. Paise hamesha integer rupees me.
-- Waqt UTC ISO text me (2026-12-25T13:53:39.559Z), din ki tareekh YYYY-MM-DD, JSON text me.

CREATE TABLE IF NOT EXISTS users (
  id               INTEGER PRIMARY KEY,
  name             TEXT NOT NULL,
  username         TEXT NOT NULL UNIQUE,
  password_hash    TEXT NOT NULL,
  role             TEXT NOT NULL CHECK (role IN ('owner', 'cashier')),
  active           INTEGER NOT NULL DEFAULT 1,
  perms            TEXT NOT NULL DEFAULT '{}',
  failed_logins    INTEGER NOT NULL DEFAULT 0,
  locked_until     TEXT,
  pin_fails        INTEGER NOT NULL DEFAULT 0,
  pin_locked_until TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

-- 'main' = restaurant settings, 'pin' = maalik ke PIN ka bcrypt hash
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS menu_categories (
  name TEXT PRIMARY KEY,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS menu_items (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  category TEXT NOT NULL,
  price    INTEGER NOT NULL CHECK (price >= 0),
  active   INTEGER NOT NULL DEFAULT 1,
  sort     INTEGER NOT NULL DEFAULT 0,
  cost     INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0)
);

-- Roz ka bill counter: YYMMDD -> aakhri number
CREATE TABLE IF NOT EXISTS bill_counters (
  day  TEXT PRIMARY KEY,
  last INTEGER NOT NULL
);

-- Udhar (Due) wale customers
CREATE TABLE IF NOT EXISTS customers (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL CHECK (trim(name) <> ''),
  phone      TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_phone_key ON customers(phone) WHERE phone IS NOT NULL;

CREATE TABLE IF NOT EXISTS orders (
  id                 TEXT PRIMARY KEY,
  bill_no            TEXT UNIQUE,
  type               TEXT NOT NULL CHECK (type IN ('dine_in', 'takeaway')),
  table_id           INTEGER,
  table_name         TEXT,
  status             TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'void', 'cancelled')),
  items              TEXT NOT NULL DEFAULT '[]',  -- [{itemId, name, price, qty, note}] us waqt ki price ke saath
  subtotal           INTEGER NOT NULL DEFAULT 0,
  discount           INTEGER NOT NULL DEFAULT 0,
  short_paid         INTEGER NOT NULL DEFAULT 0,
  total              INTEGER NOT NULL DEFAULT 0,
  payments           TEXT NOT NULL DEFAULT '[]',  -- [{method, amount}]
  received           INTEGER NOT NULL DEFAULT 0,
  change             INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  closed_at          TEXT,
  created_by         INTEGER REFERENCES users(id),
  created_by_name    TEXT NOT NULL DEFAULT '',
  closed_by          INTEGER REFERENCES users(id),
  void_reason        TEXT,
  voided_at          TEXT,
  voided_by          INTEGER REFERENCES users(id),
  bill_printed_at    TEXT,
  bill_printed_total INTEGER,
  bill_floor         INTEGER,  -- print hue bill ki raqam: is se neeche sirf ijazat se
  peak_subtotal      INTEGER NOT NULL DEFAULT 0,
  items_cost         INTEGER,
  due_customer_id    INTEGER REFERENCES customers(id),
  due_amount         INTEGER NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
  -- Udhar hamesha kisi customer ke naam par
  CHECK (due_amount = 0 OR due_customer_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);
CREATE INDEX IF NOT EXISTS orders_closed_at_idx ON orders(closed_at);
CREATE INDEX IF NOT EXISTS orders_due_customer_idx ON orders(due_customer_id);
-- Ek table par ek hi open order
CREATE UNIQUE INDEX IF NOT EXISTS orders_one_open_per_table ON orders(table_id) WHERE status = 'open' AND type = 'dine_in';

-- Bills kabhi delete nahi honge, sirf void
CREATE TRIGGER IF NOT EXISTS orders_no_delete BEFORE DELETE ON orders
BEGIN
  SELECT RAISE(ABORT, 'Bills cannot be deleted, only voided');
END;

-- Cancel hue orders aur print ke baad kam kiye gaye bills
CREATE TABLE IF NOT EXISTS order_events (
  id            INTEGER PRIMARY KEY,
  order_id      TEXT NOT NULL REFERENCES orders(id),
  kind          TEXT NOT NULL CHECK (kind IN ('cancelled', 'reduced')),
  printed       INTEGER NOT NULL,
  amount_before INTEGER NOT NULL,
  amount_after  INTEGER NOT NULL,
  items_before  TEXT NOT NULL DEFAULT '[]',
  reason        TEXT NOT NULL DEFAULT '',
  by_pin        INTEGER NOT NULL DEFAULT 0,
  user_id       INTEGER REFERENCES users(id),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS order_events_created_idx ON order_events(created_at);

-- Rozana ke kharche
CREATE TABLE IF NOT EXISTS expenses (
  id         INTEGER PRIMARY KEY,
  day        TEXT NOT NULL,
  category   TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  amount     INTEGER NOT NULL CHECK (amount > 0),
  created_by INTEGER REFERENCES users(id),
  from_cash  INTEGER NOT NULL DEFAULT 1,  -- galle (cash drawer) se diya gaya
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS expenses_day_idx ON expenses(day);

-- Purane udhar ki wasooli
CREATE TABLE IF NOT EXISTS due_payments (
  id          INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  amount      INTEGER NOT NULL CHECK (amount > 0),
  method      TEXT NOT NULL CHECK (method IN ('cash', 'online')),
  note        TEXT NOT NULL DEFAULT '',
  created_by  INTEGER REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS due_payments_customer_idx ON due_payments(customer_id);
CREATE INDEX IF NOT EXISTS due_payments_created_idx ON due_payments(created_at);

-- Cash closing (galla)
CREATE TABLE IF NOT EXISTS cash_closings (
  day        TEXT PRIMARY KEY,
  opening    INTEGER NOT NULL CHECK (opening >= 0),
  cash_sales INTEGER NOT NULL,
  due_cash   INTEGER NOT NULL,
  expenses   INTEGER NOT NULL,
  taken      INTEGER NOT NULL CHECK (taken >= 0),
  expected   INTEGER NOT NULL,
  counted    INTEGER NOT NULL CHECK (counted >= 0),
  note       TEXT NOT NULL DEFAULT '',
  closed_by  INTEGER REFERENCES users(id),
  closed_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Developer screen: alag session aur ghalat code par lock
CREATE TABLE IF NOT EXISTS dev_sessions (
  token      TEXT PRIMARY KEY,
  code_tag   TEXT NOT NULL,  -- code badle to purane session khud khatam
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dev_guard (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  fails        INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT
);
INSERT INTO dev_guard(id) VALUES (1) ON CONFLICT DO NOTHING;
