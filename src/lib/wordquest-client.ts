// Authenticated client transport for WordQuest + Guest Single-Player localStorage fallback + Realtime hook.
// Multiplayer ALWAYS uses verified server endpoints (never mocked locally).
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Lang } from "./text";
import {
  ACHIEVEMENTS,
  computeMissionReward,
  computeWordQuestLevel,
  createGuestGameProfile,
  DAILY_MISSIONS,
  getMission,
  type IslandId,
  type LeaderboardEntry,
  type MissionProgressRecord,
  type MultiplayerAnswerFeedback,
  type MultiplayerPublicQuestion,
  type PlayerGameProfile,
  type UnlockedAchievementRecord,
} from "./wordquest";

const GUEST_STORAGE_KEY = "lv.wordquest.guest.v1";

export type WordQuestDashboardData = {
  profile: PlayerGameProfile;
  progress: MissionProgressRecord[];
  achievements: UnlockedAchievementRecord[];
  leaderboard: LeaderboardEntry[];
  recentMatches: Array<{
    id: string;
    inviteCode: string;
    islandId: IslandId;
    learningLang: Lang;
    explanationLang: Lang;
    status: "waiting" | "countdown" | "active" | "finished" | "cancelled";
    playerCount: number;
    createdAt: string;
  }>;
  persistenceMode: "supabase" | "guest_local";
};

export type MultiplayerMatchSnapshot = {
  match: {
    id: string;
    inviteCode: string;
    hostId: string;
    learningLang: Lang;
    explanationLang: Lang;
    islandId: IslandId;
    status: "waiting" | "countdown" | "active" | "finished" | "cancelled";
    questionPrompts: MultiplayerPublicQuestion[];
    questionCount: number;
    maxPlayers: number;
    countdownStartedAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    winnerUserId: string | null;
    nextMatchId: string | null;
  };
  players: Array<{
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
  }>;
  myAnswers: Array<{
    questionIndex: number;
    selectedChoice: string;
    isCorrect: boolean;
    pointsAwarded: number;
  }>;
  answerReview: Array<{
    index: number;
    correctChoice: string;
    explanation: string;
  }> | null;
  serverTimeMs: number;
};

async function getBearerToken(forceRefresh = false): Promise<string | null> {
  try {
    if (forceRefresh) {
      const { data } = await supabase.auth.refreshSession();
      if (data.session?.access_token) return data.session.access_token;
    }
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 12000): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

async function authFetch<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string; message?: string }> {
  let token = await getBearerToken(false);
  if (!token) {
    return { ok: false, status: 401, error: "unauthorized", message: "Sign in required" };
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (init?.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    try {
      const res = await fetchWithTimeout(url, { ...init, headers }, 12000);
      if (res.status === 401 && attempt === 0) {
        const refreshed = await getBearerToken(true);
        if (refreshed) {
          token = refreshed;
          continue;
        }
      }
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt === 0) {
        await new Promise((r) => globalThis.setTimeout(r, 400));
        continue;
      }
      const json = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string; message?: string };
      if (!res.ok || json.ok === false) {
        return {
          ok: false,
          status: res.status,
          error: json.error ?? "request_failed",
          ...(json.message ? { message: json.message } : {}),
        };
      }
      return { ok: true, data: json };
    } catch (err) {
      if (attempt === 0) {
        await new Promise((r) => globalThis.setTimeout(r, 400));
        continue;
      }
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      return {
        ok: false,
        status: isAbort ? 408 : 0,
        error: isAbort ? "timeout" : "network_error",
        message: isAbort ? "Request timed out" : "Network connection dropped",
      };
    }
  }
  return { ok: false, status: 0, error: "network_error", message: "Network connection dropped" };
}

type GuestState = {
  profile: PlayerGameProfile;
  progress: MissionProgressRecord[];
  achievements: UnlockedAchievementRecord[];
};

