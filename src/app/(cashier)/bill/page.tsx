"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Ban, Banknote, Smartphone, CheckCircle2, CircleCheckBig, Plus, Printer, Trash2, Wallet } from "lucide-react";
import { call, useOrder, useSettings } from "@/lib/hooks";
import { payOrder, voidOrder } from "@/server/actions";
import { computePayment, subtotalOf } from "@/lib/payment";
import { showError } from "@/lib/toast";
import { can } from "@/lib/perms";
import { rs, toRupees } from "@/lib/money";
import { useProfile } from "@/components/AuthProvider";
import { Receipt } from "@/components/Receipt";
import { PinDialog } from "@/components/PinDialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, Badge } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { PAY_CHOICES, PAY_METHODS, type Order, type PayMethod } from "@/lib/types";
import { cn } from "@/lib/cn";

export default function BillPage() {
  return (
    <Suspense fallback={null}>
      <BillScreen />
    </Suspense>
  );
}

function BillScreen() {
  const params = useSearchParams();
  const id = params.get("id");
  const { order, loaded } = useOrder(id);
  const profile = useProfile();
  const [justPaid, setJustPaid] = useState<{ order: Order; print: boolean } | null>(null);

  if (!profile) return null;
  if (justPaid) return <JustPaidScreen paid={justPaid.order} autoPrint={justPaid.print} />;
  if (!id || (loaded && !order)) {
    return (
      <div className="p-8 text-center text-stone-500">
        Bill not found. <Link className="text-orange-700 underline" href="/tables/">Tables</Link>
      </div>
    );
  }
  if (!order) return <div className="p-8 text-center text-stone-500">Loading…</div>;

  return order.status === "open" ? <PayScreen order={order} onPaid={setJustPaid} /> : <PaidScreen order={order} />;
}

function PaidScreen({ order: initial }: { order: Order }) {
  const profile = useProfile()!;
  const { settings } = useSettings();
  const [order, setOrder] = useState(initial);
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");
  const back = order.type === "takeaway" ? "/takeaway/" : "/tables/";
  return (
    <div className="mx-auto grid max-w-4xl gap-4 p-4 md:grid-cols-2">
      <div className="space-y-3">
        <Link href={back} className="inline-flex items-center gap-1 text-sm text-stone-600 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <h1 className="text-xl font-semibold">
          Bill {order.billNo}{" "}
          <Badge className={order.status === "paid" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}>
            {order.status === "paid" ? "Paid" : order.status === "void" ? "Void" : "Cancelled"}
          </Badge>
        </h1>
        {order.status === "void" && <p className="text-sm text-red-700">Reason: {order.voidReason}</p>}
        <p className="text-sm text-stone-500">A paid bill cannot be edited or deleted by the cashier.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Reprint
          </Button>
          {order.status === "paid" && can(profile, "voidBill") && (
            <Button variant="destructive" onClick={() => setVoidOpen(true)}>
              <Ban className="h-4 w-4" /> Void bill
            </Button>
          )}
        </div>
      </div>
      <Receipt order={order} settings={settings} />
      <Dialog open={voidOpen} onClose={() => setVoidOpen(false)} title={`Bill ${order.billNo} `}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim() || !profile) return;
            call(() => voidOrder(order.id, reason.trim())).then((r) => {
              if (r.ok) setOrder(r.data);
              else showError(r.error);
            });
            setVoidOpen(false);
          }}
        >
          <p className="text-sm text-stone-600">A voided bill is removed from sales but kept on record. A reason is required.</p>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. wrong item entered" required />
          <Button type="submit" variant="destructive" className="w-full" disabled={!reason.trim()}>
            Void
          </Button>
        </form>
      </Dialog>
    </div>
  );
}

type Row = { method: PayMethod; amount: string };

