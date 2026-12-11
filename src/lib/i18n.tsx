// Interface language (Georgian, English, Hebrew). Georgian strings are the keys:
// t("ტექსტი") returns the string in the chosen language, or the Georgian one when no translation exists.
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { syncInterfaceLangPreference } from "./courses";
import { EN } from "./i18n-en";
import { HE } from "./i18n-he";

export type UiLang = "ka" | "en" | "he";
export const UI_LANGS: { id: UiLang; name: string; short: string }[] = [
  { id: "ka", name: "ქართული", short: "ქა" },
  { id: "en", name: "English", short: "EN" },
  { id: "he", name: "עברית", short: "עב" },
];
export const LANG_COOKIE = "lv_lang";
const DICT: Record<Exclude<UiLang, "ka">, Record<string, string>> = { en: EN, he: HE };
export type Vars = Record<string, string | number>;
export type T = (ka: string, vars?: Vars) => string;

export const isUiLang = (v: unknown): v is UiLang => v === "ka" || v === "en" || v === "he";
/** The string in `lang`; `{name}` placeholders are filled from `vars`. */
export function translate(lang: UiLang, ka: string, vars?: Vars): string {
  const s = lang === "ka" ? ka : (DICT[lang][ka] ?? ka);
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : s;
}
export function readLangCookie(cookie: string): UiLang {
  const m = /(?:^|;\s*)lv_lang=(\w+)/.exec(cookie);
  return isUiLang(m?.[1]) ? m[1] : "ka";
}
/** Runs in <head> before paint so the page direction is right from the first frame. */
export const LANG_SCRIPT = `try{var m=document.cookie.match(/(?:^|;\\s*)${LANG_COOKIE}=(\\w+)/);if(m&&(m[1]==="en"||m[1]==="he")){var h=document.documentElement;h.lang=m[1];h.dir=m[1]==="he"?"rtl":"ltr"}}catch(e){}`;

const Ctx = createContext<{ lang: UiLang; setLang: (l: UiLang) => void }>({ lang: "ka", setLang: () => {} });

export function LangProvider({ initial, children }: { initial: UiLang; children: ReactNode }) {
  const [lang, set] = useState<UiLang>(initial);
  const value = useMemo(() => ({
    lang,
    setLang: (l: UiLang) => {
      // SameSite=None: the preview runs in a frame, which drops Lax cookies.
      document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; SameSite=None; Secure`;
      document.documentElement.lang = l;
      document.documentElement.dir = l === "he" ? "rtl" : "ltr";
      syncInterfaceLangPreference(l);
      set(l);
    },
  }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useUiLang() { return useContext(Ctx); }
export function useT(): T {
  const { lang } = useContext(Ctx);
  return useMemo<T>(() => (ka, vars) => translate(lang, ka, vars), [lang]);
}
