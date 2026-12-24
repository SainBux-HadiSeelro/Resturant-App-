"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import type { Approval } from "@/server/actions";

/** Wajah, aur zaroorat ho to owner PIN. onSubmit error wapis de to yahin dikhta hai. */
export function ApprovalForm({
  text,
  needPin,
  reasons,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  text: string;
  needPin: boolean;
  reasons: string[];
  submitLabel: string;
  onSubmit: (a: Approval) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const error = await onSubmit({ reason: reason.trim(), pin: needPin ? pin : undefined });
        setBusy(false);
        setErr(error);
        if (error) setPin("");
      }}
    >
      <p className="text-sm text-stone-600">{text}</p>
      <div>
        <Label htmlFor="ap-reason">Reason</Label>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {reasons.map((r) => (
            <Button key={r} type="button" variant="outline" size="sm" onClick={() => setReason(r)}>
              {r}
            </Button>
          ))}
        </div>
        <Input id="ap-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why?" />
      </div>
      {needPin && (
        <div>
          <Label htmlFor="ap-pin">Owner PIN</Label>
          <Input id="ap-pin" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
        </div>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          No
        </Button>
        <Button type="submit" variant="destructive" disabled={busy || !reason.trim() || (needPin && !pin)}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
