// Server-only contextual word translation via direct Google Gemini API adapter.
import { z } from "zod";
import { parseJson, runGemini, type GeminiClientLike } from "./ai.server";

const optionalText = z
  .unknown()
  .optional()
  .transform((value) => (typeof value === "string" && value.trim() ? value.trim() : undefined));

const optionalList = z
  .unknown()
  .optional()
  .transform((value) => {
    if (!Array.isArray(value)) return undefined;
    const list = value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 4);
    return list.length > 0 ? list : undefined;
  });

const wordSchema = z.object({
  w: z.string().trim().min(1),
  t: z
    .unknown()
    .optional()
    .transform((value) => {
      if (typeof value === "string" && value.trim()) return value.trim();
      if (Array.isArray(value)) {
        const first = value.find((item): item is string => typeof item === "string" && item.trim().length > 0);
        if (first) return first.trim();
      }
      return null;
    }),
  alternatives: optionalList,
  accepted: optionalList,
  ctx: optionalText,
  pos: optionalText,
  lemma: optionalText,
  root: optionalText,
  note: optionalText,
});
export type AiWord = z.infer<typeof wordSchema>;
const NAMES = { he: "Hebrew", ka: "Georgian", en: "English" } as const;

function isWordEntryLike(obj: Record<string, unknown>): boolean {
  return (
    typeof obj["w"] === "string" ||
    typeof obj["word"] === "string" ||
    typeof obj["token"] === "string" ||
    typeof obj["source"] === "string"
  );
}

function mapObjectToEntries(mapObj: Record<string, unknown>): unknown[] {
  const entries: unknown[] = [];
  for (const [key, val] of Object.entries(mapObj)) {
    const w = key.trim();
    if (!w) continue;
    if (typeof val === "string" || val === null) {
      entries.push({ w, t: val });
    } else if (val && typeof val === "object" && !Array.isArray(val)) {
      entries.push({ w, ...(val as Record<string, unknown>) });
    }
  }
  return entries;
}

function extractCandidateItems(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  for (const key of ["items", "translations", "words", "results", "data"]) {
    const val = obj[key];
    if (Array.isArray(val)) {
      return val;
    }
    if (val && typeof val === "object") {
      const inner = val as Record<string, unknown>;
      if (isWordEntryLike(inner)) return [inner];
      const mapped = mapObjectToEntries(inner);
      if (mapped.length > 0) return mapped;
    }
  }
  if (isWordEntryLike(obj)) return [obj];
  const mapped = mapObjectToEntries(obj);
  return mapped.length > 0 ? mapped : null;
}

function normalizeCandidateEntry(entry: unknown): unknown {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
  const obj = entry as Record<string, unknown>;
  const w = obj["w"] ?? obj["word"] ?? obj["token"] ?? obj["source"];
  const t = obj["t"] !== undefined ? obj["t"] : (obj["translation"] ?? obj["meaning"]);
  const ctx = obj["ctx"] ?? obj["context"];
  const alternatives = obj["alternatives"] ?? obj["options"];
  return {
    ...obj,
    ...(w !== undefined ? { w } : {}),
    ...(t !== undefined ? { t } : {}),
    ...(ctx !== undefined ? { ctx } : {}),
    ...(alternatives !== undefined ? { alternatives } : {}),
  };
}

export async function translateWordsAi(
  words: string[],
  context: string,
  target: "he" | "ka" | "en",
  alternatives = false,
  opts?: { retryBaseDelayMs?: number; timeoutMs?: number; client?: GeminiClientLike },
) {
  const startedAt = Date.now();
  const sys = `You are a precise lexicographer for Hebrew, Georgian and English.
Translate each given word into ${NAMES[target]} as it is used in the context sentence.
Rules: Never guess. If you are not confident, set "t" to null. Keep translations very short (1-4 words).
For Hebrew words give "lemma" and, where reliable, the 3-letter "root"; note prefixes/suffixes in "note" (in ${NAMES[target]}).
"ctx" = contextual meaning if it differs from the dictionary meaning. "pos" = part of speech in English.
${alternatives ? 'Also return "alternatives": 3–4 distinct valid translations or senses of this exact word, ordered by relevance to the context. Include t. Never pad the list with unrelated words; if fewer valid senses exist, return fewer. Return "accepted": every alternative that is correct in this sentence, including synonyms of the contextual answer. Non-contextual senses must not be accepted.' : ""}
Respond ONLY with JSON: {"items":[{"w":"<word exactly as given>","t":"...","ctx":"...","pos":"...","lemma":"...","root":"...","note":"..."}]}`;
  const user = `Context: """${context.slice(0, 1200)}"""\nWords: ${JSON.stringify(words)}`;

  const res = await runGemini(
    [
      { role: "system", content: sys },
      { role: "user", content: user },
    ],
    true,
    {
      operation: alternatives ? "translateWords:alternatives" : "translateWords",
      ...(opts ?? {}),
    },
  );
  if (res.error) {
    if (res.error !== "unconfigured" && res.error !== "cancelled") {
      console.warn("[Translate] translateWordsAi provider error", {
        target,
        wordCount: words.length,
        alternatives,
        error: res.error,
        durationMs: Date.now() - startedAt,
      });
    }
    return { items: [] as AiWord[], error: res.error };
  }

  const raw = parseJson<unknown>(res.text);
  const candidates = extractCandidateItems(raw);
  if (!candidates) {
    console.error("[Translate] translateWordsAi JSON parse/structure failed", {
      target,
      wordCount: words.length,
      rawLength: res.text.length,
      durationMs: Date.now() - startedAt,
    });
    return { items: [] as AiWord[], error: "unavailable" };
  }

  const items: AiWord[] = [];
  for (const entry of candidates) {
    const parsed = wordSchema.safeParse(normalizeCandidateEntry(entry));
    if (parsed.success) {
      items.push(parsed.data);
    }
  }

  if (words.length > 0 && items.length === 0) {
    console.error("[Translate] translateWordsAi yielded 0 valid items", {
      target,
      wordCount: words.length,
      candidateCount: candidates.length,
      durationMs: Date.now() - startedAt,
    });
    return { items: [] as AiWord[], error: "unavailable" };
  }

  console.info("[Translate] translateWordsAi completed", {
    target,
    requestedCount: words.length,
    returnedCount: items.length,
    durationMs: Date.now() - startedAt,
  });
  return { items, error: null as string | null };
}
