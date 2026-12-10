-- Two-step billing: an unpaid bill is printed for the customer first, payment is recorded later.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bill_printed_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bill_printed_total INT;
