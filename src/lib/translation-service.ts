// Client translation pipeline: cache → local dictionary → AI (batched, bounded concurrency).
import { useSyncExternalStore } from "react";
import { lookupLocal } from "./dictionary";
import { normalizeWord, type Lang } from "./text";
import { translateWords } from "./translate.functions";

export type Source = "dictionary" | "ai";
export type Result =
  | { status: "loading" }
  | { status: "ok"; t: string; source: Source; ctx?: string; pos?: string; lemma?: string; root?: string; note?: string }
  | { status: "unavailable"; reason: "no-ai" | "unconfigured" | "not-found" | "error" | "rate_limited" | "credits" };

const TRANSIENT_ERROR_COOLDOWN_MS = 8_000;
const UNCONFIGURED_COOLDOWN_MS = 60_000;
const RATE_LIMIT_COOLDOWN_MS = 20_000;
const BATCH_PAUSE_MS = 300;
const RATE_LIMIT_QUEUE_PAUSE_MS = 5_000;
const cache = new Map<string, Result>();
const transientErrorAt = new Map<string, number>();
const subs = new Set<() => void>();
let version = 0;
let aiUnconfiguredUntil = 0;
const emit = () => { version++; subs.forEach((f) => f()); };

export const keyOf = (word: string, src: Lang, target: Lang) => `${src}>${target}|${normalizeWord(word)}`;
export function getResult(word: string, src: Lang, target: Lang): Result | undefined {
  return cache.get(keyOf(word, src, target));
}
export function useTranslationVersion() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version, () => 0);
}

type Job = { words: string[]; src: Lang; target: Lang; context: string };
const queue: Job[] = [];
let running = 0;
const MAX_CONCURRENT = 1;
let nextBatchAt = 0;
let pumpTimer: ReturnType<typeof setTimeout> | undefined;

function schedulePump(delayMs = 0) {
  if (pumpTimer !== undefined) return;
  pumpTimer = setTimeout(() => {
    pumpTimer = undefined;
    pump();
  }, Math.max(0, delayMs));
}

function pump() {
  if (running >= MAX_CONCURRENT || !queue.length) return;
  if (Date.now() < aiUnconfiguredUntil) {
    while (queue.length > 0) {
      const dropped = queue.shift()!;
      for (const w of dropped.words) {
        const k = keyOf(w, dropped.src, dropped.target);
        transientErrorAt.delete(k);
        cache.set(k, { status: "unavailable", reason: "unconfigured" });
      }
    }
    emit();
    return;
  }
  const waitMs = nextBatchAt - Date.now();
  if (waitMs > 0) {
    schedulePump(waitMs);
    return;
  }
  const job = queue.shift();
  if (!job) return;
  running++;
  void run(job).finally(() => {
    running--;
    if (queue.length > 0) {
      nextBatchAt = Math.max(nextBatchAt, Date.now() + BATCH_PAUSE_MS);
      schedulePump(nextBatchAt - Date.now());
    }
  });
}

