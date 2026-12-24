"use client";
import { BadgePercent, Banknote, BarChart3, CalendarDays, CalendarRange, Clock, Flame, HandCoins, History, type LucideIcon, NotebookPen, PiggyBank, ReceiptText, ShoppingBag, Smartphone, Sun, TrendingDown, TrendingUp, Utensils, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RequirePerm } from "@/components/AppShell";
import { BackupWarning } from "@/components/BackupCard";
import { useProfile } from "@/components/AuthProvider";
import { Stat } from "@/components/Stat";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  EMPTY_SUMMARY,
  mergeSummaries,
  useSummaryRange,
} from "@/lib/summaryHooks";
import { useMenu, useOpenOrders, usePoll, useSettings, useToday } from "@/lib/hooks";
import { getDueTotal, getHourly, type HourRow } from "@/server/actions";
import { addDays, dayKey, fmtDay, parseDayKey } from "@/lib/dates";
import { num, rs } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useDark } from "@/lib/theme";

/** Charts ke rang: light aur dark dono mein parhne ke qabil */
function useChartColors() {
  return useDark()
    ? { grid: "#36302c", tick: "#a8a29e", axis: "#4a433e", cursor: "#24201d", barStroke: "#1c1917", tipBg: "#1c1917", tipBorder: "#4a433e", tipText: "#eeeceb" }
    : { grid: "#e7e5e4", tick: "#78716c", axis: "#d6d3d1", cursor: "#f5f5f4", barStroke: "#fff", tipBg: "#fff", tipBorder: "#e7e5e4", tipText: "#1c1917" };
}

type PeriodKey = "today" | "yesterday" | "week" | "month";
const PERIODS: Record<
  PeriodKey,
  { label: string; title: string; icon: LucideIcon }
> = {
  today: { label: "Today", title: "Today's sales", icon: Sun },
  yesterday: { label: "Yesterday", title: "Yesterday's sales", icon: History },
  week: {
    label: "Last 7 days",
    title: "Sales: last 7 days",
    icon: CalendarRange,
  },
  month: {
    label: "This month",
    title: "Sales: this month",
    icon: CalendarDays,
  },
};

function periodRanges(
  today: string,
): Record<PeriodKey, { from: string; to: string }> {
  const t = parseDayKey(today);
  const y = dayKey(addDays(t, -1));
  return {
    today: { from: today, to: today },
    yesterday: { from: y, to: y },
    week: { from: dayKey(addDays(t, -6)), to: today },
    month: {
      from: dayKey(new Date(t.getFullYear(), t.getMonth(), 1)),
      to: today,
    },
  };
}

function periodLabel(r: { from: string; to: string }) {
  const f = (k: string, withDay: boolean) =>
    parseDayKey(k).toLocaleDateString(
      "en-GB",
      withDay
        ? { weekday: "long", day: "numeric", month: "long" }
        : { day: "numeric", month: "short" },
    );
  return r.from === r.to
    ? f(r.from, true)
    : `${f(r.from, false)} – ${f(r.to, false)}`;
}

function plural(n: number, w: string) {
  return `${n} ${n === 1 ? w : w + "s"}`;
}

