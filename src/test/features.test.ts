import { describe, expect, it } from "vitest";
import { EN } from "@/lib/i18n-en";
import { HE } from "@/lib/i18n-he";
import { readLangCookie, translate } from "@/lib/i18n";
import { hebrewWords } from "@/lib/save-words";
import { toMask, traceScore } from "@/lib/tracing";
import { cleanVerse } from "@/lib/weekly.server";

const SIZE = 48;
const line = (x: number, from = 8, to = 40) => { const m = new Uint8Array(SIZE * SIZE); for (let y = from; y < to; y++) m[y * SIZE + x] = 1; return m; };

describe("letter tracing", () => {
  it("gives a full score for a stroke on the letter and a low one far from it", () => {
    expect(traceScore(line(24), line(25)).score).toBe(100);
    expect(traceScore(line(24), line(5)).score).toBe(0);
    expect(traceScore(line(24), new Uint8Array(SIZE * SIZE)).score).toBe(0);
  });
  it("lowers the score when only half of the letter is drawn", () => {
    const r = traceScore(line(24), line(24, 8, 24));
    expect(r.accuracy).toBe(100);
    expect(r.coverage).toBeLessThan(70);
    expect(r.score).toBe(r.coverage);
  });
  it("turns canvas pixels into grid cells", () => {
    const px = new Uint8ClampedArray(96 * 96 * 4);
    px[(10 * 96 + 20) * 4 + 3] = 255;
    const m = toMask(px, 96, 96);
    expect(m[5 * SIZE + 10]).toBe(1);
    expect(m.reduce((a, b) => a + b, 0)).toBe(1);
  });
});

describe("weekly portion text", () => {
  it("removes markup and cantillation but keeps the vowel points", () => {
    expect(cleanVerse('אֵ֣לֶּה&thinsp;<b>׀</b> תֹּלְד֣וֹת יַעֲקֹ֗ב&nbsp;<span class="mam-spi-pe">{פ}</span><br>')).toBe("אֵלֶּה תֹּלְדוֹת יַעֲקֹב");
  });
  it("lists the Hebrew words of a text, most frequent first", () => {
    expect(hebrewWords("שלום בית, שלום! hello ו בן־אדם")).toEqual(["שלום", "בית", "בן", "אדם"]);
  });
});

describe("interface language", () => {
  it("falls back to Georgian and fills placeholders", () => {
    expect(translate("en", "მთავარი")).toBe("Home");
    expect(translate("he", "მთავარი")).toBe("בית");
    expect(translate("en", "ასეთი ტექსტი არ არის {n}", { n: 3 })).toBe("ასეთი ტექსტი არ არის 3");
  });
  it("reads the language from the cookie and ignores unknown values", () => {
    expect(readLangCookie("a=1; lv_lang=he")).toBe("he");
    expect(readLangCookie("lv_lang=xx")).toBe("ka");
    expect(readLangCookie("")).toBe("ka");
  });
  it("has the same strings in English and Hebrew", () => {
    expect(Object.keys(HE).sort()).toEqual(Object.keys(EN).sort());
  });
});
