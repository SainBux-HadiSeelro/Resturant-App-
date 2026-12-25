"use client";
import Link from "next/link";
import { Armchair, CheckCircle2, Clock, LayoutGrid, Printer, ShoppingBag, TriangleAlert, Utensils } from "lucide-react";
import { useNow, useOpenOrders, useSettings } from "@/lib/hooks";
import { rs } from "@/lib/money";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/PageHeader";

/** Card par zyada se zyada itni lines (bill badge ho to ek kam); baqi "+N more" */
const MAX_ROWS = 4;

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
  // Ek table par do order: PC aur online ne ek hi waqt khole (internet band tha). Dono dikhao, koi gum na ho.
  const extra: (typeof orders)[number][] = [];
  for (const o of orders)
    if (o.type === "dine_in" && o.table != null) {
      if (byTable.has(o.table)) extra.push(o);
      else byTable.set(o.table, o);
    }
  const busy = settings.tables.filter((t) => byTable.has(t.id)).length;

  return (
    <div className="p-4">
      <PageHeader
        icon={LayoutGrid}
        title="Tables"
        sub={
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> {busy} busy
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> {settings.tables.length - busy} free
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
      {extra.length > 0 && (
        <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <b>Two orders on one table.</b> They were opened at the same time on the PC and online. Open the second one and bill it, or move it to a free table:
          <span className="mt-2 flex flex-wrap gap-2">
            {extra.map((o) => (
              <Link key={o.id} href={`/order/?id=${o.id}`} className="rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700">
                Table {o.tableName ?? o.table} · {rs(o.subtotal)}
              </Link>
            ))}
          </span>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {settings.tables.map((t) => {
          const o = byTable.get(t.id);
          const changed = o?.billPrintedAt && o.billPrintedTotal !== o.subtotal;
          const lines = o?.items ?? [];
          const rows = o?.billPrintedAt ? MAX_ROWS - 1 : MAX_ROWS;
          const shown = lines.length <= rows ? lines.length : rows - 1;
          const extra = lines.length - shown;
          return (
            <Link
              key={t.id}
              href={o ? `/order/?id=${o.id}` : `/order/?table=${t.id}`}
              aria-label={o ? `Table ${t.name}: busy, ${rs(o.subtotal)}` : `Table ${t.name}: free`}
              className={cn(
                "group relative flex h-56 flex-col overflow-hidden rounded-2xl p-3.5 text-white shadow-md transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98]",
                o ? "bg-red-600 shadow-red-600/25 hover:bg-red-700" : "bg-emerald-600 shadow-emerald-600/25 hover:bg-emerald-700",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold uppercase tracking-wide text-white/80">Table</span>
                  <span className="block truncate text-3xl font-extrabold leading-none">{t.name}</span>
                </div>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/20 transition-transform group-hover:scale-110">
                  {o ? <Utensils className="h-6 w-6" /> : <Armchair className="h-6 w-6" />}
                </span>
              </div>

              {o ? (
                <>
                  {o.billPrintedAt && (
                    <span
                      className={cn(
                        "mt-1.5 flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
                        changed ? "bg-amber-300 text-amber-950" : "bg-white text-red-700",
                      )}
                    >
                      {changed ? <TriangleAlert className="h-3.5 w-3.5" /> : <Printer className="h-3.5 w-3.5" />}
                      {changed ? "Bill changed" : "Bill printed"}
                    </span>
                  )}
                  <ul className="mt-1.5 min-h-0 flex-1 space-y-0.5 overflow-hidden text-sm leading-snug">
                    {lines.slice(0, shown).map((l, i) => (
                      <li key={i} className="truncate" title={`${l.qty} x ${l.name}`}>
                        <b>{l.qty} x</b> {l.name}
                      </li>
                    ))}
                    {extra > 0 && <li className="text-xs font-semibold text-white/85">+{extra} more</li>}
                    {lines.length === 0 && <li className="text-white/85">No items yet</li>}
                  </ul>
                  <div className="mt-1 flex items-end justify-between gap-2 border-t border-white/25 pt-1.5">
                    <span className="text-lg font-extrabold leading-none">{rs(o.subtotal)}</span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-white/85">
                      <Clock className="h-3.5 w-3.5" /> {minutesSince(Date.parse(o.createdAt) || now, now)}
                    </span>
                  </div>
                </>
              ) : (
                <span className="mt-auto flex items-center gap-1.5 text-lg font-bold">
                  <CheckCircle2 className="h-6 w-6" /> Free
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
