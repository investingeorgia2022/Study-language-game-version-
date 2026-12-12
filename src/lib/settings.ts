// User settings & consent, stored only in this browser.
import { useSyncExternalStore } from "react";

export type TranslationMode = "all" | "current" | "full" | "off";

export type Settings = {
  aiConsent: boolean; // send words to the AI translation service
  historyConsent: boolean; // remember last text & reading position
  target: "ka" | "en" | "he"; // preferred translation language
  fontSize: number;
  showTranslation: boolean;
  translationMode: TranslationMode;
  autoSaveWords: boolean;
  googleTranslateEnabled: boolean; // smart Google Translate fallback & comparison
};
const KEY = "lv.settings";
export const DEFAULT_SETTINGS: Settings = { aiConsent: true, historyConsent: false, target: "ka", fontSize: 26, showTranslation: true, translationMode: "all", autoSaveWords: false, googleTranslateEnabled: false };

const VALID_MODES = new Set<TranslationMode>(["all", "current", "full", "off"]);

let state: Settings = DEFAULT_SETTINGS;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings>;
      const mode: TranslationMode = parsed.translationMode && VALID_MODES.has(parsed.translationMode)
        ? parsed.translationMode
        : parsed.showTranslation === false ? "off" : "all";
      state = { ...DEFAULT_SETTINGS, ...parsed, translationMode: mode, showTranslation: mode !== "off" };
    }
  } catch { /* ignore */ }
}

export function getSettings(): Settings { load(); return state; }
export function setSettings(patch: Partial<Settings>) {
  load();
  const next = { ...state, ...patch };
  if (patch.translationMode !== undefined) {
    next.showTranslation = patch.translationMode !== "off";
  } else if (patch.showTranslation !== undefined) {
    next.translationMode = patch.showTranslation ? (state.translationMode === "off" ? "all" : state.translationMode) : "off";
  }
  state = next;
  localStorage.setItem(KEY, JSON.stringify(state));
  if (patch.historyConsent === false) {
    localStorage.removeItem("lv.history");
  }
  subs.forEach((f) => f());
}
export function subscribeSettings(f: () => void) { subs.add(f); return () => subs.delete(f); }
export function useSettings(): Settings {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    getSettings,
    () => DEFAULT_SETTINGS,
  );
}

export type History = { text: string; position: number };
export function saveHistory(h: History) {
  if (!getSettings().historyConsent) return;
  localStorage.setItem("lv.history", JSON.stringify(h));
  hsubs.forEach((f) => f());
}
const hsubs = new Set<() => void>();
export function subscribeHistory(f: () => void) { hsubs.add(f); return () => hsubs.delete(f); }
/** Write history that came from cloud sync; still only with history consent. */
export function applyHistory(h: History) {
  if (!getSettings().historyConsent) return;
  localStorage.setItem("lv.history", JSON.stringify(h));
}
export function loadHistory(): History | null {
  if (!getSettings().historyConsent) return null;
  try { const r = localStorage.getItem("lv.history"); return r ? (JSON.parse(r) as History) : null; } catch { return null; }
}