function stripEdgePunctuation(s: string): string {
  return s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

async function run(job: Job) {
  const safeWords = job.words.map((w) => w.trim().slice(0, 64)).filter(Boolean);
  const safeContext = job.context.slice(0, 1800);
  const res = safeWords.length
    ? await translateWords({
        data: { words: safeWords, context: safeContext, target: job.target },
      }).catch(() => ({ items: [], error: "error" as string | null }))
    : { items: [], error: null as string | null };

  if (res.error) {
    if (res.error === "unconfigured") {
      aiUnconfiguredUntil = Date.now() + UNCONFIGURED_COOLDOWN_MS;
    } else {
      console.warn("[TranslateClient] word translation unavailable", {
        target: job.target,
        count: safeWords.length,
        error: res.error,
      });
    }
    if (res.error === "rate_limited") {
      nextBatchAt = Math.max(nextBatchAt, Date.now() + RATE_LIMIT_QUEUE_PAUSE_MS);
    }
  } else {
    aiUnconfiguredUntil = 0;
  }

  const byNorm = new Map<string, (typeof res.items)[number]>();
  for (const item of res.items) {
    const norm = normalizeWord(item.w);
    if (norm && !byNorm.has(norm)) byNorm.set(norm, item);
    const bare = stripEdgePunctuation(norm);
    if (bare && !byNorm.has(bare)) byNorm.set(bare, item);
  }
  const now = Date.now();
  for (const w of job.words) {
    const k = keyOf(w, job.src, job.target);
    const normW = normalizeWord(w.slice(0, 64));
    const it = byNorm.get(normW) ?? byNorm.get(stripEdgePunctuation(normW));
    if (it && it.t) {
      transientErrorAt.delete(k);
      cache.set(k, {
        status: "ok", t: it.t, source: "ai",
        ...(it.ctx ? { ctx: it.ctx } : {}), ...(it.pos ? { pos: it.pos } : {}),
        ...(it.lemma ? { lemma: it.lemma } : {}), ...(it.root ? { root: it.root } : {}), ...(it.note ? { note: it.note } : {}),
      });
    } else {
      const reason =
        res.error === "unconfigured" || res.error === "rate_limited" || res.error === "credits"
          ? res.error
          : res.error
            ? "error"
            : "not-found";
      if (reason === "error" || reason === "rate_limited") {
        transientErrorAt.set(k, now);
      } else {
        transientErrorAt.delete(k);
      }
      cache.set(k, { status: "unavailable", reason });
    }
  }
  if (res.error === "unconfigured" && queue.length > 0) {
    while (queue.length > 0) {
      const dropped = queue.shift()!;
      for (const w of dropped.words) {
        const k = keyOf(w, dropped.src, dropped.target);
        transientErrorAt.delete(k);
        cache.set(k, { status: "unavailable", reason: "unconfigured" });
      }
    }
  }
  emit();
}

function shouldFetchCached(k: string, existing: Result | undefined, aiAllowed: boolean, now: number): boolean {
  if (!existing) return true;
  if (existing.status !== "unavailable") return false;
  if (existing.reason === "no-ai" && aiAllowed) return true;
  if (existing.reason === "unconfigured" && aiAllowed && now >= aiUnconfiguredUntil) return true;
  if ((existing.reason === "error" || existing.reason === "rate_limited") && aiAllowed) {
    const failedAt = transientErrorAt.get(k) ?? 0;
    const cooldownMs = existing.reason === "rate_limited" ? RATE_LIMIT_COOLDOWN_MS : TRANSIENT_ERROR_COOLDOWN_MS;
    return now - failedAt >= cooldownMs;
  }
  return false;
}

/** Ensure translations for these words exist or are being fetched. */
export function request(words: { text: string; src: Lang }[], targetFor: (src: Lang) => Lang, context: string, aiAllowed: boolean) {
  const groups = new Map<string, { src: Lang; target: Lang; words: string[]; seenKeys: Set<string> }>();
  const now = Date.now();
  let changed = false;
  for (const { text, src } of words) {
    const target = targetFor(src);
    if (src === target) continue;
    const k = keyOf(text, src, target);
    const existing = cache.get(k);
    if (!shouldFetchCached(k, existing, aiAllowed, now)) continue;
    const local = lookupLocal(normalizeWord(text), src, target);
    if (local) {
      transientErrorAt.delete(k);
      cache.set(k, { status: "ok", t: local.t, source: "dictionary", ...(local.pos ? { pos: local.pos } : {}) });
      changed = true;
      continue;
    }
    if (!aiAllowed) {
      if (existing?.status !== "unavailable" || existing.reason !== "no-ai") {
        cache.set(k, { status: "unavailable", reason: "no-ai" });
        changed = true;
      }
      continue;
    }
    if (now < aiUnconfiguredUntil) {
      if (existing?.status !== "unavailable" || existing.reason !== "unconfigured") {
        transientErrorAt.delete(k);
        cache.set(k, { status: "unavailable", reason: "unconfigured" });
        changed = true;
      }
      continue;
    }
    transientErrorAt.delete(k);
    cache.set(k, { status: "loading" });
    changed = true;
    const gk = `${src}>${target}`;
    const g = groups.get(gk) ?? { src, target, words: [], seenKeys: new Set<string>() };
    if (!g.seenKeys.has(k)) {
      g.seenKeys.add(k);
      g.words.push(text);
    }
    groups.set(gk, g);
  }
  for (const g of groups.values()) {
    for (let i = 0; i < g.words.length; i += 25) queue.push({ words: g.words.slice(i, i + 25), src: g.src, target: g.target, context });
  }
  if (changed) emit();
  pump();
}

export function retry(word: string, src: Lang, target: Lang, context: string, aiAllowed: boolean) {
  const k = keyOf(word, src, target);
  cache.delete(k);
  transientErrorAt.delete(k);
  aiUnconfiguredUntil = 0;
  nextBatchAt = 0;
  if (pumpTimer !== undefined) {
    clearTimeout(pumpTimer);
    pumpTimer = undefined;
  }
  request([{ text: word, src }], () => target, context, aiAllowed);
}

/** Drop failed entries when consent changes so they can be fetched again. */
export function clearUnavailable() {
  aiUnconfiguredUntil = 0;
  for (const [k, v] of cache) {
    if (v.status === "unavailable") {
      cache.delete(k);
      transientErrorAt.delete(k);
    }
  }
  emit();
}

export function resetTranslationCacheForTests() {
  cache.clear();
  transientErrorAt.clear();
  queue.length = 0;
  running = 0;
  aiUnconfiguredUntil = 0;
  nextBatchAt = 0;
  if (pumpTimer !== undefined) {
    clearTimeout(pumpTimer);
    pumpTimer = undefined;
  }
  emit();
}

/** Request these words and resolve once none of them is still loading (or after timeoutMs). */
export function whenReady(words: { text: string; src: Lang }[], targetFor: (src: Lang) => Lang, context: string, aiAllowed: boolean, timeoutMs?: number): Promise<void> {
  request(words, targetFor, context, aiAllowed);
  const pending = () => words.some(({ text, src }) => {
    const t = targetFor(src);
    return src !== t && cache.get(keyOf(text, src, t))?.status === "loading";
  });
  if (!pending()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { subs.delete(check); if (timer !== undefined) window.clearTimeout(timer); resolve(); };
    const check = () => { if (!pending()) done(); };
    const timer = timeoutMs === undefined ? undefined : window.setTimeout(done, timeoutMs);
    subs.add(check);
  });
}
