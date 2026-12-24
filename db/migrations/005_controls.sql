-- Cancel aur print ke baad kam kiye gaye bills ka record, PIN lock, cash closing

-- Print hue bill ki woh raqam jis se neeche jaane ke liye ijazat chahiye
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bill_floor INT;
UPDATE orders SET bill_floor = bill_printed_total WHERE bill_floor IS NULL AND bill_printed_total IS NOT NULL;
-- Order ki sab se bari raqam (items hata kar cancel karne par bhi asal raqam dikhe)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS peak_subtotal INT NOT NULL DEFAULT 0;
UPDATE orders SET peak_subtotal = subtotal WHERE status = 'open';

CREATE TABLE IF NOT EXISTS order_events (
  id            BIGSERIAL PRIMARY KEY,
  order_id      UUID NOT NULL REFERENCES orders(id),
  kind          TEXT NOT NULL CHECK (kind IN ('cancelled', 'reduced')),
  printed       BOOLEAN NOT NULL,
  amount_before INT NOT NULL,
  amount_after  INT NOT NULL,
  items_before  JSONB NOT NULL DEFAULT '[]'::jsonb,
  reason        TEXT NOT NULL DEFAULT '',
  by_pin        BOOLEAN NOT NULL DEFAULT FALSE,
  user_id       INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_events_created_idx ON order_events(created_at);

-- Owner PIN: 5 ghalat koshishon par 15 minute lock (har user ka alag)
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_fails INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_locked_until TIMESTAMPTZ;

-- Kharcha galle (cash drawer) se diya gaya ya kahin aur se
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS from_cash BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS cash_closings (
  day        DATE PRIMARY KEY,
  opening    INT NOT NULL CHECK (opening >= 0),
  cash_sales INT NOT NULL,
  due_cash   INT NOT NULL,
  expenses   INT NOT NULL,
  taken      INT NOT NULL CHECK (taken >= 0),
  expected   INT NOT NULL,
  counted    INT NOT NULL CHECK (counted >= 0),
  note       TEXT NOT NULL DEFAULT '',
  closed_by  INT REFERENCES users(id),
  closed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
