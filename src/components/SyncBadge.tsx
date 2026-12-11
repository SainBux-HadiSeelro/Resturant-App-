"use client";
import { useConnected } from "@/lib/hooks";
import { cn } from "@/lib/cn";

/** Green: server aur database se juda. Red: rabta nahi (POS ka server band ya network masla). */
export function SyncBadge({ labelClass }: { labelClass?: string }) {
  const ok = useConnected();
  const label = ok ? "Connected" : "Server unreachable";
  return (
    <span
      title={label}
      className={cn(
        "inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium",
        ok ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800",
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", ok ? "bg-emerald-500" : "animate-pulse bg-red-500")} />
      <span className={labelClass}>{label}</span>
    </span>
  );
}
