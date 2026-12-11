"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, ChefHat, Files, HandCoins, ClipboardList, LayoutGrid, LogOut, Menu as MenuIcon, Settings, ShoppingBag, Users, UtensilsCrossed, X } from "lucide-react";
import { logout, useAuth } from "./AuthProvider";
import { SyncBadge } from "./SyncBadge";
import { can } from "@/lib/perms";
import { useSettings } from "@/lib/hooks";
import type { Permission, UserProfile } from "@/lib/types";
import { cn } from "@/lib/cn";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; show: (u: UserProfile) => boolean };

const NAV: NavItem[] = [
  { href: "/dashboard/", label: "Dashboard", icon: BarChart3, show: (u) => can(u, "dashboard") },
  { href: "/tables/", label: "Tables", icon: LayoutGrid, show: () => true },
  { href: "/takeaway/", label: "Takeaway", icon: ShoppingBag, show: () => true },
  { href: "/bills/", label: "Bills", icon: Files, show: (u) => can(u, "bills") },
  { href: "/expenses/", label: "Expenses", icon: HandCoins, show: (u) => can(u, "expenses") },
  { href: "/reports/", label: "Reports", icon: ClipboardList, show: (u) => can(u, "reports") },
  { href: "/menu/", label: "Menu", icon: UtensilsCrossed, show: (u) => can(u, "menu") },
  { href: "/settings/", label: "Settings", icon: Settings, show: (u) => can(u, "settings") },
  { href: "/users/", label: "Users", icon: Users, show: (u) => u.role === "owner" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const state = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { settings } = useSettings();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (state.status === "signedOut") router.replace("/login/");
  }, [state.status, router]);

  useEffect(() => {
    const onErr = (e: Event) => {
      const d = (e as CustomEvent).detail as { message: string };
      setToast(d.message);
      setTimeout(() => setToast(null), 6000);
    };
    window.addEventListener("pos-error", onErr);
    return () => window.removeEventListener("pos-error", onErr);
  }, []);

  if (state.status === "loading" || state.status === "signedOut") {
    return <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-stone-500">
        <ChefHat className="h-10 w-10 animate-pulse text-orange-500" />
        Loading…
      </div>;
  }
  const profile = state.profile;
  const items = NAV.filter((n) => n.show(profile));

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-stone-200/70 bg-white/80 shadow-sm shadow-stone-200/50 backdrop-blur-md print:hidden">
        <div className="flex h-16 items-center gap-3 px-3">
          <button className="rounded p-2 hover:bg-stone-100 lg:hidden" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
            {open ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
          <Link href={items[0]?.href ?? "/"} className="flex shrink-0 items-center gap-2.5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/30">
              <ChefHat className="h-7 w-7" />
            </span>
            <span className="whitespace-nowrap leading-tight">
              <span className="block truncate font-bold tracking-tight text-stone-900">{settings.name || "Restaurant POS"}</span>
              <span className="hidden text-[11px] font-medium uppercase tracking-wider text-orange-600 2xl:block">Point of sale</span>
            </span>
          </Link>
          <nav className="ml-2 hidden min-w-0 items-center gap-0.5 overflow-x-auto lg:flex">
            {items.map((n) => (
              <NavLink key={n.href} item={n} active={pathname.startsWith(n.href)} />
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <SyncBadge />
            <span className="hidden items-center gap-2 rounded-full border border-stone-200 bg-white p-1 text-sm text-stone-700 md:flex 2xl:pr-3" title={profile.name}>
              <span className="grid h-7 w-7 place-items-center rounded-full bg-stone-900 text-xs font-bold text-white">
                {profile.name.trim().charAt(0).toUpperCase() || "?"}
              </span>
              <span className="hidden leading-tight 2xl:block">
                {profile.name}
                <span className="block text-[10px] uppercase tracking-wide text-stone-400">{profile.role}</span>
              </span>
            </span>
            <button
              className="rounded-xl p-2 text-stone-600 transition-colors hover:bg-red-50 hover:text-red-600"
              title="Logout"
              aria-label="Logout"
              onClick={() => {
                logout();
              }}
            >
              <LogOut className="h-6 w-6" />
            </button>
          </div>
        </div>
        {open && (
          <nav className="grid gap-1 border-t border-stone-100 p-2 lg:hidden" onClick={() => setOpen(false)}>
            {items.map((n) => (
              <NavLink key={n.href} item={n} active={pathname.startsWith(n.href)} />
            ))}
          </nav>
        )}
      </header>
      <main className="flex-1">{children}</main>
      {toast && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-red-600 px-4 py-2.5 text-white shadow-xl shadow-red-600/30 print:hidden">{toast}</div>
      )}
    </div>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition-all",
        active ? "bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-md shadow-orange-500/30" : "text-stone-600 hover:bg-orange-50 hover:text-orange-700",
      )}
    >
      <Icon className="h-5 w-5" />
      {item.label}
    </Link>
  );
}

/** Page tabhi dikhe jab user ko ijazat ho */
export function RequirePerm({ perm, ownerOnly, children }: { perm?: Permission; ownerOnly?: boolean; children: React.ReactNode }) {
  const state = useAuth();
  if (state.status !== "ready") return null;
  const ok = ownerOnly ? state.profile.role === "owner" : perm ? can(state.profile, perm) : true;
  if (!ok)
    return (
      <div className="mx-auto mt-16 max-w-sm rounded-2xl border border-stone-200 bg-white p-8 text-center text-stone-500 shadow-sm">
        <Settings className="mx-auto mb-3 h-8 w-8 text-stone-300" />
        You don&apos;t have access to this screen. Ask the owner.
      </div>
    );
  return <>{children}</>;
}
