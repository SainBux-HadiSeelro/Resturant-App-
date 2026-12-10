"use client";
import Link from "next/link";
import { useNow, useOpenOrders, useSettings } from "@/lib/hooks";
import { rs } from "@/lib/money";
import { cn } from "@/lib/cn";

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
      <div className="mb-4 flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-semibold">Tables</h1>
        <span className="text-sm text-stone-500">
          {busy} busy · {settings.tables.length - busy} free
        </span>
        <Link href="/takeaway/" className="ml-auto rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white">
          + Takeaway
        </Link>
      </div>
      {settings.tables.length === 0 && <p className="text-stone-500">No tables. Add tables in Settings.</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {settings.tables.map((t) => {
          const o = byTable.get(t.id);
          return (
            <Link
              key={t.id}
              href={o ? `/order/?id=${o.id}` : `/order/?table=${t.id}`}
              className={cn(
                "flex min-h-28 flex-col rounded-xl border-2 p-3 transition-colors",
                o ? "border-orange-400 bg-orange-50 hover:bg-orange-100" : "border-stone-200 bg-white hover:border-stone-400",
              )}
            >
              <span className="text-sm text-stone-500">Table</span>
              <span className="text-2xl font-bold">{t.name}</span>
              {o?.billPrintedAt && (
                <span className={cn("mt-1 w-fit rounded-full px-2 py-0.5 text-xs font-medium", o.billPrintedTotal !== o.subtotal ? "bg-amber-200 text-amber-900" : "bg-sky-100 text-sky-800")}>
                  {o.billPrintedTotal !== o.subtotal ? "Bill changed" : "Bill given"}
                </span>
              )}
              {o ? (
                <span className="mt-auto text-sm">
                  <span className="font-semibold text-orange-800">{rs(o.subtotal)}</span>
                  <span className="block text-xs text-stone-500">
                    {o.items.reduce((s, l) => s + l.qty, 0)} items · {minutesSince(Date.parse(o.createdAt) || now, now)}
                  </span>
                </span>
              ) : (
                <span className="mt-auto text-sm text-emerald-700">Free</span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
