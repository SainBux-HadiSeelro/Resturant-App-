import { toRupees } from "./money";
import type { OrderLine, Payment, Settings } from "./types";

export function subtotalOf(items: OrderLine[]) {
  return items.reduce((s, l) => s + l.price * l.qty, 0);
}

export interface PayInput {
  discountMode: "rs" | "pct";
  discountValue: number;
  payments: Payment[];
  acceptShort: boolean;
}

/**
 * Bill ka hisaab. Browser (preview) aur server (asli save) dono yahi function chalate hain.
 * Total = Mila + Discount. Kam paise discount me jate hain. Wapsi sirf cash me.
 */
export function computePayment(subtotal: number, input: PayInput, settings: Pick<Settings, "discountLimitType" | "discountLimitValue">) {
  const v = Math.max(0, Number(input.discountValue) || 0);
  const manual = Math.min(subtotal, toRupees(input.discountMode === "rs" ? v : (subtotal * Math.min(v, 100)) / 100));
  const due = subtotal - manual;
  const payments: Payment[] = input.payments.map((p) => ({ method: p.method, amount: Math.max(0, toRupees(p.amount)) })).filter((p) => p.amount > 0);
  const sum = payments.reduce((s, p) => s + p.amount, 0);
  const nonCash = payments.filter((p) => p.method !== "cash").reduce((s, p) => s + p.amount, 0);
  const cash = sum - nonCash;
  let error: string | null = null;
  if (nonCash > due) error = "Card/online raqam bill se zyada nahi ho sakti.";
  const change = sum > due ? sum - due : 0;
  const short = sum < due ? due - sum : 0;
  if (!error && change > cash) error = "Wapsi sirf cash me ho sakti hai.";
  if (!error && short > 0 && due > 0 && sum === 0) error = "Kitne paise mile, likhein.";
  if (!error && short > 0 && sum > 0 && !input.acceptShort) error = "Kam paise discount me likhne ki tasdeeq karein.";
  const finalDiscount = manual + short;
  const limit = settings.discountLimitType === "rs" ? settings.discountLimitValue : toRupees((subtotal * settings.discountLimitValue) / 100);
  return {
    manual,
    due,
    payments,
    sum,
    change,
    short,
    error,
    finalDiscount,
    total: subtotal - finalDiscount,
    limit,
    overLimit: finalDiscount > limit,
  };
}
