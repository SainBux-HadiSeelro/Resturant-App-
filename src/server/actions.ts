"use server";
/**
 * Saare server actions. Har action login aur ijazat server par check karta hai.
 * Data Turso (SQLite) me isi PC par rehta hai; internet ki zaroorat nahi. Internet ho to Turso Cloud se sync.
 */
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { afterRollback, CLOUD, CloudSaveError, cloudWrite, newId, NOW, nowPlus, q, ReadOnlyError, syncStatus, tx, type Tx } from "./db";
import { addDays, businessDay, daySql, hourSql, span } from "./time";
import { backupNow, backupStatus } from "./backup";
import { checkUpdates, startUpdate, type UpdateCheck } from "./update";
import { DevError, devCodeSet, devLogin, devLogout, isDev, requireDev } from "./developer";
import { AuthError, createSession, currentUser, destroySession, requireUser, toProfile } from "./auth";
import { cleanHour, json, loadSettings, ORDER_COLS, toOrder } from "./mappers";
import { can } from "@/lib/perms";
import { toRupees } from "@/lib/money";
import { computePayment, subtotalOf, type PayInput } from "@/lib/payment";
import { DEFAULT_MENU } from "@/lib/defaultMenu";
import { DEFAULT_SETTINGS, type DailySummary, type Menu, type Order, type OrderLine, type Perms, type Role, type Settings, type UserProfile } from "@/lib/types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof AuthError || e instanceof DevError || e instanceof ReadOnlyError || e instanceof CloudSaveError) return { ok: false, error: e.message };
    const msg = (e as Error).message ?? String(e);
    console.error("[action]", msg);
    if (msg.includes("orders.table_id")) return { ok: false, error: "This table already has an open order." };
    if (msg.includes("users.username")) return { ok: false, error: "This username is already taken." };
    if (msg.includes("customers.phone")) return { ok: false, error: "This phone number already belongs to another customer." };
    if (msg.includes("Cannot open the database") || msg.includes("First start needs internet")) return { ok: false, error: msg };
    return { ok: false, error: msg };
  }
}

class UserError extends AuthError {}

/**
 * Restaurant ka din raat 12 ke baad tak chal sakta hai (Settings: "Day ends at").
 * Ghanta loadSettings se 0-11 ka integer ban kar aata hai.
 */
async function dayEnd(): Promise<number> {
  return (await loadSettings()).dayEndHour;
}

/**
 * Bill number YYMMDD-001, restarting at 1 every day, created inside the caller's transaction.
 * Online website ke bills ka alag silsila YYMMDD-W001, taake PC aur online kabhi ek number na dein.
 */
async function nextBillNo(c: Tx): Promise<string> {
  const day = businessDay(await dayEnd()).replace(/-/g, "").slice(2);
  const key = CLOUD ? `${day}W` : day;
  const n = await c.query<{ day: string; last: number }>(
    `INSERT INTO bill_counters(day, last) VALUES ($1, 1)
     ON CONFLICT (day) DO UPDATE SET last = bill_counters.last + 1
     RETURNING day, last`,
    [key],
  );
  return `${day}-${CLOUD ? "W" : ""}${String(n.rows[0].last).padStart(3, "0")}`;
}

function cleanLines(items: OrderLine[]): OrderLine[] {
  return (items ?? [])
    .map((l) => ({
      itemId: String(l.itemId).slice(0, 60),
      name: String(l.name).slice(0, 120),
      price: Math.max(0, Math.round(Number(l.price) || 0)),
      qty: Math.max(0, Math.round(Number(l.qty) || 0)),
      note: String(l.note ?? "").slice(0, 200),
    }))
    .filter((l) => l.qty > 0);
}

/* ---------------- Auth ---------------- */

export async function getMe(): Promise<UserProfile | null> {
  try {
    return await currentUser();
  } catch {
    return null;
  }
}

export async function needsSetup(): Promise<boolean> {
  if (CLOUD) return false;
  const r = await q<{ n: string }>("SELECT count(*) AS n FROM users WHERE role = 'owner'");
  return Number(r[0].n) === 0;
}

export async function login(username: string, password: string): Promise<Result<UserProfile>> {
  return run(async () => {
    const rows = await q<{ id: number; name: string; username: string; role: Role; active: boolean; perms: Perms; password_hash: string; locked: boolean }>(
      `SELECT *, (locked_until IS NOT NULL AND locked_until > ${NOW}) AS locked FROM users WHERE lower(username) = lower($1)`,
      [username.trim()],
    );
    const u = rows[0];
    if (!u) throw new UserError("Wrong username or password.");
    if (CLOUD) return cloudLogin(u, password);
    if (u.locked) throw new UserError("Too many failed attempts. Try again in 15 minutes.");
    if (!u.active) throw new UserError("This account is disabled. Please contact the owner.");
    if (!(await bcrypt.compare(password, u.password_hash))) {
      await q(
        `UPDATE users SET failed_logins = failed_logins + 1,
           locked_until = CASE WHEN failed_logins + 1 >= 5 THEN ${nowPlus("+15 minutes")} ELSE locked_until END
         WHERE id = $1`,
        [u.id],
      );
      throw new UserError("Wrong username or password.");
    }
    await q("UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = $1", [u.id]);
    await createSession(u.id);
    return toProfile(u);
  });
}

/** Online website ka login: wohi username/password, ghalat koshishon ki ginti alag table me */
async function cloudLogin(u: { id: number; name: string; username: string; role: Role; active: boolean; perms: Perms; password_hash: string; locked: boolean }, password: string): Promise<UserProfile> {
  const key = u.username.toLowerCase();
  const g = await q<{ locked: number }>(`SELECT (locked_until IS NOT NULL AND locked_until > ${NOW}) AS locked FROM cloud_logins WHERE username = $1`, [key]);
  if (u.locked || g[0]?.locked) throw new UserError("Too many failed attempts. Try again in 15 minutes.");
  if (!u.active) throw new UserError("This account is disabled. Please contact the owner.");
  if (!(await bcrypt.compare(password, u.password_hash))) {
    await cloudWrite(
      `INSERT INTO cloud_logins(username, fails) VALUES ($1, 1)
       ON CONFLICT (username) DO UPDATE SET fails = CASE WHEN locked_until IS NOT NULL THEN 1 ELSE fails + 1 END,
         locked_until = CASE WHEN locked_until IS NULL AND fails + 1 >= 5 THEN ${nowPlus("+15 minutes")} END`,
      [key],
    );
    throw new UserError("Wrong username or password.");
  }
  const p = toProfile(u);
  if (g[0]) await cloudWrite("DELETE FROM cloud_logins WHERE username = $1", [key]);
  await createSession(u.id);
  return p;
}

/** Online website hai ya restaurant ka PC (login se pehle bhi) */
export async function isCloudView(): Promise<boolean> {
  return CLOUD;
}

export type CloudInfo = { cloud: boolean; pcSeen: string | null; pulled: string | null };

