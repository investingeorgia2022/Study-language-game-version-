// The parent's recorded voice for practice words, kept in this browser (IndexedDB — clips are too big for localStorage).
import { useSyncExternalStore } from "react";
import { plainHebrew } from "./hebrew";
import { speak } from "./speech";

const DB = "lv-voice", STORE = "clips";
let keys: string[] = [];
let loaded = false;
const EMPTY: string[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("indexedDB"));
  });
}
async function tx<R>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const db = await open();
  return new Promise<R>((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const req = run(transaction.objectStore(STORE));
    transaction.oncomplete = () => { resolve(req.result); db.close(); };
    transaction.onerror = () => { reject(transaction.error ?? new Error("indexedDB")); db.close(); };
    transaction.onabort = () => { reject(transaction.error ?? new Error("indexedDB")); db.close(); };
  });
}
async function refresh() { keys = (await tx("readonly", (s) => s.getAllKeys())).map(String); emit(); }

/** One clip per word: niqqud and spelling variants of the same letters share it. */
export const voiceKey = (text: string) => plainHebrew(text);
export async function saveVoice(text: string, clip: Blob) { await tx("readwrite", (s) => s.put(clip, voiceKey(text))); await refresh(); }
export async function deleteVoice(text: string) { await tx("readwrite", (s) => s.delete(voiceKey(text))); await refresh(); }
export async function getVoice(text: string): Promise<Blob | null> {
  const k = voiceKey(text);
  if (!k || typeof indexedDB === "undefined") return null;
  return ((await tx("readonly", (s) => s.get(k))) as Blob | undefined) ?? null;
}
/** Words that have a recording. */
export function useVoiceKeys(): string[] {
  return useSyncExternalStore((f) => {
    subs.add(f);
    if (!loaded) { loaded = true; void refresh().catch(() => {}); }
    return () => subs.delete(f);
  }, () => keys, () => EMPTY);
}
/** Says a word: the parent's recording when there is one, otherwise the browser voice. Returns "parent" or "browser". */
export async function sayWord(text: string, lang = "he-IL"): Promise<"parent" | "browser"> {
  const clip = await getVoice(text).catch(() => null);
  if (clip) {
    const url = URL.createObjectURL(clip);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    try { await audio.play(); return "parent"; } catch { URL.revokeObjectURL(url); }
  }
  speak(text, lang);
  return "browser";
}
