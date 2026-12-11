// Server-authoritative WordQuest engine:
// - Verified Supabase JWT Bearer auth on every endpoint
// - Non-guessable cryptographic multiplayer invite codes
// - Server-side question grading (answer keys isolated in game_match_keys, never sent to client while active)
// - Atomic/idempotent XP, Coin, Star, Daily Mission, and Achievement awards
// - Sanitized leaderboard projection (never exposes email or private fields)
import { randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  authenticateBearerRequest,
  type VerifiedAuthUser,
} from "./ai-provider-settings.server";
import type { Lang } from "./text";
import {
  ACHIEVEMENTS,
  buildListeningQuestions,
  buildMemoryPairs,
  buildMultiplayerQuestionBank,
  buildSentenceTasks,
  buildSpeakingTasks,
  buildWordHuntQuestions,
  computeMatchAnswerPoints,
  computeMissionReward,
  computeWordQuestLevel,
  DAILY_MISSIONS,
  getMission,
  WORDQUEST_ISLANDS,
  type GameModeId,
  type IslandId,
  type LeaderboardEntry,
  type MissionProgressRecord,
  type MultiplayerAnswerFeedback,
  type MultiplayerPublicQuestion,
  type PlayerGameProfile,
  type UnlockedAchievementRecord,
} from "./wordquest";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateSecureInviteCode(): string {
  const bytes = randomBytes(8);
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += INVITE_ALPHABET[bytes[i]! % INVITE_ALPHABET.length]!;
  }
  return `WQ-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function normalizeInviteCode(input: string): string {
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length === 10 && clean.startsWith("WQ")) {
    return `WQ-${clean.slice(2, 6)}-${clean.slice(6, 10)}`;
  }
  if (clean.length === 8) {
    return `WQ-${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
  }
  return input.trim().toUpperCase();
}

export type MatchStatus = "waiting" | "countdown" | "active" | "finished" | "cancelled";

