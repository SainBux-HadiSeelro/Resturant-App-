"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Menu, MenuItem } from "@/lib/types";
import { num } from "@/lib/money";
import { cn } from "@/lib/cn";

export function MenuGrid({ menu, onAdd }: { menu: Menu; onAdd: (item: MenuItem) => void }) {
  const [cat, setCat] = useState<string>("__all");
  const [q, setQ] = useState("");
  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    return menu.items.filter((i) => i.active && (s ? i.name.toLowerCase().includes(s) : cat === "__all" || i.category === cat));
  }, [menu.items, cat, q]);

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Item dhoondein…"
            className="h-10 w-full rounded-lg border border-stone-300 bg-white pl-9 pr-3 outline-none focus:border-orange-500"
          />
        </div>
      </div>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {["__all", ...menu.categories].map((c) => (
          <button
            key={c}
            onClick={() => {
              setCat(c);
              setQ("");
            }}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-sm font-medium",
              cat === c && !q ? "bg-orange-600 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100",
            )}
          >
            {c === "__all" ? "Sab" : c}
          </button>
        ))}
      </div>
      <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
        {items.map((i) => (
          <button
            key={i.id}
            onClick={() => onAdd(i)}
            className="flex min-h-20 flex-col items-start justify-between rounded-xl border border-stone-200 bg-white p-3 text-left shadow-sm hover:border-orange-400 active:scale-[0.98]"
          >
            <span className="font-medium leading-tight">{i.name}</span>
            <span className="text-sm text-stone-500">Rs {num(i.price)}</span>
          </button>
        ))}
        {items.length === 0 && <p className="col-span-full text-stone-500">Koi item nahi mila.</p>}
      </div>
    </div>
  );
}
