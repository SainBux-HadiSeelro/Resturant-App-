"use client";
import { getSummaryRange } from "@/server/actions";
import { usePoll } from "./hooks";
import type { DailySummary } from "./types";

export const EMPTY_SUMMARY = (date: string): DailySummary => ({
  date,
  totalSales: 0,
  billCount: 0,
  dineIn: 0,
  takeaway: 0,
  discount: 0,
  cash: 0,
  card: 0,
  jazzcash: 0,
  easypaisa: 0,
  online: 0,
  cashBills: 0,
  onlineBills: 0,
  voidCount: 0,
  voidTotal: 0,
  dueGiven: 0,
  dueBills: 0,
  dueReceivedCash: 0,
  dueReceivedOnline: 0,
  itemsCost: 0,
  expenses: 0,
  items: {},
  itemNames: {},
});

/** Daily breakdown (har 5 second taaza: live sale) */
export function useSummaryRange(from: string, to: string, intervalMs = 5000) {
  const r = usePoll(() => getSummaryRange(from, to), `sum:${from}:${to}`, intervalMs);
  return r.data ?? [];
}

export function mergeSummaries(list: DailySummary[], label = "range"): DailySummary {
  const m = EMPTY_SUMMARY(label);
  for (const s of list) {
    for (const k of ["totalSales", "billCount", "dineIn", "takeaway", "discount", "cash", "card", "jazzcash", "easypaisa", "online", "cashBills", "onlineBills", "voidCount", "voidTotal", "dueGiven", "dueBills", "dueReceivedCash", "dueReceivedOnline", "itemsCost", "expenses"] as const) {
      m[k] += s[k] ?? 0;
    }
    for (const [id, q] of Object.entries(s.items ?? {})) m.items[id] = (m.items[id] ?? 0) + q;
    Object.assign(m.itemNames!, s.itemNames ?? {});
  }
  return m;
}
