"use client";
import { useCallback, useEffect, useState } from "react";
import { Ban, CheckCircle2, Clock, Copy, Eye, Files, Hourglass, NotebookPen, Printer, ShoppingBag, TriangleAlert, Utensils } from "lucide-react";
import { RequirePerm } from "@/components/AppShell";
import { useProfile } from "@/components/AuthProvider";
import { VoidBillForm } from "@/components/VoidBillForm";
import { can } from "@/lib/perms";
import { PageTitle } from "@/components/PageHeader";
import { Receipt } from "@/components/Receipt";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { listBills, listOrderEvents } from "@/server/actions";
import { call, useNow, useOpenOrders, usePoll, useSettings, useToday } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/dates";
import { rs } from "@/lib/money";
import { showError } from "@/lib/toast";
import { cn } from "@/lib/cn";
import type { Order } from "@/lib/types";

export default function BillsPage() {
  return (
    <RequirePerm perm="bills">
      <Bills />
    </RequirePerm>
  );
}

function place(o: Order) {
  return o.type === "takeaway" ? "Takeaway" : `Table ${o.tableName ?? o.table}`;
}

function since(iso: string, now: number) {
  if (!now) return "";
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Maalik ke liye har bill ki duplicate copy: unpaid alag, paid alag */
function Bills() {
  const { settings } = useSettings();
  const { orders } = useOpenOrders();
  const now = useNow(30000);
  const today = useToday();
  const [day, setDay] = useState("");
  const date = day || today;
  const [paid, setPaid] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const profile = useProfile();
  const [viewing, setViewing] = useState<Order | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [printing, setPrinting] = useState<Order | null>(null);

  const load = useCallback(async () => {
    const r = await call(() => listBills({ from: date, to: date, status: "all", offset: 0, limit: 1000 }));
    setLoading(false);
    if (r.ok) setPaid(r.data);
    else showError(r.error);
  }, [date]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  const unpaid = orders.filter((o) => o.items.length > 0);
  const paidOnly = paid.filter((o) => o.status === "paid");
  const unpaidTotal = unpaid.reduce((s, o) => s + o.subtotal, 0);
  const paidTotal = paidOnly.reduce((s, o) => s + o.total, 0);

  function printCopy(o: Order) {
    setPrinting(o);
    setTimeout(() => window.print(), 100);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <PageTitle icon={Files} title="Bills (duplicate copies)" sub="A copy of every bill: unpaid and paid kept separately" />
        <div>
          <Label>Paid bills of</Label>
          <Input type="date" value={date} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-amber-50 to-orange-50">
            <CardTitle>
              <Hourglass className="text-amber-600" /> Unpaid
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs text-white">{unpaid.length}</span>
            </CardTitle>
            <span className="text-lg font-bold text-amber-700">{rs(unpaidTotal)}</span>
          </CardHeader>
          <div className="divide-y divide-stone-100">
            {unpaid.length === 0 && <Empty text="No unpaid bills right now." />}
            {unpaid.map((o) => (
              <BillRow key={o.id} o={o} onView={() => setViewing(o)} onPrint={() => printCopy(o)}>
                {o.billPrintedAt ? (
                  <Tag className="bg-sky-100 text-sky-800">
                    <Printer className="h-3.5 w-3.5" /> Bill given{o.billPrintedTotal !== o.subtotal ? " (changed)" : ""}
                  </Tag>
                ) : (
                  <Tag className="bg-stone-100 text-stone-600">
                    <Clock className="h-3.5 w-3.5" /> Not printed yet
                  </Tag>
                )}
                <span className="text-xs text-stone-500">open {since(o.createdAt, now)}</span>
              </BillRow>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-emerald-50 to-teal-50">
            <CardTitle>
              <CheckCircle2 className="text-emerald-600" /> Paid
              <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-xs text-white">{paidOnly.length}</span>
            </CardTitle>
            <span className="text-lg font-bold text-emerald-700">{rs(paidTotal)}</span>
          </CardHeader>
          <div className="divide-y divide-stone-100">
            {!loading && paid.length === 0 && <Empty text="No paid bills on this day." />}
            {paid.map((o) => (
              <BillRow key={o.id} o={o} onView={() => setViewing(o)} onPrint={() => printCopy(o)}>
                {o.status === "void" ? (
                  <Tag className="bg-red-100 text-red-800">
                    <Ban className="h-3.5 w-3.5" /> Void
                  </Tag>
                ) : (
                  <Tag className="bg-emerald-100 text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {o.dueAmount > 0 && o.dueAmount === o.total ? "Closed" : "Paid"}
                  </Tag>
                )}
                {o.status === "paid" && o.dueAmount > 0 && (
                  <Tag className="bg-amber-100 text-amber-800">
                    <NotebookPen className="h-3.5 w-3.5" /> Due {rs(o.dueAmount)}: {o.dueCustomerName}
                  </Tag>
                )}
                <span className="text-xs text-stone-500">{o.closedAt ? fmtDateTime(new Date(o.closedAt)) : ""}</span>
              </BillRow>
            ))}
          </div>
        </Card>
      </div>

      <Changes date={date} />

      <Dialog
        open={!!viewing}
        onClose={() => {
          setViewing(null);
          setVoiding(false);
        }}
        title={viewing ? `${voiding ? "Void bill" : "Bill"} ${viewing.billNo ?? "(no number yet)"} · ${place(viewing)}` : ""}
      >
        {viewing && voiding && (
          <VoidBillForm
            order={viewing}
            onCancel={() => setVoiding(false)}
            onVoided={(o) => {
              setViewing(o);
              setVoiding(false);
              setPaid((list) => list.map((x) => (x.id === o.id ? o : x)));
              load();
            }}
          />
        )}
        {viewing && !voiding && (
          <div className="space-y-3">
            {viewing.status === "void" && (
              <p className="flex items-start gap-1.5 rounded-xl bg-red-50 p-2.5 text-sm text-red-800 ring-1 ring-red-200">
                <Ban className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <b>Void</b>
                  {viewing.voidReason ? `: ${viewing.voidReason}` : ""}
                </span>
              </p>
            )}
            <Receipt order={viewing} settings={settings} duplicate printable={false} />
            <div className="flex flex-wrap gap-2">
              <Button className="flex-1" onClick={() => printCopy(viewing)}>
                <Copy /> Print duplicate copy
              </Button>
              {viewing.status === "paid" && can(profile, "voidBill") && (
                <Button variant="destructive" className="flex-1" onClick={() => setVoiding(true)}>
                  <Ban /> Void bill
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>

      {/* Sirf print ke waqt dikhta hai */}
      {printing && (
        <div className="hidden print:block" aria-hidden>
          <Receipt order={printing} settings={settings} duplicate />
        </div>
      )}
    </div>
  );
}

/** Cancel hue orders, aur customer ko bill dene ke baad kam kiye gaye bills */
function Changes({ date }: { date: string }) {
  const r = usePoll(() => listOrderEvents(date, date), `events:${date}`, 10000);
  const list = r.data ?? [];
  const lost = list.reduce((s, e) => s + e.before - e.after, 0);
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>
          <TriangleAlert className="text-red-600" /> Cancelled and reduced
          <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{list.length}</span>
        </CardTitle>
        <span className="text-lg font-bold text-red-700">{rs(lost)}</span>
      </CardHeader>
      {r.error && <p className="p-4 text-sm text-red-600">{r.error}</p>}
      <div className="divide-y divide-stone-100">
        {r.loaded && !r.error && list.length === 0 && <p className="p-4 text-sm text-stone-500">No cancelled orders or reduced bills on this day.</p>}
        {list.map((e) => (
          <div key={e.id} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{e.place}</span>
                <span className="text-sm text-stone-500">{e.billNo ? `#${e.billNo}` : ""}</span>
                <Tag className="bg-red-100 text-red-800">{e.kind === "cancelled" ? "Cancelled" : "Reduced"}</Tag>
                {e.printed && (
                  <Tag className="bg-amber-100 text-amber-800">
                    <Printer className="h-3.5 w-3.5" /> After bill was printed
                  </Tag>
                )}
              </div>
              <div className="text-sm">
                {e.reason} · <b>{e.user}</b>
                {e.byPin ? " (with owner PIN)" : ""} · {fmtDateTime(new Date(e.at))}
              </div>
              <div className="text-sm text-stone-500">Before: {e.items.map((l) => `${l.qty}× ${l.name}`).join(", ") || "no items"}</div>
            </div>
            <span className="whitespace-nowrap font-bold">{e.kind === "cancelled" ? rs(e.before) : `${rs(e.before)} → ${rs(e.after)}`}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Tag({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", className)}>{children}</span>;
}

function Empty({ text }: { text: string }) {
  return (
    <div className="p-10 text-center text-stone-400">
      <Files className="mx-auto mb-2 h-12 w-12 text-stone-300" />
      {text}
    </div>
  );
}

function BillRow({ o, onView, onPrint, children }: { o: Order; onView: () => void; onPrint: () => void; children: React.ReactNode }) {
  const Icon = o.type === "takeaway" ? ShoppingBag : Utensils;
  return (
    <div className={cn("flex items-center gap-3 px-4 py-3 transition-colors hover:bg-orange-50/50", o.status === "void" && "bg-red-50/50")}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600">
        <Icon className="h-6 w-6" />
      </span>
      <button className="min-w-0 flex-1 text-left" onClick={onView}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{place(o)}</span>
          <span className="text-sm text-stone-500">{o.billNo ? `#${o.billNo}` : ""}</span>
          {children}
        </div>
        <div className="truncate text-sm text-stone-500">{o.items.map((l) => `${l.qty}× ${l.name}`).join(", ")}</div>
      </button>
      <span className={cn("whitespace-nowrap font-bold", o.status === "void" ? "text-stone-400 line-through" : "text-stone-900")}>
        {rs(o.status === "open" ? o.subtotal : o.total)}
      </span>
      <Button variant="ghost" size="icon" title="View bill" aria-label="View bill" onClick={onView}>
        <Eye />
      </Button>
      <Button variant="ghost" size="icon" title="Print duplicate copy" aria-label="Print duplicate copy" onClick={onPrint}>
        <Printer />
      </Button>
    </div>
  );
}