export type StoredMatchRecord = {
  id: string;
  inviteCode: string;
  hostId: string;
  learningLang: Lang;
  explanationLang: Lang;
  islandId: IslandId;
  status: MatchStatus;
  questionPrompts: MultiplayerPublicQuestion[];
  questionCount: number;
  maxPlayers: number;
  countdownStartedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  winnerUserId: string | null;
  rematchFromId: string | null;
  nextMatchId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StoredMatchAnswerKey = Array<{
  index: number;
  correctChoice: string;
  explanation: string;
}>;

export type StoredMatchPlayer = {
  id: string;
  matchId: string;
  userId: string;
  displayName: string;
  avatarBadge: string;
  isReady: boolean;
  score: number;
  correctCount: number;
  streak: number;
  bestStreak: number;
  answeredCount: number;
  finishedAt: string | null;
  rewardClaimed: boolean;
  joinedAt: string;
};

export type StoredMatchAnswer = {
  id: string;
  matchId: string;
  userId: string;
  questionIndex: number;
  selectedChoice: string;
  isCorrect: boolean;
  responseMs: number;
  pointsAwarded: number;
  answeredAt: string;
};

export type WordQuestStoreAdapter = {
  getProfile: (ownerId: string) => Promise<PlayerGameProfile | null>;
  upsertProfile: (profile: PlayerGameProfile) => Promise<PlayerGameProfile>;
  listProgress: (ownerId: string, courseLang?: Lang) => Promise<MissionProgressRecord[]>;
  upsertProgress: (ownerId: string, record: MissionProgressRecord) => Promise<void>;
  listAchievements: (ownerId: string) => Promise<UnlockedAchievementRecord[]>;
  grantAchievement: (
    ownerId: string,
    achievementId: string,
    rewardCoins: number,
  ) => Promise<{ inserted: boolean; record: UnlockedAchievementRecord }>;
  listLeaderboard: (callerId: string, limit: number) => Promise<LeaderboardEntry[]>;
  createMatch: (params: {
    hostId: string;
    hostDisplayName: string;
    hostAvatarBadge: string;
    inviteCode: string;
    learningLang: Lang;
    explanationLang: Lang;
    islandId: IslandId;
    prompts: MultiplayerPublicQuestion[];
    answerKeys: StoredMatchAnswerKey;
    maxPlayers: number;
    rematchFromId?: string | null;
  }) => Promise<StoredMatchRecord>;
  getMatchById: (matchId: string) => Promise<StoredMatchRecord | null>;
  getMatchByInviteCode: (inviteCode: string) => Promise<StoredMatchRecord | null>;
  updateMatch: (
    matchId: string,
    patch: Partial<
      Pick<
        StoredMatchRecord,
        "status" | "countdownStartedAt" | "startedAt" | "finishedAt" | "winnerUserId" | "nextMatchId"
      >
    >,
  ) => Promise<StoredMatchRecord>;
  getMatchKeys: (matchId: string) => Promise<StoredMatchAnswerKey | null>;
  listMatchPlayers: (matchId: string) => Promise<StoredMatchPlayer[]>;
  listUserMatches: (userId: string) => Promise<Array<{ match: StoredMatchRecord; players: StoredMatchPlayer[] }>>;
  upsertMatchPlayer: (player: StoredMatchPlayer) => Promise<StoredMatchPlayer>;
  listMatchAnswersForUser: (matchId: string, userId: string) => Promise<StoredMatchAnswer[]>;
  insertMatchAnswer: (
    answer: Omit<StoredMatchAnswer, "id" | "answeredAt">,
  ) => Promise<{ inserted: boolean; record: StoredMatchAnswer }>;
};

export type WordQuestServerDeps = {
  store?: WordQuestStoreAdapter;
  verifyUser?: (token: string) => Promise<
    | { ok: true; user: VerifiedAuthUser }
    | { ok: false; status: 401 | 503; error: "unauthorized" | "auth_unconfigured"; message: string }
  >;
  now?: () => Date;
};

// ---- In-memory store (for tests & ephemeral isolated verification) ----

export function createInMemoryWordQuestStore(): WordQuestStoreAdapter {
  const profiles = new Map<string, PlayerGameProfile>();
  const progress = new Map<string, MissionProgressRecord[]>();
  const achievements = new Map<string, UnlockedAchievementRecord[]>();
  const matches = new Map<string, StoredMatchRecord>();
  const matchKeys = new Map<string, StoredMatchAnswerKey>();
  const matchPlayers = new Map<string, StoredMatchPlayer[]>();
  const matchAnswers = new Map<string, StoredMatchAnswer[]>();

  return {
    async getProfile(ownerId) {
      return profiles.get(ownerId) ?? null;
    },
    async upsertProfile(profile) {
      profiles.set(profile.ownerId, structuredClone(profile));
      return structuredClone(profile);
    },
    async listProgress(ownerId, courseLang) {
      const rows = progress.get(ownerId) ?? [];
      return courseLang ? rows.filter((r) => r.courseLang === courseLang) : [...rows];
    },
    async upsertProgress(ownerId, record) {
      const rows = [...(progress.get(ownerId) ?? [])];
      const idx = rows.findIndex(
        (r) => r.courseLang === record.courseLang && r.islandId === record.islandId && r.missionId === record.missionId,
      );
      if (idx >= 0) rows[idx] = { ...record };
      else rows.push({ ...record });
      progress.set(ownerId, rows);
    },
    async listAchievements(ownerId) {
      return [...(achievements.get(ownerId) ?? [])];
    },
    async grantAchievement(ownerId, achievementId, rewardCoins) {
      const list = [...(achievements.get(ownerId) ?? [])];
      const existing = list.find((a) => a.achievementId === achievementId);
      if (existing) return { inserted: false, record: existing };
      const record: UnlockedAchievementRecord = {
        achievementId,
        rewardCoins,
        unlockedAt: new Date().toISOString(),
      };
      list.push(record);
      achievements.set(ownerId, list);
      return { inserted: true, record };
    },
    async listLeaderboard(callerId, limit) {
      return [...profiles.values()]
        .sort((a, b) => b.xp - a.xp || b.stars - a.stars)
        .slice(0, limit)
        .map((p, idx) => ({
          rank: idx + 1,
          displayName: p.displayName,
          avatarBadge: p.avatarBadge,
          level: p.level,
          xp: p.xp,
          stars: p.stars,
          streak: p.streak,
          isSelf: p.ownerId === callerId,
        }));
    },
    async createMatch(params) {
      const nowIso = new Date().toISOString();
      const match: StoredMatchRecord = {
        id: randomUUID(),
        inviteCode: params.inviteCode,
        hostId: params.hostId,
        learningLang: params.learningLang,
        explanationLang: params.explanationLang,
        islandId: params.islandId,
        status: "waiting",
        questionPrompts: params.prompts,
        questionCount: params.prompts.length,
        maxPlayers: params.maxPlayers,
        countdownStartedAt: null,
        startedAt: null,
        finishedAt: null,
        winnerUserId: null,
        rematchFromId: params.rematchFromId ?? null,
        nextMatchId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      matches.set(match.id, match);
      matchKeys.set(match.id, params.answerKeys);
      matchPlayers.set(match.id, [
        {
          id: randomUUID(),
          matchId: match.id,
          userId: params.hostId,
          displayName: params.hostDisplayName,
          avatarBadge: params.hostAvatarBadge,
          isReady: true,
          score: 0,
          correctCount: 0,
          streak: 0,
          bestStreak: 0,
          answeredCount: 0,
          finishedAt: null,
          rewardClaimed: false,
          joinedAt: nowIso,
        },
      ]);
      return structuredClone(match);
    },
    async getMatchById(matchId) {
      const m = matches.get(matchId);
      return m ? structuredClone(m) : null;
    },
    async getMatchByInviteCode(inviteCode) {
      for (const m of matches.values()) {
        if (m.inviteCode === inviteCode) return structuredClone(m);
      }
      return null;
    },
    async updateMatch(matchId, patch) {
      const existing = matches.get(matchId);
      if (!existing) throw new Error("Match not found");
      const updated: StoredMatchRecord = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      matches.set(matchId, updated);
      return structuredClone(updated);
    },
    async getMatchKeys(matchId) {
      return matchKeys.get(matchId) ?? null;
    },
    async listMatchPlayers(matchId) {
      return [...(matchPlayers.get(matchId) ?? [])].sort((a, b) => b.score - a.score);
    },
    async listUserMatches(userId) {
      const out: Array<{ match: StoredMatchRecord; players: StoredMatchPlayer[] }> = [];
      for (const [mId, plist] of matchPlayers.entries()) {
        if (plist.some((p) => p.userId === userId)) {
          const m = matches.get(mId);
          if (m) out.push({ match: structuredClone(m), players: [...plist] });
        }
      }
      return out.sort((a, b) => b.match.createdAt.localeCompare(a.match.createdAt)).slice(0, 12);
    },
    async upsertMatchPlayer(player) {
      const plist = [...(matchPlayers.get(player.matchId) ?? [])];
      const idx = plist.findIndex((p) => p.userId === player.userId);
      if (idx >= 0) plist[idx] = { ...player };
      else plist.push({ ...player });
      matchPlayers.set(player.matchId, plist);
      return structuredClone(player);
    },
    async listMatchAnswersForUser(matchId, userId) {
      const list = matchAnswers.get(matchId) ?? [];
      return list.filter((a) => a.userId === userId);
    },
    async insertMatchAnswer(answer) {
      const list = [...(matchAnswers.get(answer.matchId) ?? [])];
      const existing = list.find(
        (a) => a.userId === answer.userId && a.questionIndex === answer.questionIndex,
      );
      if (existing) return { inserted: false, record: existing };
      const record: StoredMatchAnswer = {
        ...answer,
        id: randomUUID(),
        answeredAt: new Date().toISOString(),
      };
      list.push(record);
      matchAnswers.set(answer.matchId, list);
      return { inserted: true, record };
    },
  };
}

// ---- Supabase Admin Store Adapter ----

// Typed Supabase Admin client using Database schema from @/integrations/supabase/types
async function getRawAdminClient(): Promise<SupabaseClient<Database>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function mapProfileRow(row: Record<string, unknown>): PlayerGameProfile {
  const dailyRaw = (row["daily_state"] ?? {}) as Partial<PlayerGameProfile["dailyState"]>;
  const todayStr = new Date().toISOString().slice(0, 10);
  const sameDay = dailyRaw.date === todayStr;
  return {
    ownerId: String(row["owner_id"]),
    displayName: String(row["display_name"] ?? "Explorer"),
    avatarBadge: String(row["avatar_badge"] ?? "fox_scout"),
    xp: Number(row["xp"] ?? 0),
    coins: Number(row["coins"] ?? 0),
    level: Number(row["level"] ?? 1),
    stars: Number(row["stars"] ?? 0),
    streak: Number(row["streak"] ?? 0),
    lastPlayedDate: row["last_played_date"] ? String(row["last_played_date"]) : null,
    dailyMissionsCompleted: Number(row["daily_missions_completed"] ?? 0),
    totalCorrect: Number(row["total_correct"] ?? 0),
    totalAnswered: Number(row["total_answered"] ?? 0),
    bestCombo: Number(row["best_combo"] ?? 0),
    bossesDefeated: Number(row["bosses_defeated"] ?? 0),
    selectedIsland: (row["selected_island"] as IslandId) ?? "welcome_island",
    dailyState: {
      date: todayStr,
      missionsDone: sameDay ? Number(dailyRaw.missionsDone ?? 0) : 0,
      correctDone: sameDay ? Number(dailyRaw.correctDone ?? 0) : 0,
      multiplayerDone: sameDay ? Number(dailyRaw.multiplayerDone ?? 0) : 0,
      perfectDone: sameDay ? Number(dailyRaw.perfectDone ?? 0) : 0,
      claimedIds: sameDay && Array.isArray(dailyRaw.claimedIds) ? dailyRaw.claimedIds.map(String) : [],
    },
  };
}

function mapMatchRow(row: Record<string, unknown>): StoredMatchRecord {
  return {
    id: String(row["id"]),
    inviteCode: String(row["invite_code"]),
    hostId: String(row["host_id"]),
    learningLang: row["learning_lang"] as Lang,
    explanationLang: row["explanation_lang"] as Lang,
    islandId: row["island_id"] as IslandId,
    status: row["status"] as MatchStatus,
    questionPrompts: Array.isArray(row["question_prompts"])
      ? (row["question_prompts"] as MultiplayerPublicQuestion[])
      : [],
    questionCount: Number(row["question_count"] ?? 6),
    maxPlayers: Number(row["max_players"] ?? 4),
    countdownStartedAt: row["countdown_started_at"] ? String(row["countdown_started_at"]) : null,
    startedAt: row["started_at"] ? String(row["started_at"]) : null,
    finishedAt: row["finished_at"] ? String(row["finished_at"]) : null,
    winnerUserId: row["winner_user_id"] ? String(row["winner_user_id"]) : null,
    rematchFromId: row["rematch_from_id"] ? String(row["rematch_from_id"]) : null,
    nextMatchId: row["next_match_id"] ? String(row["next_match_id"]) : null,
    createdAt: String(row["created_at"]),
    updatedAt: String(row["updated_at"]),
  };
}

function mapMatchPlayerRow(row: Record<string, unknown>): StoredMatchPlayer {
  return {
    id: String(row["id"]),
    matchId: String(row["match_id"]),
    userId: String(row["user_id"]),
    displayName: String(row["display_name"]),
    avatarBadge: String(row["avatar_badge"] ?? "fox_scout"),
    isReady: Boolean(row["is_ready"]),
    score: Number(row["score"] ?? 0),
    correctCount: Number(row["correct_count"] ?? 0),
    streak: Number(row["streak"] ?? 0),
    bestStreak: Number(row["best_streak"] ?? 0),
    answeredCount: Number(row["answered_count"] ?? 0),
    finishedAt: row["finished_at"] ? String(row["finished_at"]) : null,
    rewardClaimed: Boolean(row["reward_claimed"]),
    joinedAt: String(row["joined_at"]),
  };
}

export function createSupabaseWordQuestStore(): WordQuestStoreAdapter {
  return {
    async getProfile(ownerId) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_profiles")
        .select("*")
        .eq("owner_id", ownerId)
        .maybeSingle();
      if (error || !data) return null;
      return mapProfileRow(data as Record<string, unknown>);
    },
    async upsertProfile(profile) {
      const db = await getRawAdminClient();
      const payload = {
        owner_id: profile.ownerId,
        display_name: profile.displayName.slice(0, 64),
        avatar_badge: profile.avatarBadge.slice(0, 48),
        xp: profile.xp,
        coins: profile.coins,
        level: profile.level,
        stars: profile.stars,
        streak: profile.streak,
        last_played_date: profile.lastPlayedDate,
        daily_missions_completed: profile.dailyMissionsCompleted,
        total_correct: profile.totalCorrect,
        total_answered: profile.totalAnswered,
        best_combo: profile.bestCombo,
        bosses_defeated: profile.bossesDefeated,
        selected_island: profile.selectedIsland,
        daily_state: profile.dailyState,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await db
        .from("game_profiles")
        .upsert(payload, { onConflict: "owner_id" })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return mapProfileRow(data as Record<string, unknown>);
    },
    async listProgress(ownerId, courseLang) {
      const db = await getRawAdminClient();
      let q = db.from("game_progress").select("*").eq("owner_id", ownerId);
      if (courseLang) q = q.eq("course_lang", courseLang);
      const { data, error } = await q;
      if (error || !Array.isArray(data)) return [];
      return data.map((row: Record<string, unknown>) => ({
        courseLang: row["course_lang"] as Lang,
        islandId: row["island_id"] as IslandId,
        missionId: String(row["mission_id"]),
        mode: row["mode"] as GameModeId,
        stars: Number(row["stars"] ?? 0),
        bestScore: Number(row["best_score"] ?? 0),
        attempts: Number(row["attempts"] ?? 0),
        completedAt: row["completed_at"] ? String(row["completed_at"]) : null,
      }));
    },
    async upsertProgress(ownerId, record) {
      const db = await getRawAdminClient();
      const { error } = await db.from("game_progress").upsert(
        {
          owner_id: ownerId,
          course_lang: record.courseLang,
          island_id: record.islandId,
          mission_id: record.missionId,
          mode: record.mode,
          stars: record.stars,
          best_score: record.bestScore,
          attempts: record.attempts,
          last_played_at: new Date().toISOString(),
          completed_at: record.completedAt,
        },
        { onConflict: "owner_id,course_lang,island_id,mission_id" },
      );
      if (error) throw new Error(error.message);
    },
    async listAchievements(ownerId) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_achievements")
        .select("achievement_id,reward_coins,unlocked_at")
        .eq("owner_id", ownerId)
        .order("unlocked_at", { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data.map((r: Record<string, unknown>) => ({
        achievementId: String(r["achievement_id"]),
        rewardCoins: Number(r["reward_coins"] ?? 0),
        unlockedAt: String(r["unlocked_at"]),
      }));
    },
    async grantAchievement(ownerId, achievementId, rewardCoins) {
      const db = await getRawAdminClient();
      const { data: existing } = await db
        .from("game_achievements")
        .select("achievement_id,reward_coins,unlocked_at")
        .eq("owner_id", ownerId)
        .eq("achievement_id", achievementId)
        .maybeSingle();
      if (existing) {
        const r = existing as Record<string, unknown>;
        return {
          inserted: false,
          record: {
            achievementId: String(r["achievement_id"]),
            rewardCoins: Number(r["reward_coins"] ?? 0),
            unlockedAt: String(r["unlocked_at"]),
          },
        };
      }
      const { data, error } = await db
        .from("game_achievements")
        .insert({
          owner_id: ownerId,
          achievement_id: achievementId,
          reward_coins: rewardCoins,
        })
        .select("achievement_id,reward_coins,unlocked_at")
        .single();
      if (error) {
        throw new Error(error.message);
      }
      const r = data as Record<string, unknown>;
      return {
        inserted: true,
        record: {
          achievementId: String(r["achievement_id"]),
          rewardCoins: Number(r["reward_coins"] ?? 0),
          unlockedAt: String(r["unlocked_at"]),
        },
      };
    },
    async listLeaderboard(callerId, limit) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_profiles")
        .select("owner_id,display_name,avatar_badge,level,xp,stars,streak")
        .order("xp", { ascending: false })
        .order("stars", { ascending: false })
        .limit(limit);
      if (error || !Array.isArray(data)) return [];
      return data.map((row: Record<string, unknown>, idx: number) => ({
        rank: idx + 1,
        displayName: String(row["display_name"] ?? "Explorer"),
        avatarBadge: String(row["avatar_badge"] ?? "fox_scout"),
        level: Number(row["level"] ?? 1),
        xp: Number(row["xp"] ?? 0),
        stars: Number(row["stars"] ?? 0),
        streak: Number(row["streak"] ?? 0),
        isSelf: String(row["owner_id"]) === callerId,
      }));
    },
    async createMatch(params) {
      const db = await getRawAdminClient();
      const { data: matchRow, error: matchErr } = await db
        .from("game_matches")
        .insert({
          invite_code: params.inviteCode,
          host_id: params.hostId,
          learning_lang: params.learningLang,
          explanation_lang: params.explanationLang,
          island_id: params.islandId,
          status: "waiting",
          question_prompts: params.prompts,
          question_count: params.prompts.length,
          max_players: params.maxPlayers,
          rematch_from_id: params.rematchFromId ?? null,
        })
        .select("*")
        .single();
      if (matchErr || !matchRow) throw new Error(matchErr?.message ?? "Failed to create match");
      const m = mapMatchRow(matchRow as Record<string, unknown>);

      const { error: keyErr } = await db.from("game_match_keys").insert({
        match_id: m.id,
        answers: params.answerKeys,
      });
      if (keyErr) throw new Error(keyErr.message);

      const { error: playerErr } = await db.from("game_match_players").insert({
        match_id: m.id,
        user_id: params.hostId,
        display_name: params.hostDisplayName.slice(0, 64),
        avatar_badge: params.hostAvatarBadge.slice(0, 48),
        is_ready: true,
      });
      if (playerErr) throw new Error(playerErr.message);

      return m;
    },
    async getMatchById(matchId) {
      const db = await getRawAdminClient();
      const { data, error } = await db.from("game_matches").select("*").eq("id", matchId).maybeSingle();
      if (error || !data) return null;
      return mapMatchRow(data as Record<string, unknown>);
    },
    async getMatchByInviteCode(inviteCode) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_matches")
        .select("*")
        .eq("invite_code", inviteCode)
        .maybeSingle();
      if (error || !data) return null;
      return mapMatchRow(data as Record<string, unknown>);
    },
    async updateMatch(matchId, patch) {
      const db = await getRawAdminClient();
      const dbPatch: Database["public"]["Tables"]["game_matches"]["Update"] = {
        updated_at: new Date().toISOString(),
      };
      if (patch.status !== undefined) dbPatch.status = patch.status;
      if (patch.countdownStartedAt !== undefined) dbPatch.countdown_started_at = patch.countdownStartedAt;
      if (patch.startedAt !== undefined) dbPatch.started_at = patch.startedAt;
      if (patch.finishedAt !== undefined) dbPatch.finished_at = patch.finishedAt;
      if (patch.winnerUserId !== undefined) dbPatch.winner_user_id = patch.winnerUserId;
      if (patch.nextMatchId !== undefined) dbPatch.next_match_id = patch.nextMatchId;
      const { data, error } = await db
        .from("game_matches")
        .update(dbPatch)
        .eq("id", matchId)
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Failed to update match");
      return mapMatchRow(data as Record<string, unknown>);
    },
    async getMatchKeys(matchId) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_match_keys")
        .select("answers")
        .eq("match_id", matchId)
        .maybeSingle();
      if (error || !data) return null;
      const raw = (data as Record<string, unknown>)["answers"];
      return Array.isArray(raw) ? (raw as StoredMatchAnswerKey) : null;
    },
    async listMatchPlayers(matchId) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_match_players")
        .select("*")
        .eq("match_id", matchId)
        .order("score", { ascending: false })
        .order("joined_at", { ascending: true });
      if (error || !Array.isArray(data)) return [];
      return data.map((r: Record<string, unknown>) => mapMatchPlayerRow(r));
    },
    async listUserMatches(userId) {
      const db = await getRawAdminClient();
      const { data: playerRows } = await db
        .from("game_match_players")
        .select("match_id")
        .eq("user_id", userId)
        .order("joined_at", { ascending: false })
        .limit(12);
      const matchIds = Array.isArray(playerRows)
        ? [...new Set(playerRows.map((r: Record<string, unknown>) => String(r["match_id"])))]
        : [];
      if (matchIds.length === 0) return [];
      const { data: matchRows } = await db
        .from("game_matches")
        .select("*")
        .in("id", matchIds)
        .order("created_at", { ascending: false });
      const { data: allPlayers } = await db
        .from("game_match_players")
        .select("*")
        .in("match_id", matchIds);

      const playersByMatch = new Map<string, StoredMatchPlayer[]>();
      if (Array.isArray(allPlayers)) {
        for (const row of allPlayers) {
          const mp = mapMatchPlayerRow(row as Record<string, unknown>);
          const arr = playersByMatch.get(mp.matchId) ?? [];
          arr.push(mp);
          playersByMatch.set(mp.matchId, arr);
        }
      }
      return Array.isArray(matchRows)
        ? matchRows.map((row: Record<string, unknown>) => {
            const match = mapMatchRow(row);
            return {
              match,
              players: (playersByMatch.get(match.id) ?? []).sort((a, b) => b.score - a.score),
            };
          })
        : [];
    },
    async upsertMatchPlayer(player) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_match_players")
        .upsert(
          {
            match_id: player.matchId,
            user_id: player.userId,
            display_name: player.displayName.slice(0, 64),
            avatar_badge: player.avatarBadge.slice(0, 48),
            is_ready: player.isReady,
            score: player.score,
            correct_count: player.correctCount,
            streak: player.streak,
            best_streak: player.bestStreak,
            answered_count: player.answeredCount,
            finished_at: player.finishedAt,
            reward_claimed: player.rewardClaimed,
          },
          { onConflict: "match_id,user_id" },
        )
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Failed to save match player");
      return mapMatchPlayerRow(data as Record<string, unknown>);
    },
    async listMatchAnswersForUser(matchId, userId) {
      const db = await getRawAdminClient();
      const { data, error } = await db
        .from("game_match_answers")
        .select("*")
        .eq("match_id", matchId)
        .eq("user_id", userId)
        .order("question_index", { ascending: true });
      if (error || !Array.isArray(data)) return [];
      return data.map((row: Record<string, unknown>) => ({
        id: String(row["id"]),
        matchId: String(row["match_id"]),
        userId: String(row["user_id"]),
        questionIndex: Number(row["question_index"]),
        selectedChoice: String(row["selected_choice"]),
        isCorrect: Boolean(row["is_correct"]),
        responseMs: Number(row["response_ms"]),
        pointsAwarded: Number(row["points_awarded"]),
        answeredAt: String(row["answered_at"]),
      }));
    },
    async insertMatchAnswer(answer) {
      const db = await getRawAdminClient();
      const { data: existing } = await db
        .from("game_match_answers")
        .select("*")
        .eq("match_id", answer.matchId)
        .eq("user_id", answer.userId)
        .eq("question_index", answer.questionIndex)
        .maybeSingle();
      if (existing) {
        const row = existing as Record<string, unknown>;
        return {
          inserted: false,
          record: {
            id: String(row["id"]),
            matchId: String(row["match_id"]),
            userId: String(row["user_id"]),
            questionIndex: Number(row["question_index"]),
            selectedChoice: String(row["selected_choice"]),
            isCorrect: Boolean(row["is_correct"]),
            responseMs: Number(row["response_ms"]),
            pointsAwarded: Number(row["points_awarded"]),
            answeredAt: String(row["answered_at"]),
          },
        };
      }
      const { data, error } = await db
        .from("game_match_answers")
        .insert({
          match_id: answer.matchId,
          user_id: answer.userId,
          question_index: answer.questionIndex,
          selected_choice: answer.selectedChoice,
          is_correct: answer.isCorrect,
          response_ms: answer.responseMs,
          points_awarded: answer.pointsAwarded,
        })
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Failed to record match answer");
      const row = data as Record<string, unknown>;
      return {
        inserted: true,
        record: {
          id: String(row["id"]),
          matchId: String(row["match_id"]),
          userId: String(row["user_id"]),
          questionIndex: Number(row["question_index"]),
          selectedChoice: String(row["selected_choice"]),
          isCorrect: Boolean(row["is_correct"]),
          responseMs: Number(row["response_ms"]),
          pointsAwarded: Number(row["points_awarded"]),
          answeredAt: String(row["answered_at"]),
        },
      };
    },
  };
}

