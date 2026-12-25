import "server-only";
import { DEFAULT_SETTINGS, type Order, type Settings } from "@/lib/types";
import { q } from "./db";

export const ORDER_COLS = `id, bill_no, type, table_id, table_name, status, items, subtotal, discount, short_paid, total,
  payments, received, change, created_at, closed_at, created_by, created_by_name, closed_by, void_reason, voided_at, voided_by,
  bill_printed_at, bill_printed_total, bill_floor, due_amount, due_customer_id,
  (SELECT cu.name FROM customers cu WHERE cu.id = orders.due_customer_id) AS due_customer_name`;

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

/** Database me JSON text ki shakal me hai */
export function json<T>(v: unknown, fallback: T): T {
  if (v == null || v === "") return fallback;
  if (typeof v !== "string") return v as T;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

export function toOrder(r: Row): Order {
  return {
    id: String(r.id),
    billNo: (r.bill_no as string) ?? null,
    billPrintedAt: iso(r.bill_printed_at),
    billPrintedTotal: r.bill_printed_total == null ? null : Number(r.bill_printed_total),
    billFloor: r.bill_floor == null ? null : Number(r.bill_floor),
    type: r.type as Order["type"],
    table: (r.table_id as number) ?? null,
    tableName: (r.table_name as string) ?? null,
    status: r.status as Order["status"],
    items: json<Order["items"]>(r.items, []),
    subtotal: Number(r.subtotal),
    discount: Number(r.discount),
    shortPaid: Number(r.short_paid),
    total: Number(r.total),
    payments: json<Order["payments"]>(r.payments, []),
    received: Number(r.received),
    change: Number(r.change),
    dueAmount: Number(r.due_amount ?? 0),
    dueCustomerId: r.due_customer_id == null ? null : Number(r.due_customer_id),
    dueCustomerName: (r.due_customer_name as string) ?? null,
    createdAt: iso(r.created_at)!,
    closedAt: iso(r.closed_at),
    createdBy: r.created_by == null ? null : String(r.created_by),
    createdByName: (r.created_by_name as string) ?? "",
    closedBy: r.closed_by == null ? null : String(r.closed_by),
    voidReason: (r.void_reason as string) ?? null,
    voidedAt: iso(r.voided_at),
    voidedBy: r.voided_by == null ? null : String(r.voided_by),
  };
}

/** "Day ends at": 0 (raat 12) se 11 tak */
export function cleanHour(v: unknown): number {
  const n = Math.trunc(Number(v));
  return n >= 0 && n <= 11 ? n : 0;
}

export async function loadSettings(): Promise<Settings> {
  const rows = await q<{ value: string }>("SELECT value FROM settings WHERE key = 'main'");
  const s = { ...DEFAULT_SETTINGS, ...json<Partial<Settings>>(rows[0]?.value, {}) };
  return { ...s, dayEndHour: cleanHour(s.dayEndHour) };
}
