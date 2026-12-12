"use client";
import { useState } from "react";
import { Ban } from "lucide-react";
import { voidOrder } from "@/server/actions";
import { call } from "@/lib/hooks";
import { rs } from "@/lib/money";
import { showError } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import type { Order } from "@/lib/types";

/** Paid bill ko void karna: wajah zaroori. Bill page aur Bills screen dono par yahi form. */
export function VoidBillForm({ order, onVoided, onCancel }: { order: Order; onVoided: (o: Order) => void; onCancel?: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!reason.trim() || busy) return;
        setBusy(true);
        const r = await call(() => voidOrder(order.id, reason.trim()));
        setBusy(false);
        if (r.ok) onVoided(r.data);
        else showError(r.error);
      }}
    >
      <p className="text-sm text-stone-600">
        A voided bill is removed from sales but kept on record. A reason is required.
        {order.dueAmount > 0 && ` The due of ${rs(order.dueAmount)} (${order.dueCustomerName}) is also removed.`}
      </p>
      <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. wrong item entered" required autoFocus />
      <div className="flex gap-2">
        {onCancel && (
          <Button type="button" variant="outline" className="flex-1" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="destructive" className="flex-1" disabled={!reason.trim() || busy}>
          <Ban className="h-4 w-4" /> Void {rs(order.total)}
        </Button>
      </div>
    </form>
  );
}