let defaultStoreOverride: WordQuestStoreAdapter | null = null;
export function setWordQuestStoreOverrideForTests(store: WordQuestStoreAdapter | null) {
  defaultStoreOverride = store;
}
function getStore(deps?: WordQuestServerDeps): WordQuestStoreAdapter {
  return deps?.store ?? defaultStoreOverride ?? createSupabaseWordQuestStore();
}

// ---- Helpers: Auth, Streak, Daily Missions, Achievements ----

export async function requireWordQuestUser(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<{ ok: true; user: VerifiedAuthUser } | { ok: false; status: 401 | 503; error: string; message: string }> {
  return authenticateBearerRequest(request, deps?.verifyUser ? { verifyUser: deps.verifyUser } : undefined);
}

function defaultDisplayName(user: VerifiedAuthUser): string {
  const emailName = user.email?.split("@")[0]?.trim();
  return emailName ? emailName.slice(0, 24) : "Explorer";
}

function todayIsoDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function yesterdayIsoDate(now: Date): string {
  const d = new Date(now.getTime() - 86_400_000);
  return d.toISOString().slice(0, 10);
}

export async function ensurePlayerProfile(
  user: VerifiedAuthUser,
  store: WordQuestStoreAdapter,
  now: Date,
): Promise<PlayerGameProfile> {
  const todayStr = todayIsoDate(now);
  const existing = await store.getProfile(user.id);
  if (existing) {
    if (existing.dailyState.date !== todayStr) {
      return store.upsertProfile({
        ...existing,
        dailyState: {
          date: todayStr,
          missionsDone: 0,
          correctDone: 0,
          multiplayerDone: 0,
          perfectDone: 0,
          claimedIds: [],
        },
      });
    }
    return existing;
  }
  return store.upsertProfile({
    ownerId: user.id,
    displayName: defaultDisplayName(user),
    avatarBadge: "fox_scout",
    xp: 0,
    coins: 0,
    level: 1,
    stars: 0,
    streak: 0,
    lastPlayedDate: null,
    dailyMissionsCompleted: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    bestCombo: 0,
    bossesDefeated: 0,
    selectedIsland: "welcome_island",
    dailyState: {
      date: todayStr,
      missionsDone: 0,
      correctDone: 0,
      multiplayerDone: 0,
      perfectDone: 0,
      claimedIds: [],
    },
  });
}

function applyDailyAndAchievements(params: {
  profile: PlayerGameProfile;
  missionsCompletedDelta: number;
  correctDelta: number;
  answeredDelta: number;
  perfectDelta: number;
  multiplayerDelta: number;
  comboSeen: number;
  bossDefeated: boolean;
  totalStars: number;
  now: Date;
}): {
  updated: PlayerGameProfile;
  newlyClaimedDaily: string[];
  dailyBonusXp: number;
  dailyBonusCoins: number;
} {
  const todayStr = todayIsoDate(params.now);
  const yestStr = yesterdayIsoDate(params.now);
  const prevLast = params.profile.lastPlayedDate;
  const nextStreak =
    prevLast === todayStr
      ? Math.max(1, params.profile.streak)
      : prevLast === yestStr
        ? params.profile.streak + 1
        : 1;

  const daily = {
    date: todayStr,
    missionsDone: params.profile.dailyState.missionsDone + params.missionsCompletedDelta,
    correctDone: params.profile.dailyState.correctDone + params.correctDelta,
    multiplayerDone: params.profile.dailyState.multiplayerDone + params.multiplayerDelta,
    perfectDone: params.profile.dailyState.perfectDone + params.perfectDelta,
    claimedIds: [...params.profile.dailyState.claimedIds],
  };

  let dailyBonusXp = 0;
  let dailyBonusCoins = 0;
  const newlyClaimedDaily: string[] = [];

  for (const spec of DAILY_MISSIONS) {
    if (daily.claimedIds.includes(spec.id)) continue;
    const val =
      spec.metric === "missions"
        ? daily.missionsDone
        : spec.metric === "correct"
          ? daily.correctDone
          : spec.metric === "perfect"
            ? daily.perfectDone
            : daily.multiplayerDone;
    if (val >= spec.target) {
      daily.claimedIds.push(spec.id);
      newlyClaimedDaily.push(spec.id);
      dailyBonusXp += spec.rewardXp;
      dailyBonusCoins += spec.rewardCoins;
    }
  }

  const updated: PlayerGameProfile = {
    ...params.profile,
    xp: params.profile.xp + dailyBonusXp,
    coins: params.profile.coins + dailyBonusCoins,
    level: computeWordQuestLevel(params.profile.xp + dailyBonusXp),
    stars: params.totalStars,
    streak: nextStreak,
    lastPlayedDate: todayStr,
    dailyMissionsCompleted: params.profile.dailyMissionsCompleted + newlyClaimedDaily.length,
    totalCorrect: params.profile.totalCorrect + params.correctDelta,
    totalAnswered: params.profile.totalAnswered + params.answeredDelta,
    bestCombo: Math.max(params.profile.bestCombo, params.comboSeen),
    bossesDefeated: params.profile.bossesDefeated + (params.bossDefeated ? 1 : 0),
    dailyState: daily,
  };

  return { updated, newlyClaimedDaily, dailyBonusXp, dailyBonusCoins };
}

async function evaluateAndGrantAchievements(params: {
  store: WordQuestStoreAdapter;
  profile: PlayerGameProfile;
  didMultiplayer: boolean;
}): Promise<{ unlocked: UnlockedAchievementRecord[]; bonusCoins: number }> {
  const candidates: Array<{ id: string; met: boolean }> = [
    { id: "first_steps", met: params.profile.totalAnswered > 0 },
    { id: "star_collector", met: params.profile.stars >= 10 },
    { id: "combo_master", met: params.profile.bestCombo >= 5 },
    { id: "boss_slayer", met: params.profile.bossesDefeated >= 1 },
    { id: "streak_3", met: params.profile.streak >= 3 },
    { id: "multiplayer_champion", met: params.didMultiplayer },
  ];

  const unlocked: UnlockedAchievementRecord[] = [];
  let bonusCoins = 0;
  for (const c of candidates) {
    if (!c.met) continue;
    const def = ACHIEVEMENTS.find((a) => a.id === c.id);
    if (!def) continue;
    const res = await params.store.grantAchievement(params.profile.ownerId, def.id, def.rewardCoins);
    if (res.inserted) {
      unlocked.push(res.record);
      bonusCoins += def.rewardCoins;
    }
  }
  return { unlocked, bonusCoins };
}

// ---- Profile & Leaderboard Endpoints ----

export async function getWordQuestDashboardState(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const now = deps?.now?.() ?? new Date();
  const profile = await ensurePlayerProfile(auth.user, store, now);
  const url = new URL(request.url, "http://localhost");
  const courseParam = url.searchParams.get("course");
  const courseLang: Lang | undefined =
    courseParam === "ka" || courseParam === "en" || courseParam === "he" ? courseParam : undefined;

  const [progress, achievements, leaderboard, matches] = await Promise.all([
    store.listProgress(auth.user.id, courseLang),
    store.listAchievements(auth.user.id),
    store.listLeaderboard(auth.user.id, 25),
    store.listUserMatches(auth.user.id),
  ]);

  return Response.json({
    ok: true,
    profile,
    progress,
    achievements,
    leaderboard,
    recentMatches: matches.map(({ match, players }) => ({
      id: match.id,
      inviteCode: match.inviteCode,
      islandId: match.islandId,
      learningLang: match.learningLang,
      explanationLang: match.explanationLang,
      status: match.status,
      playerCount: players.length,
      createdAt: match.createdAt,
    })),
  });
}

export async function updateWordQuestProfileSettings(
  request: Request,
  body: { displayName?: string; avatarBadge?: string; selectedIsland?: IslandId },
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const now = deps?.now?.() ?? new Date();
  const profile = await ensurePlayerProfile(auth.user, store, now);
  const cleanName = body.displayName?.trim();
  const updated = await store.upsertProfile({
    ...profile,
    ...(cleanName && cleanName.length >= 2 ? { displayName: cleanName.slice(0, 32) } : {}),
    ...(body.avatarBadge ? { avatarBadge: body.avatarBadge.slice(0, 32) } : {}),
    ...(body.selectedIsland && WORDQUEST_ISLANDS.some((i) => i.id === body.selectedIsland)
      ? { selectedIsland: body.selectedIsland }
      : {}),
  });
  return Response.json({ ok: true, profile: updated });
}

// ---- Single-Player Server-Authoritative Mission Grading ----

export type MissionSubmitPayload = {
  missionId: string;
  courseLang: Lang;
  explanationLang: Lang;
  seed: string;
  answers?: Array<{ index: number; choice: string; responseMs: number }> | undefined;
  memoryResult?: { pairsMatched: number; moves: number; elapsedMs: number } | undefined;
  speakingResult?: { verifiedCount: number; totalCount: number } | undefined;
};

export async function gradeAndCompleteMission(
  request: Request,
  payload: MissionSubmitPayload,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const now = deps?.now?.() ?? new Date();
  const { island, mission } = getMission(payload.missionId);
  const profile = await ensurePlayerProfile(auth.user, store, now);

  // Verify island unlock state server-side before accepting high-tier mission rewards
  const allProgress = await store.listProgress(auth.user.id);
  const totalExistingStars = allProgress.reduce((s, r) => s + r.stars, 0);
  if (Math.max(profile.stars, totalExistingStars) < island.starsRequired) {
    return Response.json(
      { ok: false, error: "island_locked", message: "Island is still locked." },
      { status: 403 },
    );
  }

  let correctCount = 0;
  let totalCount = mission.questionCount;
  let fastCount = 0;
  let maxCombo = 0;

  if (mission.mode === "word_hunt" || mission.mode === "boss") {
    const qs = buildWordHuntQuestions({
      islandId: island.id,
      learningLang: payload.courseLang,
      explanationLang: payload.explanationLang,
      count: mission.questionCount,
      seed: payload.seed,
    });
    totalCount = qs.length;
    const byIdx = new Map<number, { choice: string; responseMs: number }>();
    for (const a of payload.answers ?? []) {
      if (Number.isInteger(a.index) && !byIdx.has(a.index)) {
        byIdx.set(a.index, { choice: a.choice.trim(), responseMs: Math.max(0, a.responseMs) });
      }
    }
    let combo = 0;
    qs.forEach((q, idx) => {
      const sub = byIdx.get(idx);
      if (sub && sub.choice === q.correctAnswer) {
        correctCount++;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        if (sub.responseMs > 0 && sub.responseMs <= 5000) fastCount++;
      } else {
        combo = 0;
      }
    });
  } else if (mission.mode === "listening") {
    const qs = buildListeningQuestions({
      islandId: island.id,
      learningLang: payload.courseLang,
      explanationLang: payload.explanationLang,
      count: mission.questionCount,
      seed: payload.seed,
    });
    totalCount = qs.length;
    const byIdx = new Map<number, { choice: string; responseMs: number }>();
    for (const a of payload.answers ?? []) {
      if (Number.isInteger(a.index) && !byIdx.has(a.index)) {
        byIdx.set(a.index, { choice: a.choice.trim(), responseMs: Math.max(0, a.responseMs) });
      }
    }
    let combo = 0;
    qs.forEach((q, idx) => {
      const sub = byIdx.get(idx);
      if (sub && sub.choice === q.correctAnswer) {
        correctCount++;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        if (sub.responseMs > 0 && sub.responseMs <= 5500) fastCount++;
      } else {
        combo = 0;
      }
    });
  } else if (mission.mode === "sentence_builder") {
    const tasks = buildSentenceTasks({
      islandId: island.id,
      learningLang: payload.courseLang,
      explanationLang: payload.explanationLang,
      count: mission.questionCount,
      seed: payload.seed,
    });
    totalCount = tasks.length;
    const byIdx = new Map<number, { choice: string; responseMs: number }>();
    for (const a of payload.answers ?? []) {
      if (Number.isInteger(a.index) && !byIdx.has(a.index)) {
        byIdx.set(a.index, { choice: a.choice.trim(), responseMs: Math.max(0, a.responseMs) });
      }
    }
    let combo = 0;
    tasks.forEach((t, idx) => {
      const sub = byIdx.get(idx);
      if (sub && sub.choice.replace(/\s+/g, " ") === t.targetSentence.replace(/\s+/g, " ")) {
        correctCount++;
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        if (sub.responseMs > 0 && sub.responseMs <= 12000) fastCount++;
      } else {
        combo = 0;
      }
    });
  } else if (mission.mode === "memory") {
    const pairs = buildMemoryPairs({
      islandId: island.id,
      learningLang: payload.courseLang,
      explanationLang: payload.explanationLang,
      count: mission.questionCount,
      seed: payload.seed,
    });
    totalCount = pairs.length;
    const mem = payload.memoryResult;
    const matched = Math.max(0, Math.min(pairs.length, mem?.pairsMatched ?? 0));
    const moves = Math.max(matched, mem?.moves ?? matched * 2);
    // High accuracy if matched all pairs cleanly in fewer moves
    if (matched >= pairs.length) {
      const extraMoves = Math.max(0, moves - pairs.length);
      correctCount = Math.max(1, pairs.length - Math.floor(extraMoves / Math.max(2, pairs.length)));
      if ((mem?.elapsedMs ?? 99999) <= pairs.length * 7000) fastCount = Math.min(pairs.length, 3);
      maxCombo = Math.min(pairs.length, correctCount);
    } else {
      correctCount = matched;
    }
  } else if (mission.mode === "speaking") {
    const tasks = buildSpeakingTasks({
      islandId: island.id,
      learningLang: payload.courseLang,
      explanationLang: payload.explanationLang,
      count: mission.questionCount,
      seed: payload.seed,
    });
    totalCount = tasks.length;
    const verified = Math.max(0, Math.min(tasks.length, payload.speakingResult?.verifiedCount ?? 0));
    correctCount = verified;
    maxCombo = verified;
  }

  const existingRec = allProgress.find(
    (r) =>
      r.courseLang === payload.courseLang &&
      r.islandId === island.id &&
      r.missionId === mission.id,
  );
  const previousBestStars = existingRec?.stars ?? 0;

  const reward = computeMissionReward({
    mission,
    correctCount,
    totalCount,
    fastCount,
    maxCombo,
    previousBestStars,
  });

  const bestStars = Math.max(previousBestStars, reward.stars);
  const bestScore = Math.max(existingRec?.bestScore ?? 0, reward.totalXp);
  const updatedProgressRec: MissionProgressRecord = {
    courseLang: payload.courseLang,
    islandId: island.id,
    missionId: mission.id,
    mode: mission.mode,
    stars: bestStars,
    bestScore,
    attempts: (existingRec?.attempts ?? 0) + 1,
    completedAt: reward.stars > 0 ? now.toISOString() : existingRec?.completedAt ?? null,
  };
  await store.upsertProgress(auth.user.id, updatedProgressRec);

  const refreshedProgress = await store.listProgress(auth.user.id);
  const totalStarsAcrossCourses = refreshedProgress.reduce((s, r) => s + r.stars, 0);

  const nextBaseProfile: PlayerGameProfile = {
    ...profile,
    xp: profile.xp + reward.totalXp,
    coins: profile.coins + reward.coinsEarned,
    level: computeWordQuestLevel(profile.xp + reward.totalXp),
  };

  const dailyResult = applyDailyAndAchievements({
    profile: nextBaseProfile,
    missionsCompletedDelta: reward.stars > 0 ? 1 : 0,
    correctDelta: correctCount,
    answeredDelta: totalCount,
    perfectDelta: reward.stars === 3 ? 1 : 0,
    multiplayerDelta: 0,
    comboSeen: maxCombo,
    bossDefeated: mission.mode === "boss" && reward.stars >= 2,
    totalStars: totalStarsAcrossCourses,
    now,
  });

  const achResult = await evaluateAndGrantAchievements({
    store,
    profile: dailyResult.updated,
    didMultiplayer: false,
  });

  const finalProfile = await store.upsertProfile({
    ...dailyResult.updated,
    coins: dailyResult.updated.coins + achResult.bonusCoins,
  });

  const allAchievements = await store.listAchievements(auth.user.id);

  return Response.json({
    ok: true,
    reward: {
      ...reward,
      dailyBonusXp: dailyResult.dailyBonusXp,
      dailyBonusCoins: dailyResult.dailyBonusCoins,
      newlyClaimedDaily: dailyResult.newlyClaimedDaily,
      newlyUnlockedAchievements: achResult.unlocked,
    },
    profile: finalProfile,
    progress: refreshedProgress.filter((p) => p.courseLang === payload.courseLang),
    achievements: allAchievements,
  });
}

// ---- Multiplayer Endpoints ----

const COUNTDOWN_MS = 3200;
const MATCH_TIMEOUT_MS = 180_000;

async function syncMatchLifecycle(
  match: StoredMatchRecord,
  players: StoredMatchPlayer[],
  store: WordQuestStoreAdapter,
  now: Date,
): Promise<{ match: StoredMatchRecord; players: StoredMatchPlayer[] }> {
  let current = match;
  if (current.status === "countdown" && current.countdownStartedAt) {
    const elapsed = now.getTime() - new Date(current.countdownStartedAt).getTime();
    if (elapsed >= COUNTDOWN_MS) {
      current = await store.updateMatch(current.id, {
        status: "active",
        startedAt: now.toISOString(),
      });
    }
  }

  if (current.status === "active") {
    const allFinished =
      players.length > 0 && players.every((p) => p.answeredCount >= current.questionCount);
    const expired =
      current.startedAt !== null &&
      now.getTime() - new Date(current.startedAt).getTime() >= MATCH_TIMEOUT_MS;
    if (allFinished || expired) {
      const sorted = [...players].sort(
        (a, b) =>
          b.score - a.score ||
          b.correctCount - a.correctCount ||
          (a.finishedAt ?? "9").localeCompare(b.finishedAt ?? "9"),
      );
      const winner = sorted[0]?.userId ?? null;
      current = await store.updateMatch(current.id, {
        status: "finished",
        finishedAt: now.toISOString(),
        winnerUserId: winner,
      });
    }
  }

  return { match: current, players };
}

async function claimMatchRewardsForPlayer(params: {
  match: StoredMatchRecord;
  player: StoredMatchPlayer;
  store: WordQuestStoreAdapter;
  now: Date;
}): Promise<PlayerGameProfile | null> {
  if (params.match.status !== "finished" || params.player.rewardClaimed) {
    return null;
  }
  await params.store.upsertMatchPlayer({
    ...params.player,
    rewardClaimed: true,
  });

  const existing = await params.store.getProfile(params.player.userId);
  const baseProfile: PlayerGameProfile =
    existing ?? {
      ownerId: params.player.userId,
      displayName: params.player.displayName,
      avatarBadge: params.player.avatarBadge,
      xp: 0,
      coins: 0,
      level: 1,
      stars: 0,
      streak: 0,
      lastPlayedDate: null,
      dailyMissionsCompleted: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      bestCombo: 0,
      bossesDefeated: 0,
      selectedIsland: "welcome_island",
      dailyState: {
        date: todayIsoDate(params.now),
        missionsDone: 0,
        correctDone: 0,
        multiplayerDone: 0,
        perfectDone: 0,
        claimedIds: [],
      },
    };

  const isWinner = params.match.winnerUserId === params.player.userId;
  const xpGain = Math.max(20, Math.round(params.player.score / 15)) + (isWinner ? 35 : 10);
  const coinsGain = Math.max(10, params.player.correctCount * 4) + (isWinner ? 25 : 5);

  const dailyResult = applyDailyAndAchievements({
    profile: {
      ...baseProfile,
      xp: baseProfile.xp + xpGain,
      coins: baseProfile.coins + coinsGain,
      level: computeWordQuestLevel(baseProfile.xp + xpGain),
    },
    missionsCompletedDelta: 1,
    correctDelta: params.player.correctCount,
    answeredDelta: params.player.answeredCount,
    perfectDelta: params.player.correctCount >= params.match.questionCount ? 1 : 0,
    multiplayerDelta: 1,
    comboSeen: params.player.bestStreak,
    bossDefeated: false,
    totalStars: baseProfile.stars,
    now: params.now,
  });

  const achResult = await evaluateAndGrantAchievements({
    store: params.store,
    profile: dailyResult.updated,
    didMultiplayer: true,
  });

  return params.store.upsertProfile({
    ...dailyResult.updated,
    coins: dailyResult.updated.coins + achResult.bonusCoins,
  });
}

export async function handleWordQuestMatchesGet(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const rows = await store.listUserMatches(auth.user.id);
  return Response.json({
    ok: true,
    matches: rows.map(({ match, players }) => ({
      id: match.id,
      inviteCode: match.inviteCode,
      hostId: match.hostId,
      learningLang: match.learningLang,
      explanationLang: match.explanationLang,
      islandId: match.islandId,
      status: match.status,
      questionCount: match.questionCount,
      maxPlayers: match.maxPlayers,
      winnerUserId: match.winnerUserId,
      createdAt: match.createdAt,
      players: players.map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        avatarBadge: p.avatarBadge,
        score: p.score,
        isReady: p.isReady,
        answeredCount: p.answeredCount,
      })),
    })),
  });
}

