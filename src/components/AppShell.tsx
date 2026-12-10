"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { BarChart3, ClipboardList, LayoutGrid, LogOut, Menu as MenuIcon, Settings, ShoppingBag, Users, UtensilsCrossed, X } from "lucide-react";
import { logout, useAuth } from "./AuthProvider";
import { SyncBadge } from "./SyncBadge";
import { can } from "@/lib/perms";
import { db } from "@/lib/firebase";
import { useSettings } from "@/lib/hooks";
import type { Permission, UserProfile } from "@/lib/types";
import { cn } from "@/lib/cn";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; show: (u: UserProfile) => boolean };

const NAV: NavItem[] = [
  { href: "/tables/", label: "Tables", icon: LayoutGrid, show: () => true },
  { href: "/takeaway/", label: "Takeaway", icon: ShoppingBag, show: () => true },
  { href: "/dashboard/", label: "Dashboard", icon: BarChart3, show: (u) => can(u, "dashboard") },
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

  // Maalik ka PIN hash cache me rakhna, taake discount PIN offline bhi check ho sake
  const ready = state.status === "ready";
  useEffect(() => {
    if (!ready) return;
    return onSnapshot(doc(db(), "settings", "pin"), () => {}, () => {});
  }, [ready]);

  useEffect(() => {
    const onErr = (e: Event) => {
      const d = (e as CustomEvent).detail as { message: string };
      setToast(d.message.includes("permission") ? "Is kaam ki ijazat nahi (maalik se poochein)." : `Save me masla: ${d.message}`);
      setTimeout(() => setToast(null), 6000);
    };
    window.addEventListener("pos-write-error", onErr);
    return () => window.removeEventListener("pos-write-error", onErr);
  }, []);

  if (state.status === "unconfigured") return <Unconfigured />;
  if (state.status === "loading" || state.status === "signedOut") {
    return <div className="flex min-h-screen items-center justify-center text-stone-500">Load ho raha hai…</div>;
  }
  if (state.status === "noProfile") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg">Is account ko abhi app ki ijazat nahi mili.</p>
        <p className="text-stone-500">{state.user.email}: maalik se kahein ke Users screen se aapko add kare.</p>
        <button className="text-orange-700 underline" onClick={() => logout()}>
          Logout
        </button>
      </div>
    );
  }

  const profile = state.profile;
  const items = NAV.filter((n) => n.show(profile));

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur print:hidden">
        <div className="flex h-14 items-center gap-3 px-3">
          <button className="rounded p-2 hover:bg-stone-100 lg:hidden" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
            {open ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
          <Link href={items[0]?.href ?? "/"} className="truncate font-semibold text-orange-700">
            {settings.name || "Restaurant POS"}
          </Link>
          <nav className="ml-4 hidden items-center gap-1 lg:flex">
            {items.map((n) => (
              <NavLink key={n.href} item={n} active={pathname.startsWith(n.href)} />
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <SyncBadge />
            <span className="hidden text-sm text-stone-600 md:inline">{profile.name}</span>
            <button
              className="rounded p-2 text-stone-600 hover:bg-stone-100"
              title="Logout"
              aria-label="Logout"
              onClick={() => {
                if (confirm("Logout karna hai? Offline ho to dobara login ke liye internet chahiye hoga.")) logout();
              }}
            >
              <LogOut className="h-5 w-5" />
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
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-red-700 px-4 py-2 text-white shadow-lg print:hidden">{toast}</div>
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
        "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
        active ? "bg-orange-100 text-orange-800" : "text-stone-700 hover:bg-stone-100",
      )}
    >
      <Icon className="h-4 w-4" />
      {item.label}
    </Link>
  );
}

/** Page tabhi dikhe jab user ko ijazat ho */
export function RequirePerm({ perm, ownerOnly, children }: { perm?: Permission; ownerOnly?: boolean; children: React.ReactNode }) {
  const state = useAuth();
  if (state.status !== "ready") return null;
  const ok = ownerOnly ? state.profile.role === "owner" : perm ? can(state.profile, perm) : true;
  if (!ok) return <div className="p-8 text-center text-stone-500">Is screen ki ijazat nahi. Maalik se poochein.</div>;
  return <>{children}</>;
}

function Unconfigured() {
  return (
    <div className="mx-auto max-w-xl p-8">
      <h1 className="mb-3 text-xl font-semibold">Firebase abhi set nahi hua</h1>
      <p className="text-stone-600">
        Project folder me <code className="rounded bg-stone-100 px-1">.env.example</code> ko copy kar ke{" "}
        <code className="rounded bg-stone-100 px-1">.env.local</code> banayein aur Firebase web app ka config bharein, phir dobara build karein.
        Poori tafseel <code className="rounded bg-stone-100 px-1">SETUP.md</code> me hai.
      </p>
    </div>
  );
}
