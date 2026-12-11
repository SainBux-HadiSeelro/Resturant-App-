import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

const TONES = {
  orange: "bg-orange-100 text-orange-600",
  emerald: "bg-emerald-100 text-emerald-600",
  sky: "bg-sky-100 text-sky-600",
  violet: "bg-violet-100 text-violet-600",
  rose: "bg-rose-100 text-rose-600",
  amber: "bg-amber-100 text-amber-700",
  stone: "bg-stone-100 text-stone-600",
} as const;

export function Stat({
  label,
  value,
  sub,
  className,
  icon: Icon,
  tone = "stone",
  highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  className?: string;
  icon?: LucideIcon;
  tone?: keyof typeof TONES;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border p-4 shadow-sm",
        highlight ? "border-transparent bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-orange-500/30" : "border-stone-200/80 bg-white",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className={cn("text-sm", highlight ? "text-orange-50" : "text-stone-500")}>{label}</div>
        {Icon && (
          <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-xl", highlight ? "bg-white/20 text-white" : TONES[tone])}>
            <Icon className="h-7 w-7" />
          </span>
        )}
      </div>
      <div className={cn("mt-1 text-2xl font-bold tabular-nums", highlight ? "text-white" : "text-stone-900")}>{value}</div>
      {sub && <div className={cn("mt-0.5 text-xs", highlight ? "text-orange-50" : "text-stone-500")}>{sub}</div>}
    </div>
  );
}