export async function handleWordQuestCreateMatchPost(
  request: Request,
  body: {
    learningLang: Lang;
    explanationLang: Lang;
    islandId: IslandId;
    questionCount?: number;
    maxPlayers?: number;
    displayName?: string;
    rematchFromId?: string;
  },
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const now = deps?.now?.() ?? new Date();
  const profile = await ensurePlayerProfile(auth.user, store, now);
  const count = Math.max(4, Math.min(10, body.questionCount ?? 6));
  const maxPlayers = Math.max(2, Math.min(4, body.maxPlayers ?? 4));

  let inviteCode = generateSecureInviteCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const clash = await store.getMatchByInviteCode(inviteCode);
    if (!clash) break;
    inviteCode = generateSecureInviteCode();
  }

  const seed = `${inviteCode}:${now.getTime()}:${randomBytes(4).toString("hex")}`;
  const bank = buildMultiplayerQuestionBank({
    islandId: body.islandId,
    learningLang: body.learningLang,
    explanationLang: body.explanationLang,
    count,
    seed,
  });

  const match = await store.createMatch({
    hostId: auth.user.id,
    hostDisplayName: (body.displayName?.trim() || profile.displayName).slice(0, 32),
    hostAvatarBadge: profile.avatarBadge,
    inviteCode,
    learningLang: body.learningLang,
    explanationLang: body.explanationLang,
    islandId: body.islandId,
    prompts: bank.prompts,
    answerKeys: bank.answerKeys,
    maxPlayers,
    rematchFromId: body.rematchFromId ?? null,
  });

  const players = await store.listMatchPlayers(match.id);
  return Response.json({ ok: true, match, players }, { status: 201 });
}

