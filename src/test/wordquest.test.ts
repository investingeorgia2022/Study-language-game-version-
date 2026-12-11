import { describe, expect, it } from "vitest";
import {
  buildListeningQuestions,
  buildMemoryPairs,
  buildMultiplayerQuestionBank,
  buildSentenceTasks,
  buildSpeakingTasks,
  buildWordHuntQuestions,
  computeMatchAnswerPoints,
  computeMissionReward,
  computeStars,
  computeWordQuestLevel,
  getMission,
  isIslandUnlocked,
  WORDQUEST_ISLANDS,
  xpForLevel,
} from "@/lib/wordquest";
import {
  createInMemoryWordQuestStore,
  getWordQuestDashboardState,
  gradeAndCompleteMission,
  handleWordQuestCreateMatchPost,
  handleWordQuestJoinMatchPost,
  handleWordQuestMatchActionPost,
  handleWordQuestMatchDetailGet,
  normalizeInviteCode,
  updateWordQuestProfileSettings,
  type WordQuestServerDeps,
} from "@/lib/wordquest.server";
import type { Lang } from "@/lib/text";

function makeAuthDeps(
  userId: string,
  email: string,
  store: ReturnType<typeof createInMemoryWordQuestStore>,
  nowRef: { current: Date },
): WordQuestServerDeps {
  return {
    store,
    now: () => nowRef.current,
    verifyUser: async (token) => {
      if (token !== `hdr.pl.${userId}`) {
        return { ok: false, status: 401, error: "unauthorized", message: "Invalid token" };
      }
      return {
        ok: true,
        user: { id: userId, email, emailConfirmed: true, appMetadata: {} },
      };
    },
  };
}

