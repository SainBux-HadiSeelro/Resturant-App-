"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BadgePercent, Banknote, BarChart3, CalendarDays, ClipboardList, FileDown, Flame, HandCoins, NotebookPen, ReceiptText, Smartphone, TrendingUp } from "lucide-react";
import { PageTitle } from "@/components/PageHeader";
import { RequirePerm } from "@/components/AppShell";
import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { mergeSummaries, useSummaryRange } from "@/lib/summaryHooks";
import { useMenu, useSettings, useToday } from "@/lib/hooks";
import { listBills } from "@/server/actions";
import { call } from "@/lib/hooks";
import { addDays, dayKey, fmtDateTime, parseDayKey } from "@/lib/dates";
import { num, rs } from "@/lib/money";
import { exportBillsPdf, exportSummaryPdf } from "@/lib/pdf";
import type { Order } from "@/lib/types";
import { cn } from "@/lib/cn";

const PAGE = 50;

export default function ReportsPage() {
  return (
    <RequirePerm perm="reports">
      <Reports />
    </RequirePerm>
  );
}

function Reports() {
  const today = useToday();
  const t = parseDayKey(today);
  const monthStart = dayKey(new Date(t.getFullYear(), t.getMonth(), 1));
  // Khali = is mahine ke shuru se aaj tak (aaj ki tareekh server se aati hai)
  const [fromInput, setFrom] = useState("");
  const [toInput, setTo] = useState("");
  const from = fromInput || monthStart;
  const to = toInput || today;
  const [tab, setTab] = useState<"summary" | "bills">("summary");
  const { settings } = useSettings();
  const { menu } = useMenu();
  const days = useSummaryRange(from, to);
  const total = useMemo(() => mergeSummaries(days), [days]);
  const names = useMemo(() => ({ ...Object.fromEntries(menu.items.map((i) => [i.id, i.name])), ...(total.itemNames ?? {}) }), [menu.items, total]);
  const [pdfBusy, setPdfBusy] = useState(false);

  const presets: [string, () => void][] = [
    ["Today", () => (setFrom(today), setTo(today))],
    ["Yesterday", () => { const y = dayKey(addDays(t, -1)); setFrom(y); setTo(y); }],
    ["7 days", () => (setFrom(dayKey(addDays(t, -6))), setTo(today))],
    ["This month", () => (setFrom(monthStart), setTo(today))],
    ["Last month", () => {
      setFrom(dayKey(new Date(t.getFullYear(), t.getMonth() - 1, 1)));
      setTo(dayKey(new Date(t.getFullYear(), t.getMonth(), 0)));
    }],
  ];

  async function billsPdf() {
    setPdfBusy(true);
    try {
      const r = await call(() => listBills({ from, to, status: "all", offset: 0, limit: 5000 }));
      if (r.ok) await exportBillsPdf({ restaurant: settings.name, from, to, bills: r.data.slice().reverse() });
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <PageTitle icon={ClipboardList} title="Reports" sub="Sales by day, items and bills" />
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div>
            <Label>From</Label>
            <Input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </div>
          <div>
            <Label>To</Label>
            <Input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1">
            {presets.map(([l, f]) => (
              <Button key={l} variant="outline" size="sm" onClick={f}>
                {l}
              </Button>
            ))}
          </div>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => exportSummaryPdf({ restaurant: settings.name, from, to, days, total, names })}>
              <FileDown className="h-4 w-4" /> Summary PDF
            </Button>
            <Button variant="secondary" disabled={pdfBusy} onClick={billsPdf} title="All bills in this period">
              <FileDown className="h-4 w-4" /> {pdfBusy ? "Generating…" : "Bills PDF"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-1 border-b border-stone-200">
        {(["summary", "bills"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn("-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium", tab === t ? "border-orange-600 text-orange-700" : "border-transparent text-stone-500")}>
            {t === "summary" ? <><BarChart3 className="h-4 w-4" /> Summary</> : <><ReceiptText className="h-4 w-4" /> Bills</>}
          </button>
        ))}
      </div>

      {tab === "summary" ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Total sales" value={rs(total.totalSales)} sub={`${total.billCount} bills`} icon={TrendingUp} highlight />
            <Stat label="Cash" value={rs(total.cash)} icon={Banknote} tone="emerald" sub={`${total.cashBills} ${total.cashBills === 1 ? "bill" : "bills"}`} />
            <Stat icon={Smartphone} tone="sky" label="Online" value={rs(total.online)} sub={`${total.onlineBills} ${total.onlineBills === 1 ? "bill" : "bills"}`} />
            <Stat label="Discount" icon={BadgePercent} tone="rose" value={rs(total.discount)} sub={total.voidCount ? `${total.voidCount} void (${rs(total.voidTotal)})` : undefined} />
            <Stat label="Due given" icon={NotebookPen} tone="amber" value={rs(total.dueGiven)} sub={`${total.dueBills} ${total.dueBills === 1 ? "bill" : "bills"} · included in sales`} />
            <Stat label="Due received" icon={HandCoins} tone="emerald" value={rs(total.dueReceivedCash + total.dueReceivedOnline)} sub={`Cash ${rs(total.dueReceivedCash)} · Online ${rs(total.dueReceivedOnline)}`} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="overflow-x-auto lg:col-span-2">
              <CardHeader>
                <CardTitle><CalendarDays className="h-5 w-5 text-orange-500" /> Daily breakdown</CardTitle>
              </CardHeader>
              <table className="w-full text-sm tabular-nums">
                <thead className="bg-stone-50 text-left text-stone-500">
                  <tr>
                    {["Date", "Bills", "Sale", "Dine-in", "Takeaway", "Cash", "Online", "Due given", "Due received", "Discount"].map((h) => (
                      <th key={h} className="px-3 py-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {days.length === 0 && (
                    <tr><td colSpan={10} className="px-3 py-4 text-stone-500">No sales in this period.</td></tr>
                  )}
                  {days.map((s) => (
                    <tr key={s.date}>
                      <td className="px-3 py-2">{s.date}</td>
                      <td className="px-3 py-2">{s.billCount}</td>
                      <td className="px-3 py-2 font-medium">{num(s.totalSales)}</td>
                      <td className="px-3 py-2">{num(s.dineIn)}</td>
                      <td className="px-3 py-2">{num(s.takeaway)}</td>
                      <td className="px-3 py-2">{num(s.cash)}</td>
                      <td className="px-3 py-2">{num(s.online)}</td>
                      <td className="px-3 py-2">{num(s.dueGiven)}</td>
                      <td className="px-3 py-2">{num(s.dueReceivedCash + s.dueReceivedOnline)}</td>
                      <td className="px-3 py-2">{num(s.discount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle><Flame className="h-5 w-5 text-orange-500" /> Items sold</CardTitle>
              </CardHeader>
              <div className="max-h-[28rem] divide-y divide-stone-100 overflow-y-auto text-sm">
                {Object.entries(total.items)
                  .filter(([, q]) => q > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([id, q]) => (
                    <div key={id} className="flex justify-between px-4 py-1.5">
                      <span>{names[id] ?? id}</span>
                      <span className="tabular-nums">{q}</span>
                    </div>
                  ))}
              </div>
            </Card>
          </div>
        </>
      ) : (
        <BillsList from={from} to={to} />
      )}
    </div>
  );
}

function BillsList({ from, to }: { from: string; to: string }) {
  const [status, setStatus] = useState<"paid" | "void" | "all">("paid");
  const [bills, setBills] = useState<Order[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      setErr(null);
      const r = await call(() => listBills({ from, to, status, offset, limit: PAGE }));
      setLoading(false);
      if (!r.ok) {
        setErr(r.error);
        return;
      }
      setBills((b) => (offset ? [...b, ...r.data] : r.data));
      setMore(r.data.length === PAGE);
    },
    [from, to, status],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(0);
  }, [load]);

  return (
    <Card>
      <CardHeader>
        <CardTitle><ReceiptText className="h-5 w-5 text-orange-500" /> Bills</CardTitle>
        <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value as "paid" | "void" | "all")}>
          <option value="paid">Paid</option>
          <option value="void">Void</option>
          <option value="all">All</option>
        </Select>
      </CardHeader>
      {err && <p className="p-4 text-sm text-red-600">{err}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr>
              {["Bill", "Time", "Table", "Items", "Discount", "Total", "Payment", ""].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {bills.map((b) => (
              <tr key={b.id} className={cn(b.status === "void" && "bg-red-50 text-stone-500")}>
                <td className="px-3 py-2 font-medium">{b.billNo ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2">{b.closedAt ? fmtDateTime(new Date(b.closedAt)) : ""}</td>
                <td className="px-3 py-2">{b.type === "takeaway" ? "Takeaway" : (b.tableName ?? b.table)}</td>
                <td className="max-w-xs truncate px-3 py-2" title={b.items.map((l) => `${l.qty}× ${l.name}`).join(", ")}>
                  {b.items.map((l) => `${l.qty}× ${l.name}`).join(", ")}
                </td>
                <td className="px-3 py-2">{b.discount ? num(b.discount) : ""}</td>
                <td className="px-3 py-2 font-medium">{num(b.total)}</td>
                <td className="px-3 py-2">{[...b.payments.map((p) => p.method), ...(b.dueAmount ? [`due ${num(b.dueAmount)} (${b.dueCustomerName})`] : [])].join(" + ")}</td>
                <td className="px-3 py-2">
                  {b.status === "void" ? (
                    <Badge className="bg-red-100 text-red-800" title={b.voidReason ?? ""}>Void</Badge>
                  ) : b.status === "cancelled" ? (
                    <Badge className="bg-stone-100">Cancel</Badge>
                  ) : (
                    <Link className="text-orange-700 hover:underline" href={`/bill/?id=${b.id}`}>
                      Open
                    </Link>
                  )}
                </td>
              </tr>
            ))}
            {!loading && bills.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-4 text-stone-500">No bills.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="p-3 text-center">
        {loading ? (
          <span className="text-sm text-stone-500">Loading…</span>
        ) : more ? (
          <Button variant="outline" onClick={() => load(bills.length)}>
            {PAGE} more bills
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
