import { describe, expect, it } from "vitest";
import { PRACTICE_DECK, findRoot, gematria } from "@/lib/hebrew";
import { alignReading, makeChoice, makeCloze, scramble, similarity } from "@/lib/practice";
import { UNLOCK_MS, parentVerified, setPin, verifyParentPin } from "@/lib/profiles";
import { applyXp, dailyGoals, familyMission, level, missionDone, streak, weekStartKey, weekSummary, type ProgressState } from "@/lib/progress";

const EMPTY: ProgressState = { xp: 0, days: {}, badges: [] };
const DAY = 86_400_000;
const NOON = new Date(2026, 0, 10, 12).getTime();

describe("exercises", () => {
  it("offers four different answers, one of them correct", () => {
    const cards = PRACTICE_DECK.map((c) => ({ word: c.pointed, meaning: c.meaning }));
    const q = makeChoice(cards[0]!, cards, false);
    expect(q.options).toHaveLength(4);
    expect(new Set(q.options).size).toBe(4);
    expect(q.options).toContain("მშვიდობა; გამარჯობა");
    expect(makeChoice(cards[0]!, cards, true).answer).toBe("שָׁלוֹם");
  });
  it("scrambles a word into the same letters in another order", () => {
    const out = scramble("שולחן");
    expect([...out].sort()).toEqual([..."שולחן"].sort());
    expect(out.join("")).not.toBe("שולחן");
  });
  it("hides the word inside every built-in sentence", () => {
    for (const c of PRACTICE_DECK) expect(makeCloze(c), c.word).not.toBeNull();
    expect(makeCloze(PRACTICE_DECK[2]!)).toEqual({ before: "אני קורא ", after: "." });
  });
  it("scores pronunciation by similarity, ignoring niqqud", () => {
    expect(similarity("שלום", "שָׁלוֹם")).toBe(100);
    expect(similarity("שלון", "שלום")).toBe(75);
    expect(similarity("", "שלום")).toBe(0);
  });
});

describe("progress", () => {
  it("gives XP, counts the activity and unlocks the first badge once", () => {
    const a = applyXp(EMPTY, "quiz", 10, NOON);
    expect(a.next.xp).toBe(10);
    expect(a.unlocked).toEqual(["first"]);
    expect(applyXp(a.next, "quiz", 10, NOON).unlocked).toEqual([]);
  });
  it("counts consecutive days as the streak and breaks it after a missed day", () => {
    let s = EMPTY;
    for (const d of [0, 1, 2]) s = applyXp(s, "quiz", 10, NOON + d * DAY).next;
    expect(streak(s.days, NOON + 2 * DAY)).toBe(3);
    expect(streak(s.days, NOON + 3 * DAY)).toBe(3); // today not played yet
    expect(streak(s.days, NOON + 4 * DAY)).toBe(0);
  });
  it("raises the level at 50 and 200 XP", () => {
    expect([level(0), level(49), level(50), level(200)]).toEqual([1, 1, 2, 3]);
  });
  it("reports the share of the daily goal reached", () => {
    let s = EMPTY;
    for (let i = 0; i < 5; i++) s = applyXp(s, "quiz", 10, NOON).next; // 5 of 10
    for (let i = 0; i < 7; i++) s = applyXp(s, "pronounce", 10, NOON).next; // 5 of 5 (capped)
    expect(dailyGoals(s, NOON).pct).toBe(50);
    expect(dailyGoals(s, NOON + DAY).pct).toBe(0);
  });
  it("sums only the last 7 days of practice for the family report", () => {
    let s = applyXp(EMPTY, "quiz", 10, NOON - 7 * DAY).next; // 8 days ago: outside the week
    s = applyXp(s, "quiz", 10, NOON - 6 * DAY).next;
    s = applyXp(s, "pronounce", 15, NOON).next;
    s = applyXp(s, "quiz", 5, NOON).next;
    const w = weekSummary(s, NOON);
    expect(w.days.map((d) => d.xp)).toEqual([10, 0, 0, 0, 0, 0, 20]);
    expect(w.xp).toBe(30);
    expect(w.activeDays).toBe(2);
    expect(w.acts).toEqual({ quiz: 2, pronounce: 1 });
    expect(s.xp).toBe(40);
  });
});

describe("Hebrew reference", () => {
  it("adds up gematria, final letters counting as their base letter", () => {
    expect(gematria("שָׁלוֹם")).toBe(376);
    expect(gematria("אב")).toBe(3);
  });
  it("finds the root of listed words and never guesses others", () => {
    expect(findRoot("מִכְתָּב")?.letters).toBe("כתב");
    expect(findRoot("כתובת")?.letters).toBe("כתב");
    expect(findRoot("כ-ת-ב")?.letters).toBe("כתב");
    expect(findRoot("הספר")?.letters).toBe("ספר");
    expect(findRoot("שלום")?.letters).toBe("שלמ");
    expect(findRoot("פיצה")).toBeNull();
    expect(findRoot("hello")).toBeNull();
  });
});

