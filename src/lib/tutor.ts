// AI Tutor With Learning Memory: structured minimal learning memory store,
// resumable session lifecycle, retention & deletion semantics, and prompt-safe memory selection.
import { useSyncExternalStore } from "react";
import type { Lang } from "./text";

export type TutorMode =
  | "free_conversation"
  | "guided"
  | "roleplay"
  | "vocabulary"
  | "grammar"
  | "exam_prep";

export type RoleplayScenarioId =
  | "cafe"
  | "market"
  | "directions"
  | "doctor"
  | "travel"
  | "work"
  | "interview"
  | "study";

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type CorrectionPreference = "immediate" | "after_response" | "on_request";

export type CorrectionCategory = "grammar" | "vocabulary" | "spelling" | "register" | "style";

export type TutorMemoryCategory =
  | "goal"
  | "topic"
  | "vocab_pattern"
  | "grammar_pattern"
  | "session_note";

export type TutorMemoryOrigin = "user_profile" | "explicit_saved" | "inferred_observation";

export type FeedbackReason =
  | "inaccurate_grammar"
  | "wrong_translation"
  | "too_complex"
  | "unsafe_or_harmful"
  | "other";

export type StructuredCorrection = {
  original: string;
  suggested: string;
  reason: string;
  naturalAlternative: string;
  category: CorrectionCategory;
};

export type TutorVocabSuggestion = {
  word: string;
  meaning: string;
  note?: string;
  example?: string;
};

export type TutorMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  mode: TutorMode;
  corrections?: StructuredCorrection[];
  tip?: string;
  nativeGloss?: string;
  selfCorrectionPrompt?: string;
  vocabSuggestions?: TutorVocabSuggestion[];
  reported?: boolean;
  safetyNotice?: boolean;
  incomplete?: boolean;
};

export type TutorPracticeTask = {
  id: string;
  title: string;
  prompt: string;
  skill: "vocabulary" | "grammar" | "reading" | "writing" | "speaking" | "pragmatic";
};

export type TutorObservedPattern = {
  category: "vocab_pattern" | "grammar_pattern" | "session_note";
  content: string;
  reason: string;
};

export type TutorSessionSummary = {
  idempotencyKey: string;
  overview: string;
  keyCorrections: StructuredCorrection[];
  usefulVocab: TutorVocabSuggestion[];
  practiceTasks: TutorPracticeTask[];
  nextAction: string;
  observedPatterns: TutorObservedPattern[];
  generatedAt: number;
};

export type TutorSession = {
  id: string;
  profileId: string;
  targetLang: Lang;
  nativeLang: Lang;
  level: CefrLevel;
  mode: TutorMode;
  scenario?: RoleplayScenarioId;
  photoScene?: string;
  topic: string;
  goal: string;
  correctionPref: CorrectionPreference;
  status: "active" | "completed";
  messages: TutorMessage[];
  summary: TutorSessionSummary | null;
  startedAt: number;
  updatedAt: number;
  endedAt: number | null;
};

export type TutorMemoryItem = {
  id: string;
  profileId: string;
  category: TutorMemoryCategory;
  origin: TutorMemoryOrigin;
  content: string;
  reason: string;
  targetLang: Lang;
  paused: boolean;
  createdAt: number;
  updatedAt: number;
  /** Inferred observations auto-expire after 90 days unless promoted/edited by user. */
  expiresAt: number | null;
};

export type TutorPreferences = {
  profileId: string;
  correctionPref: CorrectionPreference;
  memoryPaused: boolean;
  nativeExplanations: boolean;
  hintsEnabled: boolean;
  ttsRate: number;
};