describe("WordQuest domain world, progression & trilingual question generation", () => {
  it("defines 10 floating islands with 30 missions and ascending star gates", () => {
    expect(WORDQUEST_ISLANDS).toHaveLength(10);
    const totalMissions = WORDQUEST_ISLANDS.reduce((sum, isl) => sum + isl.missions.length, 0);
    expect(totalMissions).toBe(30);

    const gates = WORDQUEST_ISLANDS.map((isl) => isl.starsRequired);
    expect(gates).toEqual([0, 2, 5, 9, 13, 18, 22, 24, 26, 28]);

    expect(isIslandUnlocked(WORDQUEST_ISLANDS[0]!, 0)).toBe(true);
    expect(isIslandUnlocked(WORDQUEST_ISLANDS[1]!, 1)).toBe(false);
    expect(isIslandUnlocked(WORDQUEST_ISLANDS[1]!, 2)).toBe(true);
    expect(isIslandUnlocked(WORDQUEST_ISLANDS[6]!, 22)).toBe(true);
    expect(isIslandUnlocked(WORDQUEST_ISLANDS[9]!, 27)).toBe(false);
    expect(isIslandUnlocked(WORDQUEST_ISLANDS[9]!, 28)).toBe(true);
  });

  it("computes levels, star ratings, mission rewards, and multiplayer answer points consistently", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(40);
    expect(computeWordQuestLevel(0)).toBe(1);
    expect(computeWordQuestLevel(40)).toBe(2);
    expect(computeWordQuestLevel(160)).toBe(3);

    expect(computeStars(0, 5)).toBe(0);
    expect(computeStars(2, 5)).toBe(1);
    expect(computeStars(4, 5)).toBe(2);
    expect(computeStars(5, 5)).toBe(3);

    const { mission: bossMission } = getMission("crystal_boss");
    const bossReward = computeMissionReward({
      mission: bossMission,
      correctCount: 5,
      totalCount: 5,
      fastCount: 4,
      maxCombo: 5,
      previousBestStars: 0,
    });
    expect(bossReward.stars).toBe(3);
    expect(bossReward.accuracyPct).toBe(100);
    expect(bossReward.speedBonusXp).toBe(16);
    expect(bossReward.comboBonusXp).toBe(25);
    expect(bossReward.bossBonusXp).toBe(40);
    expect(bossReward.coinsEarned).toBeGreaterThanOrEqual(bossMission.coinsBase + 36 + 30);

    expect(computeMatchAnswerPoints({ isCorrect: false, responseMs: 1200, currentStreak: 3 })).toEqual({
      points: 0,
      nextStreak: 0,
    });
    expect(computeMatchAnswerPoints({ isCorrect: true, responseMs: 2500, currentStreak: 2 })).toEqual({
      points: 170,
      nextStreak: 3,
    });
  });

  it("generates deterministic offline tasks for all 6 modes across Georgian, English, and Hebrew", () => {
    const pairs: Array<[Lang, Lang]> = [
      ["en", "ka"],
      ["he", "ka"],
      ["ka", "en"],
      ["he", "en"],
      ["en", "he"],
      ["ka", "he"],
    ];

    for (const [learningLang, explanationLang] of pairs) {
      const hunt = buildWordHuntQuestions({
        islandId: "welcome_island",
        learningLang,
        explanationLang,
        count: 5,
        seed: "test-seed",
      });
      expect(hunt).toHaveLength(5);
      for (const q of hunt) {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(q.correctAnswer);
        expect(q.prompt.trim().length).toBeGreaterThan(0);
        expect(q.explanation.trim().length).toBeGreaterThan(0);
      }

      const listening = buildListeningQuestions({
        islandId: "ocean_of_listening",
        learningLang,
        explanationLang,
        count: 5,
        seed: "test-listen",
      });
      expect(listening).toHaveLength(5);

      const memory = buildMemoryPairs({
        islandId: "forest_of_words",
        learningLang,
        explanationLang,
        count: 4,
        seed: "test-mem",
      });
      expect(memory).toHaveLength(4);
      expect(memory.every((m) => m.word.length > 0 && m.meaning.length > 0)).toBe(true);

      const sentences = buildSentenceTasks({
        islandId: "sentence_castle",
        learningLang,
        explanationLang,
        count: 3,
        seed: "test-sent",
      });
      expect(sentences).toHaveLength(3);
      for (const s of sentences) {
        expect(s.tokens.length).toBeGreaterThan(1);
        expect([...s.shuffledTokens].sort()).toEqual([...s.tokens].sort());
      }

      const speaking = buildSpeakingTasks({
        islandId: "dragons_challenge",
        learningLang,
        explanationLang,
        count: 3,
        seed: "test-spk",
      });
      expect(speaking).toHaveLength(3);
      expect(speaking.every((t) => t.targetText.length > 0 && t.translationHint.length > 0)).toBe(true);

      const mp = buildMultiplayerQuestionBank({
        islandId: "welcome_island",
        learningLang,
        explanationLang,
        count: 6,
        seed: "test-mp",
      });
      expect(mp.prompts).toHaveLength(6);
      expect(mp.answerKeys).toHaveLength(6);
    }
  });
});

