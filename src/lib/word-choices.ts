import { useSyncExternalStore } from "react";
import { normalizeWord, type Lang } from "@/lib/text";

const choices = new Map<string, string>();
const subs = new Set<() => void>();
let version = 0;
export function choiceKey(profile: string, text: string, word: string, src: Lang, target: Lang): string {
  return JSON.stringify([profile, text, normalizeWord(word), src, target]);
}
export function translationOptions(values: string[]): string[] {
  return [...new Set(values.flatMap((s) => s.split(";")).map((s) => s.trim()).filter((s) => s.length > 0))].slice(0, 4);
}
export function isCorrectTranslation(selected: string, accepted: string[]): boolean {
  const normalize = (value: string) => value.trim().normalize("NFKC").toLocaleLowerCase();
  return accepted.some((value) => normalize(value) === normalize(selected));
}
export function getChoice(key: string): string | undefined {
  const current = choices.get(key);
  if (current !== undefined) return current;
  try { const saved = localStorage.getItem("lv.word-choice:" + key); if (saved !== null) { choices.set(key, saved); return saved; } } catch { /* private browsing */ }
  return undefined;
}
export function selectChoice(key: string, value: string): void {
  choices.set(key, value);
  try { localStorage.setItem("lv.word-choice:" + key, value); } catch { /* still kept for this session */ }
  version++;
  subs.forEach((fn) => fn());
}
export function useChoiceVersion(): number {
  return useSyncExternalStore((fn) => { subs.add(fn); return () => subs.delete(fn); }, () => version, () => 0);
}