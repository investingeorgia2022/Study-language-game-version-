// AI helpers for the root universe and the audio walk (server only).
import { runStructured } from "./ai.server";

const NAMES = { ka: "Georgian", en: "English", he: "Hebrew" } as const;
type L = keyof typeof NAMES;
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };

export const KINDS = ["verb", "noun", "adjective", "other"] as const;
export type RootWord = { word: string; meaning: string; kind: (typeof KINDS)[number]; pattern: string };
export type RootUniverse = { words: RootWord[]; error: string | null };

/** The wider word family of a three-letter Hebrew root, grouped by part of speech. */
export async function rootUniverseAi(root: string, target: L): Promise<RootUniverse> {
  const r = await runStructured<{ words: RootWord[] }>(
    "root_family",
    obj({ words: { type: "array", items: obj({ word: str, meaning: str, kind: { type: "string", enum: [...KINDS] }, pattern: str }) } }),
    `You are a Hebrew morphology reference. For the three-letter root the user gives, list 10 to 16 real, commonly used Modern Hebrew words built on that root: verbs in their different binyanim (give the masculine singular present form), nouns and adjectives.
"word": the Hebrew word with full niqqud. "meaning": its meaning in ${NAMES[target]}, 1-4 words. "kind": verb, noun, adjective or other. "pattern": for a verb the binyan name in Hebrew letters (for example פָּעַל, פִּעֵל, הִפְעִיל, הִתְפַּעֵל, נִפְעַל); otherwise "".
Only include words you are certain belong to this root. Never invent words. If you know none, return an empty list.`,
    root,
  );
  if (!r.data) return { words: [], error: r.error ?? "unavailable" };
  const seen = new Set<string>();
  const words = r.data.words.filter((w) => /[\u05D0-\u05EA]/.test(w.word) && w.meaning.trim() && !seen.has(w.word) && seen.add(w.word)).slice(0, 16);
  return { words, error: null };
}

const LANG_SCRIPT: Record<L, RegExp> = {
  he: /[\u05D0-\u05EA]/,
  en: /[A-Za-z]/,
  ka: /[\u10A0-\u10FF]/,
};

export type WalkSentence = { ask: string; expect: string };
/** Short say-it-in-target-language tasks built from the learner's own words. */
export async function walkSentencesAi(
  words: { word: string; meaning: string }[],
  lang: L,
  targetLang: L = "he",
): Promise<{ tasks: WalkSentence[]; error: string | null }> {
  const r = await runStructured<{ tasks: WalkSentence[] }>(
    "walk_tasks",
    obj({ tasks: { type: "array", items: obj({ ask: str, expect: str }) } }),
    `You prepare a hands-free speaking drill for a beginner learning ${NAMES[targetLang]} (the learner may be a child: keep everything age-appropriate).
From the ${NAMES[targetLang]} words the user lists, write ${Math.min(4, words.length)} very short everyday ${NAMES[targetLang]} sentences (3 to 5 words each), each using one of those words.
"expect": the ${NAMES[targetLang]} sentence${targetLang === "he" ? " without niqqud and" : ""} without trailing punctuation. "ask": the same sentence in natural ${NAMES[lang]}.
Use only simple, common vocabulary.`,
    words.map((w) => `${w.word} — ${w.meaning}`).join("\n"),
  );
  if (!r.data) return { tasks: [], error: r.error ?? "unavailable" };
  return {
    tasks: r.data.tasks.filter((x) => LANG_SCRIPT[targetLang].test(x.expect) && x.ask.trim()).slice(0, 4),
    error: null,
  };
}
