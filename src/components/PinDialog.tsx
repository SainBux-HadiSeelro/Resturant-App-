"use client";
import { useState } from "react";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

/** PIN server par check hota hai (onSubmit error wapis deta hai to yahan dikhta hai). */
export function PinDialog({
  open,
  onClose,
  onSubmit,
  reason,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (pin: string) => Promise<string | null>;
  reason: string;
}) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title="Maalik ka PIN">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const error = await onSubmit(pin);
          setBusy(false);
          if (error) setErr(error);
          else {
            setPin("");
            setErr(null);
          }
        }}
      >
        <p className="text-sm text-stone-600">{reason}</p>
        <Input autoFocus type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
        {err && <p className="text-sm text-red-600">{err}</p>}
        <Button type="submit" className="w-full" disabled={busy || !pin}>
          Manzoor
        </Button>
      </form>
    </Dialog>
  );
}
