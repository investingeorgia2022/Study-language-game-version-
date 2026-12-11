// Stage 1: Multi-Course Foundation, Independent Preferences & Idempotent Evidence-Based Migration.
// Strictly preserves all existing progress, XP, streaks, vocabulary, lessons, and Georgian -> Hebrew flows.
import { useSyncExternalStore } from "react";
import type { UiLang } from "./i18n";
import { getPublicMission } from "./missions";
import { getSettings, setSettings } from "./settings";
import { detectLang, type Lang } from "./text";

export type CourseLang = Lang; // "ka" | "en" | "he"
export type CourseStatus = "active" | "paused";
export type CourseOrigin = "user_created" | "migrated_verified";

export type UserCourse = {
  id: string;
  profileId: string;
  learningLang: CourseLang;
  explanationLang: CourseLang;
  status: CourseStatus;
  origin: CourseOrigin;
  createdAt: number;
  updatedAt: number;
};

export type UserPreferences = {
  interfaceLang: UiLang;
  defaultExplanationLang: CourseLang;
  activeCourseId: string | null;
  onboardingCompleted: boolean;
  onboardingDismissed: boolean;
  migrationVersion: number;
  ambiguousDataDetected: boolean;
  ambiguousSources: string[];
  lastMigratedAt: number | null;
};

export type CourseStateSnapshot = {
  courses: UserCourse[];
  preferences: UserPreferences;
};

export const COURSES_STORAGE_KEY = "lv.courses.v1";
export const PREFS_STORAGE_KEY = "lv.preferences.v1";
export const CURRENT_MIGRATION_VERSION = 1;

export const COURSE_LANG_META: Record<
  CourseLang,
  { id: CourseLang; labelKa: string; nativeLabel: string; short: string; flag: string }
> = {
  ka: { id: "ka", labelKa: "ქართული", nativeLabel: "ქართული", short: "ქა", flag: "🇬🇪" },
  en: { id: "en", labelKa: "ინგლისური", nativeLabel: "English", short: "EN", flag: "🇬🇧" },
  he: { id: "he", labelKa: "ებრაული", nativeLabel: "עברית", short: "עב", flag: "🇮🇱" },
};

const VALID_LANGS = new Set<CourseLang>(["ka", "en", "he"]);

function defaultPreferences(): UserPreferences {
  return {
    interfaceLang: "ka",
    defaultExplanationLang: "ka",
    activeCourseId: null,
    onboardingCompleted: false,
    onboardingDismissed: false,
    migrationVersion: 0,
    ambiguousDataDetected: false,
    ambiguousSources: [],
    lastMigratedAt: null,
  };
}

const SERVER_SNAPSHOT: CourseStateSnapshot = {
  courses: [],
  preferences: defaultPreferences(),
};

let coursesCache: UserCourse[] = [];
let prefsCache: UserPreferences = defaultPreferences();
let loaded = false;
const subs = new Set<() => void>();
let snapshotCache: CourseStateSnapshot = SERVER_SNAPSHOT;

function isLang(v: unknown): v is CourseLang {
  return typeof v === "string" && VALID_LANGS.has(v as CourseLang);
}

export function fallbackExplanationFor(learningLang: CourseLang, preferred?: CourseLang): CourseLang {
  if (preferred && preferred !== learningLang && isLang(preferred)) return preferred;
  return learningLang !== "ka" ? "ka" : "en";
}

