"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getMenu, getOpenOrders, getOrder, getSettings, getToday } from "@/server/actions";
import { dayKey } from "./dates";
import { DEFAULT_SETTINGS, type Menu, type Order, type Settings } from "./types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/* ---- Server se rabta (header ka badge) ---- */
let connected = true;
const listeners = new Set<() => void>();
function setConnected(v: boolean) {
  if (v === connected) return;
  connected = v;
  listeners.forEach((l) => l());
}
export function useConnected() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => connected,
    () => true,
  );
}

/** Server action ko chalata hai aur rabta toot jaye to badge red karta hai. */
export async function call<T>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const r = await fn();
    setConnected(true);
    if (!r.ok && r.error === "Login zaroori hai" && typeof window !== "undefined") window.location.href = "/login/";
    return r;
  } catch {
    setConnected(false);
    return { ok: false, error: "Server se rabta nahi. Restaurant POS chal raha hai?" };
  }
}

/**
 * Data har kuch second baad server se taaza hota hai (live sale, doosre device ke orders).
 * Tab chhupa ho to poll nahi hota.
 */
export function usePoll<T>(fetcher: () => Promise<Result<T>>, key: string, intervalMs: number) {
  const [state, setState] = useState<{ key: string; data: T | null; loaded: boolean; error: string | null }>({ key, data: null, loaded: false, error: null });
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const refresh = useCallback(async () => {
    const r = await call(() => fetcherRef.current());
    setState((p) => (r.ok ? { key, data: r.data, loaded: true, error: null } : { ...p, key, loaded: true, error: r.error }));
  }, [key]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!alive) return;
      if (document.visibilityState === "visible") await refresh();
      if (alive) timer = setTimeout(tick, intervalMs);
    };
    tick();
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh, intervalMs]);

  const setData = useCallback((d: T) => setState({ key, data: d, loaded: true, error: null }), [key]);
  const fresh = state.key === key;
  return { data: fresh ? state.data : null, loaded: fresh && state.loaded, error: fresh ? state.error : null, refresh, setData };
}

export function useSettings(): { settings: Settings; loaded: boolean; refresh: () => Promise<void> } {
  const r = usePoll(getSettings, "settings", 30000);
  return { settings: r.data ?? DEFAULT_SETTINGS, loaded: r.loaded, refresh: r.refresh };
}

export function useMenu(): { menu: Menu; loaded: boolean; refresh: () => Promise<void>; setMenu: (m: Menu) => void } {
  const r = usePoll(getMenu, "menu", 30000);
  return { menu: r.data ?? { categories: [], items: [] }, loaded: r.loaded, refresh: r.refresh, setMenu: r.setData };
}

export function useOpenOrders(): { orders: Order[]; loaded: boolean; refresh: () => Promise<void> } {
  const r = usePoll(getOpenOrders, "open", 3000);
  return { orders: r.data ?? [], loaded: r.loaded, refresh: r.refresh };
}

export function useOrder(id: string | null) {
  const r = usePoll(() => (id ? getOrder(id) : Promise.resolve({ ok: true as const, data: null })), `order:${id}`, 3000);
  return { order: r.data ?? null, loaded: !id || r.loaded, refresh: r.refresh, setOrder: r.setData as (o: Order) => void };
}

/** Har kuch der baad naya waqt (render me Date.now() na bulana pade) */
export function useNow(intervalMs = 30000): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [intervalMs]);
  return now;
}

/** Server ke hisaab se aaj ki tareekh (YYYY-MM-DD) */
export function useToday(): string {
  const r = usePoll(getToday, "today", 60000);
  return r.data ?? dayKey();
}
