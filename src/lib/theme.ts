// Light / dark theme and colour palette, remembered in this browser. The <head> script in __root.tsx applies both before paint.
export type Theme = "dark" | "light";
export const THEME_KEY = "lv.theme";
export const PALETTES = ["slate", "ocean", "emerald", "mono", "original"] as const;
export type Palette = (typeof PALETTES)[number];
export const DEFAULT_PALETTE: Palette = "slate";
export const PALETTE_KEY = "lv.palette";
export const THEME_SCRIPT = `try{var d=document.documentElement;if(localStorage.getItem("${THEME_KEY}")==="light")d.classList.remove("dark");var p=localStorage.getItem("${PALETTE_KEY}");d.dataset.palette=${JSON.stringify(PALETTES)}.indexOf(p)>=0?p:"${DEFAULT_PALETTE}"}catch(e){}`;
export function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}
export function applyTheme(t: Theme) {
  document.documentElement.classList.toggle("dark", t === "dark");
  try { localStorage.setItem(THEME_KEY, t); } catch { /* ignore */ }
}
export function currentPalette(): Palette {
  const p = document.documentElement.dataset["palette"];
  return (PALETTES as readonly string[]).includes(p ?? "") ? (p as Palette) : DEFAULT_PALETTE;
}
export function applyPalette(p: Palette) {
  document.documentElement.dataset["palette"] = p;
  try { localStorage.setItem(PALETTE_KEY, p); } catch { /* ignore */ }
}