/** Online website: restaurant ka PC aakhri dafa kab online tha */
export async function getCloudInfo(): Promise<Result<CloudInfo>> {
  return run(async () => {
    await requireUser();
    const r = await q<{ value: string }>("SELECT value FROM settings WHERE key = 'heartbeat'");
    return { cloud: CLOUD, pcSeen: json<{ at?: string }>(r[0]?.value, {}).at ?? null, pulled: (await syncStatus()).lastPull };
  });
}

export async function logout(): Promise<void> {
  await destroySession();
}

/** Pehli dafa: maalik ka account, namoona menu aur settings. Sirf jab koi maalik na ho. */
export async function setupOwner(input: { restaurant: string; name: string; username: string; password: string }): Promise<Result<UserProfile>> {
  return run(async () => {
    if (input.password.length < 6) throw new UserError("Password must be at least 6 characters.");
    if (!/^[a-zA-Z0-9._-]{3,30}$/.test(input.username.trim())) throw new UserError("Username must be 3-30 characters (a-z, 0-9, . _ -).");
    const hash = await bcrypt.hash(input.password, 10);
    const id = await tx(async (c) => {
      // Saari queries ek ek kar ke chalti hain, is liye do maalik ek saath nahi ban sakte
      const n = await c.query("SELECT 1 FROM users WHERE role = 'owner'");
      if (n.rowCount) throw new UserError("The owner account already exists.");
      const r = await c.query<{ id: number }>("INSERT INTO users(id, name, username, password_hash, role) VALUES ($4, $1, $2, $3, 'owner') RETURNING id", [
        input.name.trim() || "Owner",
        input.username.trim(),
        hash,
        newId(),
      ]);
      const settings: Settings = { ...DEFAULT_SETTINGS, name: input.restaurant.trim() || DEFAULT_SETTINGS.name };
      await c.query("INSERT INTO settings(key, value) VALUES ('main', $1) ON CONFLICT (key) DO NOTHING", [JSON.stringify(settings)]);
      const cats = await c.query("SELECT 1 FROM menu_items LIMIT 1");
      if (!cats.rowCount) {
        for (const [i, name] of DEFAULT_MENU.categories.entries()) await c.query("INSERT INTO menu_categories(name, sort) VALUES ($1, $2) ON CONFLICT DO NOTHING", [name, i]);
        for (const [i, it] of DEFAULT_MENU.items.entries())
          await c.query("INSERT INTO menu_items(id, name, category, price, active, sort) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING", [it.id, it.name, it.category, it.price, it.active, i]);
      }
      return Number(r.rows[0].id);
    });
    await createSession(id);
    return (await currentUser())!;
  });
}

/* ---------------- Settings & PIN ---------------- */

export async function getSettings(): Promise<Result<Settings>> {
  return run(async () => {
    await requireUser();
    return loadSettings();
  });
}

export async function saveSettings(s: Settings): Promise<Result<true>> {
  return run(async () => {
    await requireUser("settings");
    const clean: Settings = {
      name: String(s.name ?? "").slice(0, 100),
      address: String(s.address ?? "").slice(0, 200),
      phone: String(s.phone ?? "").slice(0, 60),
      footer: String(s.footer ?? "").slice(0, 200),
      tables: (s.tables ?? []).map((t) => ({ id: Math.round(Number(t.id)), name: String(t.name).slice(0, 30) })).filter((t) => t.id > 0),
      discountLimitType: s.discountLimitType === "pct" ? "pct" : "rs",
      discountLimitValue: Math.max(0, Math.round(Number(s.discountLimitValue) || 0)),
      paperWidth: s.paperWidth === 58 ? 58 : 80,
      dayEndHour: cleanHour(s.dayEndHour),
    };
    await q(`INSERT INTO settings(key, value, updated_at) VALUES ('main', $1, ${NOW}) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = ${NOW}`, [JSON.stringify(clean)]);
    return true as const;
  });
}

export async function setOwnerPin(pin: string): Promise<Result<true>> {
  return run(async () => {
    await requireUser("owner");
    if (!/^\d{4,8}$/.test(pin)) throw new UserError("PIN must be 4 to 8 digits.");
    const hash = await bcrypt.hash(pin, 10);
    await q(`INSERT INTO settings(key, value, updated_at) VALUES ('pin', $1, ${NOW}) ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = ${NOW}`, [JSON.stringify({ hash })]);
    return true as const;
  });
}

/** Owner PIN. Har user ki 5 ghalat koshishon par 15 minute lock; transaction fail ho tab bhi ginti save rehti hai. */
async function checkPin(u: UserProfile, pin: string | undefined): Promise<void> {
  const r = await q<{ value: string }>("SELECT value FROM settings WHERE key = 'pin'");
  const hash = json<{ hash?: string }>(r[0]?.value, {}).hash;
  if (!hash) throw new UserError("The owner has not set a PIN yet (Settings).");
  if (!pin) throw new UserError("The owner's PIN is required.");
  // Compare se pehle ginti: ek saath bahut si koshishein bhi had se bahar na jayein
  const count = () =>
    q(
      `UPDATE users SET
         pin_fails = CASE WHEN pin_locked_until IS NULL THEN pin_fails + 1 ELSE 1 END,
         pin_locked_until = CASE WHEN pin_locked_until IS NULL AND pin_fails + 1 >= 5 THEN ${nowPlus("+15 minutes")} END
       WHERE id = $1 AND (pin_locked_until IS NULL OR pin_locked_until <= ${NOW}) RETURNING id`,
      [Number(u.uid)],
    );
  const t = await count();
  if (!t[0]) throw new UserError("Too many wrong PINs. Try again in 15 minutes.");
  if (!(await bcrypt.compare(pin, hash))) {
    // Ghalat PIN par transaction wapas hoti hai; ginti us ke baad dobara save
    afterRollback(count);
    throw new UserError("Wrong PIN.");
  }
  await q("UPDATE users SET pin_fails = 0, pin_locked_until = NULL WHERE id = $1", [Number(u.uid)]);
}

export type Approval = { reason: string; pin?: string };

/** Print hue bill ko kam ya cancel karna: wajah hamesha, aur "Void" ki ijazat na ho to owner PIN. */
async function approve(u: UserProfile, a: Approval | undefined, needPin: boolean): Promise<{ reason: string; byPin: boolean }> {
  const reason = String(a?.reason ?? "").trim().slice(0, 300);
  if (!reason) throw new UserError("A reason is required.");
  const byPin = needPin && !can(u, "voidBill");
  if (byPin) await checkPin(u, a?.pin);
  return { reason, byPin };
}

/* ---------------- Menu ---------------- */

export async function getMenu(): Promise<Result<Menu>> {
  return run(async () => {
    const u = await requireUser();
    const cats = await q<{ name: string }>("SELECT name FROM menu_categories ORDER BY sort, name");
    const items = (
      await q<{ id: string; name: string; category: string; price: number; active: boolean | number; cost?: number }>(
        "SELECT id, name, category, price, active, cost FROM menu_items ORDER BY sort, name",
      )
    ).map((it) => ({ ...it, active: !!it.active }));
    // Lagat (cost) sirf unhe dikhe jo menu ya dashboard dekh sakte hain
    if (!can(u, "menu") && !can(u, "dashboard")) for (const it of items) delete it.cost;
    return { categories: cats.map((c) => c.name), items };
  });
}

