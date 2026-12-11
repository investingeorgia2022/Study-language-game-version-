import { readFileSync } from "node:fs";
import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { beforeEach, describe, expect, it } from "vitest";
import {
  analyzeReviewQueue,
  clearAllIntelligence,
  clearIntelligenceForProfile,
  computeDelayedRetention,
  computeRecommendations,
  computeSkillProfile,
  dismissRecommendation,
  estimateSkill,
  getIntelligencePrefs,
  getLearningEvents,
  mergeLearningEvents,
  recordLearningEvent,
  resolveExampleSentence,
  restoreRecommendation,
  snoozeRecommendation,
  updateIntelligencePrefs,
  type LearningEvent,
} from "@/lib/intelligence";
import type { LifeLessonRecord } from "@/lib/life-lesson";
import type { Profile } from "@/lib/profiles";
import type { ProgressState } from "@/lib/progress";
import { addWord, getVocab, grade, replaceVocab, sm2, type VocabEntry } from "@/lib/vocab";

const DAY = 86_400_000;

function makeProfile(id = "parent", kind: "parent" | "child" = "parent"): Profile {
  return {
    id,
    name: "მშობელი",
    kind,
    ageGroup: "adult",
    dailyGoalMin: 15,
    permissions: { aiTeacher: true, screen: true, library: true },
    stats: {},
    lastActive: 0,
  };
}

function emptyProgress(): ProgressState {
  return { xp: 0, days: {}, badges: [], roots: [] };
}

function makeEvent(overrides: Partial<LearningEvent> = {}): LearningEvent {
  return {
    id: `ev_${Math.random().toString(36).slice(2, 10)}`,
    profileId: "parent",
    targetLang: "he",
    timestamp: 1_700_000_000_000,
    skill: "grammar",
    eventKind: "attempt",
    source: "practice",
    score: 85,
    passed: true,
    conditions: {},
    ...overrides,
  };
}

