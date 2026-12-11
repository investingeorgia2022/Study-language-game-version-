import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LearningEvent, ProfileIntelligencePrefs } from "@/lib/intelligence";
import type { LifeLessonRecord } from "@/lib/life-lesson";
import {
  buildLanguagePassport,
  buildShareablePassportSnapshot,
  clearAllPassportData,
  clearPassportForProfile,
  compilePassportEvidence,
  DEFAULT_SHARE_SCOPE,
  defaultPassportSettings,
  getPassportSettings,
  savePassportAppeal,
  updatePassportSettings,
} from "@/lib/passport";
import {
  clearPassportRateLimitsForTests,
  consumeShareRateLimit,
  generateShareToken,
  hashPasscode,
  resolvePublicPassportShare,
  resolveRateLimiterMode,
  setPassportShareStoreOverrideForTests,
  verifyPasscode,
  type PassportShareStoreAdapter,
  type StoredShareLinkRow,
} from "@/lib/passport.server";
import type { Profile } from "@/lib/profiles";
import { handlePassportSharePost } from "@/routes/api/passport-share";

const PROFILE: Profile = {
  id: "parent",
  name: "მშობელი",
  kind: "parent",
  ageGroup: "adult",
  dailyGoalMin: 15,
  permissions: { aiTeacher: true, library: true, screen: true },
  stats: {},
  lastActive: 0,
};

const INTEL_PREFS: ProfileIntelligencePrefs = {
  profileId: "parent",
  selfReportedLevel: "intermediate",
  selfReportedUpdatedAt: 1_700_000_000_000,
  learningGoal: "everyday_life",
  availableMinutes: 15,
  focusSkills: ["reading", "speaking"],
  dismissedRecs: [],
  snoozedRecs: {},
  preferNoAudio: false,
  preferNoMic: false,
};

const EMPTY_PROGRESS = {
  xp: 0,
  days: {},
  acts: { reading: 0, cloze: 0, scramble: 0, write: 0, walk: 0, quiz: 0, streak: 0 },
  badges: [],
  missions: {},
};

function makeEvent(overrides: Partial<LearningEvent>): LearningEvent {
  return {
    id: `ev_${Math.random().toString(36).slice(2)}`,
    profileId: "parent",
    targetLang: "he",
    timestamp: 1_700_000_100_000,
    skill: "reading",
    eventKind: "attempt",
    source: "life_lesson",
    score: 84,
    passed: true,
    conditions: {},
    summary: "Hebrew clinic reading task",
    ...overrides,
  };
}