/** Cash, Online aur Udhar ke "towers": kitni raqam aur kitne bills */
function PaymentTowers({
  cash,
  online,
  cashBills,
  onlineBills,
  due,
  dueBills,
  label,
}: {
  cash: number;
  online: number;
  cashBills: number;
  onlineBills: number;
  due: number;
  dueBills: number;
  label: string;
}) {
  const max = Math.max(cash, online, due, 1);
  const total = cash + online + due;
  const towers = [
    {
      key: "cash",
      name: "Cash",
      icon: Banknote,
      amount: cash,
      bills: cashBills,
      bar: "from-emerald-400 to-emerald-600",
      soft: "bg-emerald-50 text-emerald-700",
    },
    {
      key: "online",
      name: "Online",
      icon: Smartphone,
      amount: online,
      bills: onlineBills,
      bar: "from-sky-400 to-sky-600",
      soft: "bg-sky-50 text-sky-700",
    },
    {
      key: "due",
      name: "Due",
      icon: NotebookPen,
      amount: due,
      bills: dueBills,
      bar: "from-amber-400 to-amber-600",
      soft: "bg-amber-50 text-amber-700",
    },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Wallet className="text-orange-500" /> Cash, Online, Due:{" "}
          {label.toLowerCase()}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex h-64 items-end justify-around gap-3 border-b border-stone-200 sm:px-4">
          {towers.map((t) => {
            const pct = total ? Math.round((t.amount / total) * 100) : 0;
            return (
              <div
                key={t.key}
                className="flex h-full w-28 min-w-0 flex-col items-center justify-end gap-2"
                title={`${t.name}: ${rs(t.amount)}, ${plural(t.bills, "bill")}`}
              >
                <div className="text-center">
                  <div className="text-lg font-bold tabular-nums text-stone-900">
                    {rs(t.amount)}
                  </div>
                  <div className="text-xs text-stone-500">
                    {plural(t.bills, "bill")} · {pct}%
                  </div>
                </div>
                <div
                  className={cn(
                    "w-full rounded-t-2xl bg-gradient-to-t shadow-md transition-all duration-500",
                    t.bar,
                  )}
                  style={{
                    height: `${Math.max(3, (t.amount / max) * 100) * 0.7}%`,
                  }}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex justify-around gap-3 sm:px-4">
          {towers.map((t) => (
            <span
              key={t.key}
              className={cn(
                "flex w-28 items-center justify-center gap-1.5 rounded-xl py-1.5 text-sm font-semibold",
                t.soft,
              )}
            >
              <t.icon className="h-5 w-5" /> {t.name}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** Raat 12 ke baad ke ghante 24, 25… aate hain (din der se khatam ho to) */
function hourLabel(hour: number) {
  const h = hour % 24;
  const ampm = h < 12 ? "am" : "pm";
  return `${h % 12 || 12}${ampm}`;
}

/** Din ki sale har ghante ki (Cash + Online stacked) */
function HourlyChart({ day, label, isToday }: { day: string; label: string; isToday: boolean }) {
  const end = useSettings().settings.dayEndHour;
  const cc = useChartColors();
  const r = usePoll(() => getHourly(day), `hourly:${day}`, 10000);
  const rows = r.data ?? [];
  const byHour = new Map(rows.map((x) => [x.hour, x]));
  const clock = new Date().getHours();
  const nowH = clock < end ? clock + 24 : clock;
  const first = rows.length
    ? Math.min(rows[0].hour, nowH)
    : Math.max(end, nowH - 6);
  const last = rows.length
    ? Math.max(rows[rows.length - 1].hour, isToday ? nowH : 0)
    : nowH;
  const start = Math.max(end, Math.min(first, last - 7));
  const data = [] as {
    label: string;
    cash: number;
    online: number;
    due: number;
    bills: number;
  }[];
  for (let h = start; h <= Math.max(last, start + 7) && h < 24 + end; h++) {
    const x = byHour.get(h);
    data.push({
      label: hourLabel(h),
      cash: x?.cash ?? 0,
      online: x?.online ?? 0,
      due: x?.due ?? 0,
      bills: x?.bills ?? 0,
    });
  }
  const best = rows.reduce<HourRow | null>(
    (b, x) => (!b || x.sales > b.sales ? x : b),
    null,
  );
  const total = rows.reduce((a, x) => a + x.sales, 0);
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-4 text-sm text-stone-600">
        <span>
          Total {label}: <b className="text-stone-900">{rs(total)}</b>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-500" /> Cash
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-sky-500" /> Online
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-amber-500" /> Due
        </span>
        {best && (
          <span className="ml-auto flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 font-medium text-orange-700">
            <Flame className="h-4 w-4" /> Busiest: {hourLabel(best.hour)}–
            {hourLabel(best.hour + 1)} ({rs(best.sales)})
          </span>
        )}
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
            barCategoryGap="20%"
          >
            <CartesianGrid vertical={false} stroke={cc.grid} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: cc.tick }}
              tickLine={false}
              axisLine={{ stroke: cc.axis }}
              interval={0}
            />
            <YAxis
              tick={{ fontSize: 11, fill: cc.tick }}
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={(v: number) =>
                v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v)
              }
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ fill: cc.cursor }}
              contentStyle={{ background: cc.tipBg, borderColor: cc.tipBorder, color: cc.tipText, borderRadius: 10 }}
              labelStyle={{ color: cc.tipText, fontWeight: 600 }}
              formatter={(v, name) => [
                rs(Number(v)),
                name === "cash" ? "Cash" : name === "due" ? "Due" : "Online",
              ]}
              labelFormatter={(l, p) =>
                `${l} · ${p?.[0]?.payload?.bills ?? 0} bills`
              }
            />
            <Bar
              dataKey="cash"
              stackId="a"
              fill="#10b981"
              stroke={cc.barStroke}
              strokeWidth={1}
              maxBarSize={36}
            />
            <Bar
              dataKey="online"
              stackId="a"
              fill="#0ea5e9"
              stroke={cc.barStroke}
              strokeWidth={1}
              maxBarSize={36}
            />
            <Bar
              dataKey="due"
              stackId="a"
              fill="#f59e0b"
              stroke={cc.barStroke}
              strokeWidth={1}
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <RequirePerm perm="dashboard">
      <Dashboard />
    </RequirePerm>
  );
}

function Dashboard() {
  const cc = useChartColors();
  const profile = useProfile();
  const today = useToday();
  const [period, setPeriod] = useState<PeriodKey>("today");
  const ranges = periodRanges(today);
  // Ek hi query: is mahine ke shuru ya 7 din pehle (jo pehle ho) se aaj tak
  const earliest =
    ranges.month.from < ranges.week.from ? ranges.month.from : ranges.week.from;
  const periodList = useSummaryRange(earliest, today, 5000);
  const sumOf = (k: PeriodKey) => {
    const { from: f, to: t } = ranges[k];
    const list = periodList.filter((d) => d.date >= f && d.date <= t);
    return list.length ? mergeSummaries(list, k) : EMPTY_SUMMARY(k);
  };
  const s = sumOf(period);
  const { orders } = useOpenOrders();
  const { menu } = useMenu();
  const [days, setDays] = useState<0 | 1 | 7 | 30 | 180>(1); // 0 = kal, 1 = aaj (ghante ke hisaab se)
  const from = dayKey(addDays(parseDayKey(today), -(Math.max(days, 1) - 1)));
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

  const online = s.online;
  const dueTotal = usePoll(getDueTotal, "dueTotal", 10000).data;
  const withDue = (bills: number, received: number) =>
    received ? `${plural(bills, "bill")} · + ${rs(received)} due received` : plural(bills, "bill");
  // Restaurant me har item ki alag lagat nahi lagti: saman Expenses me likha jata hai
  const gross = s.totalSales;
  const net = gross - s.expenses;
  const openValue = orders.reduce((a, o) => a + o.subtotal, 0);
  const names = {
    ...Object.fromEntries(menu.items.map((i) => [i.id, i.name])),
    ...(s.itemNames ?? {}),
  };
  const top = Object.entries(s.items ?? {})
    .filter(([, q]) => q > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  const maxQ = top[0]?.[1] ?? 1;
  const rangeTotal = range.reduce((a, r) => a + r.totalSales, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <PageHeader
        icon={BarChart3}
        title={PERIODS[period].title}
        sub={periodLabel(ranges[period])}
      />
      {profile?.role === "owner" && <BackupWarning />}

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
                active
                  ? "border-transparent bg-stone-900 text-white shadow-lg"
                  : "border-stone-200/80 bg-white hover:border-orange-300",
              )}
            >
              <span
                className={cn(
                  "grid h-12 w-12 shrink-0 place-items-center rounded-xl",
                  active
                    ? "bg-orange-500 text-white"
                    : "bg-orange-50 text-orange-600",
                )}
              >
                <P.icon className="h-7 w-7" />
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "block text-sm font-medium",
                    active ? "text-orange-300" : "text-stone-500",
                  )}
                >
                  {P.label}
                </span>
                <span className="block text-lg font-bold tabular-nums">
                  {rs(sum.totalSales)}
                </span>
                <span
                  className={cn(
                    "block text-xs",
                    active ? "text-stone-400" : "text-stone-400",
                  )}
                >
                  {sum.billCount} {sum.billCount === 1 ? "bill" : "bills"}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Total sales"
          value={rs(s.totalSales)}
          sub={`${s.billCount} ${s.billCount === 1 ? "bill" : "bills"}`}
          icon={TrendingUp}
          highlight
        />
        <Stat
          label="Cash from bills"
          value={rs(s.cash)}
          icon={Banknote}
          tone="emerald"
          sub={withDue(s.cashBills, s.dueReceivedCash)}
        />
        <Stat
          label="Online"
          value={rs(online)}
          icon={Smartphone}
          tone="sky"
          sub={withDue(s.onlineBills, s.dueReceivedOnline)}
        />
        <Stat
          label="Dine-in"
          value={rs(s.dineIn)}
          icon={Utensils}
          tone="amber"
        />
        <Stat
          label="Takeaway"
          value={rs(s.takeaway)}
          icon={ShoppingBag}
          tone="violet"
        />
        <Stat
          label="Open orders"
          icon={Clock}
          tone="orange"
          value={String(orders.length)}
          sub={`${rs(openValue)} not yet paid`}
        />
        <Stat
          label="Average bill"
          icon={ReceiptText}
          value={rs(s.billCount ? s.totalSales / s.billCount : 0)}
        />
        <Stat
          label="Gross profit"
          icon={TrendingUp}
          tone="emerald"
          value={rs(gross)}
          sub="Sales after discount"
        />
        <Stat
          label="Expense"
          icon={HandCoins}
          tone="rose"
          value={rs(s.expenses)}
          sub="From the Expenses screen"
        />
        <Stat
          label="Net profit"
          icon={net >= 0 ? PiggyBank : TrendingDown}
          tone={net >= 0 ? "emerald" : "rose"}
          value={rs(net)}
          sub="Gross profit − expense"
          className={net >= 0 ? "ring-2 ring-emerald-200" : "ring-2 ring-rose-200"}
        />
        <Stat
          label="Discount"
          icon={BadgePercent}
          tone="rose"
          value={rs(s.discount)}
          sub={
            s.voidCount
              ? `${s.voidCount} void bill (${rs(s.voidTotal)})`
              : undefined
          }
        />
        <Stat
          label="Due given"
          icon={NotebookPen}
          tone="amber"
          value={rs(s.dueGiven)}
          sub={`${plural(s.dueBills, "bill")} · included in sales`}
        />
        <Stat
          label="Due received"
          icon={HandCoins}
          tone="emerald"
          value={rs(s.dueReceivedCash + s.dueReceivedOnline)}
          sub={`Cash ${rs(s.dueReceivedCash)} · Online ${rs(s.dueReceivedOnline)}`}
        />
        <Stat
          label="Total due now"
          icon={NotebookPen}
          tone="orange"
          value={rs(dueTotal?.total ?? 0)}
          sub={`${plural(dueTotal?.customers ?? 0, "customer")} · all time`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PaymentTowers
          cash={s.cash}
          online={online}
          cashBills={s.cashBills}
          onlineBills={s.onlineBills}
          due={s.dueGiven}
          dueBills={s.dueBills}
          label={PERIODS[period].label}
        />
        <Card>
          <CardHeader>
            <CardTitle>
              <Flame className="h-5 w-5 text-orange-500" /> Top items:{" "}
              {PERIODS[period].label.toLowerCase()}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {top.length === 0 && (
              <p className="text-sm text-stone-500">No bills yet.</p>
            )}
            {top.map(([id, q]) => (
              <div key={id} title={`${names[id] ?? id}: ${q}`}>
                <div className="flex justify-between text-sm">
                  <span className="truncate">{names[id] ?? id}</span>
                  <span className="tabular-nums text-stone-700">{q}</span>
                </div>
                <div className="mt-0.5 h-2 rounded-full bg-stone-100">
                  <div
                    className="h-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                    style={{ width: `${(q / maxQ) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4">
        <Card>
          <CardHeader className="flex-wrap">
            <CardTitle>
              {days <= 1 ? (
                <Clock className="h-5 w-5 text-orange-500" />
              ) : (
                <CalendarDays className="h-5 w-5 text-orange-500" />
              )}{" "}
              {days <= 1
                ? `${days === 0 ? "Yesterday" : "Today"}'s sales by hour (Rs)`
                : `Daily sales (Rs), last ${days} days`}
            </CardTitle>
            <div className="flex max-w-full overflow-x-auto whitespace-nowrap rounded-xl text-sm ring-1 ring-stone-200">
              {([1, 0, 7, 30, 180] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={cn(
                    "px-3 py-1",
                    days === d
                      ? "bg-stone-900 text-white"
                      : "bg-white hover:bg-stone-50",
                  )}
                >
                  {d === 1 ? "Today" : d === 0 ? "Yesterday" : d === 180 ? "6 months" : `${d} days`}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {days <= 1 ? (
              <HourlyChart
                key={days}
                day={days === 0 ? dayKey(addDays(parseDayKey(today), -1)) : today}
                label={days === 0 ? "yesterday" : "today"}
                isToday={days === 1}
              />
            ) : (
              <>
                <p className="mb-2 text-sm text-stone-500">
                  Total for this period:{" "}
                  <b className="text-stone-900">{rs(rangeTotal)}</b>
                </p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chart}
                      margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
                      barCategoryGap={2}
                    >
                      <CartesianGrid vertical={false} stroke={cc.grid} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: cc.tick }}
                        tickLine={false}
                        axisLine={{ stroke: cc.axis }}
                        interval="preserveStartEnd"
                        minTickGap={16}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: cc.tick }}
                        tickLine={false}
                        axisLine={false}
                        width={56}
                        tickFormatter={(v: number) =>
                          v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v)
                        }
                        allowDecimals={false}
                      />
                      <Tooltip
                        cursor={{ fill: cc.cursor }}
              contentStyle={{ background: cc.tipBg, borderColor: cc.tipBorder, color: cc.tipText, borderRadius: 10 }}
              labelStyle={{ color: cc.tipText, fontWeight: 600 }}
                        formatter={(v) => [rs(Number(v)), "Sale"]}
                        labelFormatter={(l) => String(l)}
                      />
                      <Bar
                        dataKey="sales"
                        fill="#ea580c"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={28}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-stone-500">
        Refreshes every 5 seconds. To view from a phone, the phone and this PC
        must be on the same WiFi.
      </p>
    </div>
  );
}