function PayScreen({ order, onPaid }: { order: Order; onPaid: (r: { order: Order; print: boolean }) => void }) {
  const profile = useProfile()!;
  const { settings } = useSettings();
  const [discMode, setDiscMode] = useState<"rs" | "pct">("rs");
  const [discInput, setDiscInput] = useState("");
  const [rows, setRows] = useState<Row[]>([{ method: "cash", amount: "" }]);
  const [acceptShort, setAcceptShort] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const subtotal = subtotalOf(order.items);
  const calc = useMemo(
    () =>
      computePayment(
        subtotal,
        {
          discountMode: discMode,
          discountValue: Number(discInput) || 0,
          payments: rows.map((r) => ({ method: r.method, amount: toRupees(r.amount) })),
          acceptShort: true, // tasdeeq neeche checkbox se
        },
        settings,
      ),
    [discInput, discMode, rows, subtotal, settings],
  );

  const needsShortOk = calc.short > 0 && calc.sum > 0;
  const canPay = !calc.error && !busy && (calc.short === 0 || (calc.sum > 0 && acceptShort) || calc.due === 0);

  function setRow(i: number, patch: Partial<Row>) {
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }
  function fillRemaining(i: number) {
    const others = rows.reduce((s, r, j) => (j === i ? s : s + (toRupees(r.amount) || 0)), 0);
    setRow(i, { amount: String(Math.max(0, calc.due - others)) });
  }

  function attemptPay(print: boolean) {
    if (!canPay) return;
    printReceipt.current = print;
    if (calc.finalDiscount > 0 && calc.overLimit && !can(profile, "discountNoLimit")) {
      setPinOpen(true);
      return;
    }
    doPay();
  }

  const printReceipt = useRef(true);
  async function doPay(pin?: string): Promise<string | null> {
    setBusy(true);
    const r = await call(() =>
      payOrder(order.id, {
        discountMode: discMode,
        discountValue: Number(discInput) || 0,
        payments: calc.payments,
        acceptShort,
        pin,
      }),
    );
    setBusy(false);
    if (!r.ok) {
      if (!pin) showError(r.error);
      return r.error;
    }
    setPinOpen(false);
    onPaid({ order: r.data, print: printReceipt.current });
    return null;
  }

  const preview: Order = {
    ...order,
    subtotal,
    discount: calc.finalDiscount,
    total: subtotal - calc.finalDiscount,
    payments: calc.payments,
    received: calc.sum,
    change: calc.change,
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-4 p-4 md:grid-cols-[1fr_auto]">
      <div className="space-y-4">
        <Link href={`/order/?id=${order.id}`} className="inline-flex items-center gap-1 text-sm text-stone-600 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to order
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>
              <Wallet className="h-5 w-5 text-orange-500" /> {order.type === "takeaway" ? "Takeaway" : `Table ${order.tableName ?? order.table}`} · Payment
            </CardTitle>
            <span className="rounded-xl bg-orange-50 px-3 py-1 text-lg font-bold text-orange-700">{rs(subtotal)}</span>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <Label>Discount</Label>
              <div className="flex gap-2">
                <Input inputMode="numeric" value={discInput} onChange={(e) => setDiscInput(e.target.value.replace(/[^\d]/g, ""))} placeholder="0" />
                <div className="flex overflow-hidden rounded-lg ring-1 ring-stone-300">
                  {(["rs", "pct"] as const).map((m) => (
                    <button key={m} className={cn("px-4", discMode === m ? "bg-stone-900 text-white" : "bg-white")} onClick={() => setDiscMode(m)}>
                      {m === "rs" ? "Rs" : "%"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1 text-xs text-stone-500">
                Limit: {settings.discountLimitType === "rs" ? rs(settings.discountLimitValue) : `${settings.discountLimitValue}%`}. Above this, the owner&apos;s PIN is required.
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label className="mb-0">Payment received</Label>
                <span className="text-sm text-stone-500">Due: <b className="text-stone-900">{rs(calc.due)}</b></span>
              </div>
              <div className="space-y-2">
                {rows.map((r, i) => (
                  <div key={i} className="flex gap-2">
                    <div className="flex shrink-0 overflow-hidden rounded-xl ring-1 ring-stone-200" role="radiogroup" aria-label="Payment method">
                      {PAY_CHOICES.map((m) => {
                        const Icon = m === "cash" ? Banknote : Smartphone;
                        const on = r.method === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => setRow(i, { method: m })}
                            className={cn(
                              "flex items-center gap-1.5 px-3 text-sm font-medium transition-colors",
                              on ? (m === "cash" ? "bg-emerald-600 text-white" : "bg-sky-600 text-white") : "bg-white text-stone-600 hover:bg-stone-50",
                            )}
                          >
                            <Icon className="h-5 w-5" /> {PAY_METHODS[m]}
                          </button>
                        );
                      })}
                    </div>
                    <Input inputMode="numeric" value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value.replace(/[^\d]/g, "") })} placeholder="Amount" />
                    <Button variant="secondary" onClick={() => fillRemaining(i)} title="Fill remaining amount">
                      Full
                    </Button>
                    {rows.length > 1 && (
                      <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => setRows((rs_) => rs_.filter((_, j) => j !== i))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setRows((r) => [...r, { method: r.some((x) => x.method === "cash") ? "online" : "cash", amount: "" }])}>
                  <Plus className="h-4 w-4" /> Split payment
                </Button>
                {rows.length === 1 && rows[0].method === "cash" &&
                  [500, 1000, 2000, 5000].filter((n) => n >= calc.due).slice(0, 3).map((n) => (
                    <Button key={n} variant="outline" size="sm" onClick={() => setRow(0, { amount: String(n) })}>
                      Rs {n.toLocaleString()}
                    </Button>
                  ))}
              </div>
            </div>

            <div className="space-y-1 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200/70">
              <Line l="Subtotal" r={rs(subtotal)} />
              {calc.manual > 0 && <Line l="Discount" r={`- ${rs(calc.manual)}`} />}
              {calc.short > 0 && calc.sum > 0 && <Line l="Short paid (as discount)" r={`- ${rs(calc.short)}`} className="text-amber-700" />}
              <Line l="Received" r={rs(calc.sum)} />
              {calc.change > 0 && <Line l="Change" r={rs(calc.change)} className="text-2xl font-bold text-emerald-700" />}
            </div>

            {calc.error && calc.sum > 0 && <p className="text-sm text-red-600">{calc.error}</p>}
            {needsShortOk && (
              <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" className="mt-1" checked={acceptShort} onChange={(e) => setAcceptShort(e.target.checked)} />
                Customer paid {rs(calc.short)} less. Record the remainder as discount and close the bill.
              </label>
            )}
            {calc.finalDiscount > 0 && calc.overLimit && !can(profile, "discountNoLimit") && (
              <p className="text-sm text-amber-700">Discount is above the limit: the owner&apos;s PIN will be required.</p>
            )}

            {order.billPrintedAt && (
              <p className="rounded-lg bg-sky-50 p-2 text-sm text-sky-900">
                Bill {order.billNo} was already given to the customer
                {order.billPrintedTotal !== subtotal ? ` (it showed ${rs(order.billPrintedTotal ?? 0)}; items changed since)` : ""}.
              </p>
            )}
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button size="lg" disabled={!canPay || (calc.sum === 0 && calc.due > 0)} onClick={() => attemptPay(true)}>
                <Printer className="h-5 w-5" /> Paid + Print receipt
              </Button>
              <Button size="lg" variant="outline" disabled={!canPay || (calc.sum === 0 && calc.due > 0)} onClick={() => attemptPay(false)} title="Mark paid without printing">
                <CheckCircle2 className="h-5 w-5" /> Paid only
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="hidden md:block">
        <p className="mb-2 text-center text-xs text-stone-500">Receipt preview</p>
        <Receipt order={{ ...preview, billNo: order.billNo ?? "—" }} settings={settings} preview />
      </div>
      <PinDialog
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        reason={`Discount ${rs(calc.finalDiscount)} is above the limit (${rs(calc.limit)}).`}
        onSubmit={(pin) => doPay(pin)}
      />
    </div>
  );
}

/** Paid hote hi print (kiosk-printing me bina popup), phir wapis tables/takeaway */
function JustPaidScreen({ paid, autoPrint }: { paid: Order; autoPrint: boolean }) {
  const router = useRouter();
  const { settings } = useSettings();
  const backHref = paid.type === "takeaway" ? "/takeaway/" : "/tables/";
  useEffect(() => {
    if (!autoPrint) return;
    const t = setTimeout(() => window.print(), 100);
    return () => clearTimeout(t);
  }, [autoPrint]);
  // Bill paid = table free: thori der baad khud wapis tables par
  const [left, setLeft] = useState<number | null>(paid.change > 0 ? 10 : 5);
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) {
      router.push(backHref);
      return;
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left, router, backHref]);
  return (
    <div className="mx-auto max-w-md space-y-4 p-4 text-center">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-lg shadow-emerald-500/40">
        <CircleCheckBig className="h-9 w-9" />
      </span>
      <p className="text-2xl font-bold text-emerald-700">Bill {paid.billNo} paid</p>
      {paid.change > 0 && <p className="text-3xl font-bold">Change: {rs(paid.change)}</p>}
      <p className="text-sm text-stone-600">
        {paid.type === "takeaway" ? "Order closed." : `Table ${paid.tableName ?? ""} is now free.`}
        {left !== null && left > 0 && <> Going back in {left}s… <button className="underline" onClick={() => setLeft(null)}>Stay here</button></>}
      </p>
      <div className="flex justify-center gap-2">
        <Button variant="outline" onClick={() => { setLeft(null); window.print(); }}>
          <Printer className="h-4 w-4" /> {autoPrint ? "Reprint" : "Print receipt"}
        </Button>
        <Button size="lg" onClick={() => router.push(backHref)}>
          OK, next order
        </Button>
      </div>
      <Receipt order={paid} settings={settings} />
    </div>
  );
}

function Line({ l, r, className }: { l: string; r: string; className?: string }) {
  return (
    <div className={cn("flex justify-between", className)}>
      <span>{l}</span>
      <span>{r}</span>
    </div>
  );
}