export async function handleWordQuestJoinMatchPost(
  request: Request,
  body: { inviteCode: string; displayName?: string },
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const now = deps?.now?.() ?? new Date();
  const profile = await ensurePlayerProfile(auth.user, store, now);
  const normalizedCode = normalizeInviteCode(body.inviteCode);
  const match = await store.getMatchByInviteCode(normalizedCode);
  if (!match) {
    return Response.json(
      { ok: false, error: "match_not_found", message: "Challenge invite code not found." },
      { status: 404 },
    );
  }

  const players = await store.listMatchPlayers(match.id);
  const alreadyJoined = players.find((p) => p.userId === auth.user.id);
  if (alreadyJoined) {
    return Response.json({ ok: true, match, players });
  }

  if (match.status !== "waiting") {
    return Response.json(
      { ok: false, error: "match_already_started", message: "Match is no longer accepting new players." },
      { status: 409 },
    );
  }
  if (players.length >= match.maxPlayers) {
    return Response.json(
      { ok: false, error: "match_full", message: "Match room is already full." },
      { status: 409 },
    );
  }

  await store.upsertMatchPlayer({
    id: randomUUID(),
    matchId: match.id,
    userId: auth.user.id,
    displayName: (body.displayName?.trim() || profile.displayName).slice(0, 32),
    avatarBadge: profile.avatarBadge,
    isReady: true,
    score: 0,
    correctCount: 0,
    streak: 0,
    bestStreak: 0,
    answeredCount: 0,
    finishedAt: null,
    rewardClaimed: false,
    joinedAt: now.toISOString(),
  });

  const updatedPlayers = await store.listMatchPlayers(match.id);
  return Response.json({ ok: true, match, players: updatedPlayers });
}