describe("parent PIN", () => {
  it("lets changes through without a PIN, and with one only after the right PIN, for a limited time", () => {
    setPin(null);
    expect(parentVerified()).toBe(true);
    setPin("1234");
    expect(parentVerified(NOON)).toBe(false);
    expect(verifyParentPin("0000", NOON)).toBe(false);
    expect(parentVerified(NOON)).toBe(false);
    expect(verifyParentPin("1234", NOON)).toBe(true);
    expect(parentVerified(NOON + 1)).toBe(true);
    expect(parentVerified(NOON + UNLOCK_MS + 1)).toBe(false);
    setPin(null);
  });
});

describe("family mission", () => {
  it("adds up everyone's XP this week and awards the badge after 7 days practised together", () => {
    let parent = EMPTY, child = EMPTY;
    for (let d = 0; d < 7; d++) { parent = applyXp(parent, "quiz", 10, NOON + d * DAY).next; child = applyXp(child, "quiz", 20, NOON + d * DAY).next; }
    const six = familyMission([parent, child], NOON + 5 * DAY);
    expect(six.together).toBe(6);
    expect(six.badge).toBe(false);
    const seven = familyMission([parent, child], NOON + 6 * DAY);
    expect(seven.together).toBe(7);
    expect(seven.badge).toBe(true);
    // 2026-01-10 is a Saturday: the week of day 6 (Friday 16th) started on Sunday the 11th, so 6 days x 30 XP.
    expect(seven.weekXp).toBe(180);
    expect(seven.pct).toBe(60);
  });
  it("does not count a day when only one person practised", () => {
    const parent = applyXp(EMPTY, "quiz", 10, NOON).next;
    expect(familyMission([parent, EMPTY], NOON).together).toBe(0);
  });
  it("keeps a real-life mission done only until the week ends", () => {
    const s: ProgressState = { ...EMPTY, missions: { sign: "2026-01-10" } };
    expect(weekStartKey(NOON)).toBe("2026-01-04");
    expect(missionDone(s, "sign", NOON)).toBe(true);
    expect(missionDone(s, "sign", NOON + DAY)).toBe(false); // Sunday starts a new week
    expect(missionDone(s, "book", NOON)).toBe(false);
  });
});

describe("read-aloud coach", () => {
  it("marks the words that were not heard", () => {
    const words = ["וַיֵּשֶׁב", "יַעֲקֹב", "בְּאֶרֶץ", "כְּנָעַן"];
    expect(alignReading(words, "וישב יעקב בארץ כנען")).toEqual([true, true, true, true]);
    expect(alignReading(words, "וישב בארץ כנען")).toEqual([true, false, true, true]);
    expect(alignReading(words, "")).toEqual([false, false, false, false]);
    expect(alignReading(words, "וישב יעקב בבית כנען")).toEqual([true, true, false, true]);
  });
});

import { sentenceAround } from "@/lib/text";
import { buildWalk, judgeWalk } from "@/lib/walk";
import { storyLines, STORY_MARK } from "@/components/lv/exchange/Wingman";

describe("context-locked words", () => {
  it("keeps the exact sentence the word was met in", () => {
    const text = "אני קורא ספר. יש לי כלב קטן! זה יום יפה.";
    expect(sentenceAround(text, "כלב")).toBe("יש לי כלב קטן!");
    expect(sentenceAround("בְּרֵאשִׁית בָּרָא אֱלֹהִים.\nשורה אחרת", "ברא")).toBe("בְּרֵאשִׁית בָּרָא אֱלֹהִים.");
  });
  it("falls back to the start of the text when the word is not in it", () => {
    expect(sentenceAround("שלום עולם", "ספר", 4)).toBe("שלום");
  });
});

describe("audio walk", () => {
  const deck = [{ word: "בית", meaning: "სახლი" }, { word: "מים", meaning: "წყალი" }];
  const own = (id: string, word: string, due: number, status = "learning") => ({ id, word, meaning: word, target: "ka" as const, due, status });
  it("asks the learner's due words first, then other own words, then built-in ones", () => {
    const tasks = buildWalk([own("a", "אור", 5000), own("b", "ספר", 500), own("c", "ילד", 100, "known")], deck, 4, 1000);
    expect(tasks.map((x) => x.expect)).toEqual(["ספר", "ילד", "אור", "בית"]);
    expect(tasks[0]?.vocabId).toBe("b");
  });
  it("accepts a word from 70% similarity and a sentence from 65%", () => {
    expect(judgeWalk(["שלום"], { expect: "שָׁלוֹם", kind: "word" })).toBe(true);
    expect(judgeWalk(["בית"], { expect: "שלום", kind: "word" })).toBe(false);
    expect(judgeWalk(["משהו אחר", "אני שותה מים"], { expect: "אני שותה מים קרים", kind: "sentence" })).toBe(true);
  });
});

describe("shared story", () => {
  it("takes the lines written since the last story opening", () => {
    const msgs = ["hi", `${STORY_MARK} old`, "x", `${STORY_MARK} Once upon a time`, "a dragon came", ""].map((content) => ({ content }));
    expect(storyLines(msgs)).toEqual(["Once upon a time", "a dragon came"]);
    expect(storyLines([{ content: "hello" }])).toEqual([]);
  });
});