function makeCourseId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-8${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

function updateSnapshotCache() {
  snapshotCache = {
    courses: coursesCache,
    preferences: prefsCache,
  };
}

function emit() {
  updateSnapshotCache();
  subs.forEach((fn) => fn());
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;

  try {
    const rawCourses = localStorage.getItem(COURSES_STORAGE_KEY);
    if (rawCourses) {
      const parsed = JSON.parse(rawCourses);
      if (Array.isArray(parsed)) {
        coursesCache = parsed.filter(
          (c): c is UserCourse =>
            Boolean(c) &&
            typeof c.id === "string" &&
            typeof c.profileId === "string" &&
            isLang(c.learningLang) &&
            isLang(c.explanationLang) &&
            c.learningLang !== c.explanationLang &&
            (c.status === "active" || c.status === "paused"),
        );
      }
    }
  } catch {
    coursesCache = [];
  }

  try {
    const rawPrefs = localStorage.getItem(PREFS_STORAGE_KEY);
    const settingsTarget = getSettings().target;
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs) as Partial<UserPreferences>;
      prefsCache = {
        ...defaultPreferences(),
        ...parsed,
        interfaceLang: isLang(parsed.interfaceLang) ? parsed.interfaceLang : "ka",
        defaultExplanationLang: isLang(parsed.defaultExplanationLang)
          ? parsed.defaultExplanationLang
          : settingsTarget,
        ambiguousSources: Array.isArray(parsed.ambiguousSources) ? parsed.ambiguousSources : [],
      };
    } else {
      prefsCache = {
        ...defaultPreferences(),
        defaultExplanationLang: isLang(settingsTarget) ? settingsTarget : "ka",
      };
    }
  } catch {
    prefsCache = defaultPreferences();
  }

  // Ensure activeCourseId points to an existing active course if one is set
  if (
    prefsCache.activeCourseId &&
    !coursesCache.some((c) => c.id === prefsCache.activeCourseId && c.status === "active")
  ) {
    const fallbackActive = coursesCache.find((c) => c.status === "active") ?? null;
    prefsCache = { ...prefsCache, activeCourseId: fallbackActive?.id ?? null };
  }

  updateSnapshotCache();
}

function persistCourses() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(coursesCache));
  } catch {
    /* ignore storage quota errors */
  }
}

function persistPrefs() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefsCache));
  } catch {
    /* ignore storage quota errors */
  }
}

export function resetCoursesMemoryForTests() {
  loaded = false;
  coursesCache = [];
  prefsCache = defaultPreferences();
  snapshotCache = SERVER_SNAPSHOT;
}

export function getCourseStateSnapshot(): CourseStateSnapshot {
  load();
  return snapshotCache;
}

export function useCourseState(): CourseStateSnapshot {
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    getCourseStateSnapshot,
    () => SERVER_SNAPSHOT,
  );
}

export function getCourses(profileId?: string): UserCourse[] {
  load();
  return profileId ? coursesCache.filter((c) => c.profileId === profileId) : coursesCache;
}

export function getPreferences(): UserPreferences {
  load();
  return prefsCache;
}

export function getActiveCourse(profileId?: string): UserCourse | null {
  load();
  const list = profileId ? coursesCache.filter((c) => c.profileId === profileId) : coursesCache;
  if (prefsCache.activeCourseId) {
    const found = list.find((c) => c.id === prefsCache.activeCourseId && c.status === "active");
    if (found) return found;
  }
  return list.find((c) => c.status === "active") ?? null;
}

/**
 * Sets interface language preference independently without altering explanation language or active course.
 */
export function syncInterfaceLangPreference(lang: UiLang) {
  load();
  if (prefsCache.interfaceLang === lang) return;
  prefsCache = { ...prefsCache, interfaceLang: lang };
  persistPrefs();
  emit();
}

/**
 * Sets default explanation language independently without changing interface language (LangSwitch)
 * or active learning language.
 */
export function setDefaultExplanationLang(lang: CourseLang) {
  load();
  if (!isLang(lang)) return;
  prefsCache = { ...prefsCache, defaultExplanationLang: lang };
  persistPrefs();
  setSettings({ target: lang });
  emit();
}

/**
 * Updates a specific course's explanation language independently.
 */
export function setCourseExplanationLang(courseId: string, explanationLang: CourseLang): UserCourse | null {
  load();
  const targetCourse = coursesCache.find((c) => c.id === courseId);
  if (!targetCourse || explanationLang === targetCourse.learningLang) return null;
  const updated: UserCourse = { ...targetCourse, explanationLang, updatedAt: Date.now() };
  coursesCache = coursesCache.map((c) => (c.id === courseId ? updated : c));
  persistCourses();
  if (prefsCache.activeCourseId === courseId) {
    setSettings({ target: explanationLang });
  }
  emit();
  return updated;
}

/**
 * Adds a new course for a profile (or reactivates/returns existing course for the same learningLang).
 * Never alters existing progress, XP, streaks, or vocabulary.
 */
