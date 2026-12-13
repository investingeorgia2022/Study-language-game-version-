import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGoogleWordsRef, mockGoogleTextRef } = vi.hoisted(() => ({
  mockGoogleWordsRef: { current: null as ((arg: { data: unknown }) => Promise<unknown>) | null },
  mockGoogleTextRef: { current: null as ((arg: { data: unknown }) => Promise<unknown>) | null },
}));

vi.mock("@/lib/translate.functions", () => ({
  translateWords: async () => ({ items: [], error: "unconfigured" }),
}));

vi.mock("@/lib/google-translate.functions", () => ({
  googleTranslateWords: async (arg: { data: unknown }) => {
    if (mockGoogleWordsRef.current) return mockGoogleWordsRef.current(arg);
    return { items: [], error: "unavailable", provider: "google-public" };
  },
  googleTranslateText: async (arg: { data: unknown }) => {
    if (mockGoogleTextRef.current) return mockGoogleTextRef.current(arg);
    return { text: "", alternatives: [], provider: "google-public", error: "unavailable" };
  },
}));

import { WordDetail } from "@/components/lv/reader/WordDetail";
import { LangProvider } from "@/lib/i18n";
import { DEFAULT_SETTINGS, setSettings } from "@/lib/settings";
import { translateTextWithGoogle, translateWordsWithGoogle } from "@/lib/translate.server";
import {
  getGoogleResult,
  getResult,
  resetTranslationCacheForTests,
  whenReady,
} from "@/lib/translation-service";
import {
  buildMemoryPairs,
  buildSentenceTasks,
  buildWordHuntQuestions,
} from "@/lib/wordquest";
import {
  getAdaptiveWordProfile,
  getSolvedWordKeys,
  getWeakWordKeys,
  isWordSolved,
  normWordKey,
  recordWordAttempt,
  resetCourseWordMastery,
} from "@/lib/wordquest-mastery";
import { WordQuestSimulation } from "@/lib/wordquest3d/physics";

