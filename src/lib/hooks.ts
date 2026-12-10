"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { doc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { ordersCol, toOrder } from "./orders";
import { DEFAULT_SETTINGS, type Menu, type Order, type Settings } from "./types";

/** Data hamesha onSnapshot se: local cache se foran dikhta hai, chahe internet na ho. */
export function useSettings(): { settings: Settings; loaded: boolean } {
  const [state, setState] = useState<{ settings: Settings; loaded: boolean }>({ settings: DEFAULT_SETTINGS, loaded: false });
  useEffect(
    () =>
      onSnapshot(
        doc(db(), "settings", "main"),
        (s) => setState({ settings: { ...DEFAULT_SETTINGS, ...(s.data() as Partial<Settings> | undefined) }, loaded: true }),
        () => setState((p) => ({ ...p, loaded: true })),
      ),
    [],
  );
  return state;
}

export function useMenu(): { menu: Menu; loaded: boolean } {
  const [state, setState] = useState<{ menu: Menu; loaded: boolean }>({ menu: { categories: [], items: [] }, loaded: false });
  useEffect(
    () =>
      onSnapshot(
        doc(db(), "menu", "main"),
        (s) => {
          const d = s.data() as Menu | undefined;
          setState({ menu: { categories: d?.categories ?? [], items: d?.items ?? [] }, loaded: true });
        },
        () => setState((p) => ({ ...p, loaded: true })),
      ),
    [],
  );
  return state;
}

export function useOpenOrders(): { orders: Order[]; loaded: boolean } {
  const [state, setState] = useState<{ orders: Order[]; loaded: boolean }>({ orders: [], loaded: false });
  useEffect(
    () =>
      onSnapshot(
        query(ordersCol(), where("status", "==", "open")),
        (s) => {
          const orders = s.docs.map((d) => toOrder(d.id, d.data()));
          orders.sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
          setState({ orders, loaded: true });
        },
        () => setState((p) => ({ ...p, loaded: true })),
      ),
    [],
  );
  return state;
}

export function useOrder(id: string | null): { order: Order | null; loaded: boolean } {
  const [state, setState] = useState<{ order: Order | null; loaded: boolean; id: string | null }>({ order: null, loaded: false, id });
  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db(), "orders", id),
      (s) => setState({ order: s.exists() ? toOrder(s.id, s.data()) : null, loaded: true, id }),
      () => setState({ order: null, loaded: true, id }),
    );
  }, [id]);
  if (!id) return { order: null, loaded: true };
  if (state.id !== id) return { order: null, loaded: false };
  return state;
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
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
