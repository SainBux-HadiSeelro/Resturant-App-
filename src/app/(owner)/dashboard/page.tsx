"use client";
import { BadgePercent, Banknote, BarChart3, CalendarDays, CalendarRange, Clock, CreditCard, Flame, History, type LucideIcon, ReceiptText, ShoppingBag, Sun, TrendingUp, Utensils } from "lucide-react";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RequirePerm } from "@/components/AppShell";
import { Stat } from "@/components/Stat";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EMPTY_SUMMARY, mergeSummaries, useSummaryRange } from "@/lib/summaryHooks";
import { useMenu, useOpenOrders, useToday } from "@/lib/hooks";
import { addDays, dayKey, fmtDay, parseDayKey } from "@/lib/dates";
import { num, rs } from "@/lib/money";
import { cn } from "@/lib/cn";

type PeriodKey = "today" | "yesterday" | "week" | "month";
const PERIODS: Record<PeriodKey, { label: string; title: string; icon: LucideIcon }> = {
  today: { label: "Today", title: "Today's sales", icon: Sun },
  yesterday: { label: "Yesterday", title: "Yesterday's sales", icon: History },
  week: { label: "Last 7 days", title: "Sales: last 7 days", icon: CalendarRange },
  month: { label: "This month", title: "Sales: this month", icon: CalendarDays },
};

function periodRanges(today: string): Record<PeriodKey, { from: string; to: string }> {
  const t = parseDayKey(today);
  const y = dayKey(addDays(t, -1));
  return {
    today: { from: today, to: today },
    yesterday: { from: y, to: y },
    week: { from: dayKey(addDays(t, -6)), to: today },
    month: { from: dayKey(new Date(t.getFullYear(), t.getMonth(), 1)), to: today },
  };
}

