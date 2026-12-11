import * as React from "react";
import { cn } from "@/lib/cn";

type Variant = "default" | "secondary" | "outline" | "ghost" | "destructive" | "success";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  default: "bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-md shadow-orange-600/25 hover:from-orange-600 hover:to-orange-700",
  secondary: "bg-stone-100 text-stone-900 hover:bg-stone-200",
  outline: "border border-stone-200 bg-white text-stone-900 shadow-sm hover:border-orange-300 hover:bg-orange-50/50",
  ghost: "text-stone-700 hover:bg-stone-100",
  destructive: "bg-gradient-to-b from-red-500 to-red-600 text-white shadow-md shadow-red-600/25 hover:from-red-600 hover:to-red-700",
  success: "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-600/25 hover:from-emerald-600 hover:to-emerald-700",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm [&_svg]:h-[18px] [&_svg]:w-[18px]",
  md: "h-11 px-4 [&_svg]:h-5 [&_svg]:w-5",
  lg: "h-13 px-6 text-lg [&_svg]:h-6 [&_svg]:w-6",
  icon: "h-10 w-10 [&_svg]:h-5 [&_svg]:w-5",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({ className, variant = "default", size = "md", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}