export function addCourse(params: {
  profileId?: string;
  learningLang: CourseLang;
  explanationLang?: CourseLang;
  makeActive?: boolean;
}): { course: UserCourse; created: boolean } {
  load();
  const profileId = (params.profileId ?? "parent").trim() || "parent";
  const learningLang = params.learningLang;
  const explanationLang = fallbackExplanationFor(
    learningLang,
    params.explanationLang ?? prefsCache.defaultExplanationLang,
  );
  const makeActive = params.makeActive ?? true;
  const now = Date.now();

  const existing = coursesCache.find(
    (c) => c.profileId === profileId && c.learningLang === learningLang,
  );
  if (existing) {
    const reactivated: UserCourse = {
      ...existing,
      explanationLang,
      status: "active",
      updatedAt: now,
    };
    coursesCache = coursesCache.map((c) => (c.id === existing.id ? reactivated : c));
    persistCourses();
    if (makeActive) {
      prefsCache = {
        ...prefsCache,
        activeCourseId: reactivated.id,
        onboardingCompleted: true,
      };
      persistPrefs();
      setSettings({ target: reactivated.explanationLang });
    }
    emit();
    return { course: reactivated, created: false };
  }

  const createdCourse: UserCourse = {
    id: makeCourseId(),
    profileId,
    learningLang,
    explanationLang,
    status: "active",
    origin: "user_created",
    createdAt: now,
    updatedAt: now,
  };
  coursesCache = [createdCourse, ...coursesCache];
  persistCourses();
  if (makeActive) {
    prefsCache = {
      ...prefsCache,
      activeCourseId: createdCourse.id,
      onboardingCompleted: true,
    };
    persistPrefs();
    setSettings({ target: createdCourse.explanationLang });
  }
  emit();
  return { course: createdCourse, created: true };
}

/**
 * Switches active learning course without changing interface language (LangSwitch).
 */
export function setActiveCourse(courseId: string | null): UserCourse | null {
  load();
  if (courseId === null) {
    prefsCache = { ...prefsCache, activeCourseId: null };
    persistPrefs();
    emit();
    return null;
  }
  const found = coursesCache.find((c) => c.id === courseId);
  if (!found) return null;
  const now = Date.now();
  const nextCourse = found.status === "paused" ? { ...found, status: "active" as const, updatedAt: now } : found;
  if (nextCourse !== found) {
    coursesCache = coursesCache.map((c) => (c.id === found.id ? nextCourse : c));
    persistCourses();
  }
  prefsCache = {
    ...prefsCache,
    activeCourseId: nextCourse.id,
    onboardingCompleted: true,
  };
  persistPrefs();
  setSettings({ target: nextCourse.explanationLang });
  emit();
  return nextCourse;
}

/**
 * Pauses or resumes a single course without modifying any other course or learning data.
 */
export function togglePauseCourse(courseId: string): UserCourse | null {
  load();
  const target = coursesCache.find((c) => c.id === courseId);
  if (!target) return null;
  const nextStatus: CourseStatus = target.status === "active" ? "paused" : "active";
  const updated: UserCourse = { ...target, status: nextStatus, updatedAt: Date.now() };
  coursesCache = coursesCache.map((c) => (c.id === courseId ? updated : c));
  persistCourses();

  if (nextStatus === "paused" && prefsCache.activeCourseId === courseId) {
    const nextActive = coursesCache.find((c) => c.id !== courseId && c.status === "active") ?? null;
    prefsCache = { ...prefsCache, activeCourseId: nextActive?.id ?? null };
    persistPrefs();
  } else if (nextStatus === "active" && !prefsCache.activeCourseId) {
    prefsCache = { ...prefsCache, activeCourseId: updated.id };
    persistPrefs();
  }
  emit();
  return updated;
}

/**
 * Removes a course entry without touching other courses, vocabulary, progress, XP, streaks, or lessons.
 */
export function removeCourse(courseId: string): boolean {
  load();
  if (!coursesCache.some((c) => c.id === courseId)) return false;
  coursesCache = coursesCache.filter((c) => c.id !== courseId);
  persistCourses();
  if (prefsCache.activeCourseId === courseId) {
    const nextActive = coursesCache.find((c) => c.status === "active") ?? null;
    prefsCache = { ...prefsCache, activeCourseId: nextActive?.id ?? null };
    persistPrefs();
  }
  emit();
  return true;
}

