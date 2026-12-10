"use client";
import Link from "next/link";
import { useOpenOrders } from "@/lib/hooks";
import { rs } from "@/lib/money";
import { Card } from "@/components/ui/card";

export default function TakeawayPage() {
  const { orders } = useOpenOrders();
  const list = orders.filter((o) => o.type === "takeaway");
  return (
    <div className="p-4">
      <div className="mb-4 flex items-center gap-3">
        <h1 className="text-xl font-semibold">Takeaway</h1>
        <Link href="/order/?type=takeaway" className="ml-auto rounded-lg bg-orange-600 px-5 py-3 font-medium text-white hover:bg-orange-700">
          + New takeaway order
        </Link>
      </div>
      {list.length === 0 ? (
        <p className="text-stone-500">No open takeaway orders.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((o, i) => (
            <Link key={o.id} href={`/order/?id=${o.id}`}>
              <Card className="p-4 hover:border-orange-400">
                <div className="flex justify-between">
                  <span className="font-semibold">
                    Takeaway #{i + 1}
                    {o.billPrintedAt && <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">Bill {o.billNo}</span>}
                  </span>
                  <span className="font-semibold text-orange-800">{rs(o.subtotal)}</span>
                </div>
                <p className="mt-1 truncate text-sm text-stone-500">{o.items.map((l) => `${l.qty}× ${l.name}`).join(", ") || "Empty"}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
