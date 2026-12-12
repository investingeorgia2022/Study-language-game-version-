// Client translation pipeline: cache → local dictionary → AI (batched, bounded concurrency) → optional smart Google Translate fallback.
import { useSyncExternalStore } from "react";
import { lookupLocal } from "./dictionary";
import { googleTranslateWords } from "./google-translate.functions";
import { getSettings } from "./settings";
import { normalizeWord, type Lang } from "./text";
import { translateWords } from "./translate.functions";

export type Source = "dictionary" | "ai" | "google";
export type Result =
  | { status: "loading" }
  | { status: "ok"; t: string; source: Source; ctx?: string; pos?: string; lemma?: string; root?: string; note?: string }
  | { status: "unavailable"; reason: "no-ai" | "unconfigured" | "not-found" | "error" | "rate_limited" | "credits" };

export type GoogleAltResult =
  | { status: "loading" }
  | { status: "ok"; t: string; alternatives?: string[] }
  | { status: "error" };

const TRANSIENT_ERROR_COOLDOWN_MS = 8_000;
const UNCONFIGURED_COOLDOWN_MS = 60_000;
const RATE_LIMIT_COOLDOWN_MS = 20_000;
const BATCH_PAUSE_MS = 300;
const RATE_LIMIT_QUEUE_PAUSE_MS = 5_000;
const cache = new Map<string, Result>();
const googleCache = new Map<string, GoogleAltResult>();
const transientErrorAt = new Map<string, number>();
const subs = new Set<() => void>();
let version = 0;
let aiUnconfiguredUntil = 0;
const emit = () => { version++; subs.forEach((f) => f()); };

export const keyOf = (word: string, src: Lang, target: Lang) => `${src}>${target}|${normalizeWord(word)}`;
export function getResult(word: string, src: Lang, target: Lang): Result | undefined {
  return cache.get(keyOf(word, src, target));
}
export function getGoogleResult(word: string, src: Lang, target: Lang): GoogleAltResult | undefined {
  return googleCache.get(keyOf(word, src, target));
}
export function useTranslationVersion() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version, () => 0);
}

export function requestGoogleWord(word: string, src: Lang, target: Lang): void {
  if (src === target) return;
  const k = keyOf(word, src, target);
  const existing = googleCache.get(k);
  if (existing?.status === "loading" || existing?.status === "ok") return;
  googleCache.set(k, { status: "loading" });
  emit();
  void googleTranslateWords({
    data: { words: [word.trim().slice(0, 64)], target, source: src },
  })
    .then((res) => {
      const item = res.items[0];
      if (!item?.t) {
        googleCache.set(k, { status: "error" });
      } else {
        googleCache.set(k, {
          status: "ok",
          t: item.t,
          ...(item.alternatives?.length ? { alternatives: item.alternatives } : {}),
        });
      }
      emit();
    })
    .catch(() => {
      googleCache.set(k, { status: "error" });
      emit();
    });
}