export function dismissCourseOnboarding() {
  load();
  prefsCache = { ...prefsCache, onboardingDismissed: true };
  persistPrefs();
  emit();
}

export function reopenCourseOnboarding() {
  load();
  prefsCache = { ...prefsCache, onboardingDismissed: false };
  persistPrefs();
  emit();
}

export function clearCoursesAndPrefsLocal() {
  coursesCache = [];
  prefsCache = defaultPreferences();
  if (typeof window !== "undefined") {
    localStorage.removeItem(COURSES_STORAGE_KEY);
    localStorage.removeItem(PREFS_STORAGE_KEY);
  }
  emit();
}

export function mergeCloudCoursesAndPrefs(params: {
  courses: UserCourse[];
  preferences?: Partial<UserPreferences> | null;
}) {
  load();
  const byKey = new Map<string, UserCourse>();
  for (const c of coursesCache) {
    byKey.set(`${c.profileId}:${c.learningLang}`, c);
  }
  for (const remote of params.courses) {
    if (!isLang(remote.learningLang) || !isLang(remote.explanationLang) || remote.learningLang === remote.explanationLang) {
      continue;
    }
    const key = `${remote.profileId}:${remote.learningLang}`;
    const local = byKey.get(key);
    if (!local || remote.updatedAt > local.updatedAt) {
      byKey.set(key, remote);
    }
  }
  coursesCache = [...byKey.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  persistCourses();

  if (params.preferences) {
    const p = params.preferences;
    const nextActive =
      p.activeCourseId && coursesCache.some((c) => c.id === p.activeCourseId && c.status === "active")
        ? p.activeCourseId
        : prefsCache.activeCourseId;
    prefsCache = {
      ...prefsCache,
      ...(p.interfaceLang && isLang(p.interfaceLang) ? { interfaceLang: p.interfaceLang } : {}),
      ...(p.defaultExplanationLang && isLang(p.defaultExplanationLang)
        ? { defaultExplanationLang: p.defaultExplanationLang }
        : {}),
      activeCourseId: nextActive ?? coursesCache.find((c) => c.status === "active")?.id ?? null,
      ...(typeof p.onboardingCompleted === "boolean" ? { onboardingCompleted: p.onboardingCompleted } : {}),
    };
    persistPrefs();
  }
  const active = coursesCache.find((c) => c.id === prefsCache.activeCourseId && c.status === "active")
    ?? coursesCache.find((c) => c.status === "active");
  if (active) {
    setSettings({ target: active.explanationLang });
  }
  emit();
}

// ---- Evidence-Based Idempotent Legacy Migration ----

type EvidenceBucket = {
  profileId: string;
  learningLang: CourseLang;
  explanationVotes: Map<CourseLang, number>;
  weight: number;
  earliestTs: number;
  latestTs: number;
};

export type LegacyEvidenceReport = {
  detectedCourses: Array<{
    profileId: string;
    learningLang: CourseLang;
    explanationLang: CourseLang;
    weight: number;
    earliestTs: number;
    latestTs: number;
  }>;
  ambiguousDataDetected: boolean;
  ambiguousSources: string[];
};

function safeParseJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Inspects real learner evidence across localStorage WITHOUT assuming learning direction from settings.target.
 * Ambiguous data (such as generic XP without language-tagged words/events/lessons) is flagged and NEVER auto-assigned.
 */
export function inspectLegacyLocalEvidence(): LegacyEvidenceReport {
  const buckets = new Map<string, EvidenceBucket>();
  const profilesWithVerifiedEvidence = new Set<string>();
  const ambiguousSources: string[] = [];

  const record = (
    profileIdRaw: string | undefined,
    learningLang: unknown,
    explanationLang: unknown,
    weight: number,
    tsRaw?: number,
  ) => {
    if (!isLang(learningLang)) return;
    const profileId = (profileIdRaw ?? "parent").trim() || "parent";
    const ts = typeof tsRaw === "number" && Number.isFinite(tsRaw) && tsRaw > 0 ? tsRaw : Date.now();
    const key = `${profileId}:${learningLang}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        profileId,
        learningLang,
        explanationVotes: new Map(),
        weight: 0,
        earliestTs: ts,
        latestTs: ts,
      };
      buckets.set(key, b);
    }
    b.weight += weight;
    b.earliestTs = Math.min(b.earliestTs, ts);
    b.latestTs = Math.max(b.latestTs, ts);
    if (isLang(explanationLang) && explanationLang !== learningLang) {
      b.explanationVotes.set(explanationLang, (b.explanationVotes.get(explanationLang) ?? 0) + weight);
    }
    profilesWithVerifiedEvidence.add(profileId);
  };

  // 1. Real saved vocabulary words (strongest signal: src = word language, target = explanation language)
  const vocab = safeParseJson<Array<{ profileId?: string; src?: unknown; target?: unknown; created?: number }>>("lv.vocab");
  if (Array.isArray(vocab)) {
    for (const entry of vocab) {
      record(entry.profileId, entry.src, entry.target, 3, entry.created);
    }
  }

  // 2. Real language intelligence learning events
  const events = safeParseJson<Array<{ profileId?: string; targetLang?: unknown; timestamp?: number }>>(
    "lv.intelligence.events.v1",
  );
  if (Array.isArray(events)) {
    for (const ev of events) {
      record(ev.profileId, ev.targetLang, undefined, 2, ev.timestamp);
    }
  }

  // 3. Life-to-Lesson records (sourceLang = studied text language when confident; targetLang = explanation)
  const lessonStore = safeParseJson<{
    lessons?: Array<{ sourceLang?: unknown; langConfidence?: number; targetLang?: unknown; updatedAt?: number; createdAt?: number }>;
  }>("lv.lifeLessons.v1");
  if (Array.isArray(lessonStore?.lessons)) {
    for (const lesson of lessonStore.lessons) {
      const conf = typeof lesson.langConfidence === "number" ? lesson.langConfidence : 0;
      if (conf >= 60) {
        record("parent", lesson.sourceLang, lesson.targetLang, 3, lesson.updatedAt ?? lesson.createdAt);
      } else if (isLang(lesson.sourceLang)) {
        ambiguousSources.push("low_confidence_life_lesson");
      }
    }
  }

  // 4. AI Tutor sessions (targetLang = studied language, nativeLang = explanation language)
  const tutorSessions = safeParseJson<
    Array<{ profileId?: string; targetLang?: unknown; nativeLang?: unknown; updatedAt?: number; startedAt?: number }>
  >("lv.tutor.sessions.v1");
  if (Array.isArray(tutorSessions)) {
    for (const sess of tutorSessions) {
      record(sess.profileId, sess.targetLang, sess.nativeLang, 3, sess.updatedAt ?? sess.startedAt);
    }
  }

  // 5. Real-world mission attempts (mission spec defines targetLang)
  const missionStore = safeParseJson<{
    attempts?: Array<{ profileId?: string; missionId?: string; targetLang?: unknown; updatedAt?: number; startedAt?: number }>;
  }>("lv.missions.v1");
  if (Array.isArray(missionStore?.attempts)) {
    for (const attempt of missionStore.attempts) {
      const specLang = attempt.missionId ? getPublicMission(attempt.missionId)?.targetLang : undefined;
      record(attempt.profileId, attempt.targetLang ?? specLang, undefined, 2, attempt.updatedAt ?? attempt.startedAt);
    }
  }

  // 6. Reading history text (only unambiguous script detection; NEVER settings.target)
  const history = safeParseJson<{ text?: string }>("lv.history");
  if (history?.text && history.text.trim().length >= 2) {
    const detected = detectLang(history.text);
    if (detected) record("parent", detected, undefined, 1);
  }

  // 7. Progress store: Hebrew-specific activities (roots, alphabet, write) count as Hebrew evidence;
  // generic XP/quiz/read without any language-tagged record is flagged ambiguous and NOT guessed.
  const progress = safeParseJson<
    Record<string, { xp?: number; roots?: string[]; days?: Record<string, { xp?: number; acts?: Record<string, number> }> }>
  >("lv.progress");
  if (progress && typeof progress === "object") {
    for (const [pid, state] of Object.entries(progress)) {
      const hasHebrewRoots = Array.isArray(state.roots) && state.roots.length > 0;
      let hasHebrewDrills = false;
      if (state.days && typeof state.days === "object") {
        for (const d of Object.values(state.days)) {
          const acts = d?.acts ?? {};
          if ((acts["roots"] ?? 0) > 0 || (acts["alphabet"] ?? 0) > 0 || (acts["write"] ?? 0) > 0) {
            hasHebrewDrills = true;
            break;
          }
        }
      }
      if (hasHebrewRoots || hasHebrewDrills) {
        record(pid, "he", undefined, 2);
      } else if ((state.xp ?? 0) > 0 && !profilesWithVerifiedEvidence.has(pid)) {
        ambiguousSources.push(`progress_without_language:${pid}`);
      }
    }
  }

  const settingsTarget = getSettings().target;
  const detectedCourses = [...buckets.values()]
    .map((b) => {
      let bestExplanation: CourseLang | undefined;
      let bestVotes = -1;
      for (const [lang, votes] of b.explanationVotes.entries()) {
        if (votes > bestVotes) {
          bestVotes = votes;
          bestExplanation = lang;
        }
      }
      const explanationLang = fallbackExplanationFor(
        b.learningLang,
        bestExplanation ?? (settingsTarget !== b.learningLang ? settingsTarget : undefined),
      );
      return {
        profileId: b.profileId,
        learningLang: b.learningLang,
        explanationLang,
        weight: b.weight,
        earliestTs: b.earliestTs,
        latestTs: b.latestTs,
      };
    })
    .sort((a, b) => {
      if (b.weight !== a.weight) return b.weight - a.weight;
      if (a.learningLang === "he" && b.learningLang !== "he") return -1;
      if (b.learningLang === "he" && a.learningLang !== "he") return 1;
      return b.latestTs - a.latestTs;
    });

  const uniqueAmbiguous = [...new Set(ambiguousSources)];
  return {
    detectedCourses,
    ambiguousDataDetected: uniqueAmbiguous.length > 0,
    ambiguousSources: uniqueAmbiguous,
  };
}

/**
 * Runs idempotent evidence-based local migration.
 * - Never creates duplicate courses for (profileId, learningLang).
 * - Never overwrites existing user-created/edited courses, progress, XP, streaks, words, or settings.
 * - Never creates a course solely from settings.target.
 */
export function migrateLegacyCoursesIfNeeded(options?: { force?: boolean }): {
  migratedCount: number;
  ambiguousDataDetected: boolean;
} {
  load();
  if (typeof window === "undefined") {
    return { migratedCount: 0, ambiguousDataDetected: false };
  }
  if (!options?.force && prefsCache.migrationVersion >= CURRENT_MIGRATION_VERSION) {
    return { migratedCount: 0, ambiguousDataDetected: prefsCache.ambiguousDataDetected };
  }

  const report = inspectLegacyLocalEvidence();
  const existingKeys = new Set(coursesCache.map((c) => `${c.profileId}:${c.learningLang}`));
  let migratedCount = 0;
  const added: UserCourse[] = [];

  for (const item of report.detectedCourses) {
    const key = `${item.profileId}:${item.learningLang}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    added.push({
      id: makeCourseId(),
      profileId: item.profileId,
      learningLang: item.learningLang,
      explanationLang: item.explanationLang,
      status: "active",
      origin: "migrated_verified",
      createdAt: item.earliestTs,
      updatedAt: item.latestTs,
    });
    migratedCount++;
  }

  if (added.length > 0) {
    coursesCache = [...coursesCache, ...added];
    persistCourses();
  }

  const nextActiveId =
    prefsCache.activeCourseId && coursesCache.some((c) => c.id === prefsCache.activeCourseId && c.status === "active")
      ? prefsCache.activeCourseId
      : (coursesCache.find((c) => c.profileId === "parent" && c.learningLang === "he" && c.status === "active")?.id ??
        coursesCache.find((c) => c.status === "active")?.id ??
        null);

  prefsCache = {
    ...prefsCache,
    activeCourseId: nextActiveId,
    onboardingCompleted: prefsCache.onboardingCompleted || coursesCache.length > 0,
    migrationVersion: CURRENT_MIGRATION_VERSION,
    ambiguousDataDetected: report.ambiguousDataDetected,
    ambiguousSources: report.ambiguousSources,
    lastMigratedAt: Date.now(),
  };
  persistPrefs();
  emit();

  return {
    migratedCount,
    ambiguousDataDetected: report.ambiguousDataDetected,
  };
}
