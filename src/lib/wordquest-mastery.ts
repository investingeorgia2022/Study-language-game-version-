import { normalizeWord, type Lang } from "./text";

export const WORDQUEST_MASTERY_STORAGE_KEY = "lv.wordquest.mastery.v1";

export type WordMasteryLevel = 1 | 2 | 3 | 4 | 5;
export type WordDifficultyTier = "easy" | "medium" | "hard";

export interface WordMasteryEntry {
  wordKey: string;
  displayWord: string;
  level: WordMasteryLevel;
  xp: number;
  attempts: number;
  correctCount: number;
  streak: number;
  bestResponseMs: number;
  lastResponseMs: number;
  solved: boolean;
  lastSeenAt: number;
  missesCount?: number;
}

export interface CourseWordMasteryState {
  courseKey: string;
  entries: Record<string, WordMasteryEntry>;
  courseLevel: WordMasteryLevel;
  courseXp: number;
  globalStreak: number;
  recentOutcomes: number[]; // rolling window of 1 / 0 (max 16)
}

export interface WordAttemptInput {
  learningLang: Lang;
  explanationLang: Lang;
  word: string;
  correct: boolean;
  responseMs?: number | undefined;
  usedHint?: boolean | undefined;
  itemDifficulty?: WordDifficultyTier | undefined;
}

export interface WordAttemptResult {
  entry: WordMasteryEntry;
  courseLevel: WordMasteryLevel;
  previousCourseLevel: WordMasteryLevel;
  leveledUp: boolean;
  xpEarned: number;
  preferredDifficulty: WordDifficultyTier;
}

export interface AdaptiveWordProfile {
  courseLevel: WordMasteryLevel;
  courseXp: number;
  globalStreak: number;
  recentAccuracy: number;
  preferredDifficulty: WordDifficultyTier;
  solvedCount: number;
  levelLabelKa: string;
  nextLevelXp: number;
}

export const WORD_LEVEL_LABELS_KA: Record<WordMasteryLevel, string> = {
  1: "საწყისი",
  2: "მზარდი",
  3: "თავდაჯერებული",
  4: "მოწინავე",
  5: "ოსტატი",
};

const COURSE_LEVEL_THRESHOLDS: Record<WordMasteryLevel, number> = {
  1: 0,
  2: 55,
  3: 140,
  4: 270,
  5: 450,
};

