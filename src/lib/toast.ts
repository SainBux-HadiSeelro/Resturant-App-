"use client";
export function showError(message: string) {
  window.dispatchEvent(new CustomEvent("pos-error", { detail: { message } }));
}
