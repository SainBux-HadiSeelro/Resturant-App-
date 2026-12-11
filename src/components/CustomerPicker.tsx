"use client";
import { useEffect, useState } from "react";
import { NotebookPen, UserRound, X } from "lucide-react";
import { Input, Label } from "@/components/ui/input";
import { searchCustomers, type DueCustomer } from "@/server/actions";
import { call } from "@/lib/hooks";
import { rs } from "@/lib/money";

export type PickedCustomer = { id: number | null; name: string; phone: string; balance: number };
export const NO_CUSTOMER: PickedCustomer = { id: null, name: "", phone: "", balance: 0 };

/** Udhar kis ke naam: naam ya phone likhte hi purane customer nazar aate hain, warna naya ban jata hai */
export function CustomerPicker({ value, onChange }: { value: PickedCustomer; onChange: (c: PickedCustomer) => void }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<DueCustomer[]>([]);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const r = text.trim().length < 2 ? null : await call(() => searchCustomers(text));
      if (alive) setFound(r?.ok ? r.data : []);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [text]);

  if (value.id) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
        <UserRound className="h-6 w-6 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-stone-900">{value.name}</div>
          <div className="text-sm text-stone-600">
            {value.phone || "No phone"} · {value.balance > 0 ? `already due ${rs(value.balance)}` : "nothing due before"}
          </div>
        </div>
        <button
          type="button"
          className="rounded-lg p-2 text-stone-600 hover:bg-amber-100"
          aria-label="Choose another customer"
          onClick={() => {
            setText("");
            onChange(NO_CUSTOMER);
          }}
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
      <p className="flex items-center gap-1.5 text-sm font-medium text-amber-900">
        <NotebookPen className="h-4 w-4" /> Who owes this money?
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <Label htmlFor="due-name">Customer name</Label>
          <Input
            id="due-name"
            autoComplete="off"
            value={value.name}
            onChange={(e) => {
              onChange({ ...value, name: e.target.value });
              setText(e.target.value);
            }}
            placeholder="e.g. Ahmed"
          />
        </div>
        <div>
          <Label htmlFor="due-phone">Phone (optional)</Label>
          <Input
            id="due-phone"
            autoComplete="off"
            inputMode="tel"
            value={value.phone}
            onChange={(e) => {
              onChange({ ...value, phone: e.target.value });
              setText(e.target.value);
            }}
            placeholder="03xx xxxxxxx"
          />
        </div>
      </div>
      {found.length > 0 && (
        <div className="divide-y divide-stone-100 overflow-hidden rounded-lg bg-white ring-1 ring-stone-200">
          {found.map((c) => (
            <button
              key={c.id}
              type="button"
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-orange-50"
              onClick={() => {
                setFound([]);
                onChange({ id: c.id, name: c.name, phone: c.phone ?? "", balance: c.balance });
              }}
            >
              <span className="min-w-0 truncate">
                <b>{c.name}</b> <span className="text-stone-500">{c.phone}</span>
              </span>
              <span className="shrink-0 text-stone-600">{c.balance > 0 ? `due ${rs(c.balance)}` : "clear"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