describe("WordQuest server-authoritative single-player & multiplayer engine", () => {
  it("enforces auth, saves profile, grades missions server-side, and blocks locked islands", async () => {
    const store = createInMemoryWordQuestStore();
    const nowRef = { current: new Date("2026-06-01T10:00:00.000Z") };
    const deps = makeAuthDeps("u-hero", "hero@example.com", store, nowRef);

    const unauth = await getWordQuestDashboardState(new Request("http://localhost/api/wordquest/profile"), deps);
    expect(unauth.status).toBe(401);

    const req = (path: string, method = "GET") =>
      new Request(`http://localhost${path}`, {
        method,
        headers: { Authorization: "Bearer hdr.pl.u-hero" },
      });

    // Attempting locked island before earning required stars returns 403
    const lockedRes = await gradeAndCompleteMission(
      req("/api/wordquest/complete-mission", "POST"),
      {
        missionId: "forest_hunt",
        courseLang: "en",
        explanationLang: "ka",
        seed: "seed-locked",
        answers: [],
      },
      deps,
    );
    expect(lockedRes.status).toBe(403);

    // Completing welcome_hunt with exact answers earns 3 stars, XP, coins & first_steps achievement
    const qs = buildWordHuntQuestions({
      islandId: "welcome_island",
      learningLang: "en",
      explanationLang: "ka",
      count: 5,
      seed: "seed-win",
    });
    const okRes = await gradeAndCompleteMission(
      req("/api/wordquest/complete-mission", "POST"),
      {
        missionId: "welcome_hunt",
        courseLang: "en",
        explanationLang: "ka",
        seed: "seed-win",
        answers: qs.map((q, index) => ({ index, choice: q.correctAnswer, responseMs: 1800 })),
      },
      deps,
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as {
      reward: { stars: number; accuracyPct: number; totalXp: number };
      profile: { stars: number; xp: number; coins: number };
      achievements: Array<{ achievementId: string }>;
    };
    expect(okJson.reward.stars).toBe(3);
    expect(okJson.reward.accuracyPct).toBe(100);
    expect(okJson.profile.stars).toBe(3);
    expect(okJson.achievements.some((a) => a.achievementId === "first_steps")).toBe(true);

    // Profile update persists display name and emblem
    const updRes = await updateWordQuestProfileSettings(
      req("/api/wordquest/profile", "POST"),
      { displayName: "NikaFox", avatarBadge: "dragon_rider" },
      deps,
    );
    expect(updRes.status).toBe(200);

    // Leaderboard never leaks email
    const dashRes = await getWordQuestDashboardState(req("/api/wordquest/profile?course=en"), deps);
    const dashText = await dashRes.text();
    expect(dashText).toContain("NikaFox");
    expect(dashText).not.toContain("hero@example.com");
  });

  it("runs a full server-verified multiplayer match, hides keys until finish, rejects duplicates, and supports rematch", async () => {
    const store = createInMemoryWordQuestStore();
    const nowRef = { current: new Date("2026-06-01T12:00:00.000Z") };
    const hostDeps = makeAuthDeps("u-host", "host@example.com", store, nowRef);
    const guestDeps = makeAuthDeps("u-guest", "guest@example.com", store, nowRef);

    const authReq = (token: string, path: string, method = "POST") =>
      new Request(`http://localhost${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}` },
      });

    // 1. Host creates match
    const createRes = await handleWordQuestCreateMatchPost(
      authReq("hdr.pl.u-host", "/api/wordquest/matches"),
      { learningLang: "en", explanationLang: "ka", islandId: "welcome_island", questionCount: 4 },
      hostDeps,
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      match: {
        id: string;
        inviteCode: string;
        status: string;
        questionPrompts: Array<{ index: number; options: string[] }>;
      };
    };
    expect(created.match.status).toBe("waiting");
    expect(created.match.inviteCode).toMatch(/^WQ-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(normalizeInviteCode(created.match.inviteCode.replace(/-/g, "").toLowerCase())).toBe(
      created.match.inviteCode,
    );

    // 2. Guest joins by invite code
    const joinRes = await handleWordQuestJoinMatchPost(
      authReq("hdr.pl.u-guest", "/api/wordquest/matches/join"),
      { inviteCode: created.match.inviteCode, displayName: "GuestFox" },
      guestDeps,
    );
    expect(joinRes.status).toBe(200);

    // 3. Host starts match (enters countdown)
    const startRes = await handleWordQuestMatchActionPost(
      authReq("hdr.pl.u-host", `/api/wordquest/matches/${created.match.id}/action`),
      created.match.id,
      { action: "start" },
      hostDeps,
    );
    expect(startRes.status).toBe(200);

    // Advance time past countdown (3.5s) -> active
    nowRef.current = new Date(nowRef.current.getTime() + 3500);

    // Answer keys MUST NOT be leaked while match is active
    const midDetailRes = await handleWordQuestMatchDetailGet(
      authReq("hdr.pl.u-guest", `/api/wordquest/matches/${created.match.id}`, "GET"),
      created.match.id,
      guestDeps,
    );
    const midDetail = (await midDetailRes.json()) as { match: { status: string }; answerReview: unknown };
    expect(midDetail.match.status).toBe("active");
    expect(midDetail.answerReview).toBeNull();

    // Read actual keys only in test store to simulate host answering correctly & guest missing
    const storedKeys = await store.getMatchKeys(created.match.id);
    expect(storedKeys).toHaveLength(4);

    // Host submits Q0 answer, then tries submitting Q0 again -> duplicate: true
    const firstAnsRes = await handleWordQuestMatchActionPost(
      authReq("hdr.pl.u-host", `/api/wordquest/matches/${created.match.id}/action`),
      created.match.id,
      {
        action: "answer",
        questionIndex: 0,
        selectedChoice: storedKeys![0]!.correctChoice,
        responseMs: 1800,
      },
      hostDeps,
    );
    const firstAns = (await firstAnsRes.json()) as {
      feedback: { isCorrect: boolean; pointsAwarded: number };
    };
    expect(firstAns.feedback.isCorrect).toBe(true);
    expect(firstAns.feedback.pointsAwarded).toBe(140);

    const dupAnsRes = await handleWordQuestMatchActionPost(
      authReq("hdr.pl.u-host", `/api/wordquest/matches/${created.match.id}/action`),
      created.match.id,
      {
        action: "answer",
        questionIndex: 0,
        selectedChoice: storedKeys![0]!.correctChoice,
        responseMs: 900,
      },
      hostDeps,
    );
    const dupAns = (await dupAnsRes.json()) as { duplicate?: boolean };
    expect(dupAns.duplicate).toBe(true);

    // Both players answer remaining questions
    for (let idx = 1; idx < 4; idx++) {
      await handleWordQuestMatchActionPost(
        authReq("hdr.pl.u-host", `/api/wordquest/matches/${created.match.id}/action`),
        created.match.id,
        {
          action: "answer",
          questionIndex: idx,
          selectedChoice: storedKeys![idx]!.correctChoice,
          responseMs: 2000,
        },
        hostDeps,
      );
    }
    for (let idx = 0; idx < 4; idx++) {
      const wrongChoice =
        created.match.questionPrompts[idx]!.options.find((o) => o !== storedKeys![idx]!.correctChoice) ??
        "wrong";
      await handleWordQuestMatchActionPost(
        authReq("hdr.pl.u-guest", `/api/wordquest/matches/${created.match.id}/action`),
        created.match.id,
        {
          action: "answer",
          questionIndex: idx,
          selectedChoice: wrongChoice,
          responseMs: 3000,
        },
        guestDeps,
      );
    }

    // Match should now be finished, winner is host, and answerReview is revealed
    const finalRes = await handleWordQuestMatchDetailGet(
      authReq("hdr.pl.u-host", `/api/wordquest/matches/${created.match.id}`, "GET"),
      created.match.id,
      hostDeps,
    );
    const finalJson = (await finalRes.json()) as {
      match: { status: string; winnerUserId: string | null };
      answerReview: unknown;
    };
    expect(finalJson.match.status).toBe("finished");
    expect(finalJson.match.winnerUserId).toBe("u-host");
    expect(Array.isArray(finalJson.answerReview)).toBe(true);

    // Rematch creates linked waiting room and links nextMatchId
    const rematchRes = await handleWordQuestMatchActionPost(
      authReq("hdr.pl.u-host", `/api/wordquest/matches/${created.match.id}/action`),
      created.match.id,
      { action: "rematch" },
      hostDeps,
    );
    expect(rematchRes.status).toBe(201 - 1); // 200 OK
    const rematchJson = (await rematchRes.json()) as {
      match: { id: string; rematchFromId: string | null; status: string };
    };
    expect(rematchJson.match.status).toBe("waiting");
    expect(rematchJson.match.rematchFromId).toBe(created.match.id);
  });
});
