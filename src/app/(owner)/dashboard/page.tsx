"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RequirePerm } from "@/components/AppShell";
import { Stat } from "@/components/Stat";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EMPTY_SUMMARY, mergeSummaries, useSummaryRange } from "@/lib/summaryHooks";
import { useMenu, useOpenOrders, useToday } from "@/lib/hooks";
import { addDays, dayKey, fmtDay, parseDayKey } from "@/lib/dates";
import { num, rs } from "@/lib/money";
import { cn } from "@/lib/cn";

export default function DashboardPage() {
  return (
    <RequirePerm perm="dashboard">
      <Dashboard />
    </RequirePerm>
  );
}

function Dashboard() {
  const today = useToday();
  const todayList = useSummaryRange(today, today, 5000);
  const s = todayList.length ? mergeSummaries(todayList, today) : EMPTY_SUMMARY(today);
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
      <div className="flex items-baseline gap-2">
        <h1 className="text-xl font-semibold">Aaj ki sale</h1>
        <span className="text-sm text-stone-500">{parseDayKey(today).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Kul sale" value={rs(s.totalSales)} sub={`${s.billCount} bills`} className="border-orange-300 bg-orange-50" />
        <Stat label="Cash (galle me)" value={rs(s.cash)} />
        <Stat label="Card / online" value={rs(online)} sub={`Card ${num(s.card)} · JazzCash ${num(s.jazzcash)} · Easypaisa ${num(s.easypaisa)}`} />
        <Stat label="Discount" value={rs(s.discount)} sub={s.voidCount ? `${s.voidCount} void bill (${rs(s.voidTotal)})` : undefined} />
        <Stat label="Dine-in" value={rs(s.dineIn)} />
        <Stat label="Takeaway" value={rs(s.takeaway)} />
        <Stat label="Abhi chal rahe orders" value={String(orders.length)} sub={`${rs(openValue)} ka maal (abhi paid nahi)`} />
        <Stat label="Average bill" value={rs(s.billCount ? s.totalSales / s.billCount : 0)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Roz ki sale (Rs), pichle {days} din</CardTitle>
            <div className="flex overflow-hidden rounded-lg text-sm ring-1 ring-stone-200">
              {([7, 30, 180] as const).map((d) => (
                <button key={d} onClick={() => setDays(d)} className={cn("px-3 py-1", days === d ? "bg-stone-900 text-white" : "bg-white hover:bg-stone-50")}>
                  {d === 180 ? "6 mahine" : `${d} din`}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <p className="mb-2 text-sm text-stone-500">Is muddat ki kul sale: <b className="text-stone-900">{rs(rangeTotal)}</b></p>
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
            <CardTitle>Aaj zyada bikne wale items</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {top.length === 0 && <p className="text-sm text-stone-500">Abhi koi bill nahi.</p>}
            {top.map(([id, q]) => (
              <div key={id} title={`${names[id] ?? id}: ${q}`}>
                <div className="flex justify-between text-sm">
                  <span className="truncate">{names[id] ?? id}</span>
                  <span className="tabular-nums text-stone-700">{q}</span>
                </div>
                <div className="mt-0.5 h-2 rounded-full bg-stone-100">
                  <div className="h-2 rounded-full bg-orange-500" style={{ width: `${(q / maxQ) * 100}%` }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-stone-500">Har 5 second me khud taaza hota hai. Phone se dekhne ke liye phone aur yeh PC ek hi WiFi par hon.</p>
    </div>
  );
}