export function normWordKey(word: string): string {
  return normalizeWord(word)
    .replace(/[?!.,;:'"„“«»()[\]{}]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function getCourseKey(learningLang: Lang, explanationLang: Lang): string {
  return `${learningLang}::${explanationLang}`;
}

function defaultCourseState(courseKey: string): CourseWordMasteryState {
  return {
    courseKey,
    entries: {},
    courseLevel: 1,
    courseXp: 0,
    globalStreak: 0,
    recentOutcomes: [],
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

export function loadAllWordMastery(): Record<string, CourseWordMasteryState> {
  const storage = getSafeStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(WORDQUEST_MASTERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, CourseWordMasteryState>;
  } catch {
    return {};
  }
}

function saveAllWordMastery(all: Record<string, CourseWordMasteryState>): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(WORDQUEST_MASTERY_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore quota error
  }
}

export function getCourseMastery(
  learningLang: Lang,
  explanationLang: Lang,
): CourseWordMasteryState {
  const courseKey = getCourseKey(learningLang, explanationLang);
  const all = loadAllWordMastery();
  const existing = all[courseKey];
  if (!existing) return defaultCourseState(courseKey);
  return {
    courseKey,
    entries: existing.entries ?? {},
    courseLevel: existing.courseLevel ?? 1,
    courseXp: existing.courseXp ?? 0,
    globalStreak: existing.globalStreak ?? 0,
    recentOutcomes: Array.isArray(existing.recentOutcomes) ? existing.recentOutcomes : [],
  };
}

function computeEntryLevel(xp: number, streak: number): WordMasteryLevel {
  if (xp >= 115 && streak >= 2) return 5;
  if (xp >= 75) return 4;
  if (xp >= 42) return 3;
  if (xp >= 18) return 2;
  return 1;
}

function computeAccuracy(outcomes: number[]): number {
  if (outcomes.length === 0) return 1;
  const sum = outcomes.reduce((acc, v) => acc + v, 0);
  return sum / outcomes.length;
}

function computeCourseLevel(state: CourseWordMasteryState): WordMasteryLevel {
  const acc = computeAccuracy(state.recentOutcomes);
  const xp = state.courseXp;
  let lvl: WordMasteryLevel = 1;
  if (xp >= COURSE_LEVEL_THRESHOLDS[5] && acc >= 0.72) lvl = 5;
  else if (xp >= COURSE_LEVEL_THRESHOLDS[4] && acc >= 0.65) lvl = 4;
  else if (xp >= COURSE_LEVEL_THRESHOLDS[3] && acc >= 0.58) lvl = 3;
  else if (xp >= COURSE_LEVEL_THRESHOLDS[2]) lvl = 2;

  // Fast promotion on strong hot streak + speed
  if (state.globalStreak >= 5 && acc >= 0.85 && lvl < 5) {
    lvl = Math.min(5, lvl + 1) as WordMasteryLevel;
  }
  // Gentle step-down guard when struggling
  if (state.recentOutcomes.length >= 6 && acc < 0.45 && lvl > 1) {
    lvl = Math.max(1, lvl - 1) as WordMasteryLevel;
  }
  return lvl;
}

export function difficultyForCourseLevel(
  level: WordMasteryLevel,
  globalStreak: number,
  recentAccuracy: number,
): WordDifficultyTier {
  if (level >= 4 || (level === 3 && globalStreak >= 3 && recentAccuracy >= 0.8)) {
    return "hard";
  }
  if (level >= 2 || (globalStreak >= 2 && recentAccuracy >= 0.75)) {
    return "medium";
  }
  return "easy";
}

export function isWordSolved(
  learningLang: Lang,
  explanationLang: Lang,
  word: string,
): boolean {
  const key = normWordKey(word);
  if (!key) return false;
  const course = getCourseMastery(learningLang, explanationLang);
  return course.entries[key]?.solved === true;
}

export function getSolvedWordKeys(
  learningLang: Lang,
  explanationLang: Lang,
): Set<string> {
  const course = getCourseMastery(learningLang, explanationLang);
  const out = new Set<string>();
  for (const [key, entry] of Object.entries(course.entries)) {
    if (entry.solved) {
      out.add(key);
    }
  }
  return out;
}

export function getWordMasteryEntry(
  learningLang: Lang,
  explanationLang: Lang,
  word: string,
): WordMasteryEntry | null {
  const key = normWordKey(word);
  if (!key) return null;
  const course = getCourseMastery(learningLang, explanationLang);
  return course.entries[key] ?? null;
}

export function getWeakWordKeys(
  learningLang: Lang,
  explanationLang: Lang,
): Set<string> {
  const course = getCourseMastery(learningLang, explanationLang);
  const weak = new Set<string>();
  for (const [key, entry] of Object.entries(course.entries)) {
    const misses = entry.missesCount ?? Math.max(0, entry.attempts - entry.correctCount);
    const acc = entry.attempts > 0 ? entry.correctCount / entry.attempts : 1;
    if (misses > 0 && (entry.streak === 0 || acc < 0.72)) {
      weak.add(key);
    }
  }
  return weak;
}

export function recordWordAttempt(input: WordAttemptInput): WordAttemptResult {
  const courseKey = getCourseKey(input.learningLang, input.explanationLang);
  const all = loadAllWordMastery();
  const state = all[courseKey]
    ? {
        ...defaultCourseState(courseKey),
        ...all[courseKey],
        entries: { ...(all[courseKey]?.entries ?? {}) },
        recentOutcomes: [...(all[courseKey]?.recentOutcomes ?? [])],
      }
    : defaultCourseState(courseKey);

  const previousCourseLevel = state.courseLevel;
  const wordKey = normWordKey(input.word);
  const responseMs = Math.max(250, Math.min(60_000, Math.round(input.responseMs ?? 4000)));
  const now = Date.now();

  const existing: WordMasteryEntry = state.entries[wordKey] ?? {
    wordKey,
    displayWord: input.word,
    level: 1,
    xp: 0,
    attempts: 0,
    correctCount: 0,
    streak: 0,
    bestResponseMs: responseMs,
    lastResponseMs: responseMs,
    solved: false,
    lastSeenAt: now,
  };

  let xpEarned = 0;
  const nextEntry: WordMasteryEntry = {
    ...existing,
    displayWord: input.word || existing.displayWord,
    attempts: existing.attempts + 1,
    lastResponseMs: responseMs,
    lastSeenAt: now,
  };

  if (input.correct) {
    const speedBonus = responseMs <= 2500 ? 14 : responseMs <= 4500 ? 8 : responseMs <= 7500 ? 4 : 1;
    const hintBonus = input.usedHint ? 0 : 6;
    const diffMult =
      input.itemDifficulty === "hard" ? 1.35 : input.itemDifficulty === "medium" ? 1.15 : 1.0;
    const streakMult = Math.min(1 + state.globalStreak * 0.12, 1.75);
    xpEarned = Math.round((15 + speedBonus + hintBonus) * diffMult * streakMult);

    nextEntry.solved = true;
    nextEntry.correctCount = existing.correctCount + 1;
    nextEntry.streak = existing.streak + 1;
    nextEntry.bestResponseMs =
      existing.correctCount > 0 ? Math.min(existing.bestResponseMs, responseMs) : responseMs;
    nextEntry.xp = existing.xp + xpEarned;
    nextEntry.level = computeEntryLevel(nextEntry.xp, nextEntry.streak);
    nextEntry.missesCount = existing.missesCount ?? Math.max(0, existing.attempts - existing.correctCount);

    state.globalStreak += 1;
    state.courseXp += xpEarned;
    state.recentOutcomes = [...state.recentOutcomes.slice(-15), 1];
  } else {
    nextEntry.streak = 0;
    nextEntry.missesCount = (existing.missesCount ?? Math.max(0, existing.attempts - existing.correctCount)) + 1;
    nextEntry.xp = Math.max(0, existing.xp - 4);
    nextEntry.level = computeEntryLevel(nextEntry.xp, 0);

    state.globalStreak = 0;
    state.recentOutcomes = [...state.recentOutcomes.slice(-15), 0];
  }

  if (wordKey) {
    state.entries[wordKey] = nextEntry;
  }

  state.courseLevel = computeCourseLevel(state);
  all[courseKey] = state;
  saveAllWordMastery(all);

  const acc = computeAccuracy(state.recentOutcomes);
  return {
    entry: nextEntry,
    courseLevel: state.courseLevel,
    previousCourseLevel,
    leveledUp: state.courseLevel > previousCourseLevel,
    xpEarned,
    preferredDifficulty: difficultyForCourseLevel(state.courseLevel, state.globalStreak, acc),
  };
}

export function getAdaptiveWordProfile(
  learningLang: Lang,
  explanationLang: Lang,
): AdaptiveWordProfile {
  const state = getCourseMastery(learningLang, explanationLang);
  const recentAccuracy = computeAccuracy(state.recentOutcomes);
  const solvedCount = Object.values(state.entries).filter((e) => e.solved).length;
  const nextLevel = Math.min(5, state.courseLevel + 1) as WordMasteryLevel;
  const nextLevelXp =
    state.courseLevel >= 5
      ? COURSE_LEVEL_THRESHOLDS[5]
      : COURSE_LEVEL_THRESHOLDS[nextLevel];

  return {
    courseLevel: state.courseLevel,
    courseXp: state.courseXp,
    globalStreak: state.globalStreak,
    recentAccuracy,
    preferredDifficulty: difficultyForCourseLevel(
      state.courseLevel,
      state.globalStreak,
      recentAccuracy,
    ),
    solvedCount,
    levelLabelKa: WORD_LEVEL_LABELS_KA[state.courseLevel],
    nextLevelXp,
  };
}

export function resetCourseWordMastery(
  learningLang: Lang,
  explanationLang: Lang,
): void {
  const courseKey = getCourseKey(learningLang, explanationLang);
  const all = loadAllWordMastery();
  delete all[courseKey];
  saveAllWordMastery(all);
}