type Job = { words: string[]; src: Lang; target: Lang; context: string; googleOnly?: boolean };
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
  const googleEnabled = getSettings().googleTranslateEnabled;
  if (Date.now() < aiUnconfiguredUntil && !googleEnabled) {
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
  const googleEnabled = getSettings().googleTranslateEnabled;
  const skipAi = Boolean(job.googleOnly) || (Date.now() < aiUnconfiguredUntil && googleEnabled);

  const res =
    !skipAi && safeWords.length
      ? await translateWords({
          data: { words: safeWords, context: safeContext, target: job.target },
        }).catch(() => ({ items: [], error: "error" as string | null }))
      : { items: [], error: (skipAi && !job.googleOnly ? "unconfigured" : null) as string | null };

  if (res.error && !skipAi) {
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
  } else if (!skipAi) {
    aiUnconfiguredUntil = 0;
  }

  const byNorm = new Map<string, (typeof res.items)[number]>();
  for (const item of res.items) {
    const norm = normalizeWord(item.w);
    if (norm && !byNorm.has(norm)) byNorm.set(norm, item);
    const bare = stripEdgePunctuation(norm);
    if (bare && !byNorm.has(bare)) byNorm.set(bare, item);
  }

  const missingForGoogle: string[] = [];
  if (googleEnabled) {
    for (const w of job.words) {
      const normW = normalizeWord(w.slice(0, 64));
      const it = byNorm.get(normW) ?? byNorm.get(stripEdgePunctuation(normW));
      if (!it || !it.t) {
        missingForGoogle.push(w.trim().slice(0, 64));
      }
    }
  }

  const googleByNorm = new Map<string, { t: string; alternatives?: string[] }>();
  let googleError: string | null = null;
  if (googleEnabled && missingForGoogle.length > 0) {
    const gRes = await googleTranslateWords({
      data: { words: missingForGoogle.filter(Boolean).slice(0, 30), target: job.target, source: job.src },
    }).catch(() => ({ items: [], error: "unavailable" as string | null, provider: "google-public" as const }));
    googleError = gRes.error;
    for (const item of gRes.items) {
      if (!item.t) continue;
      const gEntry = {
        t: item.t,
        ...(item.alternatives?.length ? { alternatives: item.alternatives } : {}),
      };
      const norm = normalizeWord(item.w);
      if (norm && !googleByNorm.has(norm)) googleByNorm.set(norm, gEntry);
      const bare = stripEdgePunctuation(norm);
      if (bare && !googleByNorm.has(bare)) googleByNorm.set(bare, gEntry);
    }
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
      continue;
    }

    const gIt = googleByNorm.get(normW) ?? googleByNorm.get(stripEdgePunctuation(normW));
    if (gIt?.t) {
      transientErrorAt.delete(k);
      cache.set(k, { status: "ok", t: gIt.t, source: "google" });
      googleCache.set(k, { status: "ok", t: gIt.t, ...(gIt.alternatives ? { alternatives: gIt.alternatives } : {}) });
      continue;
    }

    const effectiveError = job.googleOnly ? googleError : res.error;
    const reason =
      effectiveError === "unconfigured" || effectiveError === "rate_limited" || effectiveError === "credits"
        ? effectiveError
        : effectiveError
          ? "error"
          : "not-found";
    if (reason === "error" || reason === "rate_limited") {
      transientErrorAt.set(k, now);
    } else {
      transientErrorAt.delete(k);
    }
    cache.set(k, { status: "unavailable", reason });
  }
  if (res.error === "unconfigured" && !googleEnabled && queue.length > 0) {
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

function shouldFetchCached(
  k: string,
  existing: Result | undefined,
  aiAllowed: boolean,
  googleEnabled: boolean,
  now: number,
): boolean {
  if (!existing) return true;
  if (existing.status !== "unavailable") return false;
  if (existing.reason === "no-ai" && (aiAllowed || googleEnabled)) return true;
  if (existing.reason === "unconfigured" && ((aiAllowed && now >= aiUnconfiguredUntil) || googleEnabled)) return true;
  if ((existing.reason === "error" || existing.reason === "rate_limited") && (aiAllowed || googleEnabled)) {
    const failedAt = transientErrorAt.get(k) ?? 0;
    const cooldownMs = existing.reason === "rate_limited" ? RATE_LIMIT_COOLDOWN_MS : TRANSIENT_ERROR_COOLDOWN_MS;
    return now - failedAt >= cooldownMs;
  }
  return false;
}

/** Ensure translations for these words exist or are being fetched. */
export function request(words: { text: string; src: Lang }[], targetFor: (src: Lang) => Lang, context: string, aiAllowed: boolean) {
  const googleEnabled = getSettings().googleTranslateEnabled;
  const groups = new Map<string, { src: Lang; target: Lang; words: string[]; seenKeys: Set<string>; googleOnly: boolean }>();
  const now = Date.now();
  let changed = false;
  for (const { text, src } of words) {
    const target = targetFor(src);
    if (src === target) continue;
    const k = keyOf(text, src, target);
    const existing = cache.get(k);
    if (!shouldFetchCached(k, existing, aiAllowed, googleEnabled, now)) continue;
    const local = lookupLocal(normalizeWord(text), src, target);
    if (local) {
      transientErrorAt.delete(k);
      cache.set(k, { status: "ok", t: local.t, source: "dictionary", ...(local.pos ? { pos: local.pos } : {}) });
      changed = true;
      continue;
    }
    if (!aiAllowed && !googleEnabled) {
      if (existing?.status !== "unavailable" || existing.reason !== "no-ai") {
        cache.set(k, { status: "unavailable", reason: "no-ai" });
        changed = true;
      }
      continue;
    }
    if (aiAllowed && now < aiUnconfiguredUntil && !googleEnabled) {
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
    const googleOnly = !aiAllowed && googleEnabled;
    const gk = `${src}>${target}|${googleOnly ? "g" : "ai"}`;
    const g = groups.get(gk) ?? { src, target, words: [], seenKeys: new Set<string>(), googleOnly };
    if (!g.seenKeys.has(k)) {
      g.seenKeys.add(k);
      g.words.push(text);
    }
    groups.set(gk, g);
  }
  for (const g of groups.values()) {
    for (let i = 0; i < g.words.length; i += 25) {
      queue.push({ words: g.words.slice(i, i + 25), src: g.src, target: g.target, context, googleOnly: g.googleOnly });
    }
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
  googleCache.clear();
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
