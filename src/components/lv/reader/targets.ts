import type { Lang } from "@/lib/text";
/** Translation target for a word: the preferred language, or the best other one if the word is already in it. */
export function targetFor(src: Lang, preferred: Lang): Lang {
  if (src !== preferred) return preferred;
  return src === "ka" ? "en" : "ka";
}
