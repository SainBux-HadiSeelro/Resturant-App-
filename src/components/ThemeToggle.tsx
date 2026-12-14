"use client";
import { Moon, Sun } from "lucide-react";
import { setDark, useDark } from "@/lib/theme";
import { cn } from "@/lib/cn";

/** Dark mode ka button. withLabel: sidebar mein "Dark mode" likha aur switch; warna sirf icon. */
export function ThemeToggle({ withLabel, labelClass, className }: { withLabel?: boolean; labelClass?: string; className?: string }) {
  const dark = useDark();
  const Icon = dark ? Sun : Moon;
  const text = dark ? "Light mode" : "Dark mode";
  return (
    <button
      type="button"
      onClick={() => setDark(!dark)}
      title={text}
      aria-label={text}
      aria-pressed={dark}
      className={cn(
        "flex items-center gap-3 rounded-xl text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900",
        withLabel ? "h-11 w-full px-3 text-[15px] font-medium" : "h-10 w-10 justify-center",
        className,
      )}
    >
      <Icon className={cn("h-5 w-5 shrink-0", dark ? "text-amber-400" : "text-stone-600")} />
      {withLabel && (
        <>
          <span className={cn("flex-1 text-left", labelClass)}>Dark mode</span>
          <span
            aria-hidden
            className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", dark ? "bg-orange-500" : "bg-stone-300", labelClass)}
          >
            <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", dark ? "left-[22px]" : "left-0.5")} style={{ backgroundColor: "#fff" }} />
          </span>
        </>
      )}
    </button>
  );
}