export const TUTOR_MODES: { id: TutorMode; labelKey: string; descKey: string }[] = [
  {
    id: "free_conversation",
    labelKey: "თავისუფალი საუბარი",
    descKey: "ბუნებრივი დიალოგი ერთი მკაფიო კითხვით თითო პასუხში",
  },
  {
    id: "guided",
    labelKey: "მართული საუბარი",
    descKey: "დონესა და თემაზე მორგებული ეტაპობრივი საუბარი",
  },
  {
    id: "roleplay",
    labelKey: "როლური თამაში",
    descKey: "რეალური სიტუაციები: მოგზაურობა, კაფე, სამსახური, ყოველდღიურობა",
  },
  {
    id: "vocabulary",
    labelKey: "ლექსიკის პრაქტიკა",
    descKey: "სიტყვების აქტიური გამოყენება კონტექსტში",
  },
  {
    id: "grammar",
    labelKey: "გრამატიკის მწვრთნელი",
    descKey: "სტრუქტურების ახსნა და პრაქტიკული წინადადებები",
  },
  {
    id: "exam_prep",
    labelKey: "გამოცდა / გასაუბრება",
    descKey: "მხოლოდ სავარჯიშო პრაქტიკა — არ არის ოფიციალური გამოცდის შედეგი",
  },
];

export const CORRECTION_PREF_LABEL: Record<CorrectionPreference, string> = {
  immediate: "მაშინვე",
  after_response: "პასუხის შემდეგ",
  on_request: "მხოლოდ მოთხოვნით",
};

export const CORRECTION_CATEGORY_LABEL: Record<CorrectionCategory, string> = {
  grammar: "გრამატიკა",
  vocabulary: "ლექსიკა",
  spelling: "მართლწერა",
  register: "სტილი და ტონი",
  style: "არჩევითი გაუმჯობესება",
};

export const MEMORY_CATEGORY_LABEL: Record<TutorMemoryCategory, string> = {
  goal: "სასწავლო მიზანი",
  topic: "სასურველი თემა",
  vocab_pattern: "ლექსიკური ნიმუში",
  grammar_pattern: "გრამატიკული ნიმუში",
  session_note: "სესიის შეჯამება",
};

export const MEMORY_ORIGIN_LABEL: Record<TutorMemoryOrigin, string> = {
  user_profile: "პროფილის პარამეტრი",
  explicit_saved: "შენახული შენ მიერ",
  inferred_observation: "დაკვირვება სესიიდან",
};

const MEMORIES_KEY = "lv.tutor.memories.v1";
const SESSIONS_KEY = "lv.tutor.sessions.v1";
const PREFS_KEY = "lv.tutor.prefs.v1";
const MAX_MEMORIES_PER_PROFILE = 40;
const MAX_SESSIONS_PER_PROFILE = 15;
const MAX_MESSAGES_PER_SESSION = 60;
export const INFERRED_RETENTION_MS = 90 * 86_400_000;

let memoriesCache: TutorMemoryItem[] = [];
let sessionsCache: TutorSession[] = [];
let prefsCache: Record<string, TutorPreferences> = {};
let loaded = false;
const subs = new Set<() => void>();
const EMPTY_MEMORIES: TutorMemoryItem[] = [];
const EMPTY_SESSIONS: TutorSession[] = [];

function defaultPrefs(profileId: string): TutorPreferences {
  return {
    profileId,
    correctionPref: "after_response",
    memoryPaused: false,
    nativeExplanations: true,
    hintsEnabled: true,
    ttsRate: 0.9,
  };
}

function pruneMemories(list: TutorMemoryItem[], now = Date.now()): TutorMemoryItem[] {
  const fresh = list.filter((m) => m.expiresAt === null || m.expiresAt > now);
  const byProfile = new Map<string, TutorMemoryItem[]>();
  for (const m of fresh) {
    const arr = byProfile.get(m.profileId) ?? [];
    arr.push(m);
    byProfile.set(m.profileId, arr);
  }
  const kept: TutorMemoryItem[] = [];
  for (const arr of byProfile.values()) {
    arr.sort((a, b) => b.updatedAt - a.updatedAt);
    kept.push(...arr.slice(0, MAX_MEMORIES_PER_PROFILE));
  }
  return kept.sort((a, b) => b.updatedAt - a.updatedAt);
}