describe("Verified Language Passport domain & honesty rules", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAllPassportData();
  });

  it("never inflates mastery from completion-only or transcript-only pronunciation checks", () => {
    const events: LearningEvent[] = [
      makeEvent({ id: "c1", skill: "reading", eventKind: "completion", score: null, passed: null }),
      makeEvent({ id: "c2", skill: "reading", eventKind: "exposure", score: null, passed: null }),
      makeEvent({
        id: "p1",
        skill: "pronunciation",
        eventKind: "attempt",
        source: "coach",
        score: 95,
        passed: true,
        conditions: { transcriptOnly: true },
      }),
    ];

    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: defaultPassportSettings("parent", "Test Learner"),
      intelPrefs: INTEL_PREFS,
      events,
      vocab: [],
      lessons: [],
      progress: EMPTY_PROGRESS,
    });

    const heSection = passport.languageSections.find((s) => s.language === "he")!;
    const reading = heSection.skills.find((s) => s.skill === "reading")!;
    const pron = heSection.skills.find((s) => s.skill === "pronunciation")!;

    expect(reading.band).toBe("insufficient_evidence");
    expect(reading.scoreEstimate).toBeNull();
    expect(pron.band).toBe("insufficient_evidence");
    expect(pron.scoreEstimate).toBeNull();

    // Transcript-only pronunciation timeline item must strip numeric score
    const pronEvidence = passport.evidenceTimeline.find((i) => i.sourceKey === "ev:p1")!;
    expect(pronEvidence.score).toBeNull();
    expect(pronEvidence.confidence).toBe("none");
    expect(pronEvidence.completionOnly).toBe(true);
  });

  it("requires minimum 3 substantive attempts before assigning a skill band and records AI model/rubric versions", () => {
    const events: LearningEvent[] = [
      makeEvent({ id: "r1", skill: "reading", score: 88, passed: true, conditions: { aiAssisted: true } }),
      makeEvent({ id: "r2", skill: "reading", score: 82, passed: true }),
      // Only 2 reading attempts so far -> still insufficient_evidence
      makeEvent({ id: "g1", skill: "grammar", source: "practice", score: 90, passed: true }),
      makeEvent({ id: "g2", skill: "grammar", source: "practice", score: 86, passed: true }),
      makeEvent({ id: "g3", skill: "grammar", source: "practice", score: 92, passed: true }),
    ];

    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: defaultPassportSettings("parent", "Test Learner"),
      intelPrefs: INTEL_PREFS,
      events,
      vocab: [],
      lessons: [],
      progress: EMPTY_PROGRESS,
    });

    const heSection = passport.languageSections.find((s) => s.language === "he")!;
    const reading = heSection.skills.find((s) => s.skill === "reading")!;
    const grammar = heSection.skills.find((s) => s.skill === "grammar")!;

    expect(reading.band).toBe("insufficient_evidence");
    expect(grammar.band).not.toBe("insufficient_evidence");
    expect(grammar.scoreEstimate).toBeGreaterThanOrEqual(80);
    // Single assessed skill cannot produce composite overall proficiency
    expect(heSection.composite.available).toBe(false);

    const aiItem = passport.evidenceTimeline.find((i) => i.sourceKey === "ev:r1")!;
    expect(aiItem.assistanceLevel).toBe("ai_assisted");
    expect(aiItem.modelVersion).toBeTruthy();
    expect(aiItem.rubricVersion).toBe("lv-rubric-v1.0");
  });

  it("strictly separates self-reported, app-estimated, peer-reviewed, and externally verified claims", () => {
    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: defaultPassportSettings("parent", "Test Learner"),
      intelPrefs: INTEL_PREFS,
      events: [],
      vocab: [],
      lessons: [],
      progress: EMPTY_PROGRESS,
      peerFeedback: [
        {
          id: "rev-1",
          targetLang: "he",
          rating: 5,
          badges: ["დამხმარე"],
          comment: "Great polite phrases in our café dialogue",
          createdAt: 1_700_000_200_000,
        },
      ],
    });

    expect(passport.selfReported.origin).toBe("self_reported");
    expect(passport.selfReported.level).toBe("intermediate");
    expect(passport.peerFeedback).toHaveLength(1);
    expect(passport.peerFeedback[0]!.claimOrigin).toBe("peer_reviewed");
    expect(passport.externallyVerified).toEqual([]);
    // Peer feedback never produces an app-estimated skill band
    const heSection = passport.languageSections.find((s) => s.language === "he")!;
    expect(heSection.composite.available).toBe(false);
  });

  it("never leaks unapproved writing samples or private source material into shared snapshots", () => {
    const lesson: LifeLessonRecord = {
      id: "les-1",
      profileId: "parent",
      sourceId: "src-1",
      idempotencyKey: "idem-1",
      title: "Private clinic appointment note",
      sourceType: "text",
      sourceLang: "he",
      langConfidence: 0.99,
      targetLang: "ka",
      rawText: "SUPER SECRET PERSONAL MEDICAL NOTE DO NOT EXPOSE",
      correctedText: "SUPER SECRET PERSONAL MEDICAL NOTE DO NOT EXPOSE",
      paragraphs: [],
      uncertainSpans: [],
      extractionVersion: 1,
      hasUploadedAudio: false,
      level: "A2",
      lengthPref: "standard",
      emphasis: "balanced",
      goal: "general",
      lesson: {
        title: "Private clinic appointment note",
        contextSummary: "summary",
        vocabCandidates: [],
        expressions: [],
        grammarNotes: [],
        comprehensionQuestions: [],
        speakingPrompts: [],
        writingTasks: [],
        listeningTasks: [],
        reviewQuiz: [],
        adaptedVersion: null,
      },
      linkedVocabKeys: [],
      completedSections: [],
      quizScore: null,
      writingDrafts: {
        0: "שלום, אני רוצה לקבוע תור לרופא ביום שני.",
      },
      reports: [],
      status: "ready",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_300_000,
    };

    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: defaultPassportSettings("parent", "Test Learner"),
      intelPrefs: INTEL_PREFS,
      events: [],
      vocab: [],
      lessons: [lesson],
      progress: EMPTY_PROGRESS,
    });

    // Unapproved sample is omitted when building share snapshot
    const unapprovedSnap = buildShareablePassportSnapshot(
      passport,
      { ...DEFAULT_SHARE_SCOPE, includeSamples: true },
      [],
    );
    expect(unapprovedSnap.selectedSamples).toHaveLength(0);
    expect(JSON.stringify(unapprovedSnap)).not.toContain("SUPER SECRET PERSONAL MEDICAL NOTE");
    expect(unapprovedSnap.evidenceTimeline[0]!.sampleExcerpt).toBeNull();

    // Explicitly approved sample appears only when includeSamples is true
    const approvedSnap = buildShareablePassportSnapshot(
      passport,
      { ...DEFAULT_SHARE_SCOPE, includeSamples: true },
      ["lesson-draft:les-1:0"],
    );
    expect(approvedSnap.selectedSamples).toHaveLength(1);
    expect(approvedSnap.selectedSamples[0]!.sampleExcerpt).toContain("לקבוע תור");
    expect(JSON.stringify(approvedSnap)).not.toContain("SUPER SECRET PERSONAL MEDICAL NOTE");
  });

  it("excludes appealed items flagged excludeFromSummary from calculations and timeline", () => {
    const events = [
      makeEvent({ id: "a1", skill: "reading", score: 20, passed: false }),
      makeEvent({ id: "a2", skill: "reading", score: 92, passed: true }),
      makeEvent({ id: "a3", skill: "reading", score: 94, passed: true }),
      makeEvent({ id: "a4", skill: "reading", score: 90, passed: true }),
    ];
    const appeal = savePassportAppeal("parent", {
      evidenceSourceKey: "ev:a1",
      reason: "technical_glitch",
      explanation: "Audio disconnected during exercise",
      excludeFromSummary: true,
    });

    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: defaultPassportSettings("parent", "Test Learner"),
      intelPrefs: INTEL_PREFS,
      events,
      vocab: [],
      lessons: [],
      progress: EMPTY_PROGRESS,
      appeals: [appeal],
    });

    expect(passport.excludedCount).toBe(1);
    expect(passport.evidenceTimeline.some((i) => i.sourceKey === "ev:a1")).toBe(false);
    const reading = passport.languageSections[0]!.skills.find((s) => s.skill === "reading")!;
    expect(reading.substantiveCount).toBe(3);
    expect(reading.scoreEstimate).toBeGreaterThanOrEqual(88);
  });

  it("clears profile and global passport localStorage data", () => {
    updatePassportSettings("parent", { displayName: "Nino" });
    expect(getPassportSettings("parent").displayName).toBe("Nino");
    clearPassportForProfile("parent");
    expect(getPassportSettings("parent", "Default").displayName).toBe("Default");
  });
});

