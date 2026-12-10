"use client";
/**
 * Pending writes ka hisaab. Firestore writes ko await NAHI karte (offline me UI atak jati hai),
 * bas yahan track karte hain taake header me "sync ho raha hai" aur ginti dikh sake.
 */
type Listener = (pending: number) => void;
let pending = 0;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l(pending));
}

export function trackWrite(p: Promise<unknown>, label = "write") {
  pending++;
  emit();
  p.catch((err) => {
    console.error(`[sync] ${label} failed`, err);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pos-write-error", { detail: { label, message: String(err?.message ?? err) } }));
    }
  }).finally(() => {
    pending = Math.max(0, pending - 1);
    emit();
  });
}

export function onPendingChange(l: Listener): () => void {
  listeners.add(l);
  l(pending);
  return () => listeners.delete(l);
}
