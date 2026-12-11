"use client";
import { useMemo, useState } from "react";
import { LayoutGrid, Search } from "lucide-react";
import { iconFor } from "@/lib/itemIcon";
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
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search items…"
            className="h-11 w-full rounded-xl border border-stone-200 bg-white pl-10 pr-3 shadow-sm outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
          />
        </div>
      </div>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {["__all", ...menu.categories].map((c) => {
          const CatIcon = c === "__all" ? LayoutGrid : iconFor(c);
          return (
          <button
            key={c}
            onClick={() => {
              setCat(c);
              setQ("");
            }}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-all",
              cat === c && !q ? "bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-md shadow-orange-500/30" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-orange-50 hover:text-orange-700",
            )}
          >
            <CatIcon className="h-5 w-5" />
            {c === "__all" ? "All" : c}
          </button>
          );
        })}
      </div>
      <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 min-[1360px]:grid-cols-4">
        {items.map((i) => {
          const Icon = iconFor(i.name, i.category);
          return (
            <button
              key={i.id}
              onClick={() => onAdd(i)}
              className="group flex min-h-24 items-start gap-3 rounded-2xl border border-stone-200/80 bg-white p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md active:scale-[0.97]"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600 transition-colors group-hover:bg-orange-500 group-hover:text-white">
                <Icon className="h-7 w-7" />
              </span>
              <span className="flex min-h-full flex-1 flex-col justify-between gap-1 self-stretch">
                <span className="font-medium leading-tight text-stone-900">{i.name}</span>
                <span className="w-fit rounded-md bg-stone-100 px-1.5 py-0.5 text-sm font-semibold text-stone-700">Rs {num(i.price)}</span>
              </span>
            </button>
          );
        })}
        {items.length === 0 && <p className="col-span-full text-stone-500">No items found.</p>}
      </div>
    </div>
  );
}