describe("Verified Language Passport server sharing security", () => {
  beforeEach(() => {
    clearPassportRateLimitsForTests();
  });

  afterEach(() => {
    setPassportShareStoreOverrideForTests(null);
  });

  it("generates hashed tokens and verifies scrypt passcodes safely", () => {
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    expect(token.startsWith("lvp_")).toBe(true);
    expect(tokenPrefix).toBe(token.slice(0, 12));
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenHash).not.toContain(token);

    const hash = hashPasscode("secret-123");
    expect(hash.startsWith("scrypt:")).toBe(true);
    expect(verifyPasscode("secret-123", hash)).toBe(true);
    expect(verifyPasscode("wrong-pass", hash)).toBe(false);
  });

  it("enforces passcode, expiry, revocation, audit logging, and noindex headers", async () => {
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const compiled = compilePassportEvidence({ profileId: "parent", events: [] });
    expect(compiled.timeline).toEqual([]);

    const row: StoredShareLinkRow = {
      id: "link-1",
      owner_id: "user-1",
      profile_id: "parent",
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: "For tutor",
      scope: DEFAULT_SHARE_SCOPE,
      passcode_hash: hashPasscode("open2026"),
      snapshot_payload: {
        schemaVersion: "lv-shared-passport-v1",
        isOfficialCertificate: false,
        portfolioType: "shared_learning_portfolio",
        methodologyVersion: "lv-passport-v1.0",
        rubricVersion: "lv-rubric-v1.0",
        generatedAt: Date.now(),
        lastUpdatedAt: null,
        learner: { displayName: "Nino", avatarUrl: null, headline: "Hebrew study" },
        scope: DEFAULT_SHARE_SCOPE,
        selfReported: null,
        languageSections: [],
        evidenceTimeline: [],
        selectedSamples: [],
        peerFeedback: [],
        externallyVerified: [],
        userGoals: [],
        excludedAppealsCount: 0,
        methodologyNotice: "App estimate only",
      },
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      revoked_at: null,
      last_accessed_at: null,
      access_count: 0,
      created_at: new Date().toISOString(),
    };

    const loggedOutcomes: string[] = [];
    const store: PassportShareStoreAdapter = {
      async findByTokenHash(h) {
        return h === tokenHash ? row : null;
      },
      async recordAccess(p) {
        loggedOutcomes.push(p.outcome);
        if (p.incrementCount) row.access_count += 1;
      },
    };

    // 1. Missing passcode -> 401
    const resNoPass = await handlePassportSharePost(
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "1.2.3.4" },
        body: JSON.stringify({ token }),
      }),
      { store },
    );
    expect(resNoPass.status).toBe(401);
    expect(resNoPass.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(resNoPass.headers.get("Cache-Control")).toBe("no-store");

    // 2. Wrong passcode -> 401 + denied_passcode audit log
    const resWrong = await handlePassportSharePost(
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "1.2.3.4" },
        body: JSON.stringify({ token, passcode: "nope" }),
      }),
      { store },
    );
    expect(resWrong.status).toBe(401);
    expect(loggedOutcomes).toContain("denied_passcode");

    // 3. Valid passcode -> 200 + granted audit log + increment count
    const resOk = await handlePassportSharePost(
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "1.2.3.4" },
        body: JSON.stringify({ token, passcode: "open2026" }),
      }),
      { store },
    );
    expect(resOk.status).toBe(200);
    const body = (await resOk.json()) as { ok: boolean; snapshot: { isOfficialCertificate: boolean } };
    expect(body.ok).toBe(true);
    expect(body.snapshot.isOfficialCertificate).toBe(false);
    expect(row.access_count).toBe(1);
    expect(loggedOutcomes).toContain("granted");

    // 4. Revoked link -> 410
    row.revoked_at = new Date().toISOString();
    const resRevoked = await resolvePublicPassportShare({
      token,
      passcode: "open2026",
      clientKey: "ip:1.2.3.4",
      viewerHint: "test",
      store,
    });
    expect(resRevoked.ok).toBe(false);
    if (!resRevoked.ok) expect(resRevoked.error).toBe("revoked");

    // 5. Expired link -> 410
    row.revoked_at = null;
    row.expires_at = new Date(Date.now() - 10_000).toISOString();
    const resExpired = await resolvePublicPassportShare({
      token,
      passcode: "open2026",
      clientKey: "ip:1.2.3.4",
      viewerHint: "test",
      store,
    });
    expect(resExpired.ok).toBe(false);
    if (!resExpired.ok) expect(resExpired.error).toBe("expired");
  });

  it("rate-limits excessive share verification requests", async () => {
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const row: StoredShareLinkRow = {
      id: "link-rl",
      owner_id: "user-1",
      profile_id: "parent",
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: "rl",
      scope: DEFAULT_SHARE_SCOPE,
      passcode_hash: null,
      snapshot_payload: {
        schemaVersion: "lv-shared-passport-v1",
        isOfficialCertificate: false,
        portfolioType: "shared_learning_portfolio",
        methodologyVersion: "lv-passport-v1.0",
        rubricVersion: "lv-rubric-v1.0",
        generatedAt: Date.now(),
        lastUpdatedAt: null,
        learner: { displayName: "Nino", avatarUrl: null, headline: "" },
        scope: DEFAULT_SHARE_SCOPE,
        selfReported: null,
        languageSections: [],
        evidenceTimeline: [],
        selectedSamples: [],
        peerFeedback: [],
        externallyVerified: [],
        userGoals: [],
        excludedAppealsCount: 0,
        methodologyNotice: "notice",
      },
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      revoked_at: null,
      last_accessed_at: null,
      access_count: 0,
      created_at: new Date().toISOString(),
    };
    const store: PassportShareStoreAdapter = {
      async findByTokenHash(h) {
        return h === tokenHash ? row : null;
      },
      async recordAccess() {},
    };

    let sawRateLimited = false;
    for (let i = 0; i < 30; i++) {
      const res = await resolvePublicPassportShare({
        token,
        clientKey: "ip:spammer",
        viewerHint: "test",
        store,
      });
      if (!res.ok && res.error === "rate_limited") {
        sawRateLimited = true;
        break;
      }
    }
    expect(sawRateLimited).toBe(true);
  });

  it("deduplicates cross-module mission/event entries and never treats exchange self-rating or transcript-only speaking as scored evidence", () => {
    const now = 1_700_100_000_000;
    const events: LearningEvent[] = [
      // Transcript-only speaking attempts (coach.tsx pattern)
      makeEvent({
        id: "sp1",
        skill: "speaking",
        source: "coach",
        score: 98,
        passed: true,
        conditions: { mode: "reading", transcriptOnly: true },
        timestamp: now - 300_000,
      }),
      makeEvent({
        id: "sp2",
        skill: "speaking",
        source: "coach",
        score: 96,
        passed: true,
        conditions: { mode: "reading", transcriptOnly: true },
        timestamp: now - 200_000,
      }),
      makeEvent({
        id: "sp3",
        skill: "speaking",
        source: "coach",
        score: 99,
        passed: true,
        conditions: { mode: "reading", transcriptOnly: true },
        timestamp: now - 100_000,
      }),
      // Exchange self-rating (must stay app_estimated & unscored, NEVER peer_reviewed)
      makeEvent({
        id: "ex-self",
        skill: "pragmatic",
        source: "exchange",
        eventKind: "transfer",
        score: 100,
        passed: true,
        conditions: { mode: "conversation", novelContext: true, confidenceRated: "high" },
        timestamp: now - 90_000,
      }),
      // Duplicate mission completion event matching MissionAttemptRecord below
      makeEvent({
        id: "mis-dup-ev",
        skill: "pragmatic",
        source: "missions",
        eventKind: "completion",
        score: 88,
        passed: true,
        itemId: "mission:clinic_visit",
        timestamp: now - 50_000,
      }),
      // Duplicate itemId replay within same minute
      makeEvent({
        id: "dup-read-1",
        skill: "reading",
        source: "life_lesson",
        eventKind: "attempt",
        score: 84,
        itemId: "lesson:1:q1",
        timestamp: now - 10_000,
      }),
      makeEvent({
        id: "dup-read-2",
        skill: "reading",
        source: "life_lesson",
        eventKind: "attempt",
        score: 84,
        itemId: "lesson:1:q1",
        timestamp: now - 5_000,
      }),
    ];

    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: defaultPassportSettings("parent", "Test Learner"),
      intelPrefs: INTEL_PREFS,
      events,
      vocab: [],
      lessons: [],
      missions: [
        {
          attemptId: "att-1",
          profileId: "parent",
          missionId: "clinic_visit",
          targetLang: "he",
          difficulty: "supported",
          evaluationMode: "deterministic",
          status: "completed",
          currentStepId: "s1",
          completedStepIds: ["s1"],
          stepResults: {},
          transcript: [
            {
              id: "t1",
              stepId: "s1",
              role: "learner",
              text: "שלום, יש לי תור לרופא",
              timestamp: now - 55_000,
            },
          ],
          hintsUsed: 0,
          retriesCount: 0,
          score: null,
          independentPass: false,
          simulationOnly: true,
          xpAwarded: 20,
          masteryTier: "practice_completion",
          reflectionNote: "",
          realWorldSelfReport: null,
          startedAt: now - 60_000,
          completedAt: now - 50_000,
          updatedAt: now - 50_000,
        },
      ],
      historicalSnapshots: [
        {
          sourceKey: "ev:old-rubric",
          skill: "reading",
          language: "he",
          category: "reading_comprehension",
          claimOrigin: "externally_verified",
          assistanceLevel: "independent",
          taskContext: "Incompatible version",
          date: now - 900_000,
          assessmentMethod: "legacy",
          resultSummary: "99/100",
          score: 99,
          passed: true,
          confidence: "high",
          limitations: "legacy",
          rubricVersion: "lv-rubric-v0.1",
          modelVersion: null,
          sourceRoute: null,
          sampleExcerpt: null,
          sampleEligible: false,
        },
      ],
      progress: EMPTY_PROGRESS,
      now,
    });

    const heSection = passport.languageSections.find((s) => s.language === "he")!;
    const speaking = heSection.skills.find((s) => s.skill === "speaking")!;
    expect(speaking.band).toBe("insufficient_evidence");
    expect(speaking.scoreEstimate).toBeNull();

    const spItem = passport.evidenceTimeline.find((i) => i.sourceKey === "ev:sp1")!;
    expect(spItem.score).toBeNull();
    expect(spItem.confidence).toBe("none");

    const exItem = passport.evidenceTimeline.find((i) => i.sourceKey === "ev:ex-self")!;
    expect(exItem.claimOrigin).toBe("app_estimated");
    expect(exItem.score).toBeNull();
    expect(exItem.completionOnly).toBe(true);

    // Mission completion event was deduplicated in favor of MissionAttemptRecord
    expect(passport.evidenceTimeline.some((i) => i.sourceKey === "ev:mis-dup-ev")).toBe(false);
    const missionItem = passport.evidenceTimeline.find((i) => i.sourceKey === "mission:att-1")!;
    expect(missionItem.score).toBeNull();
    expect(missionItem.passed).toBeNull();
    expect(missionItem.confidence).toBe("low");
    expect(missionItem.assistanceLevel).toBe("hints");

    // Duplicate itemId replay collapsed to 1 item
    const dupReads = passport.evidenceTimeline.filter((i) => i.sourceKey.startsWith("ev:dup-read"));
    expect(dupReads).toHaveLength(1);

    // Different rubric version snapshot is never silently merged
    expect(passport.evidenceTimeline.some((i) => i.sourceKey === "ev:old-rubric")).toBe(false);
  });

  it("caps stale (>180d) and contradictory evidence conservatively and enforces all share scopes consistently", async () => {
    const { enforcePassportShareScope, PASSPORT_RUBRIC_VERSION } = await import("@/lib/passport");
    const now = 1_750_000_000_000;
    const day = 86_400_000;

    // 6 stale high events (200+ days old) for reading
    const staleEvents: LearningEvent[] = Array.from({ length: 6 }, (_, i) =>
      makeEvent({
        id: `stale-${i}`,
        skill: "reading",
        eventKind: i < 2 ? "transfer" : "attempt",
        score: 92,
        passed: true,
        timestamp: now - (220 - i) * day,
      }),
    );
    // 6 contradictory events for grammar (spread >= 60 + recent failures)
    const contradictoryEvents: LearningEvent[] = [
      makeEvent({ id: "con-0", skill: "grammar", eventKind: "transfer", score: 95, passed: true, timestamp: now - 10 * day }),
      makeEvent({ id: "con-1", skill: "grammar", eventKind: "transfer", score: 94, passed: true, timestamp: now - 8 * day }),
      makeEvent({ id: "con-2", skill: "grammar", eventKind: "attempt", score: 92, passed: true, timestamp: now - 6 * day }),
      makeEvent({ id: "con-3", skill: "grammar", eventKind: "attempt", score: 90, passed: true, timestamp: now - 4 * day }),
      makeEvent({ id: "con-4", skill: "grammar", eventKind: "attempt", score: 30, passed: false, timestamp: now - 2 * day }),
      makeEvent({ id: "con-5", skill: "grammar", eventKind: "attempt", score: 25, passed: false, timestamp: now - day }),
    ];

    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: defaultPassportSettings("parent", "Test Learner"),
      intelPrefs: INTEL_PREFS,
      events: [...staleEvents, ...contradictoryEvents],
      vocab: [],
      lessons: [],
      progress: EMPTY_PROGRESS,
      now,
    });

    const he = passport.languageSections[0]!;
    const reading = he.skills.find((s) => s.skill === "reading")!;
    const grammar = he.skills.find((s) => s.skill === "grammar")!;
    expect(reading.confidence).toBe("low");
    expect(reading.band).not.toBe("proficient");
    expect(grammar.confidence).toBe("low");
    expect(grammar.band).not.toBe("proficient");

    // Scope enforcement: empty/unknown languages & forged flags cannot escalate
    const full = buildShareablePassportSnapshot(
      passport,
      {
        targetLanguages: ["he"],
        includeSummary: true,
        includeTimeline: true,
        includeSamples: false,
        includePeerFeedback: false,
        includeSelfReport: false,
        includeAppealsNote: false,
      },
      [],
      now,
    );
    expect(full.snapshotDigest).toMatch(/^lvsnap_[a-f0-9]{16}$/);
    expect(full.rubricVersion).toBe(PASSPORT_RUBRIC_VERSION);

    const forged = {
      ...full,
      isOfficialCertificate: true as unknown as false,
      externallyVerified: [passport.evidenceTimeline[0]!],
      learner: { ...full.learner, avatarUrl: "javascript:alert(1)" },
    };
    const emptyScope = enforcePassportShareScope(forged, {
      targetLanguages: [],
      includeSummary: true,
      includeTimeline: true,
      includeSamples: true,
      includePeerFeedback: true,
      includeSelfReport: true,
      includeAppealsNote: true,
    });
    expect(emptyScope.isOfficialCertificate).toBe(false);
    expect(emptyScope.externallyVerified).toEqual([]);
    expect(emptyScope.learner.avatarUrl).toBeNull();
    expect(emptyScope.languageSections).toEqual([]);
    expect(emptyScope.evidenceTimeline).toEqual([]);
    expect(emptyScope.userGoals).toEqual([]);
  });

  it("blocks passcode brute-force attempts across rotating X-Forwarded-For IPs, redacts telemetry tokens, and hardens migration 0012", async () => {
    const { readFileSync } = await import("node:fs");
    const { redactSensitiveTokens } = await import("@/lib/lovable-error-reporting");
    const { describeError } = await import("@/lib/error-capture");

    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const row: StoredShareLinkRow = {
      id: "link-bf",
      owner_id: "user-1",
      profile_id: "parent",
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: "bf",
      scope: DEFAULT_SHARE_SCOPE,
      passcode_hash: hashPasscode("9911"),
      snapshot_payload: {
        schemaVersion: "lv-shared-passport-v1",
        isOfficialCertificate: false,
        portfolioType: "shared_learning_portfolio",
        methodologyVersion: "lv-passport-v1.0",
        rubricVersion: "lv-rubric-v1.0",
        generatedAt: Date.now(),
        lastUpdatedAt: null,
        learner: { displayName: "Nino", avatarUrl: null, headline: "" },
        scope: DEFAULT_SHARE_SCOPE,
        selfReported: null,
        languageSections: [],
        evidenceTimeline: [],
        selectedSamples: [],
        peerFeedback: [],
        externallyVerified: [],
        userGoals: [],
        excludedAppealsCount: 0,
        methodologyNotice: "notice",
      },
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      revoked_at: null,
      last_accessed_at: null,
      access_count: 0,
      created_at: new Date().toISOString(),
    };
    const store: PassportShareStoreAdapter = {
      async findByTokenHash(h) {
        return h === tokenHash ? row : null;
      },
      async recordAccess() {},
    };

    let locked = false;
    for (let i = 0; i < 15; i++) {
      const res = await handlePassportSharePost(
        new Request("https://app.test/api/passport-share", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": `198.51.100.${i + 1}`,
          },
          body: JSON.stringify({ token, passcode: `guess-${i}` }),
        }),
        { store },
      );
      expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
      if (res.status === 429) {
        locked = true;
        break;
      }
    }
    expect(locked).toBe(true);

    // Telemetry & server error log token redaction
    expect(redactSensitiveTokens(`/passport/${token}`)).toBe("/passport/[REDACTED]");
    expect(redactSensitiveTokens(`Failed for ${token}`)).not.toContain(token);
    expect(describeError(new Error(`Fetch failed at /passport/${token}`))).not.toContain(token);

    // Migration 0012 security invariants
    const sql = readFileSync("drizzle/migrations/0012_verified_language_passport.sql", "utf8");
    expect(sql).toContain("REVOKE ALL ON public.language_passports FROM PUBLIC, anon;");
    expect(sql).toContain("REVOKE ALL ON public.passport_share_links FROM PUBLIC, anon;");
    expect(sql).toContain("(SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid())");
    expect(sql).toContain("token_hash ~ '^[a-f0-9]{64}$'");
    expect(sql).toContain("passcode_hash ~ '^scrypt:[a-f0-9]{32}:[a-f0-9]{64}$'");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_passport_share_access");
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.record_passport_share_access");
  });

  it("fails closed (503) on Redis timeouts, auth errors, malformed payloads, and multi-instance production without silently falling back to memory", async () => {
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const row: StoredShareLinkRow = {
      id: "link-redis",
      owner_id: "user-1",
      profile_id: "parent",
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: "redis-test",
      scope: DEFAULT_SHARE_SCOPE,
      passcode_hash: null,
      snapshot_payload: {
        schemaVersion: "lv-shared-passport-v1",
        isOfficialCertificate: false,
        portfolioType: "shared_learning_portfolio",
        methodologyVersion: "lv-passport-v1.0",
        rubricVersion: "lv-rubric-v1.0",
        generatedAt: Date.now(),
        lastUpdatedAt: null,
        learner: { displayName: "Nino", avatarUrl: null, headline: "" },
        scope: DEFAULT_SHARE_SCOPE,
        selfReported: null,
        languageSections: [],
        evidenceTimeline: [],
        selectedSamples: [],
        peerFeedback: [],
        externallyVerified: [],
        userGoals: [],
        excludedAppealsCount: 0,
        methodologyNotice: "notice",
      },
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      revoked_at: null,
      last_accessed_at: null,
      access_count: 0,
      created_at: new Date().toISOString(),
    };
    const store: PassportShareStoreAdapter = {
      async findByTokenHash(h) {
        return h === tokenHash ? row : null;
      },
      async recordAccess() {},
    };

    const savedEnv = {
      RATE_LIMIT_REDIS_URL: process.env["RATE_LIMIT_REDIS_URL"],
      RATE_LIMIT_REDIS_TOKEN: process.env["RATE_LIMIT_REDIS_TOKEN"],
      PASSPORT_RATE_LIMIT_MODE: process.env["PASSPORT_RATE_LIMIT_MODE"],
      NODE_ENV: process.env["NODE_ENV"],
      VITEST: process.env["VITEST"],
    };

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const originalFetch = globalThis.fetch;

    const makeReq = () =>
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({ token }),
      });

    try {
      const secretUrl = "https://redis-secret.example.invalid";
      const secretToken = "upstash_super_secret_token_value";
      process.env["RATE_LIMIT_REDIS_URL"] = secretUrl;
      process.env["RATE_LIMIT_REDIS_TOKEN"] = secretToken;
      expect(resolveRateLimiterMode()).toBe("redis");

      // 1. Timeout / AbortError -> 503 service_unavailable (no in-memory fallback)
      globalThis.fetch = vi.fn().mockRejectedValue(
        Object.assign(new Error(`Abort contacting ${secretUrl} with ${secretToken}`), {
          name: "AbortError",
        }),
      ) as unknown as typeof fetch;

      const resTimeout = await handlePassportSharePost(makeReq(), { store });
      expect(resTimeout.status).toBe(503);
      const timeoutBody = (await resTimeout.json()) as { error: string };
      expect(timeoutBody.error).toBe("service_unavailable");

      // 2. HTTP 401 auth failure -> 503 service_unavailable
      globalThis.fetch = vi
        .fn()
        .mockResolvedValue(new Response("Unauthorized", { status: 401 })) as unknown as typeof fetch;
      const resAuth = await handlePassportSharePost(makeReq(), { store });
      expect(resAuth.status).toBe(503);

      // 3. Malformed / invalid JSON responses -> 503 service_unavailable
      const badPayloads = [
        () => new Response("not-json", { status: 200 }),
        () => new Response(JSON.stringify({}), { status: 200 }),
        () => new Response(JSON.stringify([{ error: "NOAUTH" }, { result: 1 }]), { status: 200 }),
        () => new Response(JSON.stringify([{ result: "nan" }, { result: 1 }]), { status: 200 }),
        () => new Response(JSON.stringify([{ result: 1 }]), { status: 200 }),
      ];
      for (const mkRes of badPayloads) {
        globalThis.fetch = vi.fn().mockImplementation(async () => mkRes()) as unknown as typeof fetch;
        const badRes = await handlePassportSharePost(makeReq(), { store });
        expect(badRes.status).toBe(503);
        const txt = await badRes.text();
        expect(txt).not.toContain(secretToken);
        expect(txt).not.toContain(secretUrl);
        expect(txt).not.toContain(token);
      }

      // Ensure logs never exposed Redis URL, Redis credentials, or share token
      const logged = warnSpy.mock.calls.flat().join(" ");
      expect(logged).not.toContain(secretToken);
      expect(logged).not.toContain(secretUrl);
      expect(logged).not.toContain(token);

      // 4. Normal Redis behavior: allows under threshold, blocks at threshold (429)
      globalThis.fetch = vi
        .fn()
        .mockImplementation(async () =>
          new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 }),
        ) as unknown as typeof fetch;
      const resAllow = await handlePassportSharePost(makeReq(), { store });
      expect(resAllow.status).toBe(200);

      globalThis.fetch = vi
        .fn()
        .mockImplementation(async () =>
          new Response(JSON.stringify([{ result: 26 }, { result: 1 }]), { status: 200 }),
        ) as unknown as typeof fetch;
      const resBlock = await handlePassportSharePost(makeReq(), { store });
      expect(resBlock.status).toBe(429);

      // 5. Partial Redis env config fails closed
      delete process.env["RATE_LIMIT_REDIS_TOKEN"];
      expect(resolveRateLimiterMode()).toBe("misconfigured");
      const misconfDecision = await consumeShareRateLimit("test-bucket");
      expect(misconfDecision).toEqual({ allowed: false, reason: "service_unavailable" });

      // 6. Production multi-instance without Redis or explicit single_instance fails closed
      delete process.env["RATE_LIMIT_REDIS_URL"];
      delete process.env["PASSPORT_RATE_LIMIT_MODE"];
      process.env["NODE_ENV"] = "production";
      delete process.env["VITEST"];
      expect(resolveRateLimiterMode()).toBe("unconfigured");
      const prodNoRedis = await handlePassportSharePost(makeReq(), { store });
      expect(prodNoRedis.status).toBe(503);

      // 7. Explicit single-instance mode preserves in-memory limiter
      process.env["PASSPORT_RATE_LIMIT_MODE"] = "single_instance";
      expect(resolveRateLimiterMode()).toBe("single_instance_memory");
      const singleInstOk = await handlePassportSharePost(makeReq(), { store });
      expect(singleInstOk.status).toBe(200);
    } finally {
      globalThis.fetch = originalFetch;
      warnSpy.mockRestore();
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it("increments access counters atomically under concurrent requests and invokes the SQL RPC safely", async () => {
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const row: StoredShareLinkRow = {
      id: "link-atomic",
      owner_id: "user-1",
      profile_id: "parent",
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: "atomic-test",
      scope: {
        ...DEFAULT_SHARE_SCOPE,
        includeSummary: true,
        includeTimeline: false,
      },
      passcode_hash: null,
      snapshot_payload: {
        schemaVersion: "lv-shared-passport-v1",
        isOfficialCertificate: false,
        portfolioType: "shared_learning_portfolio",
        methodologyVersion: "lv-passport-v1.0",
        rubricVersion: "lv-rubric-v1.0",
        generatedAt: Date.now(),
        lastUpdatedAt: null,
        learner: { displayName: "Nino", avatarUrl: null, headline: "" },
        scope: { ...DEFAULT_SHARE_SCOPE, includeSummary: true, includeTimeline: false },
        selfReported: null,
        languageSections: [],
        evidenceTimeline: [],
        selectedSamples: [],
        peerFeedback: [],
        externallyVerified: [],
        userGoals: ["Read daily"],
        excludedAppealsCount: 0,
        methodologyNotice: "notice",
      },
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      revoked_at: null,
      last_accessed_at: null,
      access_count: 0,
      created_at: new Date().toISOString(),
    };

    // Simulate an atomic SQL counter update (yields before mutating if buggy, here synchronous atomic step)
    const auditLogs: string[] = [];
    const atomicStore: PassportShareStoreAdapter = {
      async findByTokenHash(h) {
        await Promise.resolve();
        return h === tokenHash ? row : null;
      },
      async recordAccess(params) {
        await Promise.resolve();
        auditLogs.push(params.outcome);
        if (params.incrementCount) {
          row.access_count += 1;
          row.last_accessed_at = params.nowIso;
        }
      },
    };

    const concurrentResponses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        handlePassportSharePost(
          new Request("https://app.test/api/passport-share", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": `198.51.100.${idx + 20}`,
            },
            body: JSON.stringify({ token }),
          }),
          { store: atomicStore },
        ),
      ),
    );
    expect(concurrentResponses.every((r) => r.status === 200)).toBe(true);
    expect(row.access_count).toBe(10);
    expect(auditLogs).toHaveLength(10);

    // Database RPC failure must fail safely with HTTP 503 and never expose internal errors
    const failingStore: PassportShareStoreAdapter = {
      async findByTokenHash(h) {
        return h === tokenHash ? row : null;
      },
      async recordAccess() {
        throw new Error("share_access_record_failed");
      },
    };
    const dbErrRes = await handlePassportSharePost(
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.99" },
        body: JSON.stringify({ token }),
      }),
      { store: failingStore },
    );
    expect(dbErrRes.status).toBe(503);
    const dbErrJson = (await dbErrRes.json()) as { ok: boolean; error: string };
    expect(dbErrJson).toEqual({ ok: false, error: "service_unavailable" });
  });

  it("distinguishes invalid tokens (400), unknown tokens (404), passcode prompts (401), revoked/expired (410), and scope-filtered 200 responses", async () => {
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const { token: missingToken } = generateShareToken();
    const now = 1_700_200_000_000;

    const fullEvents = [
      makeEvent({ id: "ev1", skill: "reading", source: "life_lesson", score: 85, timestamp: now - 10_000 }),
    ];
    const passport = buildLanguagePassport({
      profile: PROFILE,
      settings: {
        ...defaultPassportSettings("parent", "Nino"),
        selectedSampleIds: ["ev:ev1"],
        nextGoals: ["Finish B1 reader"],
      },
      intelPrefs: INTEL_PREFS,
      progress: EMPTY_PROGRESS,
      events: fullEvents,
      vocab: [],
      lessons: [],
      missions: [],
      now,
    });
    const scopedOnlySummary = buildShareablePassportSnapshot(
      passport,
      {
        targetLanguages: ["he"],
        includeSummary: true,
        includeTimeline: false,
        includeSamples: false,
        includePeerFeedback: false,
        includeSelfReport: false,
        includeAppealsNote: false,
      },
      [],
      now,
    );

    const row: StoredShareLinkRow = {
      id: "link-matrix",
      owner_id: "user-1",
      profile_id: "parent",
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: "matrix",
      scope: scopedOnlySummary.scope,
      passcode_hash: null,
      snapshot_payload: {
        ...scopedOnlySummary,
        // Even if DB JSON somehow held timeline entries, server read-side scoping must strip them
        evidenceTimeline: passport.evidenceTimeline,
        selectedSamples: passport.evidenceTimeline,
      },
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      revoked_at: null,
      last_accessed_at: null,
      access_count: 0,
      created_at: new Date().toISOString(),
    };
    const store: PassportShareStoreAdapter = {
      async findByTokenHash(h) {
        return h === tokenHash ? row : null;
      },
      async recordAccess() {},
    };

    // Invalid token format -> 400
    const badFormat = await handlePassportSharePost(
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "not_a_valid_passport_token" }),
      }),
      { store },
    );
    expect(badFormat.status).toBe(400);

    // Valid token format, unknown hash -> 404
    const unknown = await handlePassportSharePost(
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: missingToken }),
      }),
      { store },
    );
    expect(unknown.status).toBe(404);

    // Valid token + strict scope enforcement -> 200
    const granted = await handlePassportSharePost(
      new Request("https://app.test/api/passport-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      }),
      { store },
    );
    expect(granted.status).toBe(200);
    const grantedJson = (await granted.json()) as {
      ok: true;
      snapshot: {
        languageSections: unknown[];
        evidenceTimeline: unknown[];
        selectedSamples: unknown[];
        selfReported: unknown;
      };
    };
    expect(grantedJson.snapshot.languageSections).toHaveLength(1);
    expect(grantedJson.snapshot.evidenceTimeline).toEqual([]);
    expect(grantedJson.snapshot.selectedSamples).toEqual([]);
    expect(grantedJson.snapshot.selfReported).toBeNull();
  });

  it("routes createSupabaseShareStore().recordAccess through atomic RPC record_passport_share_access and fails safely on DB errors", async () => {
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const savedUrl = process.env["SUPABASE_URL"];
    const savedKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    process.env["SUPABASE_URL"] = "https://supabase-stub.example.invalid";
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "stub_service_role_key_not_real";

    const row = {
      id: "link-rpc-1",
      owner_id: "owner-1",
      profile_id: "parent",
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      label: "rpc-test",
      scope: DEFAULT_SHARE_SCOPE,
      passcode_hash: null,
      snapshot_payload: {
        schemaVersion: "lv-shared-passport-v1",
        isOfficialCertificate: false,
        portfolioType: "shared_learning_portfolio",
        methodologyVersion: "lv-passport-v1.0",
        rubricVersion: "lv-rubric-v1.0",
        generatedAt: Date.now(),
        lastUpdatedAt: null,
        learner: { displayName: "Nino", avatarUrl: null, headline: "" },
        scope: DEFAULT_SHARE_SCOPE,
        selfReported: null,
        languageSections: [],
        evidenceTimeline: [],
        selectedSamples: [],
        peerFeedback: [],
        externallyVerified: [],
        userGoals: [],
        excludedAppealsCount: 0,
        methodologyNotice: "notice",
      },
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      revoked_at: null,
      last_accessed_at: null,
      access_count: 0,
      created_at: new Date().toISOString(),
    };

    const originalFetch = globalThis.fetch;
    let failRpc = false;
    let rpcCalls = 0;
    let directUpdateCalls = 0;
    const rpcPayloads: Array<Record<string, unknown>> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? "GET").toUpperCase();

      if (url.includes("/rest/v1/passport_share_links")) {
        if (method === "PATCH" || method === "PUT") {
          directUpdateCalls += 1;
          return new Response(JSON.stringify({ message: "unexpected direct update" }), { status: 500 });
        }
        return new Response(JSON.stringify(row), {
          status: 200,
          headers: { "Content-Type": "application/vnd.pgrst.object+json" },
        });
      }

      if (url.includes("/rest/v1/rpc/record_passport_share_access")) {
        rpcCalls += 1;
        if (typeof init?.body === "string") {
          rpcPayloads.push(JSON.parse(init.body) as Record<string, unknown>);
        }
        if (failRpc) {
          return new Response(
            JSON.stringify({ code: "P0001", message: `internal db error for ${token}` }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify([{ access_count: rpcCalls, last_accessed_at: new Date().toISOString() }]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    try {
      const res = await handlePassportSharePost(
        new Request("https://app.test/api/passport-share", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.50" },
          body: JSON.stringify({ token }),
        }),
      );
      expect(res.status).toBe(200);
      expect(rpcCalls).toBe(1);
      expect(directUpdateCalls).toBe(0);
      expect(rpcPayloads[0]).toMatchObject({
        _share_link_id: "link-rpc-1",
        _owner_id: "owner-1",
        _outcome: "granted",
        _increment_count: true,
      });

      // Now simulate RPC failure -> 503 service_unavailable
      failRpc = true;
      const errRes = await handlePassportSharePost(
        new Request("https://app.test/api/passport-share", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.51" },
          body: JSON.stringify({ token }),
        }),
      );
      expect(errRes.status).toBe(503);
      const errBody = await errRes.text();
      expect(errBody).toContain("service_unavailable");
      expect(errBody).not.toContain(token);
      expect(errBody).not.toContain("internal db error");
    } finally {
      globalThis.fetch = originalFetch;
      if (savedUrl === undefined) delete process.env["SUPABASE_URL"];
      else process.env["SUPABASE_URL"] = savedUrl;
      if (savedKey === undefined) delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
      else process.env["SUPABASE_SERVICE_ROLE_KEY"] = savedKey;
    }
  });
});
