// Exercise generators for the practice hub (pure, testable).
export type Card = { word: string; meaning: string; example?: string };
export type Choice = { prompt: string; answer: string; options: string[]; reverse: boolean };

export function shuffle<T>(a: T[], rnd = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; }
  return b;
}
/** Multiple-choice question with 3 distractors drawn from other cards. */
export function makeChoice(card: Card, deck: Card[], reverse: boolean, rnd = Math.random): Choice {
  const key = reverse ? "word" : "meaning";
  const answer = card[key];
  const pool = [...new Set(deck.map((c) => c[key]).filter((v) => v !== answer))];
  return { prompt: reverse ? card.meaning : card.word, answer, options: shuffle([answer, ...shuffle(pool, rnd).slice(0, 3)], rnd), reverse };
}
/** Letters of a word in random order (never equal to the word itself when avoidable). */
export function scramble(word: string, rnd = Math.random): string[] {
  const letters = [...word];
  if (new Set(letters).size < 2) return letters;
  let out = letters;
  for (let i = 0; i < 10 && out.join("") === word; i++) out = shuffle(letters, rnd);
  return out;
}
/** Hide the card's word inside its example sentence; null when the word is not in it. */
export function makeCloze(card: Card): { before: string; after: string } | null {
  if (!card.example) return null;
  const i = card.example.indexOf(card.word);
  if (i < 0) return null;
  return { before: card.example.slice(0, i), after: card.example.slice(i + card.word.length) };
}
const strip = (s: string) => s.normalize("NFD").replace(/[\u0591-\u05C7]/g, "").replace(/[^\p{L}\p{N}\s]/gu, "").toLowerCase().trim();
/** Similarity 0–100 between what was heard and what was expected (nikud and punctuation ignored). */
export function similarity(heard: string, expected: string): number {
  const a = strip(heard), b = strip(expected);
  if (!a || !b) return 0;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return Math.round((1 - dp[a.length]![b.length]! / Math.max(a.length, b.length)) * 100);
}
/** Read-aloud check: which of the expected words were heard, in order (a word counts from 70% similarity). */
export function alignReading(expected: string[], heard: string): boolean[] {
  const h = heard.split(/[\s\u05BE]+/).filter(Boolean);
  const n = expected.length, m = h.length;
  const same = (i: number, j: number) => similarity(h[j]!, expected[i]!) >= 70;
  const dp = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i]![j] = same(i, j) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out = Array<boolean>(n).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (same(i, j) && dp[i]![j] === dp[i + 1]![j + 1]! + 1) { out[i] = true; i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}
