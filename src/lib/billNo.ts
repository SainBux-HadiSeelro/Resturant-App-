"use client";
import { get, set } from "idb-keyval";
import { billDay } from "./dates";

/**
 * Bill number laptop par banta hai: aaj ki date + IndexedDB me rakha local counter.
 * Format: YYMMDD-001. Roz 1 se shuru. Sirf counter laptop bill banata hai is liye takrav nahi.
 */
let chain: Promise<unknown> = Promise.resolve();

export function nextBillNo(now: Date = new Date()): Promise<string> {
  const day = billDay(now);
  const p = chain.then(async () => {
    const key = `billCounter:${day}`;
    const current = ((await get<number>(key)) ?? 0) + 1;
    await set(key, current);
    return `${day}-${String(current).padStart(3, "0")}`;
  });
  chain = p.catch(() => undefined);
  return p;
}
