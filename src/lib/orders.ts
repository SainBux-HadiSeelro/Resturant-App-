"use client";
import { collection, doc, setDoc, updateDoc, writeBatch, Timestamp } from "firebase/firestore";
import { db } from "./firebase";
import { trackWrite } from "./sync";
import { addSummaryToBatch } from "./summary";
import type { Order, OrderLine, Payment, UserProfile } from "./types";

export const ordersCol = () => collection(db(), "orders");

export function subtotalOf(items: OrderLine[]) {
  return items.reduce((s, l) => s + l.price * l.qty, 0);
}

/** Naya order. Document ID client par banti hai, is liye offline bhi ID foran mil jati hai. Write await nahi hoti. */
export function createOrder(
  opts: { type: Order["type"]; table: number | null; tableName: string | null; items?: OrderLine[] },
  user: UserProfile,
): string {
  const ref = doc(ordersCol());
  const items = opts.items ?? [];
  const sub = subtotalOf(items);
  const order: Omit<Order, "id"> = {
    billNo: null,
    type: opts.type,
    table: opts.type === "dine_in" ? opts.table : null,
    tableName: opts.type === "dine_in" ? opts.tableName : null,
    status: "open",
    items,
    subtotal: sub,
    discount: 0,
    shortPaid: 0,
    total: sub,
    payments: [],
    received: 0,
    change: 0,
    createdAt: Timestamp.now(),
    closedAt: null,
    createdBy: user.uid,
    createdByName: user.name,
    closedBy: null,
    voidReason: null,
    voidedAt: null,
    voidedBy: null,
  };
  trackWrite(setDoc(ref, order), "createOrder");
  return ref.id;
}

export function setOrderItems(orderId: string, items: OrderLine[]) {
  const sub = subtotalOf(items);
  trackWrite(updateDoc(doc(db(), "orders", orderId), { items, subtotal: sub, total: sub }), "setItems");
}

export function moveOrderTable(orderId: string, table: number, tableName: string) {
  trackWrite(updateDoc(doc(db(), "orders", orderId), { table, tableName }), "moveTable");
}

export function cancelOrder(orderId: string) {
  trackWrite(updateDoc(doc(db(), "orders", orderId), { status: "cancelled", closedAt: Timestamp.now() }), "cancel");
}

export interface PayInput {
  billNo: string;
  discount: number;
  shortPaid: number;
  payments: Payment[];
  received: number;
  change: number;
}

/** Bill paid: status paid + dailySummary increment. Paid ke baad cashier edit nahi kar sakta. */
export function payOrder(order: Order, pay: PayInput, user: UserProfile): Order {
  const now = new Date();
  const closedAt = Timestamp.fromDate(now);
  const subtotal = subtotalOf(order.items);
  const total = subtotal - pay.discount;
  const patch = {
    billNo: pay.billNo,
    status: "paid" as const,
    subtotal,
    discount: pay.discount,
    shortPaid: pay.shortPaid,
    total,
    payments: pay.payments,
    received: pay.received,
    change: pay.change,
    closedAt,
    closedBy: user.uid,
  };
  const paid: Order = { ...order, ...patch };
  const batch = writeBatch(db());
  batch.update(doc(db(), "orders", order.id), patch);
  addSummaryToBatch(batch, paid, now, 1);
  trackWrite(batch.commit(), "payOrder");
  return paid;
}

/** Sirf maalik (ya jise voidBill ki ijazat ho), wajah ke saath. Bill delete kabhi nahi hota. */
export function voidOrder(order: Order, reason: string, user: UserProfile) {
  if (order.status !== "paid" || !order.closedAt) return;
  const batch = writeBatch(db());
  batch.update(doc(db(), "orders", order.id), {
    status: "void",
    voidReason: reason,
    voidedAt: Timestamp.now(),
    voidedBy: user.uid,
  });
  addSummaryToBatch(batch, order, order.closedAt.toDate(), -1);
  trackWrite(batch.commit(), "voidOrder");
}

export function toOrder(id: string, data: Record<string, unknown>): Order {
  const defaults = { shortPaid: 0, tableName: null, createdByName: "", closedBy: null, voidedAt: null, voidedBy: null, payments: [], items: [] };
  return { ...defaults, ...(data as Omit<Order, "id">), id };
}
