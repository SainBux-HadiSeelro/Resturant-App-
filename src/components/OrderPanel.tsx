"use client";
import { useState } from "react";
import { Minus, Plus, StickyNote, Trash2 } from "lucide-react";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import type { OrderLine } from "@/lib/types";
import { num, rs } from "@/lib/money";
import { subtotalOf } from "@/lib/payment";

export function OrderPanel({
  lines,
  onChange,
  readOnly,
}: {
  lines: OrderLine[];
  onChange: (lines: OrderLine[]) => void;
  readOnly?: boolean;
}) {
  const [noteIdx, setNoteIdx] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const update = (idx: number, patch: Partial<OrderLine> | null) => {
    const next = lines.slice();
    if (patch === null) next.splice(idx, 1);
    else next[idx] = { ...next[idx], ...patch };
    onChange(next.filter((l) => l.qty > 0));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-2 overflow-y-auto">
        {lines.length === 0 && <p className="py-8 text-center text-stone-400">Pick items from the menu</p>}
        {lines.map((l, idx) => (
          <div key={`${l.itemId}-${idx}`} className="rounded-lg border border-stone-200 bg-white p-2">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{l.name}</div>
                <div className="text-xs text-stone-500">
                  {l.qty} × {num(l.price)} = <span className="font-medium text-stone-800">{num(l.qty * l.price)}</span>
                </div>
              </div>
              {!readOnly && (
                <div className="flex items-center gap-1">
                  <button aria-label="Decrease" className="rounded-lg bg-stone-100 p-2 hover:bg-stone-200" onClick={() => update(idx, { qty: l.qty - 1 })}>
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-7 text-center font-semibold">{l.qty}</span>
                  <button aria-label="Increase" className="rounded-lg bg-stone-100 p-2 hover:bg-stone-200" onClick={() => update(idx, { qty: l.qty + 1 })}>
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    aria-label="Note"
                    title="Note (e.g. less spicy)"
                    className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
                    onClick={() => {
                      setNoteText(l.note);
                      setNoteIdx(idx);
                    }}
                  >
                    <StickyNote className="h-4 w-4" />
                  </button>
                  <button aria-label="Remove" className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={() => update(idx, null)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
            {l.note && <div className="mt-1 text-xs italic text-orange-700">Note: {l.note}</div>}
          </div>
        ))}
      </div>
      <Dialog open={noteIdx !== null} onClose={() => setNoteIdx(null)} title="Item note">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (noteIdx !== null) update(noteIdx, { note: noteText.trim() });
            setNoteIdx(null);
          }}
          className="space-y-3"
        >
          <Input autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="e.g. less spicy, extra raita" />
          <Button type="submit" className="w-full">
            Save
          </Button>
        </form>
      </Dialog>
      <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-3 text-lg">
        <span>Subtotal</span>
        <span className="font-bold">{rs(subtotalOf(lines))}</span>
      </div>
    </div>
  );
}