function readGuestState(): GuestState {
  if (typeof window === "undefined") {
    return { profile: createGuestGameProfile(), progress: [], achievements: [] };
  }
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return { profile: createGuestGameProfile(), progress: [], achievements: [] };
    const parsed = JSON.parse(raw) as Partial<GuestState>;
    return {
      profile: parsed.profile ?? createGuestGameProfile(),
      progress: Array.isArray(parsed.progress) ? parsed.progress : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
    };
  } catch {
    return { profile: createGuestGameProfile(), progress: [], achievements: [] };
  }
}

function writeGuestState(state: GuestState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchWordQuestDashboard(courseLang: Lang): Promise<WordQuestDashboardData> {
  const res = await authFetch<{
    profile: PlayerGameProfile;
    progress: MissionProgressRecord[];
    achievements: UnlockedAchievementRecord[];
    leaderboard: LeaderboardEntry[];
    recentMatches: WordQuestDashboardData["recentMatches"];
  }>(`/api/games/wordquest/profile?course=${encodeURIComponent(courseLang)}`);

  if (res.ok) {
    return {
      profile: res.data.profile,
      progress: res.data.progress,
      achievements: res.data.achievements,
      leaderboard: res.data.leaderboard,
      recentMatches: res.data.recentMatches,
      persistenceMode: "supabase",
    };
  }

  const guest = readGuestState();
  return {
    profile: guest.profile,
    progress: guest.progress.filter((p) => p.courseLang === courseLang),
    achievements: guest.achievements,
    leaderboard: [
      {
        rank: 1,
        displayName: guest.profile.displayName,
        avatarBadge: guest.profile.avatarBadge,
        level: guest.profile.level,
        xp: guest.profile.xp,
        stars: guest.profile.stars,
        streak: guest.profile.streak,
        isSelf: true,
      },
    ],
    recentMatches: [],
    persistenceMode: "guest_local",
  };
}

export async function saveWordQuestProfile(patch: {
  displayName?: string;
  avatarBadge?: string;
  selectedIsland?: IslandId;
}): Promise<PlayerGameProfile | null> {
  const res = await authFetch<{ profile: PlayerGameProfile }>("/api/games/wordquest/profile", {
    method: "POST",
    body: JSON.stringify(patch),
  });
  if (res.ok) return res.data.profile;

  const guest = readGuestState();
  const next: GuestState = {
    ...guest,
    profile: {
      ...guest.profile,
      ...(patch.displayName ? { displayName: patch.displayName.slice(0, 32) } : {}),
      ...(patch.avatarBadge ? { avatarBadge: patch.avatarBadge } : {}),
      ...(patch.selectedIsland ? { selectedIsland: patch.selectedIsland } : {}),
    },
  };
  writeGuestState(next);
  return next.profile;
}

export type SubmitMissionClientPayload = {
  missionId: string;
  courseLang: Lang;
  explanationLang: Lang;
  seed: string;
  answers?: Array<{ index: number; choice: string; responseMs: number }>;
  memoryResult?: { pairsMatched: number; moves: number; elapsedMs: number };
  speakingResult?: { verifiedCount: number; totalCount: number };
  /** Only used if guest mode is active without Supabase session */
  localSummaryFallback: {
    correctCount: number;
    totalCount: number;
    fastCount: number;
    maxCombo: number;
  };
};

export type MissionCompletionResponse = {
  reward: ReturnType<typeof computeMissionReward> & {
    dailyBonusXp: number;
    dailyBonusCoins: number;
    newlyClaimedDaily: string[];
    newlyUnlockedAchievements: UnlockedAchievementRecord[];
  };
  profile: PlayerGameProfile;
  progress: MissionProgressRecord[];
  achievements: UnlockedAchievementRecord[];
  persistenceMode: "supabase" | "guest_local";
};

export async function submitWordQuestMission(
  payload: SubmitMissionClientPayload,
): Promise<MissionCompletionResponse> {
  const res = await authFetch<{
    reward: MissionCompletionResponse["reward"];
    profile: PlayerGameProfile;
    progress: MissionProgressRecord[];
    achievements: UnlockedAchievementRecord[];
  }>("/api/games/wordquest/mission", {
    method: "POST",
    body: JSON.stringify({
      missionId: payload.missionId,
      courseLang: payload.courseLang,
      explanationLang: payload.explanationLang,
      seed: payload.seed,
      ...(payload.answers ? { answers: payload.answers } : {}),
      ...(payload.memoryResult ? { memoryResult: payload.memoryResult } : {}),
      ...(payload.speakingResult ? { speakingResult: payload.speakingResult } : {}),
    }),
  });

  if (res.ok) {
    return {
      reward: res.data.reward,
      profile: res.data.profile,
      progress: res.data.progress,
      achievements: res.data.achievements,
      persistenceMode: "supabase",
    };
  }

  // Guest fallback (localStorage) for single player only when unauthenticated/offline
  const guest = readGuestState();
  const { island, mission } = getMission(payload.missionId);
  const existing = guest.progress.find(
    (p) =>
      p.courseLang === payload.courseLang &&
      p.islandId === island.id &&
      p.missionId === mission.id,
  );
  const reward = computeMissionReward({
    mission,
    correctCount: payload.localSummaryFallback.correctCount,
    totalCount: payload.localSummaryFallback.totalCount,
    fastCount: payload.localSummaryFallback.fastCount,
    maxCombo: payload.localSummaryFallback.maxCombo,
    previousBestStars: existing?.stars ?? 0,
  });

  const bestStars = Math.max(existing?.stars ?? 0, reward.stars);
  const nextProgress = guest.progress.filter(
    (p) =>
      !(
        p.courseLang === payload.courseLang &&
        p.islandId === island.id &&
        p.missionId === mission.id
      ),
  );
  nextProgress.push({
    courseLang: payload.courseLang,
    islandId: island.id,
    missionId: mission.id,
    mode: mission.mode,
    stars: bestStars,
    bestScore: Math.max(existing?.bestScore ?? 0, reward.totalXp),
    attempts: (existing?.attempts ?? 0) + 1,
    completedAt: reward.stars > 0 ? new Date().toISOString() : existing?.completedAt ?? null,
  });

  const todayStr = new Date().toISOString().slice(0, 10);
  const totalStars = nextProgress.reduce((s, r) => s + r.stars, 0);
  const prevDaily = guest.profile.dailyState.date === todayStr
    ? guest.profile.dailyState
    : { date: todayStr, missionsDone: 0, correctDone: 0, multiplayerDone: 0, perfectDone: 0, claimedIds: [] };

  const nextDaily = {
    ...prevDaily,
    missionsDone: prevDaily.missionsDone + (reward.stars > 0 ? 1 : 0),
    correctDone: prevDaily.correctDone + payload.localSummaryFallback.correctCount,
    perfectDone: prevDaily.perfectDone + (reward.stars === 3 ? 1 : 0),
  };

  let dailyBonusXp = 0;
  let dailyBonusCoins = 0;
  const newlyClaimedDaily: string[] = [];
  for (const spec of DAILY_MISSIONS) {
    if (nextDaily.claimedIds.includes(spec.id)) continue;
    const v =
      spec.metric === "missions"
        ? nextDaily.missionsDone
        : spec.metric === "correct"
          ? nextDaily.correctDone
          : nextDaily.perfectDone;
    if (v >= spec.target) {
      nextDaily.claimedIds.push(spec.id);
      newlyClaimedDaily.push(spec.id);
      dailyBonusXp += spec.rewardXp;
      dailyBonusCoins += spec.rewardCoins;
    }
  }

  const nextXp = guest.profile.xp + reward.totalXp + dailyBonusXp;
  const nextProfile: PlayerGameProfile = {
    ...guest.profile,
    xp: nextXp,
    coins: guest.profile.coins + reward.coinsEarned + dailyBonusCoins,
    level: computeWordQuestLevel(nextXp),
    stars: totalStars,
    streak: Math.max(1, guest.profile.streak),
    lastPlayedDate: todayStr,
    dailyMissionsCompleted: guest.profile.dailyMissionsCompleted + newlyClaimedDaily.length,
    totalCorrect: guest.profile.totalCorrect + payload.localSummaryFallback.correctCount,
    totalAnswered: guest.profile.totalAnswered + payload.localSummaryFallback.totalCount,
    bestCombo: Math.max(guest.profile.bestCombo, payload.localSummaryFallback.maxCombo),
    bossesDefeated: guest.profile.bossesDefeated + (mission.mode === "boss" && reward.stars >= 2 ? 1 : 0),
    dailyState: nextDaily,
  };

  const newlyUnlockedAchievements: UnlockedAchievementRecord[] = [];
  const nextAchievements = [...guest.achievements];
  for (const ach of ACHIEVEMENTS) {
    if (nextAchievements.some((a) => a.achievementId === ach.id)) continue;
    const met =
      (ach.id === "first_steps" && nextProfile.totalAnswered > 0) ||
      (ach.id === "star_collector" && nextProfile.stars >= 10) ||
      (ach.id === "combo_master" && nextProfile.bestCombo >= 5) ||
      (ach.id === "boss_slayer" && nextProfile.bossesDefeated >= 1) ||
      (ach.id === "streak_3" && nextProfile.streak >= 3);
    if (met) {
      const rec = { achievementId: ach.id, rewardCoins: ach.rewardCoins, unlockedAt: new Date().toISOString() };
      nextAchievements.push(rec);
      newlyUnlockedAchievements.push(rec);
      nextProfile.coins += ach.rewardCoins;
    }
  }

  writeGuestState({ profile: nextProfile, progress: nextProgress, achievements: nextAchievements });

  return {
    reward: {
      ...reward,
      dailyBonusXp,
      dailyBonusCoins,
      newlyClaimedDaily,
      newlyUnlockedAchievements,
    },
    profile: nextProfile,
    progress: nextProgress.filter((p) => p.courseLang === payload.courseLang),
    achievements: nextAchievements,
    persistenceMode: "guest_local",
  };
}

// ---- Real Multiplayer Client API ----

export async function createMultiplayerChallenge(params: {
  learningLang: Lang;
  explanationLang: Lang;
  islandId: IslandId;
  questionCount?: number;
  displayName?: string;
}) {
  return authFetch<{
    match: MultiplayerMatchSnapshot["match"];
    players: MultiplayerMatchSnapshot["players"];
  }>("/api/games/wordquest/matches", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function joinMultiplayerChallenge(params: { inviteCode: string; displayName?: string }) {
  return authFetch<{
    match: MultiplayerMatchSnapshot["match"];
    players: MultiplayerMatchSnapshot["players"];
  }>("/api/games/wordquest/matches/join", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function fetchMultiplayerMatch(matchId: string) {
  return authFetch<MultiplayerMatchSnapshot>(`/api/games/wordquest/matches/${encodeURIComponent(matchId)}`);
}

export async function sendMultiplayerAction(
  matchId: string,
  payload:
    | { action: "ready"; isReady: boolean }
    | { action: "start" }
    | { action: "answer"; questionIndex: number; selectedChoice: string; responseMs: number }
    | { action: "rematch" },
) {
  return authFetch<{
    feedback?: MultiplayerAnswerFeedback;
    match?: MultiplayerMatchSnapshot["match"];
    players?: MultiplayerMatchSnapshot["players"];
    profile?: PlayerGameProfile;
  }>(`/api/games/wordquest/matches/${encodeURIComponent(matchId)}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/**
 * Real-time match synchronization via Supabase Realtime (`postgres_changes` on `game_matches` & `game_match_players`)
 * with self-healing exponential-backoff reconnection, online/visibility recovery, and adaptive polling fallback.
 */
export function useMultiplayerMatchSync(matchId: string | null) {
  const [snapshot, setSnapshot] = useState<MultiplayerMatchSnapshot | null>(null);
  const [syncMode, setSyncMode] = useState<"realtime" | "polling">("polling");
  const [error, setError] = useState<string | null>(null);
  const [reconnectNonce, setReconnectNonce] = useState(0);

  useEffect(() => {
    if (!matchId) {
      setSnapshot(null);
      setError(null);
      return;
    }

    let disposed = false;
    let pollTimer: number | undefined;
    let debounceTimer: number | undefined;
    let reconnectTimer: number | undefined;
    let inFlight = false;
    let requestSeq = 0;
    let latestStatus: MultiplayerMatchSnapshot["match"]["status"] = "waiting";
    let retryAttempt = 0;
    let activeChannel: ReturnType<typeof supabase.channel> | null = null;

    const refresh = async () => {
      if (disposed || inFlight) return;
      inFlight = true;
      const mySeq = ++requestSeq;
      try {
        const res = await fetchMultiplayerMatch(matchId);
        if (disposed || mySeq !== requestSeq) return;
        if (res.ok) {
          latestStatus = res.data.match.status;
          setSnapshot(res.data);
          setError(null);
        } else {
          setError(res.message ?? res.error);
        }
      } finally {
        inFlight = false;
      }
    };

    void refresh();

    const bump = () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void refresh();
      }, 100);
    };

    const bindChannel = () => {
      if (disposed) return;
      if (activeChannel) {
        const prev = activeChannel;
        activeChannel = null;
        void supabase.removeChannel(prev);
      }

      const ch = supabase
        .channel(`wq-match-${matchId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "game_matches", filter: `id=eq.${matchId}` },
          bump,
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "game_match_players", filter: `match_id=eq.${matchId}` },
          bump,
        );

      activeChannel = ch;

      ch.subscribe((status) => {
        if (disposed || activeChannel !== ch) return;
        if (status === "SUBSCRIBED") {
          retryAttempt = 0;
          setSyncMode("realtime");
          void refresh();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setSyncMode("polling");
          window.clearTimeout(reconnectTimer);
          const delayMs = Math.min(15000, 1200 * Math.pow(1.7, retryAttempt));
          retryAttempt += 1;
          reconnectTimer = window.setTimeout(() => {
            if (!disposed) bindChannel();
          }, delayMs);
        }
      });
    };

    bindChannel();

    const schedulePoll = () => {
      const intervalMs =
        latestStatus === "active" || latestStatus === "countdown"
          ? 1400
          : latestStatus === "finished" || latestStatus === "cancelled"
            ? 5500
            : 2200;
      pollTimer = window.setTimeout(async () => {
        if (disposed) return;
        if (typeof document === "undefined" || document.visibilityState !== "hidden") {
          await refresh();
        }
        if (!disposed) schedulePoll();
      }, intervalMs);
    };
    schedulePoll();

    const handleResume = () => {
      if (disposed) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      retryAttempt = 0;
      void refresh();
      bindChannel();
    };

    window.addEventListener("online", handleResume);
    document.addEventListener("visibilitychange", handleResume);

    return () => {
      disposed = true;
      window.clearTimeout(pollTimer);
      window.clearTimeout(debounceTimer);
      window.clearTimeout(reconnectTimer);
      window.removeEventListener("online", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
      if (activeChannel) {
        const ch = activeChannel;
        activeChannel = null;
        void supabase.removeChannel(ch);
      }
    };
  }, [matchId, reconnectNonce]);

  const reconnect = () => setReconnectNonce((n) => n + 1);

  return { snapshot, setSnapshot, syncMode, error, reconnect };
}
