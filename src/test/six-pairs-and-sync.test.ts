import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { makeCloze } from "@/lib/practice";
import { mergeProgressStates, mergeProgressStore, type ProgressState } from "@/lib/progress";
import { getStarterDeck } from "@/lib/starter-decks";
import { starterLessonsForLang, starterLessonToLifeRecord } from "@/lib/starter-lessons";
import { SCENARIO_MISSIONS } from "@/lib/missions";
import {
  clearMissionServerStateForTests,
  evaluateMissionStepSubmission,
  startOrResumeMissionAttempt,
  type MissionCaller,
} from "@/lib/missions.server";
import { lookup, requestWords } from "@/lib/save-words";
import type { Lang } from "@/lib/text";
import { mergeVocab, type VocabEntry } from "@/lib/vocab";
import { buildWalk } from "@/lib/walk";

const ALL_SIX_PAIRS: Array<[Lang, Lang]> = [
  ["he", "ka"],
  ["he", "en"],
  ["en", "ka"],
  ["en", "he"],
  ["ka", "en"],
  ["ka", "he"],
];

describe("Six Language Pairs, Starter Curriculum, Georgian Missions & Sync", () => {
  it("provides non-empty starter decks with working cloze sentences across all 6 directions", () => {
    for (const [learningLang, explanationLang] of ALL_SIX_PAIRS) {
      const deck = getStarterDeck(learningLang, explanationLang);
      expect(deck.length).toBeGreaterThanOrEqual(15);
      for (const card of deck) {
        expect(card.word.trim().length).toBeGreaterThan(0);
        expect(card.meaning.trim().length).toBeGreaterThan(0);
        expect(card.example?.trim().length).toBeGreaterThan(0);
        const cloze = makeCloze(card);
        expect(cloze).not.toBeNull();
        expect(`${cloze!.before}${card.word}${cloze!.after}`).toBe(card.example);
      }
    }
  });

  it("exposes starter A1–B1 lessons for he, en, and ka with localized conversion in all 3 explanation languages", () => {
    const langs: Lang[] = ["he", "en", "ka"];
    for (const targetLang of langs) {
      const specs = starterLessonsForLang(targetLang);
      expect(specs.length).toBeGreaterThanOrEqual(3);
      const firstSpec = specs[0]!;
      for (const explanationLang of langs) {
        if (explanationLang === targetLang) continue;
        const lesson = starterLessonToLifeRecord(firstSpec, explanationLang, "parent");
        expect(lesson.sourceLang).toBe(targetLang);
        expect(lesson.targetLang).toBe(explanationLang);
        expect(lesson.status).toBe("ready");
        expect(lesson.lesson?.vocabCandidates.length).toBeGreaterThan(0);
        expect(lesson.lesson?.reviewQuiz.length).toBeGreaterThan(0);
        expect(lesson.lesson?.title).toBe(firstSpec.title[explanationLang]);
      }
    }
  });

  it("builds Audio Walk tasks and dictionary lookups uniformly for all 6 pairs", async () => {
    for (const [learningLang, explanationLang] of ALL_SIX_PAIRS) {
      const deck = getStarterDeck(learningLang, explanationLang).slice(0, 6);
      const tasks = buildWalk([], deck, 6, Date.now(), explanationLang);
      expect(tasks.length).toBe(6);
      for (const t of tasks) {
        expect(t.askLang).toBe(explanationLang);
        expect(t.expect.length).toBeGreaterThan(0);
        expect(t.ask.length).toBeGreaterThan(0);
      }

      const firstWord = deck[0]!.word;
      await requestWords([firstWord], deck[0]!.example ?? "", learningLang, explanationLang);
      const entry = lookup(firstWord, learningLang, explanationLang);
      if (learningLang === "he" || firstWord === "გამარჯობა" || firstWord === "hello") {
        expect(entry?.status).toBe("ok");
        if (entry?.status === "ok") {
          expect(entry.t.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("includes Georgian real-world missions and evaluates steps deterministically", async () => {
    clearMissionServerStateForTests();
    const kaMissions = SCENARIO_MISSIONS.filter((m) => m.targetLang === "ka");
    expect(kaMissions.map((m) => m.id)).toEqual(
      expect.arrayContaining(["tbilisi_bakery", "tbilisi_transit"]),
    );

    const bakery = kaMissions.find((m) => m.id === "tbilisi_bakery")!;
    const readingStep = bakery.steps[0]!;
    const caller: MissionCaller = {
      ok: true,
      userId: null,
      bucketKey: "test-ka-mission",
      supabase: null,
    };

    const started = await startOrResumeMissionAttempt(
      { profileId: "parent", missionId: bakery.id, difficulty: "standard" },
      caller,
    );
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    const evaluated = await evaluateMissionStepSubmission(
      {
        attemptId: started.attempt.attemptId,
        stepId: readingStep.id,
        idempotencyKey: "ka-bakery-step-1",
        choiceId: "kb2",
        uiLang: "en",
      },
      caller,
    );
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    expect(evaluated.evaluation.evaluator).toBe("deterministic");
    expect(evaluated.evaluation.passed).toBe(true);
    expect(evaluated.evaluation.score).toBeGreaterThanOrEqual(70);
  });

  it("merges offline and cloud SM-2 vocabulary and learning progress monotonically", () => {
    const baseVocab = (overrides: Partial<VocabEntry>): VocabEntry => ({
      id: "ka-hello",
      profileId: "parent",
      word: "გამარჯობა",
      meaning: "hello",
      src: "ka",
      target: "en",
      source: "dictionary",
      status: "new",
      ef: 2.5,
      interval: 0,
      reps: 0,
      due: 1000,
      created: 1000,
      ...overrides,
    });

    const mergedVocab = mergeVocab(
      [baseVocab({ reps: 1, interval: 1, due: 2000 })],
      [
        baseVocab({ reps: 3, interval: 6, due: 5000, status: "known" }),
        baseVocab({ id: "en-water", word: "water", meaning: "წყალი", src: "en", target: "ka", created: 2000 }),
      ],
    );
    expect(mergedVocab).toHaveLength(2);
    expect(mergedVocab.find((v) => v.id === "ka-hello")?.reps).toBe(3);
    expect(mergedVocab.find((v) => v.id === "ka-hello")?.status).toBe("known");

    const localProg: ProgressState = {
      xp: 45,
      days: { "2026-01-02": { xp: 25, acts: { quiz: 4 } } },
      badges: ["first_word"],
      missions: { sign: "2026-W01" },
    };
    const remoteProg: ProgressState = {
      xp: 60,
      days: {
        "2026-01-02": { xp: 15, acts: { quiz: 2, cloze: 3 } },
        "2026-01-03": { xp: 35, acts: { pronounce: 5 } },
      },
      badges: ["streak_3"],
      roots: ["שלם"],
    };

    const mergedState = mergeProgressStates(localProg, remoteProg);
    expect(mergedState.xp).toBeGreaterThanOrEqual(60);
    expect(mergedState.days["2026-01-02"]?.xp).toBe(25);
    expect(mergedState.days["2026-01-02"]?.acts?.quiz).toBe(4);
    expect(mergedState.days["2026-01-02"]?.acts?.cloze).toBe(3);
    expect(mergedState.days["2026-01-03"]?.xp).toBe(35);
    expect(mergedState.badges).toEqual(expect.arrayContaining(["first_word", "streak_3"]));
    expect(mergedState.roots).toEqual(["שלם"]);
    expect(mergedState.missions).toEqual({ sign: "2026-W01" });

    const store = mergeProgressStore({ parent: localProg }, { parent: remoteProg, kid: remoteProg });
    expect(Object.keys(store).sort()).toEqual(["kid", "parent"]);
  });

  it("enforces Reading Circles 0015 invite_code privacy and RPC hardening", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20260101001500_reading_circles_hardening.sql"),
      "utf8",
    );
    expect(sql).toMatch(/REVOKE SELECT ON public\.reading_circles FROM authenticated/i);
    expect(sql).toMatch(/GRANT SELECT \(id, owner_id, title, text, created_at\) ON public\.reading_circles TO authenticated/i);
    expect(sql).not.toMatch(/GRANT SELECT \([^)]*invite_code[^)]*\) ON public\.reading_circles/i);
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.get_reading_circle_invite");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.rotate_reading_circle_invite");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.revoke_reading_circle_invite");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.remove_reading_circle_member");
    expect(sql).toContain("pg_catalog.clock_timestamp()");
    expect(sql).toContain("pg_catalog, pg_temp");
  });
});
