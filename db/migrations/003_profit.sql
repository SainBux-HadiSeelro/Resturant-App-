-- Menu item ki lagat (cost price) aur bill par us waqt ki kul lagat
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS cost INT NOT NULL DEFAULT 0 CHECK (cost >= 0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS items_cost INT;

-- Rozana ke kharche (expenses)
CREATE TABLE IF NOT EXISTS expenses (
  id         BIGSERIAL PRIMARY KEY,
  day        DATE NOT NULL,
  category   TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  amount     INT NOT NULL CHECK (amount > 0),
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_day_idx ON expenses(day);
