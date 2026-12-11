// Personal Language Intelligence: append-only learning evidence ledger,
// 8-dimension reproducible skill estimator, observed delayed retention,
// self-reported calibration, and explainable adaptive recommendations.
import { useSyncExternalStore } from "react";
import { getLifeLessons, type LifeLessonRecord } from "./life-lesson";
import type { Permissions, Profile } from "./profiles";
import { getProgress, type Activity, type ProgressState } from "./progress";
import { canListen, canSpeak } from "./speech";
import { normalizeWord, type Lang } from "./text";
import { getVocab, type VocabEntry } from "./vocab";

export const SKILL_DIMENSIONS = [
  "vocabulary",
  "grammar",
  "reading",
  "listening",
  "writing",
  "speaking",
  "pronunciation",
  "pragmatic",
] as const;

export type SkillDimension = (typeof SKILL_DIMENSIONS)[number];

export type SkillBand =
  | "insufficient_evidence"
  | "foundational"
  | "developing"
  | "functional"
  | "proficient";

export type ConfidenceLevel = "none" | "low" | "moderate" | "high";
export type TrendDirection = "insufficient" | "improving" | "steady" | "declining";

export type EventKind =
  | "exposure"
  | "completion"
  | "attempt"
  | "delayed_recall"
  | "transfer"
  | "self_report";

export type EvidenceSource =
  | "vocab_sm2"
  | "practice"
  | "reader"
  | "life_lesson"
  | "write"
  | "coach"
  | "walk"
  | "teacher"
  | "exchange"
  | "roots"
  | "alphabet"
  | "missions"
  | "self_report";

export type AssessmentConditions = {
  hintUsed?: boolean;
  retries?: number;
  durationMs?: number;
  difficulty?: "A1" | "A2" | "B1" | "B2" | "C1" | "C2" | "basic" | "intermediate" | "advanced";
  aiAssisted?: boolean;
  mode?:
    | "recognition"
    | "recall"
    | "cloze"
    | "scramble"
    | "typing"
    | "reading"
    | "listening"
    | "conversation"
    | "writing"
    | "tracing";
  confidenceRated?: "low" | "medium" | "high";
  delayDays?: number;
  novelContext?: boolean;
  /** Marks speech checks using STT transcript comparison rather than acoustic phoneme analysis. */
  transcriptOnly?: boolean;
};

export type LearningEvent = {
  id: string;
  profileId: string;
  targetLang: Lang;
  timestamp: number;
  skill: SkillDimension;
  eventKind: EventKind;
  source: EvidenceSource;
  score: number | null;
  passed: boolean | null;
  itemId?: string;
  conditions: AssessmentConditions;
  summary?: string;
};

export type SelfReportedLevel = "unset" | "beginner" | "elementary" | "intermediate" | "advanced";
export type LearnerGoal = "general" | "everyday_life" | "reading_texts" | "conversation" | "heritage_study";

export type ProfileIntelligencePrefs = {
  profileId: string;
  selfReportedLevel: SelfReportedLevel;
  selfReportedUpdatedAt: number | null;
  learningGoal: LearnerGoal;
  availableMinutes: number;
  focusSkills: SkillDimension[];
  dismissedRecs: string[];
  snoozedRecs: Record<string, number>;
  preferNoAudio: boolean;
  preferNoMic: boolean;
};

export type WhyChangedInfo = {
  key:
    | "no_evidence"
    | "no_acoustic"
    | "completion_only"
    | "need_more_samples"
    | "up_delayed_recall"
    | "up_transfer"
    | "up_practice"
    | "down_errors"
    | "down_scaffolding"
    | "steady_evidence";
  delta: number;
  sampleCount: number;
};

export type SkillEstimate = {
  skill: SkillDimension;
  band: SkillBand;
  confidence: ConfidenceLevel;
  /** Weighted effective score (0-100) only when band !== "insufficient_evidence"; null otherwise. */
  scoreEstimate: number | null;
  evidenceCount: number;
  substantiveCount: number;
  evidenceTypes: EventKind[];
  sources: EvidenceSource[];
  lastAssessedAt: number | null;
  trend: TrendDirection;
  strengths: string[];
  gaps: string[];
  whyChanged: WhyChangedInfo;
  nextActivityId: RecommendationId;
  unavailableReason?: "no_acoustic_analysis";
  /** True when estimate only relies on historical legacy progress/lesson summaries without detailed events. */
  historicalOnly?: boolean;
};

export type CompositeSummary = {
  available: boolean;
  band: Exclude<SkillBand, "insufficient_evidence"> | null;
  score: number | null;
  averageConfidence: ConfidenceLevel;
  assessedSkillCount: number;
  totalSkillCount: number;
};

export type DelayedRetentionBucket = {
  intervalDays: 1 | 7 | 30;
  observedCount: number;
  retainedCount: number;
  retentionPct: number | null;
};

export type RecommendationId =
  | "review_vocab_due"
  | "practice_cloze_transfer"
  | "practice_scramble_recall"
  | "reading_with_check"
  | "life_lesson_transfer"
  | "writing_practice"
  | "listening_walk"
  | "speaking_coach"
  | "pragmatic_tutor"
  | "grammar_roots";

export type RecommendationReason = {
  key:
    | "reason_overdue_reviews"
    | "reason_due_today"
    | "reason_forgetting_risk"
    | "reason_weak_skill"
    | "reason_insufficient_skill"
    | "reason_recent_errors"
    | "reason_goal_match"
    | "reason_fits_time"
    | "reason_variety_switch"
    | "reason_prerequisite_vocab";
  vars?: Record<string, string | number>;
};

export type AdaptiveRecommendation = {
  id: RecommendationId;
  skill: SkillDimension;
  to: string;
  search?: Record<string, string>;
  titleKey: string;
  actionLabelKey: string;
  estMin: number;
  priorityScore: number;
  reasons: RecommendationReason[];
  prerequisitesNoteKey?: string;
};

export type ReviewQueueBreakdown = {
  overdue: VocabEntry[];
  dueToday: VocabEntry[];
  upcoming: VocabEntry[];
  knownCount: number;
  totalCount: number;
  dueTotal: number;
};

export const SKILL_LABEL_KEY: Record<SkillDimension, string> = {
  vocabulary: "ლექსიკა: ცნობა და აქტიური გახსენება",
  grammar: "გრამატიკა: სიზუსტე და გამოყენება",
  reading: "კითხვის გაგება",
  listening: "მოსმენის გაგება",
  writing: "წერა",
  speaking: "საუბრის თავისუფლება და დიალოგი",
  pronunciation: "გამოთქმა და სიცხადე",
  pragmatic: "პრაგმატული და პრაქტიკული კომუნიკაცია",
};

