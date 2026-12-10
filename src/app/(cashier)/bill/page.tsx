"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Plus, Printer, Trash2 } from "lucide-react";
import { useOrder, useSettings } from "@/lib/hooks";
import { payOrder, subtotalOf, voidOrder } from "@/lib/orders";
import { nextBillNo } from "@/lib/billNo";
import { can } from "@/lib/perms";
import { rs, toRupees } from "@/lib/money";
import { useProfile } from "@/components/AuthProvider";
import { Receipt } from "@/components/Receipt";
import { PinDialog } from "@/components/PinDialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, Badge } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { PAY_METHODS, type Order, type PayMethod, type Payment } from "@/lib/types";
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
  const [justPaid, setJustPaid] = useState<Order | null>(null);

  if (!profile) return null;
  if (justPaid) return <JustPaidScreen paid={justPaid} />;
  if (!id || (loaded && !order)) {
    return (
      <div className="p-8 text-center text-stone-500">
        Bill nahi mila. <Link className="text-orange-700 underline" href="/tables/">Tables</Link>
      </div>
    );
  }
  if (!order) return <div className="p-8 text-center text-stone-500">Load ho raha hai…</div>;

  return order.status === "open" ? <PayScreen order={order} onPaid={setJustPaid} /> : <PaidScreen order={order} />;
}

function PaidScreen({ order }: { order: Order }) {
  const profile = useProfile()!;
  const { settings } = useSettings();
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");
  const back = order.type === "takeaway" ? "/takeaway/" : "/tables/";
  return (
    <div className="mx-auto grid max-w-4xl gap-4 p-4 md:grid-cols-2">
      <div className="space-y-3">
        <Link href={back} className="inline-flex items-center gap-1 text-sm text-stone-600 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Wapis
        </Link>
        <h1 className="text-xl font-semibold">
          Bill {order.billNo}{" "}
          <Badge className={order.status === "paid" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}>
            {order.status === "paid" ? "Paid" : order.status === "void" ? "Void" : "Cancelled"}
          </Badge>
        </h1>
        {order.status === "void" && <p className="text-sm text-red-700">Wajah: {order.voidReason}</p>}
        <p className="text-sm text-stone-500">Paid bill cashier edit ya delete nahi kar sakta.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Dobara print
          </Button>
          {order.status === "paid" && can(profile, "voidBill") && (
            <Button variant="destructive" onClick={() => setVoidOpen(true)}>
              Bill void karein
            </Button>
          )}
        </div>
      </div>
      <Receipt order={order} settings={settings} />
      <Dialog open={voidOpen} onClose={() => setVoidOpen(false)} title={`Bill ${order.billNo} void karein`}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim() || !profile) return;
            voidOrder(order, reason.trim(), profile);
            setVoidOpen(false);
          }}
        >
          <p className="text-sm text-stone-600">Void bill sale se nikal jayega lekin record me rahega. Wajah likhna zaroori hai.</p>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Jaise: ghalat item likha gaya" required />
          <Button type="submit" variant="destructive" className="w-full" disabled={!reason.trim()}>
            Void karein
          </Button>
        </form>
      </Dialog>
    </div>
  );
}

type Row = { method: PayMethod; amount: string };

