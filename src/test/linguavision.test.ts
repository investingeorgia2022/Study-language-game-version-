import { describe, expect, it } from "vitest";
import { detectLang, normalizeWord, tokenize } from "@/lib/text";
import { sm2 } from "@/lib/vocab";
import { lookupLocal } from "@/lib/dictionary";

describe("text", () => {
  it("strips Hebrew niqqud so pointed words match the dictionary", () => {
    expect(normalizeWord("בָּרָא")).toBe("ברא");
    expect(lookupLocal(normalizeWord("בָּרָא"), "he", "ka")?.t).toBe("შექმნა");
  });
  it("keeps punctuation out of words and detects each script", () => {
    const words = tokenize("שלום! Hello, გამარჯობა.").filter((t) => t.kind === "word");
    expect(words.map((w) => w.text)).toEqual(["שלום", "Hello", "გამარჯობა"]);
    expect(words.map((w) => (w.kind === "word" ? w.lang : null))).toEqual(["he", "en", "ka"]);
    expect(detectLang("...")).toBeNull();
  });
  it("returns nothing for unknown words instead of guessing", () => {
    expect(lookupLocal("xyzzy", "en", "ka")).toBeNull();
  });
});

describe("SM-2", () => {
  it("schedules 1, then 6 days, then grows by ease", () => {
    const a = sm2({ ef: 2.5, interval: 0, reps: 0 }, 5, 0);
    expect(a.interval).toBe(1);
    const b = sm2(a, 5, 0);
    expect(b.interval).toBe(6);
    expect(sm2(b, 5, 0).interval).toBe(Math.round(6 * b.ef));
  });
  it("resets on a failed answer and never drops ease below 1.3", () => {
    const r = sm2({ ef: 1.3, interval: 20, reps: 5 }, 0, 0);
    expect(r.reps).toBe(0);
    expect(r.interval).toBe(1);
    expect(r.ef).toBe(1.3);
  });
});