export const SKILL_SHORT_KEY: Record<SkillDimension, string> = {
  vocabulary: "ლექსიკა",
  grammar: "გრამატიკა",
  reading: "კითხვა",
  listening: "მოსმენა",
  writing: "წერა",
  speaking: "საუბარი",
  pronunciation: "გამოთქმა",
  pragmatic: "კომუნიკაცია",
};

export const BAND_LABEL_KEY: Record<SkillBand, string> = {
  insufficient_evidence: "მტკიცებულება არასაკმარისია",
  foundational: "საწყისი საფუძველი",
  developing: "განვითარებადი",
  functional: "პრაქტიკული ფლობა",
  proficient: "მტკიცე ფლობა",
};

export const CONFIDENCE_LABEL_KEY: Record<ConfidenceLevel, string> = {
  none: "შეუფასებელი",
  low: "დაბალი სანდოობა",
  moderate: "საშუალო სანდოობა",
  high: "მაღალი სანდოობა",
};

export const TREND_LABEL_KEY: Record<TrendDirection, string> = {
  insufficient: "მონაცემი გროვდება",
  improving: "უმჯობესდება",
  steady: "სტაბილურია",
  declining: "სჭირდება გამეორება",
};

export const EVENT_KIND_LABEL_KEY: Record<EventKind, string> = {
  exposure: "გაცნობა",
  completion: "დასრულება",
  attempt: "შეფასებული ცდა",
  delayed_recall: "დაყოვნებული გახსენება",
  transfer: "ახალ კონტექსტში გამოყენება",
  self_report: "თვითშეფასება",
};

export const SOURCE_LABEL_KEY: Record<EvidenceSource, string> = {
  vocab_sm2: "SM-2 ლექსიკონი",
  practice: "პრაქტიკა",
  reader: "მკითხველი",
  life_lesson: "ცხოვრებიდან გაკვეთილამდე",
  write: "ასოების წერა",
  coach: "ხმამაღლა კითხვა",
  walk: "აუდიო გასეირნება",
  teacher: "AI მასწავლებელი",
  exchange: "ენის გაცვლა",
  roots: "ფესვების ანალიზი",
  alphabet: "ანბანი და ნიკუდი",
  missions: "მისიები",
  self_report: "პროფილის თვითშეფასება",
};

export const SELF_LEVEL_LABEL_KEY: Record<SelfReportedLevel, string> = {
  unset: "არ არის მითითებული",
  beginner: "სრულიად დამწყები",
  elementary: "საბაზისო",
  intermediate: "საშუალო",
  advanced: "მაღალი",
};

export const GOAL_LABEL_KEY: Record<LearnerGoal, string> = {
  general: "დაბალანსებული სწავლა",
  everyday_life: "ყოველდღიური საუბარი და პრაქტიკა",
  reading_texts: "ტექსტების თავისუფალი კითხვა",
  conversation: "დიალოგი და მოსმენა",
  heritage_study: "წყაროები, ფესვები და კვირის თავი",
};

const EVENTS_KEY = "lv.intelligence.events.v1";
const PREFS_KEY = "lv.intelligence.prefs.v1";
const MAX_LOCAL_EVENTS = 2500;
const DAY_MS = 86_400_000;

let eventsCache: LearningEvent[] = [];
let prefsCache: Record<string, ProfileIntelligencePrefs> = {};
let loaded = false;
const subs = new Set<() => void>();
const EMPTY_EVENTS: LearningEvent[] = [];

function defaultPrefs(profileId: string, dailyGoalMin = 15): ProfileIntelligencePrefs {
  return {
    profileId,
    selfReportedLevel: "unset",
    selfReportedUpdatedAt: null,
    learningGoal: "general",
    availableMinutes: dailyGoalMin,
    focusSkills: [],
    dismissedRecs: [],
    snoozedRecs: {},
    preferNoAudio: false,
    preferNoMic: false,
  };
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const rawEv = localStorage.getItem(EVENTS_KEY);
    eventsCache = rawEv ? (JSON.parse(rawEv) as LearningEvent[]) : [];
    if (!Array.isArray(eventsCache)) eventsCache = [];
  } catch {
    eventsCache = [];
  }
  try {
    const rawPrefs = localStorage.getItem(PREFS_KEY);
    prefsCache = rawPrefs ? (JSON.parse(rawPrefs) as Record<string, ProfileIntelligencePrefs>) : {};
    if (!prefsCache || typeof prefsCache !== "object") prefsCache = {};
  } catch {
    prefsCache = {};
  }
}

function commitEvents(next: LearningEvent[]) {
  eventsCache = next.slice(0, MAX_LOCAL_EVENTS);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(EVENTS_KEY, JSON.stringify(eventsCache));
    } catch {
      /* ignore storage quota failures */
    }
  }
  subs.forEach((fn) => fn());
}

function commitPrefs(next: Record<string, ProfileIntelligencePrefs>) {
  prefsCache = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefsCache));
    } catch {
      /* ignore */
    }
  }
  subs.forEach((fn) => fn());
}