function pruneSessions(list: TutorSession[]): TutorSession[] {
  const byProfile = new Map<string, TutorSession[]>();
  for (const s of list) {
    const arr = byProfile.get(s.profileId) ?? [];
    arr.push({ ...s, messages: s.messages.slice(-MAX_MESSAGES_PER_SESSION) });
    byProfile.set(s.profileId, arr);
  }
  const kept: TutorSession[] = [];
  for (const arr of byProfile.values()) {
    arr.sort((a, b) => b.updatedAt - a.updatedAt);
    kept.push(...arr.slice(0, MAX_SESSIONS_PER_PROFILE));
  }
  return kept.sort((a, b) => b.updatedAt - a.updatedAt);
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const rawM = localStorage.getItem(MEMORIES_KEY);
    const parsedM = rawM ? (JSON.parse(rawM) as TutorMemoryItem[]) : [];
    memoriesCache = Array.isArray(parsedM) ? pruneMemories(parsedM) : [];
  } catch {
    memoriesCache = [];
  }
  try {
    const rawS = localStorage.getItem(SESSIONS_KEY);
    const parsedS = rawS ? (JSON.parse(rawS) as TutorSession[]) : [];
    sessionsCache = Array.isArray(parsedS) ? pruneSessions(parsedS) : [];
  } catch {
    sessionsCache = [];
  }
  try {
    const rawP = localStorage.getItem(PREFS_KEY);
    const parsedP = rawP ? (JSON.parse(rawP) as Record<string, TutorPreferences>) : {};
    prefsCache = parsedP && typeof parsedP === "object" ? parsedP : {};
  } catch {
    prefsCache = {};
  }
}

function emit() {
  subs.forEach((fn) => fn());
}

function commitMemories(next: TutorMemoryItem[], now = Date.now()) {
  memoriesCache = pruneMemories(next, now);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(MEMORIES_KEY, JSON.stringify(memoriesCache));
    } catch {
      /* ignore quota errors */
    }
  }
  emit();
}

function commitSessions(next: TutorSession[]) {
  sessionsCache = pruneSessions(next);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessionsCache));
    } catch {
      /* ignore quota errors */
    }
  }
  emit();
}

function commitPrefs(next: Record<string, TutorPreferences>) {
  prefsCache = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefsCache));
    } catch {
      /* ignore */
    }
  }
  emit();
}

export function subscribeTutor(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}

// ---- Preferences ----

export function getTutorPrefs(profileId: string): TutorPreferences {
  load();
  return { ...defaultPrefs(profileId), ...prefsCache[profileId], profileId };
}

export function useTutorPrefs(profileId: string): TutorPreferences {
  const all = useSyncExternalStore(
    subscribeTutor,
    () => {
      load();
      return prefsCache;
    },
    () => ({}) as Record<string, TutorPreferences>,
  );
  return { ...defaultPrefs(profileId), ...all[profileId], profileId };
}

export function updateTutorPrefs(
  profileId: string,
  patch: Partial<Omit<TutorPreferences, "profileId">>,
): TutorPreferences {
  load();
  const prev = getTutorPrefs(profileId);
  const next: TutorPreferences = { ...prev, ...patch, profileId };
  commitPrefs({ ...prefsCache, [profileId]: next });
  return next;
}

// ---- Learning Memory CRUD (profile-scoped) ----

export function getTutorMemories(profileId?: string, now = Date.now()): TutorMemoryItem[] {
  load();
  const active = memoriesCache.filter((m) => m.expiresAt === null || m.expiresAt > now);
  if (!profileId) return active;
  return active.filter((m) => m.profileId === profileId);
}

export function useTutorMemories(profileId: string): TutorMemoryItem[] {
  const all = useSyncExternalStore(
    subscribeTutor,
    () => {
      load();
      return memoriesCache;
    },
    () => EMPTY_MEMORIES,
  );
  const now = Date.now();
  return all.filter(
    (m) => m.profileId === profileId && (m.expiresAt === null || m.expiresAt > now),
  );
}

