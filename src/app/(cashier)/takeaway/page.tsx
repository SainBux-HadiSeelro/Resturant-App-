"use client";
import Link from "next/link";
import { PackageOpen, Plus, Printer, ShoppingBag } from "lucide-react";
import { useOpenOrders } from "@/lib/hooks";
import { rs } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/PageHeader";

export default function TakeawayPage() {
  const { orders } = useOpenOrders();
  const list = orders.filter((o) => o.type === "takeaway");
  return (
    <div className="p-4">
      <PageHeader icon={ShoppingBag} title="Takeaway" sub={`${list.length} open order${list.length === 1 ? "" : "s"}`}>
        <Link
          href="/order/?type=takeaway"
          className="flex items-center gap-2 rounded-xl bg-gradient-to-b from-orange-500 to-orange-600 px-5 py-3 font-medium text-white shadow-md shadow-orange-500/30 transition-all hover:from-orange-600 hover:to-orange-700 active:scale-[0.98]"
        >
          <Plus className="h-5 w-5" /> New takeaway order
        </Link>
      </PageHeader>
      {list.length === 0 ? (
        <div className="mx-auto mt-10 max-w-sm rounded-2xl border border-dashed border-stone-300 bg-white/60 p-10 text-center text-stone-500">
          <PackageOpen className="mx-auto mb-3 h-14 w-14 text-stone-300" />
          No open takeaway orders.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((o, i) => (
            <Link key={o.id} href={`/order/?id=${o.id}`}>
              <Card className="flex gap-3 p-4 transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-lg">
                <span className="grid h-13 w-13 shrink-0 place-items-center rounded-xl bg-orange-500 text-white shadow-md shadow-orange-500/30">
                  <ShoppingBag className="h-7 w-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">
                      Takeaway #{i + 1}
                      {o.billPrintedAt && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">
                          <Printer className="h-3 w-3" /> Bill {o.billNo}
                        </span>
                      )}
                    </span>
                    <span className="font-bold text-orange-700">{rs(o.subtotal)}</span>
                  </div>
                  <p className="mt-1 truncate text-sm text-stone-500">{o.items.map((l) => `${l.qty}× ${l.name}`).join(", ") || "Empty"}</p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