export function subscribeIntelligence(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function getLearningEvents(profileId?: string): LearningEvent[] {
  load();
  if (!profileId) return eventsCache;
  return eventsCache.filter((e) => e.profileId === profileId);
}

export function useLearningEvents(profileId: string): LearningEvent[] {
  const all = useSyncExternalStore(
    subscribeIntelligence,
    () => getLearningEvents(),
    () => EMPTY_EVENTS,
  );
  return all.filter((e) => e.profileId === profileId);
}

export function getIntelligencePrefs(profileId: string, fallbackMinutes = 15): ProfileIntelligencePrefs {
  load();
  return { ...defaultPrefs(profileId, fallbackMinutes), ...prefsCache[profileId], profileId };
}

export function useIntelligencePrefs(profileId: string, fallbackMinutes = 15): ProfileIntelligencePrefs {
  const map = useSyncExternalStore(
    subscribeIntelligence,
    () => {
      load();
      return prefsCache;
    },
    () => ({}) as Record<string, ProfileIntelligencePrefs>,
  );
  return { ...defaultPrefs(profileId, fallbackMinutes), ...map[profileId], profileId };
}

export function updateIntelligencePrefs(
  profileId: string,
  patch: Partial<Omit<ProfileIntelligencePrefs, "profileId">>,
): ProfileIntelligencePrefs {
  load();
  const prev = getIntelligencePrefs(profileId);
  const next: ProfileIntelligencePrefs = {
    ...prev,
    ...patch,
    profileId,
  };
  commitPrefs({ ...prefsCache, [profileId]: next });
  return next;
}

export function recordLearningEvent(
  input: Omit<LearningEvent, "id" | "timestamp"> & { id?: string; timestamp?: number },
): LearningEvent {
  load();
  const ts = input.timestamp ?? Date.now();
  const clampedScore =
    input.score === null ? null : Math.max(0, Math.min(100, Math.round(input.score)));
  const event: LearningEvent = {
    ...input,
    id: input.id ?? `ev_${ts}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: ts,
    score: clampedScore,
    conditions: {
      hintUsed: Boolean(input.conditions.hintUsed),
      retries: Math.max(0, Math.round(input.conditions.retries ?? 0)),
      ...input.conditions,
    },
  };
  // Idempotent guard if explicit id already stored
  if (eventsCache.some((e) => e.id === event.id)) {
    return event;
  }
  const merged = [event, ...eventsCache].sort((a, b) => b.timestamp - a.timestamp);
  commitEvents(merged);
  return event;
}

export function replaceIntelligenceState(
  events: LearningEvent[],
  prefs?: Record<string, ProfileIntelligencePrefs>,
) {
  load();
  const byId = new Map<string, LearningEvent>();
  for (const ev of events) {
    if (ev && ev.id && ev.profileId && ev.skill) {
      byId.set(ev.id, ev);
    }
  }
  commitEvents([...byId.values()].sort((a, b) => b.timestamp - a.timestamp));
  if (prefs) {
    commitPrefs(prefs);
  }
}

export function mergeLearningEvents(localEvents: LearningEvent[], cloudEvents: LearningEvent[]): LearningEvent[] {
  const byId = new Map<string, LearningEvent>();
  for (const ev of [...cloudEvents, ...localEvents]) {
    if (ev?.id) byId.set(ev.id, ev);
  }
  return [...byId.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, MAX_LOCAL_EVENTS);
}

export function clearIntelligenceForProfile(profileId: string) {
  load();
  commitEvents(eventsCache.filter((e) => e.profileId !== profileId));
  const nextPrefs = { ...prefsCache };
  delete nextPrefs[profileId];
  commitPrefs(nextPrefs);
}

export function clearAllIntelligence() {
  load();
  commitEvents([]);
  commitPrefs({});
}

export function dismissRecommendation(profileId: string, recId: RecommendationId) {
  const prefs = getIntelligencePrefs(profileId);
  if (prefs.dismissedRecs.includes(recId)) return;
  updateIntelligencePrefs(profileId, {
    dismissedRecs: [...prefs.dismissedRecs, recId],
  });
}

export function restoreRecommendation(profileId: string, recId: RecommendationId) {
  const prefs = getIntelligencePrefs(profileId);
  const nextSnoozed = { ...prefs.snoozedRecs };
  delete nextSnoozed[recId];
  updateIntelligencePrefs(profileId, {
    dismissedRecs: prefs.dismissedRecs.filter((id) => id !== recId),
    snoozedRecs: nextSnoozed,
  });
}

export function snoozeRecommendation(
  profileId: string,
  recId: RecommendationId,
  hours = 24,
  now = Date.now(),
) {
  const prefs = getIntelligencePrefs(profileId);
  updateIntelligencePrefs(profileId, {
    snoozedRecs: {
      ...prefs.snoozedRecs,
      [recId]: now + hours * 3_600_000,
    },
  });
}

// ---- Delayed retention (1d, 7d, 30d) from observed delayed recall events only ----

export function computeDelayedRetention(
  events: LearningEvent[],
  profileId: string,
): DelayedRetentionBucket[] {
  const scoped = events.filter(
    (e) =>
      e.profileId === profileId &&
      (e.eventKind === "delayed_recall" || e.source === "vocab_sm2") &&
      typeof e.conditions.delayDays === "number" &&
      e.conditions.delayDays >= 1 &&
      e.passed !== null,
  );

  const buckets: { min: number; max: number; intervalDays: 1 | 7 | 30 }[] = [
    { intervalDays: 1, min: 1, max: 7 },
    { intervalDays: 7, min: 7, max: 30 },
    { intervalDays: 30, min: 30, max: Number.POSITIVE_INFINITY },
  ];

  return buckets.map((b) => {
    const items = scoped.filter((e) => {
      const d = e.conditions.delayDays ?? 0;
      return d >= b.min && d < b.max;
    });
    const observedCount = items.length;
    const retainedCount = items.filter((e) => e.passed === true).length;
    return {
      intervalDays: b.intervalDays,
      observedCount,
      retainedCount,
      retentionPct: observedCount > 0 ? Math.round((retainedCount / observedCount) * 100) : null,
    };
  });
}

// ---- SM-2 Review Queue & Saved-Content Example Resolver ----

export function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function endOfLocalDay(ts: number): number {
  return startOfLocalDay(ts) + DAY_MS - 1;
}

export function analyzeReviewQueue(vocab: VocabEntry[], now = Date.now()): ReviewQueueBreakdown {
  const dayStart = startOfLocalDay(now);
  const dayEnd = endOfLocalDay(now);
  const overdue: VocabEntry[] = [];
  const dueToday: VocabEntry[] = [];
  const upcoming: VocabEntry[] = [];
  let knownCount = 0;

  for (const v of vocab) {
    if (v.status === "known") {
      knownCount++;
      continue;
    }
    if (v.due < dayStart) overdue.push(v);
    else if (v.due <= dayEnd) dueToday.push(v);
    else upcoming.push(v);
  }

  overdue.sort((a, b) => a.due - b.due);
  dueToday.sort((a, b) => a.due - b.due);
  upcoming.sort((a, b) => a.due - b.due);

  return {
    overdue,
    dueToday,
    upcoming,
    knownCount,
    totalCount: vocab.length,
    dueTotal: overdue.length + dueToday.length,
  };
}

/** Finds a real sentence from the learner's saved Life-to-Lesson sources if the card has no example yet. */
export function resolveExampleSentence(
  card: VocabEntry,
  lessons: LifeLessonRecord[],
): { sentence: string; fromLessonTitle?: string } | null {
  if (card.example?.trim()) {
    return { sentence: card.example.trim() };
  }
  const needle = normalizeWord(card.word).toLowerCase();
  if (!needle) return null;

  for (const l of lessons) {
    const cand = l.lesson.vocabCandidates.find(
      (c) => normalizeWord(c.word).toLowerCase() === needle && c.sourceSentence?.trim(),
    );
    if (cand) {
      return { sentence: cand.sourceSentence.trim(), fromLessonTitle: l.title };
    }
    for (const p of l.paragraphs) {
      const sentences = p.text.split(/(?<=[.!?׃])\s+|\n+/);
      const hit = sentences.find((s) => normalizeWord(s).toLowerCase().includes(needle));
      if (hit?.trim()) {
        return { sentence: hit.trim(), fromLessonTitle: l.title };
      }
    }
  }
  return null;
}

// ---- 8-Dimension Reproducible Skill Estimator ----

const SUBSTANTIVE_KINDS = new Set<EventKind>(["attempt", "delayed_recall", "transfer"]);

function isSubstantiveEvent(e: LearningEvent): boolean {
  if (e.conditions.transcriptOnly === true) {
    return false;
  }
  if (e.skill === "pronunciation" && e.conditions.transcriptOnly !== false) {
    return false;
  }
  return SUBSTANTIVE_KINDS.has(e.eventKind) && e.score !== null;
}

function effectiveEventMetrics(e: LearningEvent, now: number): { effectiveScore: number; weight: number; independent: boolean } {
  const baseScore = e.score ?? (e.passed ? 75 : 35);
  const hintsPenalty = e.conditions.hintUsed ? 15 : 0;
  const retryPenalty = Math.min(3, Math.max(0, e.conditions.retries ?? 0)) * 8;
  const aiPenalty = e.conditions.aiAssisted ? 14 : 0;
  const effectiveScore = Math.max(0, Math.min(100, baseScore - hintsPenalty - retryPenalty - aiPenalty));

  let kindWeight = 1.0;
  if (e.eventKind === "transfer" || e.conditions.novelContext) kindWeight = 1.55;
  else if (e.eventKind === "delayed_recall" && (e.conditions.delayDays ?? 0) >= 1) kindWeight = 1.45;
  else if (e.eventKind === "completion") kindWeight = 0.15;
  else if (e.eventKind === "exposure") kindWeight = 0.05;

  const diff = e.conditions.difficulty;
  const diffMult =
    diff === "B2" || diff === "C1" || diff === "C2" || diff === "advanced"
      ? 1.12
      : diff === "B1" || diff === "intermediate"
        ? 1.05
        : 1.0;

  const scaffoldMult = (e.conditions.hintUsed ? 0.85 : 1.0) * (e.conditions.aiAssisted ? 0.85 : 1.0);

  // Gentle recency weight (never erases older mastery during breaks; min 0.55)
  const ageDays = Math.max(0, (now - e.timestamp) / DAY_MS);
  const recencyWeight = ageDays <= 14 ? 1.0 : Math.max(0.55, 1 - (ageDays - 14) / 180);

  const independent = !e.conditions.hintUsed && !e.conditions.aiAssisted && (e.conditions.retries ?? 0) === 0;
  return {
    effectiveScore,
    weight: kindWeight * diffMult * scaffoldMult * recencyWeight,
    independent,
  };
}

function mapScoreToBand(
  score: number,
  substantiveCount: number,
  delayedOrTransferCount: number,
  independentRate: number,
): SkillBand {
  if (substantiveCount < 3) return "insufficient_evidence";
  if (score >= 82 && substantiveCount >= 6 && delayedOrTransferCount >= 2 && independentRate >= 0.65) {
    return "proficient";
  }
  if (score >= 70 && substantiveCount >= 4) return "functional";
  if (score >= 48) return "developing";
  return "foundational";
}

function defaultNextActivityForSkill(skill: SkillDimension): RecommendationId {
  switch (skill) {
    case "vocabulary":
      return "review_vocab_due";
    case "grammar":
      return "practice_cloze_transfer";
    case "reading":
      return "reading_with_check";
    case "listening":
      return "listening_walk";
    case "writing":
      return "writing_practice";
    case "speaking":
      return "speaking_coach";
    case "pronunciation":
      return "speaking_coach";
    case "pragmatic":
      return "pragmatic_tutor";
  }
}

function buildHistoricalBaseline(
  skill: SkillDimension,
  vocab: VocabEntry[],
  lessons: LifeLessonRecord[],
  progress: ProgressState,
): { count: number; sources: EvidenceSource[]; types: EventKind[]; lastAt: number | null; notes: string[] } {
  const sources = new Set<EvidenceSource>();
  const types = new Set<EventKind>();
  const notes: string[] = [];
  let count = 0;
  let lastAt: number | null = null;

  const touch = (ts: number) => {
    if (!lastAt || ts > lastAt) lastAt = ts;
  };

  if (skill === "vocabulary") {
    const reviewed = vocab.filter((v) => v.reps > 0);
    if (reviewed.length > 0) {
      count += reviewed.length;
      sources.add("vocab_sm2");
      types.add("attempt");
      reviewed.forEach((v) => touch(v.created));
      notes.push("ძველი ლექსიკონის გამეორებები");
    }
  }
  if (skill === "reading") {
    const readDone = Object.values(progress.days).reduce((n, d) => n + (d.acts.read ?? 0), 0);
    const lessonComp = lessons.filter((l) => l.completedSections.includes("comprehension")).length;
    if (readDone > 0 || lessonComp > 0) {
      count += readDone + lessonComp;
      if (readDone > 0) {
        sources.add("reader");
        types.add("exposure");
      }
      if (lessonComp > 0) {
        sources.add("life_lesson");
        types.add("completion");
      }
      lessons.forEach((l) => touch(l.updatedAt));
      notes.push("დასრულებული კითხვის სესიები");
    }
  }
  if (skill === "grammar") {
    const rootsCount = progress.roots?.length ?? 0;
    const lessonGrammar = lessons.filter((l) => l.completedSections.includes("grammar")).length;
    if (rootsCount > 0 || lessonGrammar > 0) {
      count += rootsCount + lessonGrammar;
      if (rootsCount > 0) {
        sources.add("roots");
        types.add("completion");
      }
      if (lessonGrammar > 0) {
        sources.add("life_lesson");
        types.add("completion");
      }
    }
  }
  if (skill === "writing") {
    const writeActs = Object.values(progress.days).reduce((n, d) => n + (d.acts.write ?? 0), 0);
    const drafts = lessons.filter((l) => Object.values(l.writingDrafts).some((v) => v.trim().length > 0)).length;
    if (writeActs > 0 || drafts > 0) {
      count += writeActs + drafts;
      if (writeActs > 0) {
        sources.add("write");
        types.add("completion");
      }
      if (drafts > 0) {
        sources.add("life_lesson");
        types.add("completion");
      }
    }
  }

  return { count, sources: [...sources], types: [...types], lastAt, notes };
}

export function estimateSkill(
  skill: SkillDimension,
  events: LearningEvent[],
  vocab: VocabEntry[],
  lessons: LifeLessonRecord[],
  progress: ProgressState,
  now = Date.now(),
): SkillEstimate {
  const nextActivityId = defaultNextActivityForSkill(skill);

  // Strict scientific honesty: never fabricate acoustic pronunciation quality from STT-only transcripts.
  const acousticEvents = events.filter(
    (e) => e.skill === "pronunciation" && e.conditions.transcriptOnly === false && isSubstantiveEvent(e),
  );
  if (skill === "pronunciation" && acousticEvents.length === 0) {
    return {
      skill,
      band: "insufficient_evidence",
      confidence: "none",
      scoreEstimate: null,
      evidenceCount: 0,
      substantiveCount: 0,
      evidenceTypes: [],
      sources: [],
      lastAssessedAt: null,
      trend: "insufficient",
      strengths: [],
      gaps: ["აკუსტიკური გამოთქმის ანალიზატორი ჩართული არ არის (მხოლოდ ტექსტური ტრანსკრიპტი მოწმდება)."],
      whyChanged: { key: "no_acoustic", delta: 0, sampleCount: 0 },
      nextActivityId,
      unavailableReason: "no_acoustic_analysis",
    };
  }

  const skillEvents = events
    .filter((e) => e.skill === skill)
    .sort((a, b) => a.timestamp - b.timestamp);
  const substantive = skillEvents.filter(isSubstantiveEvent);
  const completionsOnly = skillEvents.filter((e) => e.eventKind === "completion" || e.eventKind === "exposure");

  const sources = [...new Set(skillEvents.map((e) => e.source))];
  const evidenceTypes = [...new Set(skillEvents.map((e) => e.eventKind))];
  const lastAssessedAt = substantive.at(-1)?.timestamp ?? skillEvents.at(-1)?.timestamp ?? null;

  // If no ledger events exist yet, check historical completion/vocab baseline without faking mastery.
  if (skillEvents.length === 0) {
    const legacy = buildHistoricalBaseline(skill, vocab, lessons, progress);
    if (legacy.count > 0) {
      return {
        skill,
        band: "insufficient_evidence",
        confidence: "low",
        scoreEstimate: null,
        evidenceCount: legacy.count,
        substantiveCount: 0,
        evidenceTypes: legacy.types,
        sources: legacy.sources,
        lastAssessedAt: legacy.lastAt,
        trend: "insufficient",
        strengths: legacy.notes,
        gaps: ["საჭიროა შეფასებული ცდები და დაყოვნებული გახსენება — მხოლოდ დასრულება ცოდნას არ ადასტურებს."],
        whyChanged: { key: "completion_only", delta: 0, sampleCount: legacy.count },
        nextActivityId,
        historicalOnly: true,
      };
    }
    return {
      skill,
      band: "insufficient_evidence",
      confidence: "none",
      scoreEstimate: null,
      evidenceCount: 0,
      substantiveCount: 0,
      evidenceTypes: [],
      sources: [],
      lastAssessedAt: null,
      trend: "insufficient",
      strengths: [],
      gaps: ["ამ უნარში შეფასებული აქტივობა ჯერ არ დაფიქსირებულა."],
      whyChanged: { key: "no_evidence", delta: 0, sampleCount: 0 },
      nextActivityId,
    };
  }

  if (substantive.length < 3) {
    return {
      skill,
      band: "insufficient_evidence",
      confidence: substantive.length > 0 || completionsOnly.length > 0 ? "low" : "none",
      scoreEstimate: null,
      evidenceCount: skillEvents.length,
      substantiveCount: substantive.length,
      evidenceTypes,
      sources,
      lastAssessedAt,
      trend: "insufficient",
      strengths: completionsOnly.length > 0 ? ["გაქვს საწყისი გაცნობა და შესრულებული დავალებები"] : [],
      gaps: [
        substantive.length === 0
          ? "მხოლოდ გაკვეთილის/წაკითხვის დასრულება დაფიქსირდა — საჭიროა შეფასებული ცდები."
          : `დაგროვდა ${substantive.length} შეფასებული ცდა; საიმედო შეფასებისთვის საჭიროა მინიმუმ 3 ცდა.`,
      ],
      whyChanged: {
        key: substantive.length === 0 ? "completion_only" : "need_more_samples",
        delta: 0,
        sampleCount: substantive.length || skillEvents.length,
      },
      nextActivityId,
    };
  }

  // Compute weighted score across substantive events
  let weightedSum = 0;
  let totalWeight = 0;
  let independentCount = 0;
  let delayedOrTransferCount = 0;
  let hintCount = 0;
  let aiCount = 0;
  let minEffScore = 100;
  let maxEffScore = 0;

  const modeStats = new Map<string, { total: number; passed: number }>();

  for (const ev of substantive) {
    const m = effectiveEventMetrics(ev, now);
    weightedSum += m.effectiveScore * m.weight;
    totalWeight += m.weight;
    if (m.effectiveScore < minEffScore) minEffScore = m.effectiveScore;
    if (m.effectiveScore > maxEffScore) maxEffScore = m.effectiveScore;
    if (m.independent) independentCount++;
    if (ev.eventKind === "delayed_recall" || ev.eventKind === "transfer" || ev.conditions.novelContext) {
      delayedOrTransferCount++;
    }
    if (ev.conditions.hintUsed) hintCount++;
    if (ev.conditions.aiAssisted) aiCount++;

    const modeKey = ev.conditions.mode ?? ev.source;
    const prevMode = modeStats.get(modeKey) ?? { total: 0, passed: 0 };
    modeStats.set(modeKey, {
      total: prevMode.total + 1,
      passed: prevMode.passed + (ev.passed === true || (ev.score ?? 0) >= 70 ? 1 : 0),
    });
  }

  const scoreEstimate = Math.round(weightedSum / Math.max(0.001, totalWeight));
  const independentRate = independentCount / substantive.length;
  let band = mapScoreToBand(scoreEstimate, substantive.length, delayedOrTransferCount, independentRate);

  // Confidence level based on substantive count, variety, recency, and independence
  const daysSinceLast = lastAssessedAt ? (now - lastAssessedAt) / DAY_MS : 999;
  const distinctModes = modeStats.size;
  let confidence: ConfidenceLevel = "low";
  if (substantive.length >= 8 && delayedOrTransferCount >= 2 && distinctModes >= 2 && daysSinceLast <= 21 && independentRate >= 0.5) {
    confidence = "high";
  } else if (substantive.length >= 5 && (delayedOrTransferCount >= 1 || distinctModes >= 2) && daysSinceLast <= 35) {
    confidence = "moderate";
  }

  // Trend & whyChanged comparison between recent window & prior window
  let trend: TrendDirection = "steady";
  let whyChanged: WhyChangedInfo = { key: "steady_evidence", delta: 0, sampleCount: substantive.length };
  if (substantive.length >= 4) {
    const splitAt = Math.max(2, substantive.length - Math.min(3, Math.floor(substantive.length / 2)));
    const prior = substantive.slice(0, splitAt);
    const recent = substantive.slice(splitAt);
    const avg = (arr: LearningEvent[]) => {
      let s = 0;
      let w = 0;
      for (const e of arr) {
        const m = effectiveEventMetrics(e, now);
        s += m.effectiveScore * m.weight;
        w += m.weight;
      }
      return s / Math.max(0.001, w);
    };
    const delta = Math.round(avg(recent) - avg(prior));
    if (delta >= 6) {
      trend = "improving";
      const hasRecentDelayed = recent.some((e) => e.eventKind === "delayed_recall");
      const hasRecentTransfer = recent.some((e) => e.eventKind === "transfer" || e.conditions.novelContext);
      whyChanged = {
        key: hasRecentDelayed ? "up_delayed_recall" : hasRecentTransfer ? "up_transfer" : "up_practice",
        delta,
        sampleCount: recent.length,
      };
    } else if (delta <= -6) {
      trend = "declining";
      const recentScaffolded = recent.filter((e) => e.conditions.hintUsed || e.conditions.aiAssisted).length > recent.length / 2;
      whyChanged = {
        key: recentScaffolded ? "down_scaffolding" : "down_errors",
        delta,
        sampleCount: recent.length,
      };
    } else {
      whyChanged = { key: "steady_evidence", delta, sampleCount: substantive.length };
    }
  } else {
    whyChanged = { key: "steady_evidence", delta: 0, sampleCount: substantive.length };
  }

  // Conservative caps for stale (>180 days) or contradictory evidence
  const isStale = daysSinceLast > 180;
  const recentFailedAll =
    substantive.length >= 4 &&
    substantive.slice(-2).every((e) => e.passed === false || (e.score ?? 100) < 55);
  const isContradictory =
    substantive.length >= 4 && (maxEffScore - minEffScore >= 40 || (trend === "declining" && recentFailedAll));

  if (isStale || isContradictory) {
    confidence = "low";
    if (band === "proficient") {
      band = "functional";
    }
  }

  // Strengths & priority gaps from real performance breakdown
  const strengths: string[] = [];
  const gaps: string[] = [];
  for (const [mode, stat] of modeStats.entries()) {
    const rate = stat.passed / stat.total;
    if (stat.total >= 2 && rate >= 0.75) {
      strengths.push(`${mode}: ${Math.round(rate * 100)}% (${stat.passed}/${stat.total})`);
    } else if (stat.total >= 2 && rate < 0.6) {
      gaps.push(`${mode}: ${Math.round(rate * 100)}% (${stat.passed}/${stat.total})`);
    }
  }
  if (delayedOrTransferCount >= 2 && strengths.length < 3) {
    strengths.push(`დაყოვნებული გახსენება/გადატანა (${delayedOrTransferCount})`);
  }
  if (delayedOrTransferCount === 0) {
    gaps.push("საჭიროა დაყოვნებული გახსენება ან ახალ კონტექსტში გამოყენება");
  }
  if (hintCount + aiCount > substantive.length * 0.45) {
    gaps.push("ხშირი მინიშნება ან AI დახმარება — სცადე დამოუკიდებლად");
  }
  if (isStale) {
    gaps.push("მტკიცებულება მოძველებულია (180+ დღე) — საჭიროა განახლებული შემოწმება");
  }
  if (isContradictory) {
    gaps.push("შედეგებში არასტაბილური გაფანტვა ფიქსირდება — საჭიროა დამატებითი გადამოწმება");
  }

  return {
    skill,
    band,
    confidence,
    scoreEstimate,
    evidenceCount: skillEvents.length,
    substantiveCount: substantive.length,
    evidenceTypes,
    sources,
    lastAssessedAt,
    trend,
    strengths,
    gaps,
    whyChanged,
    nextActivityId,
  };
}

export function computeSkillProfile(params: {
  profile: Profile;
  events: LearningEvent[];
  vocab: VocabEntry[];
  lessons: LifeLessonRecord[];
  progress: ProgressState;
  now?: number;
}): {
  skills: SkillEstimate[];
  composite: CompositeSummary;
  delayedRetention: DelayedRetentionBucket[];
  reviewQueue: ReviewQueueBreakdown;
} {
  const now = params.now ?? Date.now();
  const profileEvents = params.events.filter((e) => e.profileId === params.profile.id);
  const profileVocab = params.vocab.filter((v) => (v.profileId ?? "parent") === params.profile.id);
  const profileLessons = params.lessons.filter((l) => l.profileId === params.profile.id);

  const skills = SKILL_DIMENSIONS.map((skill) =>
    estimateSkill(skill, profileEvents, profileVocab, profileLessons, params.progress, now),
  );

  const assessed = skills.filter((s) => s.band !== "insufficient_evidence" && s.scoreEstimate !== null);
  let composite: CompositeSummary = {
    available: false,
    band: null,
    score: null,
    averageConfidence: "none",
    assessedSkillCount: assessed.length,
    totalSkillCount: SKILL_DIMENSIONS.length,
  };

  if (assessed.length >= 2) {
    const avgScore = Math.round(
      assessed.reduce((sum, s) => sum + (s.scoreEstimate ?? 0), 0) / assessed.length,
    );
    const confRank: Record<ConfidenceLevel, number> = { none: 0, low: 1, moderate: 2, high: 3 };
    const avgConfNum = assessed.reduce((sum, s) => sum + confRank[s.confidence], 0) / assessed.length;
    const avgConf: ConfidenceLevel = avgConfNum >= 2.5 ? "high" : avgConfNum >= 1.6 ? "moderate" : "low";
    const cBand: Exclude<SkillBand, "insufficient_evidence"> =
      avgScore >= 82 ? "proficient" : avgScore >= 70 ? "functional" : avgScore >= 48 ? "developing" : "foundational";

    composite = {
      available: true,
      band: cBand,
      score: avgScore,
      averageConfidence: avgConf,
      assessedSkillCount: assessed.length,
      totalSkillCount: SKILL_DIMENSIONS.length,
    };
  }

  return {
    skills,
    composite,
    delayedRetention: computeDelayedRetention(profileEvents, params.profile.id),
    reviewQueue: analyzeReviewQueue(profileVocab, now),
  };
}

// ---- Adaptive Explainable Recommendation Engine ----

export function computeRecommendations(params: {
  profile: Profile;
  prefs: ProfileIntelligencePrefs;
  skills: SkillEstimate[];
  events: LearningEvent[];
  reviewQueue: ReviewQueueBreakdown;
  lessons: LifeLessonRecord[];
  aiConsent: boolean;
  ttsAvailable?: boolean;
  micAvailable?: boolean;
  now?: number;
}): AdaptiveRecommendation[] {
  const now = params.now ?? Date.now();
  const ttsOk = params.ttsAvailable ?? canSpeak();
  const micOk = params.micAvailable ?? canListen();
  const canAudio = ttsOk && !params.prefs.preferNoAudio;
  const canMic = micOk && !params.prefs.preferNoMic;
  const canAiTutor = params.aiConsent && (params.profile.kind === "parent" || params.profile.permissions.aiTeacher);

  const skillByKey = new Map(params.skills.map((s) => [s.skill, s]));
  const profileEvents = params.events.filter((e) => e.profileId === params.profile.id);

  // Recent fatigue window (last 6 hours)
  const sixHoursAgo = now - 6 * 3_600_000;
  const recentSourceCount = new Map<EvidenceSource, number>();
  const recentErrorsBySkill = new Map<SkillDimension, number>();
  const weekAgo = now - 7 * DAY_MS;

  for (const e of profileEvents) {
    if (e.timestamp >= sixHoursAgo) {
      recentSourceCount.set(e.source, (recentSourceCount.get(e.source) ?? 0) + 1);
    }
    if (e.timestamp >= weekAgo && e.passed === false) {
      recentErrorsBySkill.set(e.skill, (recentErrorsBySkill.get(e.skill) ?? 0) + 1);
    }
  }

  const dismissed = new Set(params.prefs.dismissedRecs);
  const isSnoozed = (id: RecommendationId) => (params.prefs.snoozedRecs[id] ?? 0) > now;

  type CandidateSpec = {
    id: RecommendationId;
    skill: SkillDimension;
    source: EvidenceSource;
    to: string;
    search?: Record<string, string>;
    titleKey: string;
    actionLabelKey: string;
    estMin: number;
    enabled: boolean;
    goals: LearnerGoal[];
    prerequisites?: SkillDimension[];
  };

  const candidates: CandidateSpec[] = [
    {
      id: "review_vocab_due",
      skill: "vocabulary",
      source: "vocab_sm2",
      to: "/vocabulary",
      titleKey: "ლექსიკონის გამეორება (SM-2)",
      actionLabelKey: "გამეორების დაწყება",
      estMin: Math.min(15, Math.max(4, Math.ceil(Math.max(1, params.reviewQueue.dueTotal) * 0.8))),
      enabled: params.reviewQueue.dueTotal > 0 || params.reviewQueue.totalCount > 0,
      goals: ["general", "everyday_life", "reading_texts", "heritage_study"],
    },
    {
      id: "practice_cloze_transfer",
      skill: "grammar",
      source: "practice",
      to: "/practice",
      search: { tab: "cloze" },
      titleKey: "კონტექსტური გამოტოვებული სიტყვები",
      actionLabelKey: "კონტექსტის ვარჯიში",
      estMin: 6,
      enabled: true,
      goals: ["general", "reading_texts", "everyday_life"],
      prerequisites: ["vocabulary"],
    },
    {
      id: "practice_scramble_recall",
      skill: "vocabulary",
      source: "practice",
      to: "/practice",
      search: { tab: "scramble" },
      titleKey: "სიტყვის აწყობა და აქტიური გახსენება",
      actionLabelKey: "ასოების აწყობა",
      estMin: 5,
      enabled: true,
      goals: ["general", "everyday_life"],
    },
    {
      id: "reading_with_check",
      skill: "reading",
      source: "reader",
      to: "/read",
      titleKey: "კითხვა და თარგმანის შემოწმება",
      actionLabelKey: "კითხვაზე გადასვლა",
      estMin: 10,
      enabled: true,
      goals: ["general", "reading_texts", "heritage_study"],
      prerequisites: ["vocabulary"],
    },
    {
      id: "life_lesson_transfer",
      skill: "reading",
      source: "life_lesson",
      to: "/lesson",
      titleKey: "რეალური მასალის გაკვეთილი და ქვიზი",
      actionLabelKey: "გაკვეთილის გახსნა",
      estMin: 12,
      enabled: params.lessons.length > 0 || params.aiConsent,
      goals: ["general", "reading_texts", "everyday_life"],
    },
    {
      id: "writing_practice",
      skill: "writing",
      source: "write",
      to: params.lessons.length > 0 ? "/lesson" : "/write",
      titleKey: "წერისა და ასოების მოხაზვის პრაქტიკა",
      actionLabelKey: "წერის პრაქტიკა",
      estMin: 7,
      enabled: true,
      goals: ["general", "reading_texts"],
      prerequisites: ["vocabulary", "grammar"],
    },
    {
      id: "listening_walk",
      skill: "listening",
      source: "walk",
      to: "/walk",
      titleKey: "აუდიო გასეირნება (მოსმენა და პასუხი)",
      actionLabelKey: "მოსმენის დაწყება",
      estMin: 8,
      enabled: canAudio,
      goals: ["everyday_life", "conversation", "general"],
    },
    {
      id: "speaking_coach",
      skill: "speaking",
      source: "coach",
      to: "/coach",
      titleKey: "ხმამაღლა კითხვის მწვრთნელი",
      actionLabelKey: "კითხვა ხმამაღლა",
      estMin: 8,
      enabled: canAudio || canMic,
      goals: ["conversation", "everyday_life"],
      prerequisites: ["reading"],
    },
    {
      id: "pragmatic_tutor",
      skill: "pragmatic",
      source: "teacher",
      to: "/teacher",
      titleKey: "პრაქტიკული დიალოგი AI მასწავლებელთან",
      actionLabelKey: "დიალოგის დაწყება",
      estMin: 10,
      enabled: canAiTutor,
      goals: ["conversation", "everyday_life"],
      prerequisites: ["vocabulary", "grammar"],
    },
    {
      id: "grammar_roots",
      skill: "grammar",
      source: "roots",
      to: "/practice",
      search: { tab: "roots" },
      titleKey: "ებრაული ფესვებისა და სტრუქტურის ანალიზი",
      actionLabelKey: "ფესვების გახსნა",
      estMin: 6,
      enabled: true,
      goals: ["heritage_study", "reading_texts"],
    },
  ];

  const availMin = Math.max(5, params.prefs.availableMinutes || params.profile.dailyGoalMin || 15);
  const scored: AdaptiveRecommendation[] = [];

  for (const c of candidates) {
    if (!c.enabled || dismissed.has(c.id) || isSnoozed(c.id)) continue;

    let score = 20;
    const reasons: RecommendationReason[] = [];
    const sk = skillByKey.get(c.skill);
    const recentErrors = recentErrorsBySkill.get(c.skill) ?? 0;

    // 1. Overdue & due-today SM-2 items
    if (c.id === "review_vocab_due") {
      if (params.reviewQueue.overdue.length > 0) {
        score += 48 + Math.min(20, params.reviewQueue.overdue.length * 3);
        reasons.push({
          key: "reason_overdue_reviews",
          vars: { n: params.reviewQueue.overdue.length },
        });
      } else if (params.reviewQueue.dueToday.length > 0) {
        score += 36 + Math.min(14, params.reviewQueue.dueToday.length * 2);
        reasons.push({
          key: "reason_due_today",
          vars: { n: params.reviewQueue.dueToday.length },
        });
      } else {
        score -= 10;
      }
    }

    // 2. Weak skill or insufficient evidence in focus area
    if (sk) {
      if (sk.band === "foundational" || sk.band === "developing") {
        score += 24;
        reasons.push({
          key: "reason_weak_skill",
          vars: { skill: SKILL_SHORT_KEY[c.skill] },
        });
      } else if (sk.band === "insufficient_evidence") {
        score += 14;
        if (reasons.length === 0) {
          reasons.push({
            key: "reason_insufficient_skill",
            vars: { skill: SKILL_SHORT_KEY[c.skill] },
          });
        }
      }
      if (sk.trend === "declining") {
        score += 14;
      }
    }

    // 3. Recent errors
    if (recentErrors >= 2) {
      score += Math.min(22, recentErrors * 5);
      reasons.push({
        key: "reason_recent_errors",
        vars: { n: recentErrors, skill: SKILL_SHORT_KEY[c.skill] },
      });
    }

    // 4. Learner goal alignment & custom focus
    if (c.goals.includes(params.prefs.learningGoal)) {
      score += 15;
      reasons.push({
        key: "reason_goal_match",
        vars: { goal: GOAL_LABEL_KEY[params.prefs.learningGoal] },
      });
    }
    if (params.prefs.focusSkills.includes(c.skill)) {
      score += 14;
    }

    // 5. Prerequisite check (soft guidance without blocking)
    let prerequisitesNoteKey: string | undefined;
    if (c.prerequisites?.length) {
      const weakPrereq = c.prerequisites.find((p) => {
        const est = skillByKey.get(p);
        return est && est.band === "foundational" && (est.scoreEstimate ?? 0) < 42;
      });
      if (weakPrereq === "vocabulary") {
        score -= 6;
        prerequisitesNoteKey = "პირველ რიგში სასურველია საბაზისო სიტყვების გამეორებაც";
      }
    }

    // 6. Time budget fit
    if (c.estMin <= availMin) {
      score += 8;
      if (reasons.length < 2) {
        reasons.push({
          key: "reason_fits_time",
          vars: { min: c.estMin },
        });
      }
    } else {
      score -= Math.min(18, (c.estMin - availMin) * 2);
    }

    // 7. Variety & fatigue avoidance
    const recentCount = recentSourceCount.get(c.source) ?? 0;
    if (recentCount >= 3) {
      score -= (recentCount - 2) * 18;
    } else if (recentCount === 0 && profileEvents.length > 0 && reasons.length < 2) {
      score += 5;
      reasons.push({ key: "reason_variety_switch" });
    }

    // Keep 1–2 concise reasons max
    const topReasons = reasons.slice(0, 2);
    if (topReasons.length === 0) {
      topReasons.push({ key: "reason_fits_time", vars: { min: c.estMin } });
    }

    scored.push({
      id: c.id,
      skill: c.skill,
      to: c.to,
      ...(c.search ? { search: c.search } : {}),
      titleKey: c.titleKey,
      actionLabelKey: c.actionLabelKey,
      estMin: c.estMin,
      priorityScore: score,
      reasons: topReasons,
      ...(prerequisitesNoteKey ? { prerequisitesNoteKey } : {}),
    });
  }

  return scored.sort((a, b) => b.priorityScore - a.priorityScore);
}

// ---- Helper converters for existing app instrumentation ----

export function mapActivityToSkill(act: Activity): SkillDimension {
  switch (act) {
    case "quiz":
    case "scramble":
    case "mission":
    case "arcade":
    case "wordquest":
      return "vocabulary";
    case "cloze":
    case "roots":
    case "alphabet":
      return "grammar";
    case "read":
    case "lesson":
      return "reading";
    case "walk":
      return "listening";
    case "write":
      return "writing";
    case "pronounce":
    case "coach":
      return "speaking";
    case "exchange":
    case "chat":
    case "correct":
      return "pragmatic";
  }
}

export function isVoiceSupported(prefs?: Pick<ProfileIntelligencePrefs, "preferNoAudio" | "preferNoMic">, permissions?: Permissions) {
  return {
    tts: canSpeak() && !prefs?.preferNoAudio,
    mic: canListen() && !prefs?.preferNoMic,
    aiTeacher: permissions ? permissions.aiTeacher : true,
  };
}
