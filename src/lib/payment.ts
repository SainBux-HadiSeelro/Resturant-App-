import { toRupees } from "./money";
import type { OrderLine, Payment, Settings } from "./types";
import { PAY_METHODS } from "./types";

export function subtotalOf(items: OrderLine[]) {
  return items.reduce((s, l) => s + l.price * l.qty, 0);
}

export interface PayInput {
  discountMode: "rs" | "pct";
  discountValue: number;
  payments: Payment[];
  acceptShort: boolean;
  /** Baqi raqam udhar (Due) me: discount nahi banti, customer ke naam rehti hai */
  credit?: boolean;
}

/**
 * Bill ka hisaab. Browser (preview) aur server (asli save) dono yahi function chalate hain.
 * Total = Mila + Udhar. Kam paise discount me jate hain, ya udhar ho to customer ke naam. Wapsi sirf cash me.
 */
export function computePayment(subtotal: number, input: PayInput, settings: Pick<Settings, "discountLimitType" | "discountLimitValue">) {
  const v = Math.max(0, Number(input.discountValue) || 0);
  const manual = Math.min(subtotal, toRupees(input.discountMode === "rs" ? v : (subtotal * Math.min(v, 100)) / 100));
  const due = subtotal - manual;
  const payments: Payment[] = input.payments
    .map((p) => ({ method: p.method, amount: Math.max(0, toRupees(p.amount)) }))
    .filter((p) => p.amount > 0 && p.method in PAY_METHODS);
  const sum = payments.reduce((s, p) => s + p.amount, 0);
  const nonCash = payments.filter((p) => p.method !== "cash").reduce((s, p) => s + p.amount, 0);
  const cash = sum - nonCash;
  let error: string | null = null;
  if (nonCash > due) error = "Card/online amount cannot exceed the bill.";
  const change = sum > due ? sum - due : 0;
  const unpaid = sum < due ? due - sum : 0;
  const credit = input.credit ? unpaid : 0;
  const short = unpaid - credit;
  if (!error && change > cash) error = "Change can only be given in cash.";
  if (!error && short > 0 && due > 0 && sum === 0) error = "Enter the amount received.";
  if (!error && short > 0 && sum > 0 && !input.acceptShort) error = "Confirm recording the short payment as discount.";
  const finalDiscount = manual + short;
  const limit = settings.discountLimitType === "rs" ? settings.discountLimitValue : toRupees((subtotal * settings.discountLimitValue) / 100);
  return {
    manual,
    due,
    payments,
    sum,
    change,
    short,
    credit,
    error,
    finalDiscount,
    total: subtotal - finalDiscount,
    limit,
    overLimit: finalDiscount > limit,
  };
}
