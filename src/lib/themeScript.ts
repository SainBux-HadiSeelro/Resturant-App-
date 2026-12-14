export const THEME_KEY = "pos-theme";

/** Pehle paint se pehle chalta hai (layout ke head mein) taake light/dark ka jhatka na lage. Pehli dafa system ki setting. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark")}catch(e){}`;
