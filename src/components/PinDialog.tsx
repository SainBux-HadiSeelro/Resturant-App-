"use client";
import { useState } from "react";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { checkOwnerPin } from "@/lib/pin";

export function PinDialog({ open, onClose, onOk, reason }: { open: boolean; onClose: () => void; onOk: () => void; reason: string }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <Dialog open={open} onClose={onClose} title="Maalik ka PIN">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await checkOwnerPin(pin);
          if (r === "unset") setErr("Maalik ne abhi PIN set nahi kiya (Settings me set karein).");
          else if (!r) setErr("PIN ghalat hai.");
          else {
            setPin("");
            setErr(null);
            onOk();
          }
        }}
      >
        <p className="text-sm text-stone-600">{reason}</p>
        <Input autoFocus type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="PIN" />
        {err && <p className="text-sm text-red-600">{err}</p>}
        <Button type="submit" className="w-full">
          Manzoor
        </Button>
      </form>
    </Dialog>
  );
}