/** Poora menu ek saath save (maalik ka editor yahi bhejta hai). Purane bills par asar nahi: un me us waqt ki price save hai. */
export async function saveMenu(menu: Menu): Promise<Result<true>> {
  return run(async () => {
    await requireUser("menu");
    await tx(async (c) => {
      await c.query("DELETE FROM menu_items");
      await c.query("DELETE FROM menu_categories");
      const cats = Array.from(new Set(menu.categories.map((x) => String(x).trim()).filter(Boolean)));
      for (const [i, name] of cats.entries()) await c.query("INSERT INTO menu_categories(name, sort) VALUES ($1, $2)", [name, i]);
      for (const [i, it] of menu.items.entries()) {
        await c.query("INSERT INTO menu_items(id, name, category, price, active, sort, cost) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
          String(it.id).slice(0, 60),
          String(it.name).slice(0, 120),
          String(it.category).slice(0, 60),
          Math.max(0, Math.round(Number(it.price) || 0)),
          !!it.active,
          i,
          Math.max(0, Math.round(Number(it.cost) || 0)),
        ]);
      }
    });
    return true as const;
  });
}

/* ---------------- Orders ---------------- */

export async function getOpenOrders(): Promise<Result<Order[]>> {
  return run(async () => {
    await requireUser();
    const rows = await q(`SELECT ${ORDER_COLS} FROM orders WHERE status = 'open' ORDER BY created_at`);
    return rows.map(toOrder);
  });
}

export async function getOrder(id: string): Promise<Result<Order | null>> {
  return run(async () => {
    await requireUser();
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const rows = await q(`SELECT ${ORDER_COLS} FROM orders WHERE id = $1`, [id]);
    return rows[0] ? toOrder(rows[0]) : null;
  });
}

export async function createOrder(opts: { type: Order["type"]; table: number | null; tableName: string | null; items: OrderLine[] }): Promise<Result<Order>> {
  return run(async () => {
    const u = await requireUser();
    const items = cleanLines(opts.items);
    const sub = subtotalOf(items);
    const dine = opts.type === "dine_in";
    if (dine && !opts.table) throw new UserError("Choose a table.");
    // Ek table par ek order: yeh jaanch code me (database ki UNIQUE shart PC aur online me takra kar order mita deti)
    return tx(async (c) => {
      if (dine && (await tableBusy(c, opts.table!))) throw new UserError("This table already has an open order.");
      const rows = (await c.query(
      `INSERT INTO orders(id, type, table_id, table_name, items, subtotal, total, peak_subtotal, created_by, created_by_name)
       VALUES ($8, $1, $2, $3, $4, $5, $5, $5, $6, $7) RETURNING ${ORDER_COLS}`,
      [dine ? "dine_in" : "takeaway", dine ? opts.table : null, dine ? opts.tableName : null, JSON.stringify(items), sub, Number(u.uid), u.name, randomUUID()],
      )).rows;
      return toOrder(rows[0]);
    });
  });
}

async function tableBusy(c: Tx, table: number, except = ""): Promise<boolean> {
  const r = await c.query("SELECT 1 FROM orders WHERE table_id = $1 AND status = 'open' AND type = 'dine_in' AND id <> $2", [table, except]);
  return r.rowCount > 0;
}

export async function setOrderItems(id: string, items: OrderLine[], approval?: Approval): Promise<Result<Order>> {
  return run(async () => {
    const u = await requireUser();
    const clean = cleanLines(items);
    const sub = subtotalOf(clean);
    return tx(async (c) => {
      const order = await lockOpenOrder(c, id);
      let floor = order.billFloor;
      // Customer ko bill mil chuka hai: us raqam se neeche sirf ijazat se, aur record ke saath
      if (floor != null && sub < floor) {
        const ok = await approve(u, approval, true);
        await logEvent(c, u, order, { kind: "reduced", before: floor, after: sub, ...ok });
        floor = sub;
      }
      const up = await c.query(
        `UPDATE orders SET items = $2, subtotal = $3, total = $3, bill_floor = $4, peak_subtotal = max(peak_subtotal, $3) WHERE id = $1 RETURNING ${ORDER_COLS}`,
        [id, JSON.stringify(clean), sub, floor],
      );
      return toOrder(up.rows[0]);
    });
  });
}

async function lockOpenOrder(c: Tx, id: string): Promise<Order> {
  const r = await c.query(`SELECT ${ORDER_COLS} FROM orders WHERE id = $1`, [id]);
  if (!r.rows[0]) throw new UserError("Order not found.");
  const order = toOrder(r.rows[0]);
  if (order.status !== "open") throw new UserError("This order is no longer open (already billed or cancelled).");
  return order;
}