function periodLabel(r: { from: string; to: string }) {
  const f = (k: string, withDay: boolean) =>
    parseDayKey(k).toLocaleDateString("en-GB", withDay ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" });
  return r.from === r.to ? f(r.from, true) : `${f(r.from, false)} – ${f(r.to, false)}`;
}

export default function DashboardPage() {
  return (
    <RequirePerm perm="dashboard">
      <Dashboard />
    </RequirePerm>
  );
}

function Dashboard() {
  const today = useToday();
  const [period, setPeriod] = useState<PeriodKey>("today");
  const ranges = periodRanges(today);
  // Ek hi query: is mahine ke shuru ya 7 din pehle (jo pehle ho) se aaj tak
  const earliest = ranges.month.from < ranges.week.from ? ranges.month.from : ranges.week.from;
  const periodList = useSummaryRange(earliest, today, 5000);
  const sumOf = (k: PeriodKey) => {
    const { from: f, to: t } = ranges[k];
    const list = periodList.filter((d) => d.date >= f && d.date <= t);
    return list.length ? mergeSummaries(list, k) : EMPTY_SUMMARY(k);
  };
  const s = sumOf(period);
  const { orders } = useOpenOrders();
  const { menu } = useMenu();
  const [days, setDays] = useState<7 | 30 | 180>(30);
  const from = dayKey(addDays(parseDayKey(today), -(days - 1)));
  const range = useSummaryRange(from, today, 30000);

  const chart = useMemo(() => {
    const map = new Map(range.map((r) => [r.date, r.totalSales]));
    const out: { date: string; label: string; sales: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const k = dayKey(addDays(parseDayKey(today), -i));
      out.push({ date: k, label: fmtDay(k), sales: map.get(k) ?? 0 });
    }
    return out;
  }, [range, days, today]);

  const online = s.card + s.jazzcash + s.easypaisa;
  const openValue = orders.reduce((a, o) => a + o.subtotal, 0);
  const names = { ...Object.fromEntries(menu.items.map((i) => [i.id, i.name])), ...(s.itemNames ?? {}) };
  const top = Object.entries(s.items ?? {})
    .filter(([, q]) => q > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  const maxQ = top[0]?.[1] ?? 1;
  const rangeTotal = range.reduce((a, r) => a + r.totalSales, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <PageHeader icon={BarChart3} title={PERIODS[period].title} sub={periodLabel(ranges[period])} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(PERIODS) as PeriodKey[]).map((k) => {
          const P = PERIODS[k];
          const sum = sumOf(k);
          const active = period === k;
          return (
            <button
              key={k}
              onClick={() => setPeriod(k)}
              className={cn(
                "flex items-center gap-3 rounded-2xl border p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md",
                active ? "border-transparent bg-stone-900 text-white shadow-lg" : "border-stone-200/80 bg-white hover:border-orange-300",
              )}
            >
              <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-xl", active ? "bg-orange-500 text-white" : "bg-orange-50 text-orange-600")}>
                <P.icon className="h-7 w-7" />
              </span>
              <span className="min-w-0">
                <span className={cn("block text-sm font-medium", active ? "text-orange-300" : "text-stone-500")}>{P.label}</span>
                <span className="block text-lg font-bold tabular-nums">{rs(sum.totalSales)}</span>
                <span className={cn("block text-xs", active ? "text-stone-400" : "text-stone-400")}>{sum.billCount} {sum.billCount === 1 ? "bill" : "bills"}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total sales" value={rs(s.totalSales)} sub={`${s.billCount} ${s.billCount === 1 ? "bill" : "bills"}`} icon={TrendingUp} highlight />
        <Stat label="Cash (in drawer)" value={rs(s.cash)} icon={Banknote} tone="emerald" />
        <Stat label="Card / online" value={rs(online)} icon={CreditCard} tone="sky" sub={`Card ${num(s.card)} · JazzCash ${num(s.jazzcash)} · Easypaisa ${num(s.easypaisa)}`} />
        <Stat label="Discount" icon={BadgePercent} tone="rose" value={rs(s.discount)} sub={s.voidCount ? `${s.voidCount} void bill (${rs(s.voidTotal)})` : undefined} />
        <Stat label="Dine-in" value={rs(s.dineIn)} icon={Utensils} tone="amber" />
        <Stat label="Takeaway" value={rs(s.takeaway)} icon={ShoppingBag} tone="violet" />
        <Stat label="Open orders" icon={Clock} tone="orange" value={String(orders.length)} sub={`${rs(openValue)} not yet paid`} />
        <Stat label="Average bill" icon={ReceiptText} value={rs(s.billCount ? s.totalSales / s.billCount : 0)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              <CalendarDays className="h-5 w-5 text-orange-500" /> Daily sales (Rs), last {days} days
            </CardTitle>
            <div className="flex overflow-hidden rounded-xl text-sm ring-1 ring-stone-200">
              {([7, 30, 180] as const).map((d) => (
                <button key={d} onClick={() => setDays(d)} className={cn("px-3 py-1", days === d ? "bg-stone-900 text-white" : "bg-white hover:bg-stone-50")}>
                  {d === 180 ? "6 months" : `${d} days`}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-sm text-stone-500">Total for this period: <b className="text-stone-900">{rs(rangeTotal)}</b></p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap={2}>
                  <CartesianGrid vertical={false} stroke="#e7e5e4" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#78716c" }} tickLine={false} axisLine={{ stroke: "#d6d3d1" }} interval="preserveStartEnd" minTickGap={16} />
                  <YAxis tick={{ fontSize: 11, fill: "#78716c" }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => (v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v))} allowDecimals={false} />
                  <Tooltip cursor={{ fill: "#f5f5f4" }} formatter={(v) => [rs(Number(v)), "Sale"]} labelFormatter={(l) => String(l)} />
                  <Bar dataKey="sales" fill="#ea580c" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <Flame className="h-5 w-5 text-orange-500" /> Top items: {PERIODS[period].label.toLowerCase()}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {top.length === 0 && <p className="text-sm text-stone-500">No bills yet.</p>}
            {top.map(([id, q]) => (
              <div key={id} title={`${names[id] ?? id}: ${q}`}>
                <div className="flex justify-between text-sm">
                  <span className="truncate">{names[id] ?? id}</span>
                  <span className="tabular-nums text-stone-700">{q}</span>
                </div>
                <div className="mt-0.5 h-2 rounded-full bg-stone-100">
                  <div className="h-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${(q / maxQ) * 100}%` }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-stone-500">Refreshes every 5 seconds. To view from a phone, the phone and this PC must be on the same WiFi.</p>
    </div>
  );
}
