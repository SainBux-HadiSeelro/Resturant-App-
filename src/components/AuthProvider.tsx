"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getMe, logout as logoutAction } from "@/server/actions";
import type { UserProfile } from "@/lib/types";

type AuthState = { status: "loading" } | { status: "signedOut" } | { status: "ready"; profile: UserProfile };

const Ctx = createContext<{ state: AuthState; refresh: () => Promise<void> }>({ state: { status: "loading" }, refresh: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const refresh = useCallback(async () => {
    try {
      const me = await getMe();
      setState(me ? { status: "ready", profile: me } : { status: "signedOut" });
    } catch {
      setState({ status: "signedOut" });
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    // Har minute check: account band ho ya ijazat badle to foran asar ho
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh]);
  return <Ctx.Provider value={{ state, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx).state;
}

export function useAuthRefresh() {
  return useContext(Ctx).refresh;
}

export function useProfile(): UserProfile | null {
  const s = useAuth();
  return s.status === "ready" ? s.profile : null;
}

export async function logout() {
  await logoutAction();
  window.location.href = "/login/";
}
