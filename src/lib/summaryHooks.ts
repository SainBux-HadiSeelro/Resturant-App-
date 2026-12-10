"use client";
import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "./firebase";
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
  voidCount: 0,
  voidTotal: 0,
  items: {},
  itemNames: {},
});

export function useDaySummary(date: string) {
  const [s, setS] = useState<DailySummary>(EMPTY_SUMMARY(date));
  useEffect(
    () => onSnapshot(doc(db(), "dailySummary", date), (d) => setS({ ...EMPTY_SUMMARY(date), ...(d.data() as Partial<DailySummary>) }), () => {}),
    [date],
  );
  return s;
}

/** Dashboard/report sirf dailySummary padhte hain (har din = 1 read), saare bills nahi. */
export function useSummaryRange(from: string, to: string) {
  const [list, setList] = useState<DailySummary[]>([]);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db(), "dailySummary"), where("date", ">=", from), where("date", "<=", to), orderBy("date")),
        (s) => setList(s.docs.map((d) => ({ ...EMPTY_SUMMARY(d.id), ...(d.data() as Partial<DailySummary>) }))),
        () => {},
      ),
    [from, to],
  );
  return list;
}

export function mergeSummaries(list: DailySummary[], label = "range"): DailySummary {
  const m = EMPTY_SUMMARY(label);
  for (const s of list) {
    for (const k of ["totalSales", "billCount", "dineIn", "takeaway", "discount", "cash", "card", "jazzcash", "easypaisa", "voidCount", "voidTotal"] as const) {
      m[k] += s[k] ?? 0;
    }
    for (const [id, q] of Object.entries(s.items ?? {})) m.items[id] = (m.items[id] ?? 0) + q;
    Object.assign(m.itemNames!, s.itemNames ?? {});
  }
  return m;
}
