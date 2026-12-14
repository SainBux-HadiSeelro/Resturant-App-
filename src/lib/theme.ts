"use client";
import { useSyncExternalStore } from "react";
import { THEME_KEY } from "./themeScript";

function subscribe(cb: () => void) {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => o.disconnect();
}

/** true jab dark mode on ho (html par "dark" class) */
export function useDark() {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

/** Dark/light badlo aur is device par yaad rakho */
export function setDark(on: boolean) {
  document.documentElement.classList.toggle("dark", on);
  try {
    localStorage.setItem(THEME_KEY, on ? "dark" : "light");
  } catch {
    /* private mode: sirf is dafa */
  }
}