function PayScreen({ order, onPaid }: { order: Order; onPaid: (o: Order) => void }) {
  const profile = useProfile()!;
  const { settings } = useSettings();
  const [discMode, setDiscMode] = useState<"rs" | "pct">("rs");
  const [discInput, setDiscInput] = useState("");
  const [rows, setRows] = useState<Row[]>([{ method: "cash", amount: "" }]);
  const [acceptShort, setAcceptShort] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const subtotal = subtotalOf(order.items);
  const calc = useMemo(() => {
    const v = Math.max(0, Number(discInput) || 0);
    const manual = Math.min(subtotal, toRupees(discMode === "rs" ? v : (subtotal * Math.min(v, 100)) / 100));
    const due = subtotal - manual;
    const payments: Payment[] = rows.map((r) => ({ method: r.method, amount: Math.max(0, toRupees(r.amount)) })).filter((p) => p.amount > 0);
    const sum = payments.reduce((s, p) => s + p.amount, 0);
    const nonCash = payments.filter((p) => p.method !== "cash").reduce((s, p) => s + p.amount, 0);
    const cash = sum - nonCash;
    let error: string | null = null;
    if (nonCash > due) error = "Card/online raqam bill se zyada nahi ho sakti.";
    const change = sum > due ? sum - due : 0;
    const short = sum < due ? due - sum : 0;
    if (!error && change > cash) error = "Wapsi sirf cash me ho sakti hai.";
    const finalDiscount = manual + short;
    const limit = settings.discountLimitType === "rs" ? settings.discountLimitValue : toRupees((subtotal * settings.discountLimitValue) / 100);
    return { manual, due, payments, sum, change, short, error, finalDiscount, limit, overLimit: finalDiscount > limit };
  }, [discInput, discMode, rows, subtotal, settings]);

  const needsShortOk = calc.short > 0 && calc.sum > 0;
  const canPay = !calc.error && !busy && (calc.short === 0 || (calc.sum > 0 && acceptShort) || calc.due === 0);

  function setRow(i: number, patch: Partial<Row>) {
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }
  function fillRemaining(i: number) {
    const others = rows.reduce((s, r, j) => (j === i ? s : s + (toRupees(r.amount) || 0)), 0);
    setRow(i, { amount: String(Math.max(0, calc.due - others)) });
  }

  function attemptPay() {
    if (!canPay) return;
    if (calc.finalDiscount > 0 && calc.overLimit && !can(profile, "discountNoLimit")) {
      setPinOpen(true);
      return;
    }
    doPay();
  }

  async function doPay() {
    setBusy(true);
    const billNo = await nextBillNo();
    const paid = payOrder(
      order,
      {
        billNo,
        discount: calc.finalDiscount,
        shortPaid: calc.short,
        payments: calc.payments,
        received: calc.sum,
        change: calc.change,
      },
      profile,
    );
    onPaid(paid);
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
          <ArrowLeft className="h-4 w-4" /> Order par wapis
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>{order.type === "takeaway" ? "Takeaway" : `Table ${order.tableName ?? order.table}`} · Payment</CardTitle>
            <span className="text-lg font-semibold">{rs(subtotal)}</span>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <Label>Discount (riyayat)</Label>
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
                Had: {settings.discountLimitType === "rs" ? rs(settings.discountLimitValue) : `${settings.discountLimitValue}%`}. Is se zyada par maalik ka PIN lagega.
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label className="mb-0">Payment: kitne mile?</Label>
                <span className="text-sm text-stone-500">Dena hai: <b className="text-stone-900">{rs(calc.due)}</b></span>
              </div>
              <div className="space-y-2">
                {rows.map((r, i) => (
                  <div key={i} className="flex gap-2">
                    <Select className="w-36 shrink-0" value={r.method} onChange={(e) => setRow(i, { method: e.target.value as PayMethod })}>
                      {Object.entries(PAY_METHODS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                    <Input inputMode="numeric" value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value.replace(/[^\d]/g, "") })} placeholder="Raqam" />
                    <Button variant="secondary" onClick={() => fillRemaining(i)} title="Baqi poori raqam">
                      Poora
                    </Button>
                    {rows.length > 1 && (
                      <Button variant="ghost" size="icon" aria-label="Hatayein" onClick={() => setRows((rs_) => rs_.filter((_, j) => j !== i))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setRows((r) => [...r, { method: r.some((x) => x.method === "cash") ? "card" : "cash", amount: "" }])}>
                  <Plus className="h-4 w-4" /> Mix (doosra hissa)
                </Button>
                {rows.length === 1 && rows[0].method === "cash" &&
                  [500, 1000, 2000, 5000].filter((n) => n >= calc.due).slice(0, 3).map((n) => (
                    <Button key={n} variant="outline" size="sm" onClick={() => setRow(0, { amount: String(n) })}>
                      Rs {n.toLocaleString()}
                    </Button>
                  ))}
              </div>
            </div>

            <div className="space-y-1 rounded-lg bg-stone-50 p-3">
              <Line l="Subtotal" r={rs(subtotal)} />
              {calc.manual > 0 && <Line l="Discount" r={`- ${rs(calc.manual)}`} />}
              {calc.short > 0 && calc.sum > 0 && <Line l="Paise kam (discount me)" r={`- ${rs(calc.short)}`} className="text-amber-700" />}
              <Line l="Mila" r={rs(calc.sum)} />
              {calc.change > 0 && <Line l="Wapsi" r={rs(calc.change)} className="text-2xl font-bold text-emerald-700" />}
            </div>

            {calc.error && <p className="text-sm text-red-600">{calc.error}</p>}
            {needsShortOk && (
              <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" className="mt-1" checked={acceptShort} onChange={(e) => setAcceptShort(e.target.checked)} />
                Customer ne {rs(calc.short)} kam diye. Baqi raqam discount me likh kar bill band karein.
              </label>
            )}
            {calc.finalDiscount > 0 && calc.overLimit && !can(profile, "discountNoLimit") && (
              <p className="text-sm text-amber-700">Discount had se zyada hai: print par maalik ka PIN mangega.</p>
            )}

            <Button size="lg" className="w-full" disabled={!canPay || calc.sum === 0 && calc.due > 0} onClick={attemptPay}>
              <Printer className="h-5 w-5" /> Paid + Print
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="hidden md:block">
        <p className="mb-2 text-center text-xs text-stone-500">Receipt preview</p>
        <Receipt order={{ ...preview, billNo: "—" }} settings={settings} />
      </div>
      <PinDialog
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        reason={`Discount ${rs(calc.finalDiscount)} had (${rs(calc.limit)}) se zyada hai.`}
        onOk={() => {
          setPinOpen(false);
          doPay();
        }}
      />
    </div>
  );
}

/** Paid hote hi print (kiosk-printing me bina popup), phir wapis tables/takeaway */
function JustPaidScreen({ paid }: { paid: Order }) {
  const router = useRouter();
  const { settings } = useSettings();
  const backHref = paid.type === "takeaway" ? "/takeaway/" : "/tables/";
  useEffect(() => {
    const t = setTimeout(() => window.print(), 100);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="mx-auto max-w-md space-y-4 p-4 text-center">
      <p className="text-2xl font-semibold text-emerald-700">Bill {paid.billNo} paid</p>
      {paid.change > 0 && <p className="text-3xl font-bold">Wapsi: {rs(paid.change)}</p>}
      <div className="flex justify-center gap-2">
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Dobara print
        </Button>
        <Button size="lg" onClick={() => router.push(backHref)}>
          Theek hai, agla order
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
