"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, ChefHat, NotebookPen, Files, HandCoins, ClipboardList, LayoutGrid, LogOut, Menu as MenuIcon, Settings, ShoppingBag, Users, UtensilsCrossed, Vault, X } from "lucide-react";
import { logout, useAuth } from "./AuthProvider";
import { SyncBadge } from "./SyncBadge";
import { ThemeToggle } from "./ThemeToggle";
import { VersionWatcher } from "./UpdateCard";
import { CLOUD_PAGES, CloudBanner, NotOnline } from "./CloudBanner";
import { can } from "@/lib/perms";
import type { Permission, UserProfile } from "@/lib/types";
import { cn } from "@/lib/cn";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; show: (u: UserProfile) => boolean };

const NAV: NavItem[] = [
  { href: "/dashboard/", label: "Dashboard", icon: BarChart3, show: (u) => can(u, "dashboard") },
  { href: "/tables/", label: "Tables", icon: LayoutGrid, show: () => true },
  { href: "/takeaway/", label: "Takeaway", icon: ShoppingBag, show: () => true },
  { href: "/bills/", label: "Bills", icon: Files, show: (u) => can(u, "bills") },
  { href: "/expenses/", label: "Expenses", icon: HandCoins, show: (u) => can(u, "expenses") },
  { href: "/dues/", label: "Dues", icon: NotebookPen, show: (u) => can(u, "dues") },
  { href: "/closing/", label: "Cash closing", icon: Vault, show: (u) => can(u, "closing") },
  { href: "/reports/", label: "Reports", icon: ClipboardList, show: (u) => can(u, "reports") },
  { href: "/menu/", label: "Menu", icon: UtensilsCrossed, show: (u) => can(u, "menu") },
  { href: "/settings/", label: "Settings", icon: Settings, show: (u) => can(u, "settings") },
  { href: "/users/", label: "Users", icon: Users, show: (u) => u.role === "owner" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const state = useAuth();
  const router = useRouter();
  const pathname = usePathname();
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
  const cloud = !!profile.cloud;
  const items = NAV.filter((n) => n.show(profile) && (!cloud || CLOUD_PAGES.includes(n.href)));
  const allowed = !cloud || CLOUD_PAGES.some((p) => pathname.startsWith(p));
  const sidebar = { items, pathname, profile };

  return (
    <div className="min-h-screen md:pl-[72px] lg:pl-64 print:pl-0">
      {/* Tablet: sirf icons. Desktop: poori sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[72px] border-r border-stone-200 bg-white md:block lg:w-64 print:hidden">
        <Sidebar {...sidebar} rail />
      </aside>

      {/* Mobile: upar patli bar, aur menu left se khulta hai */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-stone-200 bg-white px-2 md:hidden print:hidden">
        <button className="rounded-lg p-2 text-stone-700 hover:bg-stone-100" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <MenuIcon className="h-6 w-6" />
        </button>
        <span className="truncate text-xl font-extrabold tracking-tight text-stone-900">Restaurant Name</span>
        <span className="ml-auto flex items-center gap-1">
          <SyncBadge labelClass="hidden" />
          <ThemeToggle />
        </span>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden print:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl">
            <button className="absolute right-2 top-3 rounded-lg p-2 text-stone-500 hover:bg-stone-100" aria-label="Close menu" onClick={() => setOpen(false)}>
              <X className="h-5 w-5" />
            </button>
            <Sidebar {...sidebar} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      {!cloud && <VersionWatcher />}
      {cloud && <CloudBanner />}
      <main>{allowed ? children : <NotOnline />}</main>
      {toast && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-red-600 px-4 py-2.5 text-white shadow-xl shadow-red-600/30 print:hidden">{toast}</div>
      )}
    </div>
  );
}

/** rail: md se lg tak sirf icons, lg par poore naam. Drawer me hamesha poore naam. */
function Sidebar({ items, pathname, profile, rail, onNavigate }: { items: NavItem[]; pathname: string; profile: UserProfile; rail?: boolean; onNavigate?: () => void }) {
  const label = rail ? "hidden lg:block" : "block";
  const row = rail ? "justify-center lg:justify-start" : "justify-start";
  return (
    <div className="flex h-full flex-col">
      <Link href={items[0]?.href ?? "/"} onClick={onNavigate} title="Restaurant Name" className={cn("flex h-18 shrink-0 items-center gap-2.5 px-3", row)}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/30">
          <ChefHat className="h-7 w-7" />
        </span>
        <span className={cn("whitespace-nowrap text-xl font-extrabold tracking-tight text-stone-900", label)}>Restaurant Name</span>
      </Link>
      <div className={cn("px-3 pb-1", rail && "flex justify-center lg:block")}>
        {rail ? (
          <>
            <ThemeToggle className="lg:hidden" />
            <ThemeToggle withLabel className="hidden lg:flex" />
          </>
        ) : (
          <ThemeToggle withLabel />
        )}
      </div>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto border-t border-stone-200 px-3 py-2">
        {items.map((n) => {
          const active = pathname.startsWith(n.href);
          const Icon = n.icon;
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={onNavigate}
              title={n.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors",
                row,
                active ? "bg-orange-50 font-semibold text-orange-700" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
              )}
            >
              {active && <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-orange-500" />}
              <Icon className="h-5 w-5 shrink-0" />
              <span className={label}>{n.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="shrink-0 space-y-2 border-t border-stone-200 p-3">
        {profile.role === "owner" && !profile.cloud && (
          <Link href="/developer/" onClick={onNavigate} className={cn("block text-xs text-stone-400 hover:text-stone-600 hover:underline", rail && "hidden lg:block")}>
            Developer
          </Link>
        )}
        <div className={cn("flex", row)}>
          <SyncBadge labelClass={rail ? "hidden lg:inline" : undefined} />
        </div>
        <div className={cn("flex items-center gap-2.5", rail && "flex-col lg:flex-row")}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-stone-900 text-sm font-bold text-white" title={profile.name}>
            {profile.name.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <span className={cn("min-w-0 flex-1 leading-tight", label)}>
            <span className="block truncate text-sm font-semibold text-stone-900">{profile.name}</span>
            <span className="block text-[11px] uppercase tracking-wide text-stone-500">{profile.role}</span>
          </span>
          <button className="rounded-xl p-2 text-stone-600 transition-colors hover:bg-red-50 hover:text-red-600" title="Logout" aria-label="Logout" onClick={() => logout()}>
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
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
