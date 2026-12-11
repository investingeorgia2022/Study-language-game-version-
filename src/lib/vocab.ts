// Personal vocabulary with SM-2 spaced repetition, saved in this browser.
import { useSyncExternalStore } from "react";
import { recordLearningEvent } from "./intelligence";
import { queueCloudVocabDelete, scheduleLearningCloudPush } from "./learning-sync";
import { bump, getActiveProfile } from "./profiles";
import type { Lang } from "./text";

export type VocabEntry = {
  id: string; // `${src}>${target}|${normalized}` — prevents duplicates
  word: string; lemma?: string; meaning: string; ctx?: string; pos?: string; note?: string;
  src: Lang; target: Lang; source: "dictionary" | "ai"; example?: string;
  status: "new" | "learning" | "known";
  profileId?: string;
  ef: number; interval: number; reps: number; due: number; created: number;
  lastReviewedAt?: number;
  lastReviewMode?: "recognition" | "recall";
  lastConfidence?: "low" | "medium" | "high";
};

export type GradeEvidenceOptions = {
  mode?: "recognition" | "recall";
  confidence?: "low" | "medium" | "high";
  hintUsed?: boolean;
  retries?: number;
  durationMs?: number;
  aiAssisted?: boolean;
  source?: "vocab_sm2" | "walk";
  now?: number;
};

const KEY = "lv.vocab";
let items: VocabEntry[] = [];
let loaded = false;
const subs = new Set<() => void>();
const EMPTY: VocabEntry[] = [];

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { items = JSON.parse(localStorage.getItem(KEY) ?? "[]") as VocabEntry[]; } catch { items = []; }
}
function commit(next: VocabEntry[], push = true) {
  items = next;
  if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(items));
  subs.forEach((f) => f());
  if (push) scheduleLearningCloudPush();
}
export function getVocab() { load(); return items; }
export function subscribeVocab(f: () => void) { subs.add(f); return () => subs.delete(f); }
/** Replace everything (used by cloud sync). */
export function replaceVocab(next: VocabEntry[]) { load(); commit(next, false); }
/** Union of two word lists; for the same word of the same profile the more practised copy wins. */
export function mergeVocab(a: VocabEntry[], b: VocabEntry[]): VocabEntry[] {
  const out = new Map<string, VocabEntry>();
  for (const v of [...a, ...b]) {
    const k = `${v.profileId ?? "parent"}|${v.id}`;
    const cur = out.get(k);
    if (!cur || v.reps > cur.reps || (v.reps === cur.reps && v.due > cur.due)) out.set(k, v);
  }
  return [...out.values()].sort((x, y) => y.created - x.created);
}
export function useVocab() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getVocab, () => EMPTY);
}
const mine = (v: VocabEntry, pid: string) => (v.profileId ?? "parent") === pid;
export function hasWord(id: string) { const pid = getActiveProfile().id; return getVocab().some((v) => v.id === id && mine(v, pid)); }
/** Vocabulary of the active profile. */
export function useMyVocab(pid: string) { return useVocab().filter((v) => mine(v, pid)); }
export function addWord(e: Omit<VocabEntry, "status" | "ef" | "interval" | "reps" | "due" | "created">): boolean {
  if (hasWord(e.id)) return false;
  const pid = getActiveProfile().id;
  const now = Date.now();
  bump("words");
  commit([{ ...e, profileId: pid, status: "new", ef: 2.5, interval: 0, reps: 0, due: now, created: now }, ...getVocab()]);
  recordLearningEvent({
    profileId: pid,
    targetLang: e.src,
    skill: "vocabulary",
    eventKind: "exposure",
    source: "vocab_sm2",
    score: null,
    passed: null,
    itemId: e.id,
    conditions: { aiAssisted: e.source === "ai" },
    summary: e.word,
    timestamp: now,
  });
  return true;
}
export function updateWord(id: string, patch: Partial<VocabEntry>) { commit(getVocab().map((v) => (v.id === id && mine(v, getActiveProfile().id) ? { ...v, ...patch } : v))); }
export function removeWord(id: string) {
  const pid = getActiveProfile().id;
  commit(getVocab().filter((v) => !(v.id === id && mine(v, pid))), false);
  queueCloudVocabDelete(pid, id);
}

const DAY = 86_400_000;
/** SM-2: quality 0–5. Returns the updated scheduling fields. */
export function sm2(e: Pick<VocabEntry, "ef" | "interval" | "reps">, q: number, now = Date.now()) {
  let { ef, interval, reps } = e;
  if (q < 3) { reps = 0; interval = 1; }
  else {
    reps += 1;
    interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(interval * ef);
  }
  ef = Math.max(1.3, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return { ef, interval, reps, due: now + interval * DAY };
}

function qualityToScore(q: number): number {
  if (q >= 5) return 100;
  if (q >= 4) return 86;
  if (q >= 3) return 66;
  if (q >= 2) return 40;
  return 20;
}

export function grade(id: string, q: number, opts?: GradeEvidenceOptions) {
  const pid = getActiveProfile().id;
  const e = getVocab().find((v) => v.id === id && mine(v, pid));
  if (!e) return;
  const now = opts?.now ?? Date.now();
  const prevAnchor = e.lastReviewedAt ?? e.created;
  const delayDays = Math.max(0, Number(((now - prevAnchor) / DAY).toFixed(2)));
  const s = sm2(e, q, now);
  bump("reviews");
  updateWord(id, {
    ...s,
    status: s.reps >= 3 ? "known" : "learning",
    lastReviewedAt: now,
    ...(opts?.mode ? { lastReviewMode: opts.mode } : {}),
    ...(opts?.confidence ? { lastConfidence: opts.confidence } : {}),
  });

  recordLearningEvent({
    profileId: pid,
    targetLang: e.src,
    skill: "vocabulary",
    eventKind: delayDays >= 1 ? "delayed_recall" : "attempt",
    source: opts?.source ?? "vocab_sm2",
    score: qualityToScore(q),
    passed: q >= 3,
    itemId: e.id,
    conditions: {
      mode: opts?.mode ?? "recognition",
      ...(opts?.confidence ? { confidenceRated: opts.confidence } : {}),
      hintUsed: Boolean(opts?.hintUsed),
      retries: opts?.retries ?? 0,
      ...(opts?.durationMs !== undefined ? { durationMs: opts.durationMs } : {}),
      aiAssisted: Boolean(opts?.aiAssisted),
      delayDays,
    },
    summary: e.word,
    timestamp: now,
  });
}