describe("WordQuest adaptive word mastery & never-repeat solved words", () => {
  beforeEach(() => {
    localStorage.clear();
    resetCourseWordMastery("he", "ka");
    resetCourseWordMastery("en", "ka");
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("normalizes Hebrew niqqud & punctuation and never repeats solved words in builders or 3D runes", () => {
    expect(normWordKey("שָׁלוֹם!")).toBe(normWordKey("שלום"));

    recordWordAttempt({
      learningLang: "he",
      explanationLang: "ka",
      word: "שָׁלוֹם",
      correct: true,
      responseMs: 2200,
      usedHint: false,
      itemDifficulty: "easy",
    });
    expect(isWordSolved("he", "ka", "שלום")).toBe(true);

    const solved = getSolvedWordKeys("he", "ka");
    const questions = buildWordHuntQuestions({
      islandId: "welcome_island",
      learningLang: "he",
      explanationLang: "ka",
      count: 8,
      seed: "test-wh-1",
      excludeSolvedWords: solved,
      preferredDifficulty: "easy",
    });

    expect(questions.length).toBeGreaterThan(0);
    for (const q of questions) {
      expect(solved.has(normWordKey(q.prompt))).toBe(false);
      expect(q.options).toHaveLength(4);
      expect(q.options).toContain(q.correctAnswer);
    }

    // Memory pairs & Sentence tasks also exclude solved items
    const firstSentence = buildSentenceTasks({
      islandId: "welcome_island",
      learningLang: "he",
      explanationLang: "ka",
      count: 1,
      seed: "test-s-1",
    })[0]!;
    recordWordAttempt({
      learningLang: "he",
      explanationLang: "ka",
      word: firstSentence.targetSentence,
      correct: true,
    });
    const updatedSolved = getSolvedWordKeys("he", "ka");
    const nextSentences = buildSentenceTasks({
      islandId: "welcome_island",
      learningLang: "he",
      explanationLang: "ka",
      count: 5,
      seed: "test-s-2",
      excludeSolvedWords: updatedSolved,
    });
    expect(nextSentences.every((s) => !updatedSolved.has(normWordKey(s.targetSentence)))).toBe(true);

    const allPairs = buildMemoryPairs({
      islandId: "welcome_island",
      learningLang: "he",
      explanationLang: "ka",
      count: 3,
      seed: "test-m-1",
    });
    recordWordAttempt({
      learningLang: "he",
      explanationLang: "ka",
      word: allPairs[0]!.word,
      correct: true,
    });
    const pairSolved = getSolvedWordKeys("he", "ka");
    const nextPairs = buildMemoryPairs({
      islandId: "welcome_island",
      learningLang: "he",
      explanationLang: "ka",
      count: 4,
      seed: "test-m-2",
      excludeSolvedWords: pairSolved,
    });
    expect(nextPairs.every((p) => !pairSolved.has(normWordKey(p.word)))).toBe(true);

    // 3D WordQuestSimulation skips externally solved runes when looking up nearby interactables
    const sim = new WordQuestSimulation("welcome_island");
    const firstRune = sim.blueprint.wordRunes[0]!;
    sim.player.x = firstRune.x;
    sim.player.z = firstRune.z;
    expect(sim.getNearbyInteractable()?.kind).toBe("word_rune");

    sim.syncExternallySolvedRunes((r) => r.id === firstRune.id);
    expect(sim.solvedWordRuneSet.has(firstRune.id)).toBe(true);
    expect(sim.getNearbyInteractable()?.id).not.toBe(firstRune.id);
  });

  it("levels up word mastery & preferred difficulty based on speed, streak, and accuracy", () => {
    const words = ["apple", "water", "house", "book", "sun", "moon", "friend", "tree", "ocean", "mountain"];
    let lastRes = recordWordAttempt({
      learningLang: "en",
      explanationLang: "ka",
      word: words[0]!,
      correct: true,
      responseMs: 1800,
      usedHint: false,
      itemDifficulty: "easy",
    });
    expect(lastRes.xpEarned).toBeGreaterThanOrEqual(30);

    for (let i = 1; i < words.length; i++) {
      lastRes = recordWordAttempt({
        learningLang: "en",
        explanationLang: "ka",
        word: words[i]!,
        correct: true,
        responseMs: 1900,
        usedHint: false,
        itemDifficulty: lastRes.preferredDifficulty,
      });
    }

    const profile = getAdaptiveWordProfile("en", "ka");
    expect(profile.courseLevel).toBeGreaterThanOrEqual(3);
    expect(profile.solvedCount).toBe(words.length);
    expect(profile.globalStreak).toBe(words.length);
    expect(["medium", "hard"]).toContain(profile.preferredDifficulty);
  });

  it("tracks weak words on misses and clears weak status after repeated mastery", () => {
    recordWordAttempt({
      learningLang: "en",
      explanationLang: "ka",
      word: "Lantern!",
      correct: false,
      responseMs: 5000,
      itemDifficulty: "medium",
    });
    expect(getWeakWordKeys("en", "ka").has("lantern")).toBe(true);

    // Repeating correct answers brings accuracy >= 72% with positive streak -> clears weak flag
    for (let i = 0; i < 3; i++) {
      recordWordAttempt({
        learningLang: "en",
        explanationLang: "ka",
        word: "Lantern",
        correct: true,
        responseMs: 2100,
        itemDifficulty: "medium",
      });
    }
    expect(getWeakWordKeys("en", "ka").has("lantern")).toBe(false);
  });
});

describe("Smart Google Translate integration & settings toggle", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    localStorage.clear();
    resetTranslationCacheForTests();
    mockGoogleWordsRef.current = null;
    mockGoogleTextRef.current = null;
    setSettings({ ...DEFAULT_SETTINGS, aiConsent: true, googleTranslateEnabled: false });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    process.env = { ...prevEnv };
    resetTranslationCacheForTests();
  });

  it("parses Google GTX translations + dictionary alternatives and supports Cloud v2 when configured", async () => {
    delete process.env["GOOGLE_TRANSLATE_API_KEY"];
    const mockFetchGtx = vi.fn(async () =>
      new Response(
        JSON.stringify([
          [["გამარჯობა", "hello"]],
          [["interjection", ["გამარჯობა", "სალამი", "მოგესალმები"]]],
          "en",
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const gtxRes = await translateTextWithGoogle("hello", "ka", "en", {
      fetchFn: mockFetchGtx as unknown as typeof fetch,
    });
    expect(gtxRes.error).toBeNull();
    expect(gtxRes.provider).toBe("google-public");
    expect(gtxRes.text).toBe("გამარჯობა");
    expect(gtxRes.alternatives).toEqual(["გამარჯობა", "სალამი", "მოგესალმები"]);

    const batchRes = await translateWordsWithGoogle(["hello", "world"], "ka", "en", {
      fetchFn: mockFetchGtx as unknown as typeof fetch,
    });
    expect(batchRes.error).toBeNull();
    expect(batchRes.items).toHaveLength(2);
    expect(batchRes.items[0]?.alternatives).toContain("სალამი");

    process.env["GOOGLE_TRANSLATE_API_KEY"] = "test-google-cloud-key";
    const mockFetchCloud = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: {
            translations: [{ translatedText: "სამყარო", detectedSourceLanguage: "en" }],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const cloudRes = await translateTextWithGoogle("world", "ka", "auto", {
      fetchFn: mockFetchCloud as unknown as typeof fetch,
    });
    expect(cloudRes.provider).toBe("google-cloud");
    expect(cloudRes.text).toBe("სამყარო");
  });

  it("routes seamlessly to Google Translate fallback when toggle is ON and AI is off or unconfigured, and displays comparison in WordDetail", async () => {
    expect(DEFAULT_SETTINGS.googleTranslateEnabled).toBe(false);

    mockGoogleWordsRef.current = async ({ data }) => {
      const d = data as { words: string[] };
      return {
        items: d.words.map((w) => ({
          w,
          t: `GT:${w}`,
          alternatives: [`GT:${w}`, `ALT:${w}`],
          note: "Google Translate",
        })),
        error: null,
        provider: "google-public",
      };
    };

    // With toggle OFF and AI disabled, unknown word stays unavailable ("no-ai")
    setSettings({ aiConsent: false, googleTranslateEnabled: false });
    await whenReady([{ text: "rareterm", src: "en" }], () => "ka", "rareterm context", false, 2000);
    expect(getResult("rareterm", "en", "ka")).toEqual({ status: "unavailable", reason: "no-ai" });

    // Turning Google Translate ON lets unknown words resolve seamlessly via Google fallback
    setSettings({ aiConsent: false, googleTranslateEnabled: true });
    await whenReady([{ text: "rareterm", src: "en" }], () => "ka", "rareterm context", false, 2000);
    expect(getResult("rareterm", "en", "ka")).toMatchObject({
      status: "ok",
      t: "GT:rareterm",
      source: "google",
    });

    // When a dictionary word ("hello") is viewed with toggle ON, WordDetail fetches & renders Google alternative card
    await whenReady([{ text: "hello", src: "en" }], () => "ka", "hello friend", true, 2000);
    render(
      <LangProvider initial="ka">
        <WordDetail word="hello" lang="en" preferred="ka" context="hello friend" aiAllowed={true} />
      </LangProvider>,
    );

    await waitFor(() => expect(getGoogleResult("hello", "en", "ka")?.status).toBe("ok"));
    expect(screen.getByTestId("google-alt-card")).toBeTruthy();
    expect(screen.getByText("GT:hello")).toBeTruthy();
  });
});
