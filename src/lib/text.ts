// Text utilities: tokenizing, normalizing and script detection for he / ka / en.
export type Lang = "he" | "ka" | "en";
export type Token = { kind: "word"; text: string; index: number; lang: Lang | null } | { kind: "sep"; text: string };

// Hebrew niqqud + ta'amim (U+0591–U+05C7) and general combining marks.
const COMBINING = /[\u0591-\u05C7\u0300-\u036f]/g;
const WORD = /[\p{L}\p{M}\p{N}'’\u05F3\u05F4"־-]+/gu;

export function normalizeWord(w: string): string {
  return w
    .normalize("NFD")
    .replace(COMBINING, "")
    .replace(/^[-'’"״׳־]+|[-'’"״׳־]+$/g, "")
    .toLowerCase()
    .normalize("NFC");
}

export function detectLang(s: string): Lang | null {
  let he = 0, ka = 0, en = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (c >= 0x0590 && c <= 0x05ff) he++;
    else if ((c >= 0x10a0 && c <= 0x10ff) || (c >= 0x1c90 && c <= 0x1cbf)) ka++;
    else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) en++;
  }
  const max = Math.max(he, ka, en);
  if (max === 0) return null;
  return max === he ? "he" : max === ka ? "ka" : "en";
}

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  let index = 0;
  for (const m of text.matchAll(WORD)) {
    const start = m.index ?? 0;
    const raw = m[0];
    // a token made only of punctuation-like chars is not a word
    if (!/[\p{L}\p{N}]/u.test(raw)) continue;
    if (start > last) out.push({ kind: "sep", text: text.slice(last, start) });
    out.push({ kind: "word", text: raw, index: index++, lang: detectLang(raw) });
    last = start + raw.length;
  }
  if (last < text.length) out.push({ kind: "sep", text: text.slice(last) });
  return out;
}

export type Paragraph = { tokens: Token[]; lang: Lang | null };

export function toParagraphs(text: string): Paragraph[] {
  const paras: Paragraph[] = [];
  let offset = 0;
  for (const p of text.split(/\n{1,}/)) {
    if (!p.trim()) continue;
    const toks = tokenize(p).map((t) => (t.kind === "word" ? { ...t, index: t.index + offset } : t));
    offset += toks.filter((t) => t.kind === "word").length;
    paras.push({ tokens: toks, lang: detectLang(p) });
  }
  return paras;
}

/** Word indices that start a new sentence (after . ! ? ׃ or paragraph start). */
export function sentenceStarts(paras: Paragraph[]): number[] {
  const starts: number[] = [];
  for (const p of paras) {
    let pending = true;
    for (const t of p.tokens) {
      if (t.kind === "word") {
        if (pending) starts.push(t.index);
        pending = false;
      } else if (/[.!?׃…]/.test(t.text)) pending = true;
    }
  }
  return starts;
}

const HE_PREFIXES: Record<string, string> = {
  ו: "და (ו — კავშირი)",
  ה: "განსაზღვრული არტიკლი (ה)",
  ב: "-ში / -ით (ב)",
  ל: "-ს / -თვის (ל)",
  מ: "-დან (מ)",
  ש: "რომ / რომელიც (ש)",
  כ: "როგორც (כ)",
};

/** Candidate Hebrew prefix breakdown. Heuristic — shown as unverified. */
export function hebrewPrefixes(word: string): { prefix: string; meaning: string }[] {
  const w = normalizeWord(word);
  const res: { prefix: string; meaning: string }[] = [];
  let i = 0;
  while (i < w.length - 2 && i < 3) {
    const ch = w[i];
    if (!ch || !HE_PREFIXES[ch]) break;
    res.push({ prefix: ch, meaning: HE_PREFIXES[ch] ?? "" });
    i++;
  }
  return res;
}

/** The sentence of `text` that contains `word`, so a saved word keeps the exact place it was met; falls back to the start of the text. */
export function sentenceAround(text: string, word: string, max = 240): string {
  const parts = text.split(/(?<=[.!?\u05C3…])\s+|\n+/).map((p) => p.trim()).filter(Boolean);
  const n = normalizeWord(word);
  const hit = parts.find((p) => p.includes(word)) ?? (n ? parts.find((p) => normalizeWord(p).includes(n)) : undefined);
  return (hit ?? text.trim()).slice(0, max);
}