export async function handleWordQuestMatchDetailGet(
  request: Request,
  matchId: string,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const now = deps?.now?.() ?? new Date();
  const rawMatch = await store.getMatchById(matchId);
  if (!rawMatch) {
    return Response.json({ ok: false, error: "not_found", message: "Match not found." }, { status: 404 });
  }

  const rawPlayers = await store.listMatchPlayers(matchId);
  const caller = rawPlayers.find((p) => p.userId === auth.user.id);
  if (!caller && rawMatch.hostId !== auth.user.id) {
    return Response.json({ ok: false, error: "forbidden", message: "Not a participant of this match." }, { status: 403 });
  }

  const synced = await syncMatchLifecycle(rawMatch, rawPlayers, store, now);
  if (synced.match.status === "finished" && caller && !caller.rewardClaimed) {
    await claimMatchRewardsForPlayer({
      match: synced.match,
      player: caller,
      store,
      now,
    });
  }

  const myAnswers = await store.listMatchAnswersForUser(matchId, auth.user.id);
  const keys = synced.match.status === "finished" ? await store.getMatchKeys(matchId) : null;

  return Response.json({
    ok: true,
    match: synced.match,
    players: await store.listMatchPlayers(matchId),
    myAnswers,
    answerReview: keys,
    serverTimeMs: now.getTime(),
  });
}

