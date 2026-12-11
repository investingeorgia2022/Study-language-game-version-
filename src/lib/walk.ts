// Audio walk: hands-free voice practice (pure helpers, testable).
import { similarity } from "./practice";

export type WalkTask = {
  /** What the learner is asked to say, in their own language. */
  ask: string; askLang: "ka" | "en" | "he";
  /** The Hebrew word or sentence expected back. */
  expect: string;
  /** Sentence the word was met in, read back after a right answer. */
  sentence?: string;
  /** Vocabulary entry to reschedule after the answer. */
  vocabId?: string;
  kind: "word" | "sentence";
};
type Own = { id: string; word: string; meaning: string; target: "ka" | "en" | "he"; example?: string; due: number; status: string };
type Deck = { word: string; meaning: string; example?: string };

/** A word counts as said from 70% similarity, a whole sentence from 65%. */
export const WALK_PASS = { word: 70, sentence: 65 } as const;
export function judgeWalk(heard: string[], task: Pick<WalkTask, "expect" | "kind">): boolean {
  return heard.some((h) => similarity(h, task.expect) >= WALK_PASS[task.kind]);
}
/** The learner's own words first (those due for review before the rest), then built-in words up to `n`. */
export function buildWalk(
  own: Own[],
  deck: Deck[],
  n = 8,
  now = Date.now(),
  defaultAskLang: "ka" | "en" | "he" = "ka",
): WalkTask[] {
  const mine = [...own].sort((a, b) => Number(b.due <= now && b.status !== "known") - Number(a.due <= now && a.status !== "known") || a.due - b.due);
  const out: WalkTask[] = [];
  const seen = new Set<string>();
  for (const v of mine) {
    if (out.length >= n) break;
    if (seen.has(v.word)) continue;
    seen.add(v.word);
    out.push({ ask: v.meaning, askLang: v.target, expect: v.word, vocabId: v.id, kind: "word", ...(v.example ? { sentence: v.example } : {}) });
  }
  for (const c of deck) {
    if (out.length >= n) break;
    if (seen.has(c.word)) continue;
    seen.add(c.word);
    out.push({ ask: c.meaning, askLang: defaultAskLang, expect: c.word, kind: "word", ...(c.example ? { sentence: c.example } : {}) });
  }
  return out;
}