export function addTutorMemory(input: {
  profileId: string;
  category: TutorMemoryCategory;
  origin: TutorMemoryOrigin;
  content: string;
  reason: string;
  targetLang: Lang;
  now?: number;
}): TutorMemoryItem {
  load();
  const now = input.now ?? Date.now();
  const cleanContent = input.content.trim().slice(0, 240);
  const cleanReason = input.reason.trim().slice(0, 240);
  const existing = memoriesCache.find(
    (m) =>
      m.profileId === input.profileId &&
      m.targetLang === input.targetLang &&
      m.category === input.category &&
      m.content.toLowerCase() === cleanContent.toLowerCase(),
  );
  if (existing) {
    const refreshed: TutorMemoryItem = {
      ...existing,
      reason: cleanReason || existing.reason,
      updatedAt: now,
      expiresAt:
        input.origin === "inferred_observation"
          ? now + INFERRED_RETENTION_MS
          : null,
    };
    commitMemories(
      memoriesCache.map((m) => (m.id === existing.id ? refreshed : m)),
      now,
    );
    return refreshed;
  }

  const item: TutorMemoryItem = {
    id: `mem_${now}_${Math.random().toString(36).slice(2, 8)}`,
    profileId: input.profileId,
    category: input.category,
    origin: input.origin,
    content: cleanContent,
    reason: cleanReason,
    targetLang: input.targetLang,
    paused: false,
    createdAt: now,
    updatedAt: now,
    expiresAt: input.origin === "inferred_observation" ? now + INFERRED_RETENTION_MS : null,
  };
  commitMemories([item, ...memoriesCache], now);
  return item;
}

export function updateTutorMemory(
  profileId: string,
  memoryId: string,
  patch: Partial<Pick<TutorMemoryItem, "content" | "reason" | "category" | "paused">>,
  now = Date.now(),
): TutorMemoryItem | null {
  load();
  let updated: TutorMemoryItem | null = null;
  const next = memoriesCache.map((m) => {
    if (m.id !== memoryId || m.profileId !== profileId) return m;
    updated = {
      ...m,
      ...(patch.content !== undefined ? { content: patch.content.trim().slice(0, 240) } : {}),
      ...(patch.reason !== undefined ? { reason: patch.reason.trim().slice(0, 240) } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.paused !== undefined ? { paused: patch.paused } : {}),
      // User editing an inferred memory promotes it to explicitly saved without auto-expiry
      ...(patch.content !== undefined && m.origin === "inferred_observation"
        ? { origin: "explicit_saved" as const, expiresAt: null }
        : {}),
      updatedAt: now,
    };
    return updated;
  });
  if (updated) commitMemories(next, now);
  return updated;
}

export function deleteTutorMemory(profileId: string, memoryId: string) {
  load();
  commitMemories(memoriesCache.filter((m) => !(m.id === memoryId && m.profileId === profileId)));
}

export function clearTutorMemoriesForProfile(profileId: string) {
  load();
  commitMemories(memoriesCache.filter((m) => m.profileId !== profileId));
}

/** Selects strictly non-paused, non-expired, relevant minimal learning memories to send to the AI provider. */
export function selectActiveMemoriesForPrompt(params: {
  profileId: string;
  targetLang: Lang;
  memories: TutorMemoryItem[];
  prefs: TutorPreferences;
  now?: number;
  limit?: number;
}): { category: TutorMemoryCategory; origin: TutorMemoryOrigin; content: string }[] {
  if (params.prefs.memoryPaused) return [];
  const now = params.now ?? Date.now();
  const limit = params.limit ?? 8;
  return params.memories
    .filter(
      (m) =>
        m.profileId === params.profileId &&
        m.targetLang === params.targetLang &&
        !m.paused &&
        (m.expiresAt === null || m.expiresAt > now),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit)
    .map((m) => ({
      category: m.category,
      origin: m.origin,
      content: m.content.slice(0, 180),
    }));
}

// ---- Resumable Tutor Sessions ----