describe("Personal Language Intelligence engine", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAllIntelligence();
    replaceVocab([]);
  });

  it("never claims mastery from completion or exposure events alone", () => {
    const completions: LearningEvent[] = [
      makeEvent({ skill: "reading", eventKind: "completion", source: "life_lesson", score: 100 }),
      makeEvent({ skill: "reading", eventKind: "exposure", source: "reader", score: null }),
      makeEvent({ skill: "reading", eventKind: "completion", source: "missions", score: 100 }),
      makeEvent({ skill: "reading", eventKind: "exposure", source: "reader", score: null }),
    ];

    const est = estimateSkill("reading", completions, [], [], emptyProgress(), 1_700_000_500_000);
    expect(est.band).toBe("insufficient_evidence");
    expect(est.scoreEstimate).toBeNull();
    expect(est.substantiveCount).toBe(0);
    expect(est.whyChanged.key).toBe("completion_only");
  });

  it("requires at least 3 substantive events before estimating a skill band", () => {
    const events: LearningEvent[] = [
      makeEvent({ skill: "grammar", eventKind: "attempt", score: 95 }),
      makeEvent({ skill: "grammar", eventKind: "attempt", score: 90 }),
    ];
    const est = estimateSkill("grammar", events, [], [], emptyProgress(), 1_700_000_500_000);
    expect(est.band).toBe("insufficient_evidence");
    expect(est.scoreEstimate).toBeNull();
    expect(est.substantiveCount).toBe(2);
    expect(est.whyChanged.key).toBe("need_more_samples");
  });

  it("keeps pronunciation as insufficient_evidence when only transcript checks exist", () => {
    const events: LearningEvent[] = [
      makeEvent({
        skill: "pronunciation",
        eventKind: "attempt",
        source: "coach",
        score: 96,
        conditions: { transcriptOnly: true },
      }),
      makeEvent({
        skill: "pronunciation",
        eventKind: "attempt",
        source: "practice",
        score: 94,
        conditions: { transcriptOnly: true },
      }),
      makeEvent({
        skill: "pronunciation",
        eventKind: "attempt",
        source: "coach",
        score: 98,
        conditions: { transcriptOnly: true },
      }),
    ];

    const est = estimateSkill("pronunciation", events, [], [], emptyProgress(), 1_700_000_500_000);
    expect(est.band).toBe("insufficient_evidence");
    expect(est.scoreEstimate).toBeNull();
    expect(est.unavailableReason).toBe("no_acoustic_analysis");
    expect(est.whyChanged.key).toBe("no_acoustic");
  });

  it("weights delayed recall & transfer higher and discounts hints/retries/AI assistance", () => {
    const now = 1_700_010_000_000;
    const independentEvents: LearningEvent[] = [
      makeEvent({ skill: "grammar", eventKind: "attempt", score: 85, timestamp: now - 4 * DAY }),
      makeEvent({
        skill: "grammar",
        eventKind: "delayed_recall",
        score: 90,
        conditions: { delayDays: 4 },
        timestamp: now - 2 * DAY,
      }),
      makeEvent({
        skill: "grammar",
        eventKind: "transfer",
        source: "life_lesson",
        score: 92,
        conditions: { novelContext: true },
        timestamp: now - DAY,
      }),
      makeEvent({ skill: "grammar", eventKind: "attempt", score: 88, timestamp: now - 1000 }),
    ];

    const scaffoldedEvents: LearningEvent[] = independentEvents.map((e) => ({
      ...e,
      conditions: { ...e.conditions, hintUsed: true, aiAssisted: true, retries: 2 },
    }));

    const independentEst = estimateSkill("grammar", independentEvents, [], [], emptyProgress(), now);
    const scaffoldedEst = estimateSkill("grammar", scaffoldedEvents, [], [], emptyProgress(), now);

    expect(independentEst.scoreEstimate).not.toBeNull();
    expect(scaffoldedEst.scoreEstimate).not.toBeNull();
    expect(independentEst.scoreEstimate!).toBeGreaterThan(scaffoldedEst.scoreEstimate! + 20);
  });

  it("reproducibly computes skill estimates from append-only events and merges idempotently", () => {
    const now = 1_700_010_000_000;
    const base: LearningEvent[] = [
      makeEvent({ id: "ev_a", skill: "reading", eventKind: "attempt", score: 80, timestamp: now - 5 * DAY }),
      makeEvent({ id: "ev_b", skill: "reading", eventKind: "attempt", score: 84, timestamp: now - 3 * DAY }),
      makeEvent({
        id: "ev_c",
        skill: "reading",
        eventKind: "transfer",
        score: 90,
        conditions: { novelContext: true },
        timestamp: now - DAY,
      }),
    ];

    const merged = mergeLearningEvents(base, [base[1]!, makeEvent({ id: "ev_d", skill: "reading", eventKind: "attempt", score: 88, timestamp: now })]);
    expect(merged).toHaveLength(4);

    const profile = makeProfile();
    const run1 = computeSkillProfile({
      profile,
      events: merged,
      vocab: [],
      lessons: [],
      progress: emptyProgress(),
      now,
    });
    const run2 = computeSkillProfile({
      profile,
      events: [...merged].reverse(),
      vocab: [],
      lessons: [],
      progress: emptyProgress(),
      now,
    });
    expect(run1.skills).toEqual(run2.skills);
  });

  it("computes observed-only delayed retention buckets (1d, 7d, 30d) without projections", () => {
    const events: LearningEvent[] = [
      makeEvent({
        skill: "vocabulary",
        eventKind: "delayed_recall",
        source: "vocab_sm2",
        passed: true,
        conditions: { delayDays: 2 },
      }),
      makeEvent({
        skill: "vocabulary",
        eventKind: "delayed_recall",
        source: "vocab_sm2",
        passed: false,
        conditions: { delayDays: 3 },
      }),
      makeEvent({
        skill: "vocabulary",
        eventKind: "delayed_recall",
        source: "vocab_sm2",
        passed: true,
        conditions: { delayDays: 10 },
      }),
    ];

    const buckets = computeDelayedRetention(events, "parent");
    expect(buckets).toEqual([
      { intervalDays: 1, observedCount: 2, retainedCount: 1, retentionPct: 50 },
      { intervalDays: 7, observedCount: 1, retainedCount: 1, retentionPct: 100 },
      { intervalDays: 30, observedCount: 0, retainedCount: 0, retentionPct: null },
    ]);
  });

  it("handles SM-2 deduplication, rescheduling on failure, queue breakdown, and lesson example lookup", () => {
    const ok1 = addWord({
      id: "he>ka|shalom",
      word: "שָׁלוֹם",
      meaning: "მშვიდობა",
      src: "he",
      target: "ka",
      source: "dictionary",
    });
    const ok2 = addWord({
      id: "he>ka|shalom",
      word: "שָׁלוֹם",
      meaning: "მშვიდობა",
      src: "he",
      target: "ka",
      source: "dictionary",
    });
    expect(ok1).toBe(true);
    expect(ok2).toBe(false);

    // Grade with failure (q=1) -> resets reps to 0, interval to 1 day, records event
    const reviewNow = Date.now() + 2 * DAY;
    grade("he>ka|shalom", 1, { mode: "recall", confidence: "low", now: reviewNow });
    const updated = getVocab().find((v) => v.id === "he>ka|shalom")!;
    expect(updated.reps).toBe(0);
    expect(updated.interval).toBe(1);
    expect(updated.lastReviewMode).toBe("recall");
    expect(updated.lastConfidence).toBe("low");

    const sm2Reset = sm2({ ef: 2.5, interval: 12, reps: 3 }, 1, reviewNow);
    expect(sm2Reset.reps).toBe(0);
    expect(sm2Reset.interval).toBe(1);

    const events = getLearningEvents("parent");
    expect(events.some((e) => e.eventKind === "delayed_recall" && e.passed === false)).toBe(true);

    // Saved-lesson example lookup when card has no example
    const fakeLesson = {
      id: "l1",
      profileId: "parent",
      title: "დილის ამბავი",
      sourceType: "text",
      sourceLanguage: "he",
      targetLanguage: "ka",
      cefrLevel: "A2",
      status: "ready",
      paragraphs: [{ id: "p1", index: 0, text: "בוקר טוב ושלום לכולם." }],
      lesson: {
        summary: "",
        keyPoints: [],
        vocabCandidates: [
          {
            word: "שלום",
            lemma: "שלום",
            meaning: "მშვიდობა",
            pos: "noun",
            sourceSentence: "בוקר טוב ושלום לכולם.",
            paragraphId: "p1",
          },
        ],
        grammarPatterns: [],
        comprehensionChecks: [],
        speakingPrompts: [],
        writingPrompt: { instruction: "", starter: "" },
      },
      completedSections: [],
      writingDrafts: {},
      linkedVocabKeys: [],
      createdAt: reviewNow,
      updatedAt: reviewNow,
    } as unknown as LifeLessonRecord;

    const ex = resolveExampleSentence(updated, [fakeLesson]);
    expect(ex?.sentence).toContain("שלום");
    expect(ex?.fromLessonTitle).toBe("დილის ამბავი");

    const qNow = reviewNow + 3 * DAY;
    const queue = analyzeReviewQueue(
      [
        updated,
        { ...updated, id: "due_today", due: qNow },
        { ...updated, id: "upcoming", due: qNow + 4 * DAY },
      ] as VocabEntry[],
      qNow,
    );
    expect(queue.overdue).toHaveLength(1);
    expect(queue.dueToday).toHaveLength(1);
    expect(queue.upcoming).toHaveLength(1);
  });

  it("ranks explainable recommendations by overdue cards, audio/mic constraints, fatigue, and dismiss/snooze", () => {
    const profile = makeProfile();
    const prefs = updateIntelligencePrefs("parent", {
      learningGoal: "conversation",
      availableMinutes: 10,
      preferNoAudio: true,
      preferNoMic: true,
    });
    const now = 1_700_020_000_000;
    const vocabCard: VocabEntry = {
      id: "he>ka|bayit",
      word: "בית",
      meaning: "სახლი",
      src: "he",
      target: "ka",
      source: "dictionary",
      status: "learning",
      profileId: "parent",
      ef: 2.5,
      interval: 1,
      reps: 1,
      due: now - 3 * DAY,
      created: now - 5 * DAY,
    };
    const summary = computeSkillProfile({
      profile,
      events: [],
      vocab: [vocabCard],
      lessons: [],
      progress: emptyProgress(),
      now,
    });

    const recs = computeRecommendations({
      profile,
      prefs,
      skills: summary.skills,
      events: [],
      reviewQueue: summary.reviewQueue,
      lessons: [],
      aiConsent: false,
      ttsAvailable: true,
      micAvailable: true,
      now,
    });

    // Overdue vocab card puts review_vocab_due at #1 with overdue reason
    expect(recs[0]?.id).toBe("review_vocab_due");
    expect(recs[0]?.reasons.some((r) => r.key === "reason_overdue_reviews")).toBe(true);
    // No-audio / no-mic / no-AI-consent disables listening_walk, speaking_coach, and pragmatic_tutor
    expect(recs.some((r) => r.id === "listening_walk")).toBe(false);
    expect(recs.some((r) => r.id === "speaking_coach")).toBe(false);
    expect(recs.some((r) => r.id === "pragmatic_tutor")).toBe(false);

    // Snooze & dismiss hide and restore works cleanly
    snoozeRecommendation("parent", "review_vocab_due", 24, now);
    dismissRecommendation("parent", "practice_cloze_transfer");
    const afterHide = computeRecommendations({
      profile,
      prefs: getIntelligencePrefs("parent"),
      skills: summary.skills,
      events: [],
      reviewQueue: summary.reviewQueue,
      lessons: [],
      aiConsent: false,
      now,
    });
    expect(afterHide.some((r) => r.id === "review_vocab_due")).toBe(false);
    expect(afterHide.some((r) => r.id === "practice_cloze_transfer")).toBe(false);

    restoreRecommendation("parent", "review_vocab_due");
    const afterRestore = computeRecommendations({
      profile,
      prefs: getIntelligencePrefs("parent"),
      skills: summary.skills,
      events: [],
      reviewQueue: summary.reviewQueue,
      lessons: [],
      aiConsent: false,
      now,
    });
    expect(afterRestore[0]?.id).toBe("review_vocab_due");
  });

  it("isolates intelligence events across profiles and clears profile data cleanly", () => {
    recordLearningEvent({
      profileId: "parent",
      targetLang: "he",
      skill: "reading",
      eventKind: "attempt",
      source: "reader",
      score: 90,
      passed: true,
      conditions: {},
    });
    recordLearningEvent({
      profileId: "child1",
      targetLang: "he",
      skill: "reading",
      eventKind: "attempt",
      source: "reader",
      score: 50,
      passed: false,
      conditions: {},
    });

    expect(getLearningEvents("parent")).toHaveLength(1);
    expect(getLearningEvents("child1")).toHaveLength(1);

    clearIntelligenceForProfile("parent");
    expect(getLearningEvents("parent")).toHaveLength(0);
    expect(getLearningEvents("child1")).toHaveLength(1);
  });

  it("enforces owner-scoped RLS and constraints in the database migration", () => {
    const sql = readFileSync("drizzle/migrations/0006_personal_language_intelligence.sql", "utf8");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("owner_id = (SELECT auth.uid())");
    expect(sql).toContain("public.learning_events");
    expect(sql).toContain("public.learner_intelligence_profiles");
  });

  it("matches /intelligence in the generated route tree", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes("/intelligence");
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    expect(matches.at(-1)?.routeId).toBe("/intelligence");
  });
});
