"use client";
import { useEffect, useState } from "react";
import { waitForPendingWrites } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { onPendingChange } from "@/lib/sync";
import { useOnline } from "@/lib/hooks";
import { cn } from "@/lib/cn";

/**
 * Green: online + sab sync. Orange: writes ja rahi hain. Red: offline, data laptop par save.
 * Reload ke baad purani pending writes ke liye waitForPendingWrites bhi dekhte hain.
 */
export function SyncBadge() {
  const online = useOnline();
  const [pending, setPending] = useState(0);
  const [bootPending, setBootPending] = useState(true);

  useEffect(() => onPendingChange(setPending), []);
  useEffect(() => {
    let alive = true;
    waitForPendingWrites(db())
      .then(() => alive && setBootPending(false))
      .catch(() => alive && setBootPending(false));
    return () => {
      alive = false;
    };
  }, []);

  const syncing = pending > 0 || bootPending;
  const state = !online ? "offline" : syncing ? "syncing" : "ok";
  const label =
    state === "offline"
      ? `Offline: data laptop par save${pending ? ` (${pending})` : ""}`
      : state === "syncing"
        ? `Sync ho raha hai${pending ? ` (${pending})` : ""}`
        : "Online, sab sync";

  return (
    <span
      title={label}
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap",
        state === "ok" && "bg-emerald-100 text-emerald-800",
        state === "syncing" && "bg-amber-100 text-amber-800",
        state === "offline" && "bg-red-100 text-red-800",
      )}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          state === "ok" && "bg-emerald-500",
          state === "syncing" && "animate-pulse bg-amber-500",
          state === "offline" && "bg-red-500",
        )}
      />
      <span className="hidden sm:inline">{label}</span>
    </span>
  );
}
