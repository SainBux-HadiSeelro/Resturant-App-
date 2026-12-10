"use client";
import { doc, increment, type WriteBatch } from "firebase/firestore";
import { db } from "./firebase";
import { dayKey } from "./dates";
import type { Order } from "./types";

/** Bill ke payments ko method-wise rupees me badalta hai (cash me se wapsi minus). */
export function paymentSplit(o: Pick<Order, "payments" | "change">) {
  const s = { cash: 0, card: 0, jazzcash: 0, easypaisa: 0 };
  for (const p of o.payments ?? []) s[p.method] += p.amount;
  s.cash -= o.change ?? 0;
  return s;
}

/**
 * Bill paid hote hi us din ka dailySummary increment() se update.
 * Offline me bhi theek: sync par increments jud jate hain. sign = -1 void ke liye.
 * Order ke saath usi batch me likha jata hai, taake dono ek saath save hon (ya dono na hon).
 */
export function addSummaryToBatch(batch: WriteBatch, o: Order, closedAt: Date, sign: 1 | -1) {
  const k = dayKey(closedAt);
  const split = paymentSplit(o);
  const items: Record<string, ReturnType<typeof increment>> = {};
  const itemNames: Record<string, string> = {};
  for (const l of o.items) {
    items[l.itemId] = increment(sign * l.qty);
    itemNames[l.itemId] = l.name;
  }
  const data: Record<string, unknown> = {
    date: k,
    totalSales: increment(sign * o.total),
    billCount: increment(sign),
    dineIn: increment(o.type === "dine_in" ? sign * o.total : 0),
    takeaway: increment(o.type === "takeaway" ? sign * o.total : 0),
    discount: increment(sign * o.discount),
    cash: increment(sign * split.cash),
    card: increment(sign * split.card),
    jazzcash: increment(sign * split.jazzcash),
    easypaisa: increment(sign * split.easypaisa),
    items,
    itemNames,
  };
  if (sign === -1) {
    data.voidCount = increment(1);
    data.voidTotal = increment(o.total);
  }
  batch.set(doc(db(), "dailySummary", k), data, { merge: true });
}
