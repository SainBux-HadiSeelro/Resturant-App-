/** Paise hamesha integer rupees me. */
export function toRupees(n: unknown): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? v : 0;
}

export function rs(n: number): string {
  return "Rs " + toRupees(n).toLocaleString("en-US");
}

/** Receipt ke liye bina "Rs" ke */
export function num(n: number): string {
  return toRupees(n).toLocaleString("en-US");
}
