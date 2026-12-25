-- PC aur online website dono likhte hain. Turso sync me UNIQUE shart takraye to ek record chupke se
-- mit jata hai, is liye yeh do jaanchein ab code me hain (createOrder/moveOrderTable, customer phone).
DROP INDEX IF EXISTS orders_one_open_per_table;
DROP INDEX IF EXISTS customers_phone_key;
CREATE INDEX IF NOT EXISTS orders_open_table_idx ON orders(table_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS customers_phone_idx ON customers(phone);
