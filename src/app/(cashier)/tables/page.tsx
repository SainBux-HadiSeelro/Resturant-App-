"use client";
import Link from "next/link";
import { Armchair, CheckCircle2, Clock, LayoutGrid, Printer, ShoppingBag, TriangleAlert, Utensils } from "lucide-react";
import { useNow, useOpenOrders, useSettings } from "@/lib/hooks";
import { rs } from "@/lib/money";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/PageHeader";

function minutesSince(ms: number, now: number) {
  if (!now) return "";
  const m = Math.max(0, Math.floor((now - ms) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export default function TablesPage() {
  const { settings } = useSettings();
  const { orders } = useOpenOrders();
  const now = useNow();
  const byTable = new Map<number, (typeof orders)[number]>();
  for (const o of orders) if (o.type === "dine_in" && o.table != null) byTable.set(o.table, o);
  const busy = settings.tables.filter((t) => byTable.has(t.id)).length;

  return (
    <div className="p-4">
      <PageHeader
        icon={LayoutGrid}
        title="Tables"
        sub={
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-orange-500" /> {busy} busy
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> {settings.tables.length - busy} free
            </span>
          </span>
        }
      >
        <Link
          href="/takeaway/"
          className="flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-medium text-white shadow-md transition-all hover:bg-stone-800 active:scale-[0.98]"
        >
          <ShoppingBag className="h-5 w-5" /> Takeaway
        </Link>
      </PageHeader>
      {settings.tables.length === 0 && <p className="text-stone-500">No tables. Add tables in Settings.</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {settings.tables.map((t) => {
          const o = byTable.get(t.id);
          const changed = o?.billPrintedAt && o.billPrintedTotal !== o.subtotal;
          return (
            <Link
              key={t.id}
              href={o ? `/order/?id=${o.id}` : `/order/?table=${t.id}`}
              className={cn(
                "group relative flex min-h-36 flex-col overflow-hidden rounded-2xl border p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]",
                o
                  ? "border-orange-300 bg-gradient-to-br from-orange-50 to-amber-100/70 hover:shadow-orange-200"
                  : "border-stone-200/80 bg-white hover:border-emerald-300 hover:shadow-emerald-100",
              )}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-medium uppercase tracking-wide text-stone-400">Table</span>
                  <span className="block text-3xl font-bold leading-none text-stone-900">{t.name}</span>
                </div>
                <span
                  className={cn(
                    "grid h-12 w-12 place-items-center rounded-xl transition-transform group-hover:scale-110",
                    o ? "bg-orange-500 text-white shadow-md shadow-orange-500/30" : "bg-emerald-50 text-emerald-600",
                  )}
                >
                  {o ? <Utensils className="h-7 w-7" /> : <Armchair className="h-7 w-7" />}
                </span>
              </div>
              {o?.billPrintedAt && (
                <span
                  className={cn(
                    "mt-2 flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
                    changed ? "bg-amber-200 text-amber-900" : "bg-sky-100 text-sky-800",
                  )}
                >
                  {changed ? <TriangleAlert className="h-4 w-4" /> : <Printer className="h-4 w-4" />}
                  {changed ? "Bill changed" : "Bill given"}
                </span>
              )}
              {o ? (
                <span className="mt-auto pt-2 text-sm">
                  <span className="text-lg font-bold text-orange-700">{rs(o.subtotal)}</span>
                  <span className="flex items-center gap-1 text-xs text-stone-500">
                    {o.items.reduce((s, l) => s + l.qty, 0)} items · <Clock className="h-3.5 w-3.5" /> {minutesSince(Date.parse(o.createdAt) || now, now)}
                  </span>
                </span>
              ) : (
                <span className="mt-auto flex items-center gap-1 pt-2 text-sm font-medium text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" /> Free
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