async function logEvent(
  c: Tx,
  u: UserProfile,
  order: Order,
  e: { kind: "cancelled" | "reduced"; before: number; after: number; reason: string; byPin: boolean },
) {
  await c.query(
    `INSERT INTO order_events(id, order_id, kind, printed, amount_before, amount_after, items_before, reason, by_pin, user_id)
     VALUES ($10, $1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [order.id, e.kind, !!order.billPrintedAt, e.before, e.after, JSON.stringify(order.items), e.reason, e.byPin, Number(u.uid), newId()],
  );
}

export async function moveOrderTable(id: string, table: number, tableName: string): Promise<Result<true>> {
  return run(async () => {
    await requireUser();
    return tx(async (c) => {
      if (await tableBusy(c, table, id)) throw new UserError("This table already has an open order.");
      const r = await c.query("UPDATE orders SET table_id = $2, table_name = $3 WHERE id = $1 AND status = 'open' AND type = 'dine_in' RETURNING id", [id, table, tableName]);
      if (!r.rows[0]) throw new UserError("This order is no longer open (already billed or cancelled).");
      return true as const;
    });
  });
}

/** Wajah hamesha zaroori; bill print ho chuka ho to owner PIN (ya void ki ijazat) bhi. Har cancel ka record rehta hai. */
export async function cancelOrder(id: string, approval: Approval): Promise<Result<true>> {
  return run(async () => {
    const u = await requireUser();
    return tx(async (c) => {
      const order = await lockOpenOrder(c, id);
      const ok = await approve(u, approval, !!order.billPrintedAt);
      const peak = await c.query<{ peak_subtotal: number }>("SELECT peak_subtotal FROM orders WHERE id = $1", [id]);
      await logEvent(c, u, order, { kind: "cancelled", before: Math.max(order.subtotal, Number(peak.rows[0].peak_subtotal)), after: 0, ...ok });
      await c.query(`UPDATE orders SET status = 'cancelled', closed_at = ${NOW}, closed_by = $2 WHERE id = $1`, [id, Number(u.uid)]);
      return true as const;
    });
  });
}

export type OrderEvent = {
  id: string;
  kind: "cancelled" | "reduced";
  printed: boolean;
  before: number;
  after: number;
  items: OrderLine[];
  reason: string;
  byPin: boolean;
  user: string;
  at: string;
  billNo: string | null;
  place: string;
};

/** Cancel hue orders aur print ke baad kam kiye gaye bills */
export async function listOrderEvents(from: string, to: string): Promise<Result<OrderEvent[]>> {
  return run(async () => {
    const u = await requireUser();
    if (!can(u, "reports") && !can(u, "bills")) throw new AuthError("You don't have permission for this");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new UserError("Invalid date.");
    const rows = await q<{
      id: string; kind: OrderEvent["kind"]; printed: number; amount_before: number; amount_after: number; items_before: string;
      reason: string; by_pin: number; user_name: string | null; created_at: string; bill_no: string | null; type: string; table_name: string | null;
    }>(
      `SELECT CAST(e.id AS TEXT) AS id, e.kind, e.printed, e.amount_before, e.amount_after, e.items_before, e.reason, e.by_pin, u.name AS user_name, e.created_at, o.bill_no, o.type, o.table_name
         FROM order_events e JOIN orders o ON o.id = e.order_id LEFT JOIN users u ON u.id = e.user_id
        WHERE e.created_at >= $1 AND e.created_at < $2 ORDER BY e.created_at DESC LIMIT 1000`,
      span(from, to, await dayEnd()),
    );
    return rows.map((r) => ({
      id: r.id, kind: r.kind, printed: !!r.printed, before: Number(r.amount_before), after: Number(r.amount_after), items: json<OrderLine[]>(r.items_before, []), reason: r.reason,
      byPin: !!r.by_pin, user: r.user_name ?? "", at: new Date(r.created_at).toISOString(), billNo: r.bill_no, place: r.type === "takeaway" ? "Takeaway" : `Table ${r.table_name ?? ""}`,
    }));
  });
}

/**
 * Bill paid: server khud hisaab dobara lagata hai, discount ki had aur PIN check karta hai,
 * aur bill number (YYMMDD-001, roz 1 se) usi transaction me banata hai, is liye kabhi takrata nahi.
 */
export async function payOrder(id: string, input: PayInput & { pin?: string; customer?: DueCustomerInput }): Promise<Result<Order>> {
  return run(async () => {
    const u = await requireUser();
    const settings = await loadSettings();
    return tx(async (c) => {
      const r = await c.query(`SELECT ${ORDER_COLS} FROM orders WHERE id = $1`, [id]);
      if (!r.rows[0]) throw new UserError("Order not found.");
      const order = toOrder(r.rows[0]);
      if (order.status !== "open") throw new UserError("This bill is already closed.");
      if (order.items.length === 0) throw new UserError("The order has no items.");
      const subtotal = subtotalOf(order.items);
      const calc = computePayment(subtotal, input, settings);
      if (calc.error) throw new UserError(calc.error);
      if (calc.credit > 0 && !can(u, "dues")) throw new UserError("You don't have permission to give Due (udhar).");
      if (calc.finalDiscount > 0 && calc.overLimit && !can(u, "discountNoLimit")) {
        await checkPin(u, input.pin);
      }
      const customerId = calc.credit > 0 ? await dueCustomer(c, input.customer) : null;
      // Same number as the unpaid bill the customer already has, if one was printed
      const billNo = order.billNo ?? (await nextBillNo(c));
      // Is waqt ki lagat bill par save (baad me cost badle to purana profit na badle)
      const costs = await c.query<{ id: string; cost: number }>("SELECT id, cost FROM menu_items WHERE id IN (SELECT value FROM json_each($1))", [
        JSON.stringify(order.items.map((l) => l.itemId)),
      ]);
      const costOf = new Map(costs.rows.map((r) => [r.id, Number(r.cost)]));
      // Kisi item ki lagat abhi set nahi to NULL: hisaab baad me menu ki lagat se hoga, hamesha ke liye 0 nahi
      const itemsCost = order.items.every((l) => (costOf.get(l.itemId) ?? 0) > 0) ? order.items.reduce((a, l) => a + costOf.get(l.itemId)! * l.qty, 0) : null;
      const up = await c.query(
        `UPDATE orders SET status = 'paid', bill_no = $2, subtotal = $3, discount = $4, short_paid = $5, total = $6,
           payments = $7, received = $8, change = $9, closed_at = ${NOW}, closed_by = $10, items_cost = $11,
           due_amount = $12, due_customer_id = $13
         WHERE id = $1 RETURNING ${ORDER_COLS}`,
        [id, billNo, subtotal, calc.finalDiscount, calc.short, calc.total, JSON.stringify(calc.payments), calc.sum, calc.change, Number(u.uid), itemsCost, calc.credit, customerId],
      );
      return toOrder(up.rows[0]);
    });
  });
}

/**
 * Step 1 of billing: print an unpaid bill for the customer's table. The order stays open
 * (more items can still be added) and gets its bill number now; payment is recorded later.
 */
export async function printBill(id: string): Promise<Result<Order>> {
  return run(async () => {
    await requireUser();
    return tx(async (c) => {
      const r = await c.query(`SELECT ${ORDER_COLS} FROM orders WHERE id = $1`, [id]);
      if (!r.rows[0]) throw new UserError("Order not found.");
      const order = toOrder(r.rows[0]);
      if (order.status !== "open") throw new UserError("This bill is already closed.");
      if (order.items.length === 0) throw new UserError("The order has no items.");
      const billNo = order.billNo ?? (await nextBillNo(c));
      const up = await c.query(
        `UPDATE orders SET bill_no = $2, bill_printed_at = ${NOW}, bill_printed_total = subtotal, bill_floor = subtotal WHERE id = $1 RETURNING ${ORDER_COLS}`,
        [id, billNo],
      );
      return toOrder(up.rows[0]);
    });
  });
}

export async function voidOrder(id: string, reason: string): Promise<Result<Order>> {
  return run(async () => {
    const u = await requireUser("voidBill");
    if (!reason.trim()) throw new UserError("A reason is required.");
    const rows = await q(
      `UPDATE orders SET status = 'void', void_reason = $2, voided_at = ${NOW}, voided_by = $3
        WHERE id = $1 AND status = 'paid' RETURNING ${ORDER_COLS}`,
      [id, reason.trim().slice(0, 300), Number(u.uid)],
    );
    if (!rows[0]) throw new UserError("Only a paid bill can be voided.");
    return toOrder(rows[0]);
  });
}

/* ---------------- Reports ---------------- */

type SumRow = { day: string; bills: number; sales: number; dine: number; take: number; disc: number; due: number; due_bills: number; voids: number; void_total: number };

/** Daily breakdown seedha orders table se */
async function summaries(from: string, to: string): Promise<DailySummary[]> {
  const end = await dayEnd();
  const range = span(from, to, end);
  const day = (col: string) => daySql(col, end);
  const base = await q<SumRow>(
    `SELECT ${day("closed_at")} AS day,
            count(*) FILTER (WHERE status = 'paid') AS bills,
            coalesce(sum(total) FILTER (WHERE status = 'paid'), 0) AS sales,
            coalesce(sum(total) FILTER (WHERE status = 'paid' AND type = 'dine_in'), 0) AS dine,
            coalesce(sum(total) FILTER (WHERE status = 'paid' AND type = 'takeaway'), 0) AS take,
            coalesce(sum(discount) FILTER (WHERE status = 'paid'), 0) AS disc,
            coalesce(sum(due_amount) FILTER (WHERE status = 'paid'), 0) AS due,
            count(*) FILTER (WHERE status = 'paid' AND due_amount > 0) AS due_bills,
            count(*) FILTER (WHERE status = 'void') AS voids,
            coalesce(sum(total) FILTER (WHERE status = 'void'), 0) AS void_total
       FROM orders
      WHERE status IN ('paid', 'void') AND closed_at >= $1 AND closed_at < $2
      GROUP BY 1 ORDER BY 1`,
    range,
  );
  const pays = await q<{ day: string; method: string; amount: string }>(
    `SELECT ${day("o.closed_at")} AS day, json_extract(p.value, '$.method') AS method, sum(json_extract(p.value, '$.amount')) AS amount
       FROM orders o, json_each(o.payments) p
      WHERE o.status = 'paid' AND o.closed_at >= $1 AND o.closed_at < $2
      GROUP BY 1, 2`,
    range,
  );
  const methodBills = await q<{ day: string; cash_bills: number; online_bills: number }>(
    `SELECT ${day("closed_at")} AS day,
            sum(CASE WHEN EXISTS (SELECT 1 FROM json_each(payments) p WHERE json_extract(p.value, '$.method') = 'cash') THEN 1 ELSE 0 END) AS cash_bills,
            sum(CASE WHEN EXISTS (SELECT 1 FROM json_each(payments) p WHERE json_extract(p.value, '$.method') <> 'cash') THEN 1 ELSE 0 END) AS online_bills
       FROM orders WHERE status = 'paid' AND closed_at >= $1 AND closed_at < $2 GROUP BY 1`,
    range,
  );
  const change = await q<{ day: string; change: number }>(
    `SELECT ${day("closed_at")} AS day, sum(change) AS change FROM orders
      WHERE status = 'paid' AND closed_at >= $1 AND closed_at < $2 GROUP BY 1`,
    range,
  );
  const items = await q<{ day: string; item_id: string; name: string; qty: number }>(
    `SELECT ${day("o.closed_at")} AS day, json_extract(l.value, '$.itemId') AS item_id, max(json_extract(l.value, '$.name')) AS name, sum(json_extract(l.value, '$.qty')) AS qty
       FROM orders o, json_each(o.items) l
      WHERE o.status = 'paid' AND o.closed_at >= $1 AND o.closed_at < $2
      GROUP BY 1, 2`,
    range,
  );
  // Purane bills (jin par lagat save nahi) ke liye menu ki maujooda lagat
  const costs = await q<{ day: string; cost: number }>(
    `SELECT ${day("o.closed_at")} AS day,
            sum(coalesce(o.items_cost, (SELECT coalesce(sum(json_extract(l.value, '$.qty') * coalesce(m.cost, 0)), 0)
                                          FROM json_each(o.items) l LEFT JOIN menu_items m ON m.id = json_extract(l.value, '$.itemId')))) AS cost
       FROM orders o
      WHERE o.status = 'paid' AND o.closed_at >= $1 AND o.closed_at < $2
      GROUP BY 1`,
    range,
  );
  const exp = await q<{ day: string; amount: number }>(
    `SELECT day, sum(amount) AS amount FROM expenses WHERE day >= $1 AND day <= $2 GROUP BY 1`,
    [from, to],
  );
  // Purane udhar ki wasooli, jis din paise mile
  const dueRec = await q<{ day: string; cash: number; online: number }>(
    `SELECT ${day("created_at")} AS day,
            coalesce(sum(amount) FILTER (WHERE method = 'cash'), 0) AS cash,
            coalesce(sum(amount) FILTER (WHERE method = 'online'), 0) AS online
       FROM due_payments WHERE created_at >= $1 AND created_at < $2 GROUP BY 1`,
    range,
  );
  // Jis din sirf kharcha ya udhar ki wasooli hui (sale nahi), woh din bhi aaye
  for (const e of [...exp, ...dueRec])
    if (!base.some((b) => b.day === e.day)) base.push({ day: e.day, bills: 0, sales: 0, dine: 0, take: 0, disc: 0, due: 0, due_bills: 0, voids: 0, void_total: 0 });
  base.sort((a, b) => a.day.localeCompare(b.day));
  return base.map((b) => {
    const s: DailySummary = {
      date: b.day,
      totalSales: Number(b.sales),
      billCount: Number(b.bills),
      dineIn: Number(b.dine),
      takeaway: Number(b.take),
      discount: Number(b.disc),
      cash: 0,
      card: 0,
      jazzcash: 0,
      easypaisa: 0,
      online: 0,
      cashBills: Number(methodBills.find((m) => m.day === b.day)?.cash_bills ?? 0),
      onlineBills: Number(methodBills.find((m) => m.day === b.day)?.online_bills ?? 0),
      voidCount: Number(b.voids),
      voidTotal: Number(b.void_total),
      dueGiven: Number(b.due),
      dueBills: Number(b.due_bills),
      dueReceivedCash: Number(dueRec.find((d) => d.day === b.day)?.cash ?? 0),
      dueReceivedOnline: Number(dueRec.find((d) => d.day === b.day)?.online ?? 0),
      itemsCost: Number(costs.find((c) => c.day === b.day)?.cost ?? 0),
      expenses: Number(exp.find((e) => e.day === b.day)?.amount ?? 0),
      items: {},
      itemNames: {},
    };
    for (const p of pays) {
      if (p.day !== b.day) continue;
      if (p.method !== "cash") s.online += Number(p.amount);
      if (p.method !== "online" && p.method in s) (s as unknown as Record<string, number>)[p.method] += Number(p.amount);
    }
    s.cash -= Number(change.find((c) => c.day === b.day)?.change ?? 0);
    for (const it of items)
      if (it.day === b.day) {
        s.items[it.item_id] = Number(it.qty);
        s.itemNames![it.item_id] = it.name;
      }
    return s;
  });
}

export async function getSummaryRange(from: string, to: string): Promise<Result<DailySummary[]>> {
  return run(async () => {
    const u = await requireUser();
    if (!can(u, "dashboard") && !can(u, "reports")) throw new AuthError("You don't have permission for this");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new UserError("Invalid date.");
    return summaries(from, to);
  });
}

export type HourRow = { hour: number; bills: number; sales: number; cash: number; online: number; due: number };

/** Ek din ki sale ghante ke hisaab se (Cash / Online / Udhar alag). Raat 12 ke baad ke ghante 24, 25… hote hain. */
export async function getHourly(day: string): Promise<Result<HourRow[]>> {
  return run(async () => {
    const u = await requireUser();
    if (!can(u, "dashboard") && !can(u, "reports")) throw new AuthError("You don't have permission for this");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new UserError("Invalid date.");
    const end = await dayEnd();
    const rows = await q<{ hour: number; bills: number; sales: number; cash: number; online: number; due: number }>(
      `SELECT ${hourSql("closed_at", end)} + ${end} AS hour,
              count(*) AS bills,
              coalesce(sum(total), 0) AS sales,
              coalesce(sum((SELECT coalesce(sum(json_extract(p.value, '$.amount')), 0) FROM json_each(payments) p WHERE json_extract(p.value, '$.method') = 'cash') - change), 0) AS cash,
              coalesce(sum((SELECT coalesce(sum(json_extract(p.value, '$.amount')), 0) FROM json_each(payments) p WHERE json_extract(p.value, '$.method') <> 'cash')), 0) AS online,
              coalesce(sum(due_amount), 0) AS due
         FROM orders
        WHERE status = 'paid' AND closed_at >= $1 AND closed_at < $2
        GROUP BY 1 ORDER BY 1`,
      span(day, day, end),
    );
    return rows.map((r) => ({ hour: Number(r.hour), bills: Number(r.bills), sales: Number(r.sales), cash: Number(r.cash), online: Number(r.online), due: Number(r.due) }));
  });
}

export async function listBills(opts: { from: string; to: string; status: "paid" | "void" | "all"; offset: number; limit: number }): Promise<Result<Order[]>> {
  return run(async () => {
    const u = await requireUser();
    if (!can(u, "reports") && !can(u, "bills")) throw new AuthError("You don't have permission for this");
    const statuses = opts.status === "all" ? ["paid", "void"] : [opts.status];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.from) || !/^\d{4}-\d{2}-\d{2}$/.test(opts.to)) throw new UserError("Invalid date.");
    const lim = Math.min(Math.max(1, Math.trunc(Number(opts.limit) || 1)), 5000);
    const rows = await q(
      `SELECT ${ORDER_COLS} FROM orders
        WHERE status IN (SELECT value FROM json_each($1)) AND closed_at >= $2 AND closed_at < $3
        ORDER BY closed_at DESC LIMIT $5 OFFSET $4`,
      [JSON.stringify(statuses), ...span(opts.from, opts.to, await dayEnd()), Math.max(0, Math.trunc(Number(opts.offset) || 0)), lim],
    );
    return rows.map(toOrder);
  });
}

/* ---------------- Users ---------------- */

export async function listUsers(): Promise<Result<UserProfile[]>> {
  return run(async () => {
    await requireUser("owner");
    const rows = await q<{ id: number; name: string; username: string; role: Role; active: number; perms: string }>(
      "SELECT id, name, username, role, active, perms FROM users ORDER BY (role = 'owner') DESC, name",
    );
    return rows.map(toProfile);
  });
}

export async function createUser(input: { name: string; username: string; password: string; role: Role; perms: Perms }): Promise<Result<true>> {
  return run(async () => {
    await requireUser("owner");
    if (input.password.length < 6) throw new UserError("Password must be at least 6 characters.");
    if (!/^[a-zA-Z0-9._-]{3,30}$/.test(input.username.trim())) throw new UserError("Username must be 3-30 characters (a-z, 0-9, . _ -).");
    const hash = await bcrypt.hash(input.password, 10);
    const taken = await q("SELECT 1 FROM users WHERE lower(username) = lower($1)", [input.username.trim()]);
    if (taken.length) throw new UserError("This username is already taken.");
    await q("INSERT INTO users(id, name, username, password_hash, role, perms) VALUES ($6, $1, $2, $3, $4, $5)", [
      input.name.trim(),
      input.username.trim(),
      hash,
      input.role === "owner" ? "owner" : "cashier",
      JSON.stringify(input.role === "owner" ? {} : (input.perms ?? {})),
      newId(),
    ]);
    return true as const;
  });
}

export async function updateUser(uid: string, patch: { name: string; role: Role; active: boolean; perms: Perms; password?: string }): Promise<Result<true>> {
  return run(async () => {
    const me = await requireUser("owner");
    const self = me.uid === uid;
    // Maalik khud ko staff ya band nahi kar sakta (lock-out se bachao)
    const role = self ? "owner" : patch.role === "owner" ? "owner" : "cashier";
    const active = self ? true : !!patch.active;
    await q("UPDATE users SET name = $2, role = $3, active = $4, perms = $5 WHERE id = $1", [Number(uid), patch.name.trim(), role, active, JSON.stringify(role === "owner" ? {} : (patch.perms ?? {}))]);
    if (patch.password) {
      if (patch.password.length < 6) throw new UserError("Password must be at least 6 characters.");
      await q("UPDATE users SET password_hash = $2, failed_logins = 0, locked_until = NULL WHERE id = $1", [Number(uid), await bcrypt.hash(patch.password, 10)]);
    }
    if (!active) await q("DELETE FROM sessions WHERE user_id = $1", [Number(uid)]);
    return true as const;
  });
}

/** "Aaj" ki tareekh server (restaurant) ke waqt ke hisaab se */
export async function getToday(): Promise<Result<string>> {
  return run(async () => {
    return businessDay(await dayEnd());
  });
}

/* ---------------- Expenses ---------------- */

export type Expense = { id: string; day: string; category: string; note: string; amount: number; fromCash: boolean; createdBy: string; createdAt: string };

export async function listExpenses(from: string, to: string): Promise<Result<Expense[]>> {
  return run(async () => {
    const u = await requireUser();
    if (!can(u, "expenses") && !can(u, "dashboard")) throw new AuthError("You don't have permission for this");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new UserError("Invalid date.");
    const rows = await q<{ id: string; day: string; category: string; note: string; amount: number; from_cash: number; by_name: string | null; created_at: string }>(
      `SELECT CAST(e.id AS TEXT) AS id, e.day, e.category, e.note, e.amount, e.from_cash, u.name AS by_name, e.created_at
         FROM expenses e LEFT JOIN users u ON u.id = e.created_by
        WHERE e.day >= $1 AND e.day <= $2 ORDER BY e.day DESC, e.created_at DESC`,
      [from, to],
    );
    return rows.map((r) => ({ id: r.id, day: r.day, category: r.category, note: r.note, amount: Number(r.amount), fromCash: !!r.from_cash, createdBy: r.by_name ?? "", createdAt: new Date(r.created_at).toISOString() }));
  });
}

export async function addExpense(input: { day: string; category: string; note: string; amount: number; fromCash: boolean }): Promise<Result<true>> {
  return run(async () => {
    const u = await requireUser("expenses");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day)) throw new UserError("Invalid date.");
    const amount = Math.round(Number(input.amount) || 0);
    if (amount <= 0) throw new UserError("Enter the amount.");
    const category = String(input.category || "").trim().slice(0, 60);
    if (!category) throw new UserError("Choose a type of expense.");
    await q("INSERT INTO expenses(id, day, category, note, amount, created_by, from_cash) VALUES ($7, $1, $2, $3, $4, $5, $6)", [
      input.day,
      category,
      String(input.note || "").trim().slice(0, 200),
      amount,
      Number(u.uid),
      input.fromCash !== false,
      newId(),
    ]);
    return true as const;
  });
}

export async function deleteExpense(id: string): Promise<Result<true>> {
  return run(async () => {
    const u = await requireUser("expenses");
    // Staff sirf apna aaj ka kharcha hata sakta hai; maalik koi bhi
    const r = await q<{ created_by: number | null; day: string }>("SELECT created_by, day FROM expenses WHERE id = $1", [id]);
    if (!r[0]) throw new UserError("Expense not found.");
    const today = r[0].day === businessDay(await dayEnd());
    if (u.role !== "owner" && (r[0].created_by == null || Number(r[0].created_by) !== Number(u.uid) || !today)) throw new UserError("Only the owner can remove this expense.");
    await q("DELETE FROM expenses WHERE id = $1", [id]);
    return true as const;
  });
}

/* ---------------- Dues (udhar) ---------------- */

export type DueCustomerInput = { id?: number | null; name: string; phone: string };
export type DueCustomer = { id: number; name: string; phone: string | null; taken: number; received: number; balance: number; lastAt: string | null };
export type DueBill = { id: string; billNo: string | null; closedAt: string; total: number; due: number };
export type DuePayment = { id: string; amount: number; method: "cash" | "online"; note: string; createdBy: string; createdAt: string };

/** Har customer ka hisaab: udhar (void bills ke baghair), wasooli, baqi */
const DUE_SQL = `SELECT c.id, c.name, c.phone, coalesce(o.taken, 0) AS taken, coalesce(p.received, 0) AS received, max(coalesce(o.last, ''), coalesce(p.last, '')) AS last_at
  FROM customers c
  LEFT JOIN (SELECT due_customer_id, sum(due_amount) AS taken, max(closed_at) AS last FROM orders WHERE status = 'paid' AND due_amount > 0 GROUP BY 1) o ON o.due_customer_id = c.id
  LEFT JOIN (SELECT customer_id, sum(amount) AS received, max(created_at) AS last FROM due_payments GROUP BY 1) p ON p.customer_id = c.id`;

type DueRow = { id: number; name: string; phone: string | null; taken: number; received: number; last_at: string | null };
function toDue(r: DueRow): DueCustomer {
  const taken = Number(r.taken);
  const received = Number(r.received);
  return { id: Number(r.id), name: r.name, phone: r.phone, taken, received, balance: taken - received, lastAt: r.last_at ? new Date(r.last_at).toISOString() : null };
}

/** 0300-1234567, +92 300 1234567 aur 00923001234567 sab ek hi number */
function cleanPhone(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "").replace(/^(0092|92)(?=\d{10}$)/, "0").slice(0, 15);
}

const likeText = (v: string) => `%${v.replace(/[\\%_]/g, "\\$&")}%`;

/** Udhar kis ke naam: list se chuna hua customer, ya naya. Ghalat bande ke khate me kabhi khud se nahi jata. */
async function dueCustomer(c: Tx, input: DueCustomerInput | undefined): Promise<number> {
  if (input?.id) {
    const r = await c.query<{ id: number }>("SELECT id FROM customers WHERE id = $1", [Number(input.id)]);
    if (!r.rows[0]) throw new UserError("Customer not found.");
    return Number(r.rows[0].id);
  }
  const name = String(input?.name ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (!name) throw new UserError("Enter the customer's name for Due (udhar).");
  const phone = cleanPhone(input?.phone);
  if (phone) {
    const r = await c.query<{ id: number; name: string }>("SELECT id, name FROM customers WHERE phone = $1", [phone]);
    const x = r.rows[0];
    if (x && x.name.toLowerCase() !== name.toLowerCase()) throw new UserError(`This phone number belongs to ${x.name}. Choose them from the list.`);
    if (x) return Number(x.id);
  } else {
    const r = await c.query("SELECT 1 FROM customers WHERE lower(name) = lower($1)", [name]);
    if (r.rowCount) throw new UserError(`A customer named ${name} already exists. Choose them from the list, or add a phone number if this is someone else.`);
  }
  const r = await c.query<{ id: number }>("INSERT INTO customers(id, name, phone) VALUES ($3, $1, $2) RETURNING id", [name, phone || null, newId()]);
  return Number(r.rows[0].id);
}

/** Payment screen par naam ya phone likhte hi purane customer */
export async function searchCustomers(text: string): Promise<Result<DueCustomer[]>> {
  return run(async () => {
    await requireUser("dues");
    const t = String(text ?? "").trim().slice(0, 60);
    if (t.length < 2) return [];
    const digits = cleanPhone(t);
    const rows = await q<DueRow>(`${DUE_SQL} WHERE c.name LIKE $1 ESCAPE '\\' OR ($2 <> '' AND c.phone LIKE '%' || $2 || '%') ORDER BY c.name LIMIT 6`, [likeText(t), digits]);
    return rows.map(toDue);
  });
}

export async function listDues(): Promise<Result<DueCustomer[]>> {
  return run(async () => {
    await requireUser("dues");
    const rows = await q<DueRow>(`${DUE_SQL} WHERE o.taken IS NOT NULL OR p.received IS NOT NULL ORDER BY coalesce(o.taken, 0) - coalesce(p.received, 0) DESC, c.name`);
    return rows.map(toDue);
  });
}

/** Abhi tak ka kul baqi udhar (kisi ne zyada diya ho to woh doosron ke baqi me se kam nahi hota) */
export async function getDueTotal(): Promise<Result<{ total: number; customers: number }>> {
  return run(async () => {
    const u = await requireUser();
    if (!can(u, "dashboard") && !can(u, "dues")) throw new AuthError("You don't have permission for this");
    const r = await q<{ total: number; n: number }>(`SELECT coalesce(sum(taken - received), 0) AS total, count(*) AS n FROM (${DUE_SQL}) d WHERE taken > received`);
    return { total: Number(r[0].total), customers: Number(r[0].n) };
  });
}

export async function getDueCustomer(id: number): Promise<Result<{ customer: DueCustomer; bills: DueBill[]; payments: DuePayment[] }>> {
  return run(async () => {
    await requireUser("dues");
    const c = await q<DueRow>(`${DUE_SQL} WHERE c.id = $1`, [Number(id)]);
    if (!c[0]) throw new UserError("Customer not found.");
    const bills = await q<{ id: string; bill_no: string | null; closed_at: string; total: number; due_amount: number }>(
      "SELECT id, bill_no, closed_at, total, due_amount FROM orders WHERE due_customer_id = $1 AND status = 'paid' AND due_amount > 0 ORDER BY closed_at DESC LIMIT 500",
      [Number(id)],
    );
    const pays = await q<{ id: string; amount: number; method: "cash" | "online"; note: string; by_name: string | null; created_at: string }>(
      `SELECT CAST(d.id AS TEXT) AS id, d.amount, d.method, d.note, u.name AS by_name, d.created_at FROM due_payments d LEFT JOIN users u ON u.id = d.created_by
        WHERE d.customer_id = $1 ORDER BY d.created_at DESC LIMIT 500`,
      [Number(id)],
    );
    return {
      customer: toDue(c[0]),
      bills: bills.map((b) => ({ id: b.id, billNo: b.bill_no, closedAt: new Date(b.closed_at).toISOString(), total: Number(b.total), due: Number(b.due_amount) })),
      payments: pays.map((p) => ({ id: p.id, amount: Number(p.amount), method: p.method, note: p.note, createdBy: p.by_name ?? "", createdAt: new Date(p.created_at).toISOString() })),
    };
  });
}

export async function receiveDue(input: { customerId: number; amount: number; method: "cash" | "online"; note: string }): Promise<Result<true>> {
  return run(async () => {
    const u = await requireUser("dues");
    const amount = Math.round(Number(input.amount) || 0);
    if (amount <= 0) throw new UserError("Enter the amount received.");
    return tx(async (c) => {
      // Transaction: do jagah se ek saath wasooli ho to bhi baqi se zyada jama na ho
      const row = (await c.query<DueRow>(`${DUE_SQL} WHERE c.id = $1`, [Number(input.customerId)])).rows[0];
      if (!row) throw new UserError("Customer not found.");
      const d = toDue(row);
      if (amount > d.balance) throw new UserError(`Only Rs ${Math.max(0, d.balance).toLocaleString("en-US")} is due from ${d.name}.`);
      await c.query("INSERT INTO due_payments(id, customer_id, amount, method, note, created_by) VALUES ($6, $1, $2, $3, $4, $5)", [
        d.id,
        amount,
        input.method === "online" ? "online" : "cash",
        String(input.note ?? "").trim().slice(0, 200),
        Number(u.uid),
        newId(),
      ]);
      return true as const;
    });
  });
}

/** Ghalat likhi hui wasooli hatana: sirf maalik */
export async function deleteDuePayment(id: string): Promise<Result<true>> {
  return run(async () => {
    await requireUser("owner");
    const r = await q("DELETE FROM due_payments WHERE id = $1 RETURNING id", [id]);
    if (!r[0]) throw new UserError("Payment not found.");
    return true as const;
  });
}

/* ---------------- Cash closing (galla) ---------------- */

export type CashFigures = { cashSales: number; dueCash: number; expenses: number };
export type CashClosing = CashFigures & { day: string; opening: number; taken: number; expected: number; counted: number; note: string; by: string; at: string };

async function cashFigures(day: string): Promise<CashFigures> {
  const s = (await summaries(day, day))[0];
  const e = await q<{ amount: number }>("SELECT coalesce(sum(amount), 0) AS amount FROM expenses WHERE day = $1 AND from_cash = 1", [day]);
  return { cashSales: s?.cash ?? 0, dueCash: s?.dueReceivedCash ?? 0, expenses: Number(e[0].amount) };
}

async function closings(where: string, params: unknown[]): Promise<CashClosing[]> {
  const rows = await q<{
    day: string; opening: number; cash_sales: number; due_cash: number; expenses: number; taken: number; expected: number; counted: number; note: string; by_name: string | null; closed_at: string;
  }>(
    `SELECT k.day, k.opening, k.cash_sales, k.due_cash, k.expenses, k.taken, k.expected, k.counted, k.note, u.name AS by_name, k.closed_at
       FROM cash_closings k LEFT JOIN users u ON u.id = k.closed_by ${where}`,
    params,
  );
  return rows.map((r) => ({
    day: r.day, opening: r.opening, cashSales: r.cash_sales, dueCash: r.due_cash, expenses: r.expenses, taken: r.taken, expected: r.expected, counted: r.counted,
    note: r.note, by: r.by_name ?? "", at: new Date(r.closed_at).toISOString(),
  }));
}

/** Staff ko ginti save karne se pehle hisaab nahi dikhta (figures null), taake woh asal ginti likhe. */
export async function getClosing(day: string): Promise<Result<{ saved: CashClosing | null; figures: CashFigures | null; history: CashClosing[] }>> {
  return run(async () => {
    const u = await requireUser("closing");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new UserError("Invalid date.");
    const saved = (await closings("WHERE k.day = $1", [day]))[0] ?? null;
    const owner = u.role === "owner";
    return {
      saved,
      figures: owner || saved ? await cashFigures(day) : null,
      history: owner ? await closings("ORDER BY k.day DESC LIMIT 30", []) : [],
    };
  });
}

export async function saveClosing(input: { day: string; opening: number; taken: number; counted: number; note: string }): Promise<Result<true>> {
  return run(async () => {
    const u = await requireUser("closing");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day)) throw new UserError("Invalid date.");
    const owner = u.role === "owner";
    const today = businessDay(await dayEnd());
    if (input.day > today) throw new UserError("This day has not started yet.");
    if (!owner && input.day < addDays(today, -1)) throw new UserError("Only the owner can close an older day.");
    const [opening, taken, counted] = [input.opening, input.taken, input.counted].map((n) => Math.max(0, toRupees(n)));
    const f = await cashFigures(input.day);
    const expected = opening + f.cashSales + f.dueCash - f.expenses - taken;
    const r = await q(
      `INSERT INTO cash_closings (day, opening, cash_sales, due_cash, expenses, taken, expected, counted, note, closed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (day) DO UPDATE SET opening = $2, cash_sales = $3, due_cash = $4, expenses = $5, taken = $6, expected = $7, counted = $8, note = $9, closed_by = $10, closed_at = ${NOW}
         WHERE $11 RETURNING day`,
      [input.day, opening, f.cashSales, f.dueCash, f.expenses, taken, expected, counted, String(input.note ?? "").trim().slice(0, 300), Number(u.uid), owner],
    );
    if (!r[0]) throw new UserError("This day is already closed. Only the owner can change it.");
    return true as const;
  });
}

/* ---------------- Backup ---------------- */

export type BackupStatus = { last: string | null; error: string | null; copyDir: string | null };

export async function getBackupStatus(): Promise<Result<BackupStatus>> {
  return run(async () => {
    await requireUser("settings");
    return backupStatus();
  });
}


/* ---------------- Developer screen ---------------- */

export async function devStatus(): Promise<{ codeSet: boolean; open: boolean }> {
  return { codeSet: devCodeSet(), open: await isDev() };
}

export async function enterDeveloper(code: string): Promise<Result<true>> {
  return run(async () => {
    if (CLOUD) throw new UserError("The Developer screen is only on the restaurant PC.");
    await devLogin(String(code ?? ""));
    return true as const;
  });
}

export async function leaveDeveloper(): Promise<void> {
  await devLogout();
}

/* ---------------- App update (GitHub): sirf developer ---------------- */

export async function checkForUpdates(): Promise<Result<UpdateCheck>> {
  return run(async () => {
    await requireDev();
    return checkUpdates();
  });
}

/** Pehle backup; backup na bane to update nahi */
export async function startAppUpdate(): Promise<Result<true>> {
  return run(async () => {
    await requireDev();
    const c = await checkUpdates();
    if (c.blocked) throw new UserError(c.blocked);
    if (!c.updates.length) throw new UserError("The app is already up to date.");
    await backupNow();
    const b = await backupStatus();
    if (b.error) throw new UserError(`Backup failed, so the update was not started: ${b.error}`);
    startUpdate();
    return true as const;
  });
}