export async function handleWordQuestMatchActionPost(
  request: Request,
  matchId: string,
  body:
    | { action: "ready"; isReady: boolean }
    | { action: "start" }
    | { action: "answer"; questionIndex: number; selectedChoice: string; responseMs: number }
    | { action: "rematch" },
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const auth = await requireWordQuestUser(request, deps);
  if (!auth.ok) return Response.json(auth, { status: auth.status });

  const store = getStore(deps);
  const now = deps?.now?.() ?? new Date();
  const rawMatch = await store.getMatchById(matchId);
  if (!rawMatch) {
    return Response.json({ ok: false, error: "not_found", message: "Match not found." }, { status: 404 });
  }

  const rawPlayers = await store.listMatchPlayers(matchId);
  const caller = rawPlayers.find((p) => p.userId === auth.user.id);
  if (!caller) {
    return Response.json({ ok: false, error: "forbidden", message: "Not a participant of this match." }, { status: 403 });
  }

  if (body.action === "ready") {
    if (rawMatch.status !== "waiting") {
      return Response.json({ ok: false, error: "invalid_state", message: "Match already started." }, { status: 409 });
    }
    const updatedPlayer = await store.upsertMatchPlayer({
      ...caller,
      isReady: Boolean(body.isReady),
    });
    return Response.json({ ok: true, player: updatedPlayer, players: await store.listMatchPlayers(matchId) });
  }

  if (body.action === "start") {
    if (rawMatch.hostId !== auth.user.id) {
      return Response.json({ ok: false, error: "forbidden", message: "Only the challenge host can start." }, { status: 403 });
    }
    if (rawMatch.status !== "waiting") {
      return Response.json({ ok: true, match: rawMatch, players: rawPlayers });
    }
    if (rawPlayers.length < 2) {
      return Response.json(
        { ok: false, error: "need_opponent", message: "At least 2 players are needed to begin." },
        { status: 400 },
      );
    }
    const updated = await store.updateMatch(matchId, {
      status: "countdown",
      countdownStartedAt: now.toISOString(),
    });
    return Response.json({ ok: true, match: updated, players: rawPlayers });
  }

  if (body.action === "answer") {
    const synced = await syncMatchLifecycle(rawMatch, rawPlayers, store, now);
    // Allow answering if countdown has elapsed >= 2500ms to prevent slight client/server skew rejection
    if (synced.match.status === "countdown" && synced.match.countdownStartedAt) {
      const elapsed = now.getTime() - new Date(synced.match.countdownStartedAt).getTime();
      if (elapsed >= 2500) {
        synced.match = await store.updateMatch(matchId, {
          status: "active",
          startedAt: now.toISOString(),
        });
      }
    }

    if (synced.match.status !== "active") {
      return Response.json(
        { ok: false, error: "match_not_active", message: "Match is not active for answers." },
        { status: 409 },
      );
    }

    const keys = await store.getMatchKeys(matchId);
    if (!keys || body.questionIndex < 0 || body.questionIndex >= synced.match.questionCount) {
      return Response.json({ ok: false, error: "invalid_question", message: "Invalid question index." }, { status: 400 });
    }
    const keyItem = keys.find((k) => k.index === body.questionIndex);
    if (!keyItem) {
      return Response.json({ ok: false, error: "invalid_question", message: "Question key missing." }, { status: 400 });
    }

    const safeChoice = body.selectedChoice.trim().slice(0, 240);
    const safeMs = Math.max(200, Math.min(600_000, Math.round(body.responseMs)));
    const isCorrect = safeChoice === keyItem.correctChoice;
    const { points, nextStreak } = computeMatchAnswerPoints({
      isCorrect,
      responseMs: safeMs,
      currentStreak: caller.streak,
    });

    // Unique (match_id, user_id, question_index) guarantees idempotency and opponent isolation
    const inserted = await store.insertMatchAnswer({
      matchId,
      userId: auth.user.id,
      questionIndex: body.questionIndex,
      selectedChoice: safeChoice,
      isCorrect,
      responseMs: safeMs,
      pointsAwarded: points,
    });

    if (!inserted.inserted) {
      const feedback: MultiplayerAnswerFeedback = {
        questionIndex: body.questionIndex,
        isCorrect: inserted.record.isCorrect,
        correctChoice: keyItem.correctChoice,
        explanation: keyItem.explanation,
        pointsAwarded: inserted.record.pointsAwarded,
      };
      return Response.json({
        ok: true,
        duplicate: true,
        feedback,
        match: synced.match,
        players: await store.listMatchPlayers(matchId),
      });
    }

    const nextAnsweredCount = caller.answeredCount + 1;
    const finishedSelf = nextAnsweredCount >= synced.match.questionCount;
    const updatedPlayer = await store.upsertMatchPlayer({
      ...caller,
      score: caller.score + points,
      correctCount: caller.correctCount + (isCorrect ? 1 : 0),
      streak: nextStreak,
      bestStreak: Math.max(caller.bestStreak, nextStreak),
      answeredCount: nextAnsweredCount,
      finishedAt: finishedSelf ? now.toISOString() : caller.finishedAt,
    });

    const allPlayersAfter = await store.listMatchPlayers(matchId);
    const afterSync = await syncMatchLifecycle(synced.match, allPlayersAfter, store, now);

    let updatedProfile: PlayerGameProfile | null = null;
    if (afterSync.match.status === "finished") {
      for (const p of afterSync.players) {
        if (!p.rewardClaimed) {
          const prof = await claimMatchRewardsForPlayer({
            match: afterSync.match,
            player: p,
            store,
            now,
          });
          if (p.userId === auth.user.id && prof) updatedProfile = prof;
        }
      }
    }

    const feedback: MultiplayerAnswerFeedback = {
      questionIndex: body.questionIndex,
      isCorrect,
      correctChoice: keyItem.correctChoice,
      explanation: keyItem.explanation,
      pointsAwarded: points,
    };

    return Response.json({
      ok: true,
      feedback,
      player: updatedPlayer,
      match: afterSync.match,
      players: await store.listMatchPlayers(matchId),
      ...(updatedProfile ? { profile: updatedProfile } : {}),
    });
  }

  // action === "rematch"
  if (rawMatch.nextMatchId) {
    const existingNext = await store.getMatchById(rawMatch.nextMatchId);
    if (existingNext) {
      // Join the caller if not yet joined
      const nextPlayers = await store.listMatchPlayers(existingNext.id);
      if (!nextPlayers.some((p) => p.userId === auth.user.id) && existingNext.status === "waiting") {
        await store.upsertMatchPlayer({
          id: randomUUID(),
          matchId: existingNext.id,
          userId: auth.user.id,
          displayName: caller.displayName,
          avatarBadge: caller.avatarBadge,
          isReady: true,
          score: 0,
          correctCount: 0,
          streak: 0,
          bestStreak: 0,
          answeredCount: 0,
          finishedAt: null,
          rewardClaimed: false,
          joinedAt: now.toISOString(),
        });
      }
      return Response.json({
        ok: true,
        match: existingNext,
        players: await store.listMatchPlayers(existingNext.id),
      });
    }
  }

  let newCode = generateSecureInviteCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const clash = await store.getMatchByInviteCode(newCode);
    if (!clash) break;
    newCode = generateSecureInviteCode();
  }
  const seed = `${newCode}:rematch:${now.getTime()}`;
  const bank = buildMultiplayerQuestionBank({
    islandId: rawMatch.islandId,
    learningLang: rawMatch.learningLang,
    explanationLang: rawMatch.explanationLang,
    count: rawMatch.questionCount,
    seed,
  });

  const nextMatch = await store.createMatch({
    hostId: auth.user.id,
    hostDisplayName: caller.displayName,
    hostAvatarBadge: caller.avatarBadge,
    inviteCode: newCode,
    learningLang: rawMatch.learningLang,
    explanationLang: rawMatch.explanationLang,
    islandId: rawMatch.islandId,
    prompts: bank.prompts,
    answerKeys: bank.answerKeys,
    maxPlayers: rawMatch.maxPlayers,
    rematchFromId: rawMatch.id,
  });

  await store.updateMatch(rawMatch.id, { nextMatchId: nextMatch.id });
  return Response.json({
    ok: true,
    match: nextMatch,
    players: await store.listMatchPlayers(nextMatch.id),
  });
}