export function getTutorSessions(profileId?: string): TutorSession[] {
  load();
  if (!profileId) return sessionsCache;
  return sessionsCache.filter((s) => s.profileId === profileId);
}

export function useTutorSessions(profileId: string): TutorSession[] {
  const all = useSyncExternalStore(
    subscribeTutor,
    () => {
      load();
      return sessionsCache;
    },
    () => EMPTY_SESSIONS,
  );
  return all.filter((s) => s.profileId === profileId);
}

export function createTutorSession(input: {
  profileId: string;
  targetLang: Lang;
  nativeLang: Lang;
  level: CefrLevel;
  mode: TutorMode;
  scenario?: RoleplayScenarioId;
  photoScene?: string;
  topic?: string;
  goal?: string;
  correctionPref: CorrectionPreference;
  now?: number;
}): TutorSession {
  load();
  const now = input.now ?? Date.now();
  const session: TutorSession = {
    id: `ts_${now}_${Math.random().toString(36).slice(2, 8)}`,
    profileId: input.profileId,
    targetLang: input.targetLang,
    nativeLang: input.nativeLang,
    level: input.level,
    mode: input.mode,
    ...(input.scenario ? { scenario: input.scenario } : {}),
    ...(input.photoScene ? { photoScene: input.photoScene } : {}),
    topic: (input.topic ?? "").trim().slice(0, 200),
    goal: (input.goal ?? "").trim().slice(0, 200),
    correctionPref: input.correctionPref,
    status: "active",
    messages: [],
    summary: null,
    startedAt: now,
    updatedAt: now,
    endedAt: null,
  };
  commitSessions([session, ...sessionsCache]);
  return session;
}

export function saveTutorSession(session: TutorSession): TutorSession {
  load();
  const updated: TutorSession = {
    ...session,
    messages: session.messages.slice(-MAX_MESSAGES_PER_SESSION),
    updatedAt: Date.now(),
  };
  const exists = sessionsCache.some((s) => s.id === updated.id && s.profileId === updated.profileId);
  const next = exists
    ? sessionsCache.map((s) => (s.id === updated.id && s.profileId === updated.profileId ? updated : s))
    : [updated, ...sessionsCache];
  commitSessions(next);
  return updated;
}

export function deleteTutorSession(profileId: string, sessionId: string) {
  load();
  commitSessions(sessionsCache.filter((s) => !(s.id === sessionId && s.profileId === profileId)));
}

export function buildSummaryIdempotencyKey(session: TutorSession): string {
  const lastMsgId = session.messages.at(-1)?.id ?? "empty";
  return `${session.id}:${session.messages.length}:${lastMsgId}`;
}

export function mergeTutorMemories(local: TutorMemoryItem[], cloud: TutorMemoryItem[]): TutorMemoryItem[] {
  const map = new Map<string, TutorMemoryItem>();
  for (const item of [...cloud, ...local]) {
    const prev = map.get(item.id);
    if (!prev || item.updatedAt >= prev.updatedAt) map.set(item.id, item);
  }
  return pruneMemories([...map.values()]);
}

export function mergeTutorSessions(local: TutorSession[], cloud: TutorSession[]): TutorSession[] {
  const map = new Map<string, TutorSession>();
  for (const s of [...cloud, ...local]) {
    const prev = map.get(s.id);
    if (!prev || s.updatedAt >= prev.updatedAt) map.set(s.id, s);
  }
  return pruneSessions([...map.values()]);
}

export function replaceTutorState(memories: TutorMemoryItem[], sessions: TutorSession[]) {
  load();
  commitMemories(memories);
  commitSessions(sessions);
}

export function clearTutorForProfile(profileId: string) {
  load();
  commitMemories(memoriesCache.filter((m) => m.profileId !== profileId));
  commitSessions(sessionsCache.filter((s) => s.profileId !== profileId));
  const nextPrefs = { ...prefsCache };
  delete nextPrefs[profileId];
  commitPrefs(nextPrefs);
}

export function clearAllTutorData() {
  load();
  commitMemories([]);
  commitSessions([]);
  commitPrefs({});
}
