// Verified Language Passport: evidence-backed portfolio compiler, strict claim-origin
// separation, privacy-preserving snapshot builder, appeal management, and local persistence.
import { useSyncExternalStore } from "react";
import {
  estimateSkill,
  SKILL_DIMENSIONS,
  type CompositeSummary,
  type ConfidenceLevel,
  type LearningEvent,
  type ProfileIntelligencePrefs,
  type SelfReportedLevel,
  type SkillBand,
  type SkillDimension,
  type SkillEstimate,
} from "./intelligence";
import type { LifeLessonRecord } from "./life-lesson";
import { getPublicMission, type MissionAttemptRecord } from "./missions";
import type { Profile } from "./profiles";
import type { ProgressState } from "./progress";
import type { Lang } from "./text";
import type { VocabEntry } from "./vocab";

export const PASSPORT_METHODOLOGY_VERSION = "lv-passport-v1.0";
export const PASSPORT_RUBRIC_VERSION = "lv-rubric-v1.0";
export const DEFAULT_AI_MODEL_VERSION = "gemini-4-hydrogen";

export type PassportEvidenceCategory =
  | "reading_comprehension"
  | "listening_comprehension"
  | "writing_sample"
  | "speaking_interaction"
  | "vocabulary_context"
  | "grammar_productive"
  | "mission_outcome"
  | "peer_feedback"
  | "self_report";

export type ClaimOrigin =
  | "app_estimated"
  | "self_reported"
  | "peer_reviewed"
  | "externally_verified";

export type AssistanceLevel = "independent" | "hints" | "ai_assisted" | "peer_assisted";

export type AppealReason =
  | "inaccurate_score"
  | "wrong_language"
  | "technical_glitch"
  | "unfair_assistance_flag"
  | "other";

export type AppealStatus =
  | "submitted"
  | "acknowledged"
  | "excluded_from_summary"
  | "resolved";

export type PassportEvidenceItem = {
  sourceKey: string;
  skill: SkillDimension;
  language: Lang;
  category: PassportEvidenceCategory;
  claimOrigin: ClaimOrigin;
  assistanceLevel: AssistanceLevel;
  taskContext: string;
  date: number;
  assessmentMethod: string;
  resultSummary: string;
  score: number | null;
  passed: boolean | null;
  confidence: ConfidenceLevel;
  limitations: string;
  rubricVersion: string;
  modelVersion: string | null;
  sourceRoute: string | null;
  sampleExcerpt: string | null;
  sampleEligible: boolean;
  /** True only when derived from non-substantive exposure/completion events. */
  completionOnly?: boolean;
};

export type PassportAppealRecord = {
  id: string;
  profileId: string;
  evidenceSourceKey: string;
  reason: AppealReason;
  explanation: string;
  status: AppealStatus;
  excludeFromSummary: boolean;
  createdAt: number;
  updatedAt: number;
};

export type PassportShareScope = {
  targetLanguages: Lang[];
  includeSummary: boolean;
  includeTimeline: boolean;
  includeSamples: boolean;
  includePeerFeedback: boolean;
  includeSelfReport: boolean;
  includeAppealsNote: boolean;
};

export const DEFAULT_SHARE_SCOPE: PassportShareScope = {
  targetLanguages: ["he", "en"],
  includeSummary: true,
  includeTimeline: true,
  includeSamples: false,
  includePeerFeedback: true,
  includeSelfReport: true,
  includeAppealsNote: true,
};

export type PassportProfileSettings = {
  profileId: string;
  displayName: string;
  avatarUrl: string | null;
  headline: string;
  targetLanguages: Lang[];
  selectedSampleIds: string[];
  nextGoals: string[];
  visibilityDefaults: PassportShareScope;
  updatedAt: number;
};

export type PeerFeedbackInput = {
  id: string;
  matchId?: string;
  targetLang: Lang;
  rating?: number | null;
  badges?: string[];
  comment?: string;
  sharedHighlight?: string;
  phrases?: string[];
  createdAt: number;
};

export type LanguageCapabilitySection = {
  language: Lang;
  skills: SkillEstimate[];
  composite: CompositeSummary;
  evidenceCount: number;
  substantiveCount: number;
  strengths: string[];
  nextGoals: string[];
  lastAssessedAt: number | null;
};

export type CompiledLanguagePassport = {
  profileId: string;
  displayName: string;
  avatarUrl: string | null;
  headline: string;
  targetLanguages: Lang[];
  methodologyVersion: string;
  rubricVersion: string;
  lastUpdatedAt: number | null;
  selfReported: {
    level: SelfReportedLevel;
    updatedAt: number | null;
    origin: "self_reported";
  };
  languageSections: LanguageCapabilitySection[];
  evidenceTimeline: PassportEvidenceItem[];
  peerFeedback: PassportEvidenceItem[];
  externallyVerified: PassportEvidenceItem[];
  workSamples: PassportEvidenceItem[];
  appeals: PassportAppealRecord[];
  excludedCount: number;
  userGoals: string[];
};

export type SharedPassportSnapshot = {
  schemaVersion: "lv-shared-passport-v1";
  isOfficialCertificate: false;
  portfolioType: "shared_learning_portfolio";
  methodologyVersion: string;
  rubricVersion: string;
  generatedAt: number;
  lastUpdatedAt: number | null;
  learner: {
    displayName: string;
    avatarUrl: string | null;
    headline: string;
  };
  scope: PassportShareScope;
  selfReported: CompiledLanguagePassport["selfReported"] | null;
  languageSections: LanguageCapabilitySection[];
  evidenceTimeline: PassportEvidenceItem[];
  selectedSamples: PassportEvidenceItem[];
  peerFeedback: PassportEvidenceItem[];
  externallyVerified: PassportEvidenceItem[];
  userGoals: string[];
  excludedAppealsCount: number;
  methodologyNotice: string;
  evidenceSourceKeys?: string[];
  snapshotDigest?: string;
};

export const CATEGORY_LABEL_KEY: Record<PassportEvidenceCategory, string> = {
  reading_comprehension: "კითხვის გაგება",
  listening_comprehension: "მოსმენის გაგება",
  writing_sample: "წერითი ნიმუში და შეფასება",
  speaking_interaction: "საუბარი და ინტერაქცია",
  vocabulary_context: "ლექსიკის გახსენება კონტექსტში",
  grammar_productive: "გრამატიკა პროდუქტიულ დავალებაში",
  mission_outcome: "პრაქტიკული მისიის შედეგი",
  peer_feedback: "პარტნიორის უკუკავშირი (არაოფიციალური)",
  self_report: "მოსწავლის თვითშეფასება",
};

export const CLAIM_ORIGIN_LABEL_KEY: Record<ClaimOrigin, string> = {
  app_estimated: "აპლიკაციის შეფასება",
  self_reported: "თვითშეფასება",
  peer_reviewed: "პარტნიორის შეფასება",
  externally_verified: "გარე ვერიფიცირებული სერტიფიკატი",
};

export const ASSISTANCE_LABEL_KEY: Record<AssistanceLevel, string> = {
  independent: "დამოუკიდებელი",
  hints: "მინიშნებებით",
  ai_assisted: "AI-დახმარებით",
  peer_assisted: "პარტნიორის დახმარებით",
};

export const APPEAL_REASON_LABEL_KEY: Record<AppealReason, string> = {
  inaccurate_score: "უზუსტო ქულა",
  wrong_language: "არასწორი ენა",
  technical_glitch: "ტექნიკური ხარვეზი",
  unfair_assistance_flag: "დახმარების დონე არასწორია",
  other: "სხვა მიზეზი",
};

const PASSPORT_STORAGE_KEY = "lv.passport.v1";

type StoredPassportState = {
  profiles: Record<string, PassportProfileSettings>;
  snapshots: Record<string, PassportEvidenceItem[]>;
  appeals: Record<string, PassportAppealRecord[]>;
};

const EMPTY_STORED: StoredPassportState = {
  profiles: {},
  snapshots: {},
  appeals: {},
};

let cache: StoredPassportState = EMPTY_STORED;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(PASSPORT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPassportState>;
      cache = {
        profiles: parsed.profiles && typeof parsed.profiles === "object" ? parsed.profiles : {},
        snapshots: parsed.snapshots && typeof parsed.snapshots === "object" ? parsed.snapshots : {},
        appeals: parsed.appeals && typeof parsed.appeals === "object" ? parsed.appeals : {},
      };
    }
  } catch {
    cache = EMPTY_STORED;
  }
}

function commit(next: StoredPassportState) {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(cache));
    } catch {
      /* ignore storage quota failures */
    }
  }
  subs.forEach((fn) => fn());
}

export function subscribePassport(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function sanitizeAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  return null;
}

export function defaultPassportSettings(
  profileId: string,
  fallbackName = "",
): PassportProfileSettings {
  return {
    profileId,
    displayName: fallbackName,
    avatarUrl: null,
    headline: "",
    targetLanguages: ["he", "en"],
    selectedSampleIds: [],
    nextGoals: [],
    visibilityDefaults: { ...DEFAULT_SHARE_SCOPE },
    updatedAt: 0,
  };
}

export function getPassportSettings(
  profileId: string,
  fallbackName = "",
): PassportProfileSettings {
  load();
  const stored = cache.profiles[profileId];
  if (!stored) return defaultPassportSettings(profileId, fallbackName);
  return {
    ...defaultPassportSettings(profileId, fallbackName),
    ...stored,
    profileId,
    displayName: stored.displayName || fallbackName,
    avatarUrl: sanitizeAvatarUrl(stored.avatarUrl),
    visibilityDefaults: {
      ...DEFAULT_SHARE_SCOPE,
      ...(stored.visibilityDefaults ?? {}),
    },
  };
}

export function usePassportSettings(
  profileId: string,
  fallbackName = "",
): PassportProfileSettings {
  const store = useSyncExternalStore(
    subscribePassport,
    () => {
      load();
      return cache;
    },
    () => EMPTY_STORED,
  );
  const stored = store.profiles[profileId];
  if (!stored) return defaultPassportSettings(profileId, fallbackName);
  return {
    ...defaultPassportSettings(profileId, fallbackName),
    ...stored,
    profileId,
    displayName: stored.displayName || fallbackName,
    avatarUrl: sanitizeAvatarUrl(stored.avatarUrl),
    visibilityDefaults: {
      ...DEFAULT_SHARE_SCOPE,
      ...(stored.visibilityDefaults ?? {}),
    },
  };
}

export function updatePassportSettings(
  profileId: string,
  patch: Partial<Omit<PassportProfileSettings, "profileId">>,
  fallbackName = "",
): PassportProfileSettings {
  load();
  const prev = getPassportSettings(profileId, fallbackName);
  const next: PassportProfileSettings = {
    ...prev,
    ...patch,
    profileId,
    avatarUrl:
      patch.avatarUrl !== undefined ? sanitizeAvatarUrl(patch.avatarUrl) : prev.avatarUrl,
    targetLanguages:
      patch.targetLanguages && patch.targetLanguages.length > 0
        ? ([...new Set(patch.targetLanguages)].filter(
            (l): l is Lang => l === "he" || l === "en" || l === "ka",
          ) as Lang[])
        : prev.targetLanguages,
    updatedAt: Date.now(),
  };
  commit({
    ...cache,
    profiles: { ...cache.profiles, [profileId]: next },
  });
  return next;
}

export function getPassportAppeals(profileId: string): PassportAppealRecord[] {
  load();
  return cache.appeals[profileId] ?? [];
}

export function usePassportAppeals(profileId: string): PassportAppealRecord[] {
  const store = useSyncExternalStore(
    subscribePassport,
    () => {
      load();
      return cache;
    },
    () => EMPTY_STORED,
  );
  return store.appeals[profileId] ?? [];
}

export function savePassportAppeal(
  profileId: string,
  input: {
    evidenceSourceKey: string;
    reason: AppealReason;
    explanation: string;
    excludeFromSummary: boolean;
  },
): PassportAppealRecord {
  load();
  const now = Date.now();
  const list = cache.appeals[profileId] ?? [];
  const existing = list.find((a) => a.evidenceSourceKey === input.evidenceSourceKey);
  const record: PassportAppealRecord = {
    id: existing?.id ?? `apl_${now}_${Math.random().toString(36).slice(2, 8)}`,
    profileId,
    evidenceSourceKey: input.evidenceSourceKey,
    reason: input.reason,
    explanation: input.explanation.trim().slice(0, 1000),
    status: input.excludeFromSummary ? "excluded_from_summary" : "submitted",
    excludeFromSummary: input.excludeFromSummary,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const nextList = [record, ...list.filter((a) => a.evidenceSourceKey !== input.evidenceSourceKey)];
  commit({
    ...cache,
    appeals: { ...cache.appeals, [profileId]: nextList },
  });
  return record;
}

export function removePassportAppeal(profileId: string, evidenceSourceKey: string) {
  load();
  const list = (cache.appeals[profileId] ?? []).filter(
    (a) => a.evidenceSourceKey !== evidenceSourceKey,
  );
  commit({
    ...cache,
    appeals: { ...cache.appeals, [profileId]: list },
  });
}

export function getPassportSnapshots(profileId: string): PassportEvidenceItem[] {
  load();
  return cache.snapshots[profileId] ?? [];
}

export function upsertPassportSnapshots(profileId: string, items: PassportEvidenceItem[]) {
  load();
  const existing = cache.snapshots[profileId] ?? [];
  const byKey = new Map<string, PassportEvidenceItem>();
  // Preserve existing historical snapshots for the same rubricVersion so rubric shifts never overwrite old records
  for (const item of existing) {
    byKey.set(`${item.sourceKey}::${item.rubricVersion}`, item);
  }
  let added = false;
  for (const item of items) {
    const key = `${item.sourceKey}::${item.rubricVersion}`;
    if (!byKey.has(key)) {
      byKey.set(key, item);
      added = true;
    }
  }
  if (!added) return;
  const merged = [...byKey.values()].sort((a, b) => b.date - a.date).slice(0, 500);
  commit({
    ...cache,
    snapshots: { ...cache.snapshots, [profileId]: merged },
  });
}

export function replacePassportState(
  profileId: string,
  data: {
    settings?: PassportProfileSettings;
    snapshots?: PassportEvidenceItem[];
    appeals?: PassportAppealRecord[];
  },
) {
  load();
  commit({
    profiles: data.settings
      ? { ...cache.profiles, [profileId]: data.settings }
      : cache.profiles,
    snapshots: data.snapshots
      ? { ...cache.snapshots, [profileId]: data.snapshots }
      : cache.snapshots,
    appeals: data.appeals
      ? { ...cache.appeals, [profileId]: data.appeals }
      : cache.appeals,
  });
}

export function clearPassportForProfile(profileId: string) {
  load();
  const nextProfiles = { ...cache.profiles };
  const nextSnapshots = { ...cache.snapshots };
  const nextAppeals = { ...cache.appeals };
  delete nextProfiles[profileId];
  delete nextSnapshots[profileId];
  delete nextAppeals[profileId];
  commit({ profiles: nextProfiles, snapshots: nextSnapshots, appeals: nextAppeals });
}

export function clearAllPassportData() {
  load();
  commit(EMPTY_STORED);
}

// ---- Deterministic Evidence Compiler ----

function resolveAssistance(ev: LearningEvent): AssistanceLevel {
  if (ev.source === "exchange") return "peer_assisted";
  if (ev.conditions.aiAssisted) return "ai_assisted";
  if (ev.conditions.hintUsed || (ev.conditions.retries ?? 0) > 0) return "hints";
  return "independent";
}

function resolveCategory(ev: LearningEvent): PassportEvidenceCategory {
  if (ev.eventKind === "self_report" || ev.source === "self_report") return "self_report";
  if (ev.source === "exchange") return "peer_feedback";
  if (ev.source === "missions") return "mission_outcome";
  switch (ev.skill) {
    case "reading":
      return "reading_comprehension";
    case "listening":
      return "listening_comprehension";
    case "writing":
      return "writing_sample";
    case "speaking":
    case "pronunciation":
      return "speaking_interaction";
    case "vocabulary":
      return "vocabulary_context";
    case "grammar":
      return "grammar_productive";
    case "pragmatic":
    default:
      return ev.conditions.mode === "writing"
        ? "writing_sample"
        : ev.conditions.mode === "conversation"
          ? "speaking_interaction"
          : "mission_outcome";
  }
}

function resolveSourceRoute(source: LearningEvent["source"]): string | null {
  switch (source) {
    case "vocab_sm2":
      return "/vocabulary";
    case "practice":
    case "roots":
    case "alphabet":
      return "/practice";
    case "reader":
      return "/read";
    case "life_lesson":
      return "/lesson";
    case "write":
      return "/write";
    case "coach":
      return "/coach";
    case "walk":
      return "/walk";
    case "teacher":
      return "/teacher";
    case "exchange":
      return "/exchange";
    case "missions":
      return "/missions";
    case "self_report":
      return "/intelligence";
  }
}

function resolveAssessmentMethod(ev: LearningEvent): string {
  if (ev.skill === "pronunciation" && ev.conditions.transcriptOnly === false) {
    return "აკუსტიკური გამოთქმის ანალიზი (Azure Speech)";
  }
  if (ev.source === "vocab_sm2") {
    return ev.eventKind === "delayed_recall"
      ? "SM-2 დაყოვნებული გახსენება"
      : "SM-2 ლექსიკური შემოწმება";
  }
  if (ev.source === "missions") {
    return ev.conditions.aiAssisted
      ? "მისიის სიმულაცია + AI შეფასება"
      : "მისიის სტანდარტული რუბრიკა (სიმულაცია)";
  }
  if (ev.source === "life_lesson") {
    return ev.eventKind === "transfer"
      ? "ტექსტის გაგების ქვიზი (Life-to-Lesson)"
      : "დავალება ტექსტურ მასალაზე";
  }
  if (ev.source === "exchange") {
    return "ენის გაცვლის პარტნიორული პრაქტიკა";
  }
  if (ev.source === "coach" || ev.source === "teacher") {
    return ev.conditions.aiAssisted
      ? "AI მასწავლებლის სავარჯიშო შეფასება"
      : "ტექსტური ტრანსკრიპტის შემოწმება";
  }
  if (ev.source === "walk") {
    return "აუდიო მოსმენისა და გახსენების შემოწმება";
  }
  if (ev.source === "self_report") {
    return "მოსწავლის თვითშეფასება";
  }
  return "ავტომატური სავარჯიშოს შემოწმება";
}

function resolveLimitations(ev: LearningEvent): string {
  if (ev.skill === "pronunciation" && ev.conditions.transcriptOnly !== false) {
    return "ტრანსკრიპტზე დაფუძნებული შემოწმება — აკუსტიკური ფონეტიკური ანალიზი არ ჩატარებულა.";
  }
  if (ev.skill === "speaking" && ev.conditions.transcriptOnly === true) {
    return "საუბრის ტრანსკრიპტის შემოწმება — აკუსტიკური და ფონეტიკური ანალიზი არ ჩატარებულა.";
  }
  if (ev.skill === "pronunciation" && ev.conditions.transcriptOnly === false) {
    return "ავტომატური აკუსტიკური შეფასება; ენის მიხედვით მეტრიკები შეიძლება ნაწილობრივი იყოს.";
  }
  if (ev.source === "exchange") {
    return "პარტნიორული / თვითრეფლექსიური შეფასება — არ წარმოადგენს ოფიციალურ ტესტს.";
  }
  if (ev.source === "missions") {
    return "სიმულაციური სცენარი დაცულ გარემოში — არა რეალური გარე გამოცდა.";
  }
  if (ev.eventKind === "completion" || ev.eventKind === "exposure") {
    return "მხოლოდ დასრულების/გაცნობის ჩანაწერი — ცოდნის დონეს დამოუკიდებლად არ ადასტურებს.";
  }
  if (ev.conditions.aiAssisted) {
    return "AI-დახმარებით შეფასებული სავარჯიშო — აპლიკაციის შეფასება, არა აკრედიტებული გამოცდა.";
  }
  if (ev.conditions.hintUsed || (ev.conditions.retries ?? 0) > 0) {
    return "შესრულებულია მინიშნებით ან განმეორებითი ცდებით.";
  }
  return "ერთეული სავარჯიშო ცდა აპლიკაციაში — საჭიროებს განმეორებით დადასტურებას დროში.";
}

function isTranscriptOnlySpeechEvent(ev: LearningEvent): boolean {
  if (ev.conditions.transcriptOnly === true && (ev.skill === "pronunciation" || ev.skill === "speaking")) {
    return true;
  }
  return ev.skill === "pronunciation" && ev.conditions.transcriptOnly !== false;
}

function isSelfRatedExchangeEvent(ev: LearningEvent): boolean {
  return ev.source === "exchange" && Boolean(ev.conditions.confidenceRated);
}

function resolveEventConfidence(ev: LearningEvent): ConfidenceLevel {
  if (ev.eventKind === "self_report" || ev.source === "self_report") return "none";
  if (isTranscriptOnlySpeechEvent(ev)) return "none";
  if (ev.score === null || ev.eventKind === "exposure" || ev.eventKind === "completion") return "low";
  if (isSelfRatedExchangeEvent(ev)) return "low";
  if (ev.eventKind === "transfer" || ev.eventKind === "delayed_recall") {
    return ev.conditions.aiAssisted || ev.conditions.hintUsed ? "moderate" : "high";
  }
  return ev.conditions.aiAssisted ? "low" : "moderate";
}

function eventToEvidenceItem(ev: LearningEvent): PassportEvidenceItem | null {
  if (ev.eventKind === "self_report" || ev.source === "self_report") {
    return null; // Handled separately in dedicated selfReported section
  }
  // Never emit speaking/pronunciation score claims for transcript-only checks
  const isTranscriptOnlySpeech = isTranscriptOnlySpeechEvent(ev);
  const isSelfRatedExchange = isSelfRatedExchangeEvent(ev);
  const assistance = resolveAssistance(ev);
  const category = resolveCategory(ev);
  const isCompletionOnly =
    ev.eventKind === "completion" ||
    ev.eventKind === "exposure" ||
    ev.score === null ||
    isSelfRatedExchange;

  const resultSummary = isTranscriptOnlySpeech
    ? "ტექსტური ტრანსკრიპტის ცდა (აკუსტიკური ქულა შეუფასებელია)"
    : isSelfRatedExchange
      ? "მოსწავლის თვითრეფლექსია გაცვლის სესიაზე (ქულის გარეშე)"
      : ev.score !== null
        ? `${ev.score}/100${ev.passed === true ? " · ჩაბარებულია" : ev.passed === false ? " · საჭიროებს გამეორებას" : ""}`
        : isCompletionOnly
          ? "დაფიქსირდა დასრულება/გაცნობა (ქულის გარეშე)"
          : "შედეგი ჩანიშნულია";

  return {
    sourceKey: `ev:${ev.id}`,
    skill: ev.skill,
    language: ev.targetLang,
    category,
    // Exchange self-ratings/timer events are app-recorded events; peer_reviewed comes strictly from attributable peerFeedback rows
    claimOrigin: "app_estimated",
    assistanceLevel: assistance,
    taskContext: ev.summary?.trim() || `${ev.source} (${ev.skill})`,
    date: ev.timestamp,
    assessmentMethod: resolveAssessmentMethod(ev),
    resultSummary,
    score: isTranscriptOnlySpeech || isSelfRatedExchange ? null : ev.score,
    passed: isTranscriptOnlySpeech || isSelfRatedExchange ? null : ev.passed,
    confidence: resolveEventConfidence(ev),
    limitations: resolveLimitations(ev),
    rubricVersion: PASSPORT_RUBRIC_VERSION,
    modelVersion:
      ev.skill === "pronunciation" && ev.conditions.transcriptOnly === false
        ? "azure_speech"
        : ev.conditions.aiAssisted
          ? DEFAULT_AI_MODEL_VERSION
          : null,
    sourceRoute: resolveSourceRoute(ev.source),
    sampleExcerpt: null,
    sampleEligible: false,
    completionOnly: isCompletionOnly || isTranscriptOnlySpeech,
  };
}

function deduplicateEvents(
  events: LearningEvent[],
  profileId: string,
  completedMissionIds: Set<string>,
): LearningEvent[] {
  const seenFingerprints = new Set<string>();
  const out: LearningEvent[] = [];
  for (const ev of events) {
    if (ev.profileId !== profileId) continue;
    // Do not double-count a completed mission when an authoritative MissionAttemptRecord is already compiled
    if (
      ev.source === "missions" &&
      ev.eventKind === "completion" &&
      ev.itemId?.startsWith("mission:") &&
      completedMissionIds.has(ev.itemId.slice("mission:".length))
    ) {
      continue;
    }
    if (ev.itemId) {
      const minuteBucket = Math.floor(ev.timestamp / 60_000);
      const fp = `${ev.source}|${ev.skill}|${ev.eventKind}|${ev.targetLang}|${ev.itemId}|${minuteBucket}`;
      if (seenFingerprints.has(fp)) continue;
      seenFingerprints.add(fp);
    }
    out.push(ev);
  }
  return out;
}

export function compilePassportEvidence(params: {
  profileId: string;
  events: LearningEvent[];
  lessons?: LifeLessonRecord[];
  missions?: MissionAttemptRecord[];
  peerFeedback?: PeerFeedbackInput[];
  historicalSnapshots?: PassportEvidenceItem[];
}): {
  timeline: PassportEvidenceItem[];
  peerFeedback: PassportEvidenceItem[];
  workSamples: PassportEvidenceItem[];
} {
  const byKey = new Map<string, PassportEvidenceItem>();

  const completedMissions = (params.missions ?? []).filter(
    (m) => m.profileId === params.profileId && m.status === "completed",
  );
  const completedMissionIds = new Set(completedMissions.map((m) => m.missionId));

  // 1. Canonical Learning Events (deduplicated, excluding self-reports & duplicated missions)
  const dedupedEvents = deduplicateEvents(params.events, params.profileId, completedMissionIds);
  for (const ev of dedupedEvents) {
    const item = eventToEvidenceItem(ev);
    if (item) byKey.set(item.sourceKey, item);
  }

  // 2. Life-to-Lesson user writing drafts (explicit opt-in work sample candidates only)
  // Note: NEVER exposes private raw source documents, only learner's own written draft excerpt.
  for (const lesson of params.lessons ?? []) {
    if (lesson.profileId !== params.profileId) continue;
    for (const [taskIdxStr, draft] of Object.entries(lesson.writingDrafts ?? {})) {
      const clean = draft.trim();
      if (clean.length < 12) continue;
      const sourceKey = `lesson-draft:${lesson.id}:${taskIdxStr}`;
      if (byKey.has(sourceKey)) continue;
      byKey.set(sourceKey, {
        sourceKey,
        skill: "writing",
        language: lesson.sourceLang,
        category: "writing_sample",
        claimOrigin: "app_estimated",
        assistanceLevel: "independent",
        taskContext: `${lesson.title} — წერითი დავალება #${Number(taskIdxStr) + 1}`,
        date: lesson.updatedAt,
        assessmentMethod: "მოსწავლის წერითი ნამუშევარი (Life-to-Lesson)",
        resultSummary: `${clean.length} სიმბოლო · მზადაა პორტფოლიოს ნიმუშად არჩევისთვის`,
        score: null,
        passed: null,
        confidence: "low",
        limitations: "სამუშაო ნიმუში ავტომატური ქულის გარეშე; ჩანს გაზიარებისას მხოლოდ შენი თანხმობით.",
        rubricVersion: PASSPORT_RUBRIC_VERSION,
        modelVersion: null,
        sourceRoute: "/lesson",
        sampleExcerpt: clean.slice(0, 420),
        sampleEligible: true,
        completionOnly: true,
      });
    }
  }

  // 3. Completed Real-World Mission outcomes (explicitly tagged as simulated practice)
  for (const attempt of completedMissions) {
    const pub = getPublicMission(attempt.missionId);
    const sourceKey = `mission:${attempt.attemptId}`;
    const lastLearnerTurn = [...attempt.transcript]
      .reverse()
      .find((turn) => turn.role === "learner" && turn.text.trim().length >= 8);

    const assistance: AssistanceLevel =
      attempt.evaluationMode === "ai_assisted"
        ? "ai_assisted"
        : attempt.difficulty === "supported" || attempt.hintsUsed > 0 || attempt.retriesCount > 0
          ? "hints"
          : "independent";

    const hasScore = typeof attempt.score === "number" && Number.isFinite(attempt.score);
    const score = hasScore ? attempt.score : null;

    byKey.set(sourceKey, {
      sourceKey,
      skill: pub?.requiredSkills[0] ?? "pragmatic",
      language: attempt.targetLang,
      category: "mission_outcome",
      claimOrigin: "app_estimated",
      assistanceLevel: assistance,
      taskContext: pub ? pub.title.ka : attempt.missionId,
      date: attempt.completedAt ?? attempt.updatedAt,
      assessmentMethod:
        attempt.evaluationMode === "ai_assisted"
          ? "სცენარული მისია + AI შეფასება (სიმულაცია)"
          : "სცენარული მისიის რუბრიკა (სიმულაცია)",
      resultSummary: hasScore
        ? `${score}/100 · ${attempt.independentPass ? "დამოუკიდებლად შესრულებული" : "პრაქტიკული დასრულება"}`
        : "მისიის დასრულება (ქულის გარეშე)",
      score,
      passed: hasScore ? (score as number) >= 70 : null,
      confidence: !hasScore ? "low" : attempt.independentPass ? "high" : "moderate",
      limitations:
        "სიმულაციური პრაქტიკა LinguaVision-ში — არ წარმოადგენს რეალურ გარე გამოცდას.",
      rubricVersion: PASSPORT_RUBRIC_VERSION,
      modelVersion: attempt.evaluationMode === "ai_assisted" ? DEFAULT_AI_MODEL_VERSION : null,
      sourceRoute: "/missions",
      sampleExcerpt: lastLearnerTurn ? lastLearnerTurn.text.trim().slice(0, 320) : null,
      sampleEligible: Boolean(lastLearnerTurn),
      completionOnly: !hasScore,
    });
  }

  // 4. Merge historical snapshots strictly from the SAME rubric version (prevents silent version mixing)
  for (const snap of params.historicalSnapshots ?? []) {
    if (snap.rubricVersion !== PASSPORT_RUBRIC_VERSION) continue;
    if (!byKey.has(snap.sourceKey)) {
      byKey.set(snap.sourceKey, {
        ...snap,
        claimOrigin: snap.claimOrigin === "externally_verified" ? "app_estimated" : snap.claimOrigin,
      });
    }
  }

  // 5. Attributable peer feedback from Exchange (NEVER mixed into app-estimated scores or official credentials)
  const peerItems: PassportEvidenceItem[] = [];
  const seenPeerKeys = new Set<string>();
  for (const pf of params.peerFeedback ?? []) {
    if (!pf.id?.trim()) continue;
    const hasValidRating = typeof pf.rating === "number" && pf.rating >= 1 && pf.rating <= 5;
    const hasBadges = Array.isArray(pf.badges) && pf.badges.length > 0;
    const excerpt = pf.sharedHighlight?.trim() || pf.comment?.trim() || null;
    if (!hasValidRating && !hasBadges && !excerpt) continue;

    const sourceKey = `peer:${pf.id.trim()}`;
    if (seenPeerKeys.has(sourceKey)) continue;
    seenPeerKeys.add(sourceKey);

    peerItems.push({
      sourceKey,
      skill: "pragmatic",
      language: pf.targetLang,
      category: "peer_feedback",
      claimOrigin: "peer_reviewed",
      assistanceLevel: "peer_assisted",
      taskContext: pf.matchId
        ? `ენის გაცვლის პარტნიორის უკუკავშირი (სესია ${pf.matchId.slice(0, 8)})`
        : "ენის გაცვლის პარტნიორის უკუკავშირი",
      date: pf.createdAt,
      assessmentMethod: "პარტნიორული უკუკავშირი (არაოფიციალური)",
      resultSummary:
        [
          hasValidRating ? `შეფასება: ${pf.rating}/5` : null,
          hasBadges ? pf.badges!.join(", ") : null,
        ]
          .filter(Boolean)
          .join(" · ") || "გაზიარებული პარტნიორული შთაბეჭდილება",
      score: null,
      passed: null,
      confidence: "low",
      limitations: "პარტნიორის სუბიექტური უკუკავშირი — არ არის ოფიციალური ქულა ან სერტიფიკატი.",
      rubricVersion: PASSPORT_RUBRIC_VERSION,
      modelVersion: null,
      sourceRoute: "/exchange",
      sampleExcerpt: excerpt ? excerpt.slice(0, 320) : null,
      sampleEligible: Boolean(excerpt),
    });
  }

  const timeline = [...byKey.values()].sort((a, b) => b.date - a.date);
  const workSamples = timeline.filter((item) => item.sampleEligible && item.sampleExcerpt);
  return {
    timeline,
    peerFeedback: peerItems.sort((a, b) => b.date - a.date),
    workSamples,
  };
}

function buildCompositeForSkills(skills: SkillEstimate[]): CompositeSummary {
  const assessed = skills.filter((s) => s.band !== "insufficient_evidence" && s.scoreEstimate !== null);
  if (assessed.length < 2) {
    return {
      available: false,
      band: null,
      score: null,
      averageConfidence: "none",
      assessedSkillCount: assessed.length,
      totalSkillCount: SKILL_DIMENSIONS.length,
    };
  }
  const avgScore = Math.round(
    assessed.reduce((sum, s) => sum + (s.scoreEstimate ?? 0), 0) / assessed.length,
  );
  const confRank: Record<ConfidenceLevel, number> = { none: 0, low: 1, moderate: 2, high: 3 };
  const avgConfNum = assessed.reduce((sum, s) => sum + confRank[s.confidence], 0) / assessed.length;
  const averageConfidence: ConfidenceLevel =
    avgConfNum >= 2.5 ? "high" : avgConfNum >= 1.6 ? "moderate" : "low";
  const proficientOrFunctionalCount = assessed.filter(
    (s) => s.band === "proficient" || s.band === "functional",
  ).length;
  const hasProficientSkill = assessed.some((s) => s.band === "proficient");

  let band: Exclude<SkillBand, "insufficient_evidence"> =
    avgScore >= 82
      ? "proficient"
      : avgScore >= 70
        ? "functional"
        : avgScore >= 48
          ? "developing"
          : "foundational";

  if (
    band === "proficient" &&
    (averageConfidence === "low" || !hasProficientSkill || proficientOrFunctionalCount < assessed.length)
  ) {
    band = "functional";
  }

  return {
    available: true,
    band,
    score: avgScore,
    averageConfidence,
    assessedSkillCount: assessed.length,
    totalSkillCount: SKILL_DIMENSIONS.length,
  };
}

export function buildLanguagePassport(params: {
  profile: Profile;
  settings: PassportProfileSettings;
  intelPrefs: ProfileIntelligencePrefs;
  events: LearningEvent[];
  vocab: VocabEntry[];
  lessons: LifeLessonRecord[];
  missions?: MissionAttemptRecord[];
  progress: ProgressState;
  peerFeedback?: PeerFeedbackInput[];
  historicalSnapshots?: PassportEvidenceItem[];
  appeals?: PassportAppealRecord[];
  now?: number;
}): CompiledLanguagePassport {
  const now = params.now ?? Date.now();
  const appeals = params.appeals ?? [];
  const excludedKeys = new Set(
    appeals.filter((a) => a.excludeFromSummary).map((a) => a.evidenceSourceKey),
  );

  const completedMissionIds = new Set(
    (params.missions ?? [])
      .filter((m) => m.profileId === params.profile.id && m.status === "completed")
      .map((m) => m.missionId),
  );

  // Deduplicate and exclude disputed/appealed events from app-estimated skill summaries
  const activeEvents = deduplicateEvents(
    params.events,
    params.profile.id,
    completedMissionIds,
  ).filter((ev) => !excludedKeys.has(`ev:${ev.id}`));

  const compiled = compilePassportEvidence({
    profileId: params.profile.id,
    events: params.events,
    lessons: params.lessons,
    ...(params.missions ? { missions: params.missions } : {}),
    ...(params.peerFeedback ? { peerFeedback: params.peerFeedback } : {}),
    ...(params.historicalSnapshots ? { historicalSnapshots: params.historicalSnapshots } : {}),
  });

  const visibleTimeline = compiled.timeline.filter((item) => !excludedKeys.has(item.sourceKey));
  const languages: Lang[] =
    params.settings.targetLanguages.length > 0 ? params.settings.targetLanguages : ["he"];

  const languageSections: LanguageCapabilitySection[] = languages.map((lang) => {
    const langEvents = activeEvents.filter((e) => e.targetLang === lang);
    const langVocab = params.vocab.filter(
      (v) => (v.profileId ?? "parent") === params.profile.id && v.src === lang,
    );
    const langLessons = params.lessons.filter(
      (l) => l.profileId === params.profile.id && l.sourceLang === lang,
    );
    const langTimeline = visibleTimeline.filter((item) => item.language === lang);

    const skills = SKILL_DIMENSIONS.map((skill) =>
      estimateSkill(skill, langEvents, langVocab, langLessons, params.progress, now),
    );
    const composite = buildCompositeForSkills(skills);
    const strengths = skills
      .filter((s) => s.band === "functional" || s.band === "proficient")
      .flatMap((s) => s.strengths.slice(0, 1))
      .slice(0, 4);
    const autoGoals = skills
      .filter((s) => s.band === "insufficient_evidence" || s.band === "foundational" || s.band === "developing")
      .slice(0, 3)
      .map((s) => s.skill);
    const lastAssessedAt = langTimeline[0]?.date ?? null;
    const substantiveCount = langTimeline.filter(
      (i) => !i.completionOnly && i.score !== null && i.confidence !== "none",
    ).length;

    return {
      language: lang,
      skills,
      composite,
      evidenceCount: langTimeline.length,
      substantiveCount,
      strengths,
      nextGoals: autoGoals,
      lastAssessedAt,
    };
  });

  const lastUpdatedAt =
    Math.max(
      0,
      params.settings.updatedAt,
      visibleTimeline[0]?.date ?? 0,
      params.intelPrefs.selfReportedUpdatedAt ?? 0,
    ) || null;

  return {
    profileId: params.profile.id,
    displayName: params.settings.displayName || params.profile.name,
    avatarUrl: params.settings.avatarUrl,
    headline: params.settings.headline,
    targetLanguages: languages,
    methodologyVersion: PASSPORT_METHODOLOGY_VERSION,
    rubricVersion: PASSPORT_RUBRIC_VERSION,
    lastUpdatedAt,
    selfReported: {
      level: params.intelPrefs.selfReportedLevel,
      updatedAt: params.intelPrefs.selfReportedUpdatedAt,
      origin: "self_reported",
    },
    languageSections,
    evidenceTimeline: visibleTimeline,
    peerFeedback: compiled.peerFeedback.filter((p) => !excludedKeys.has(p.sourceKey)),
    externallyVerified: [],
    workSamples: compiled.workSamples.filter((s) => !excludedKeys.has(s.sourceKey)),
    appeals,
    excludedCount: excludedKeys.size,
    userGoals: params.settings.nextGoals,
  };
}

function isAllowedLang(v: unknown): v is Lang {
  return v === "he" || v === "en" || v === "ka";
}

export function sanitizeShareScope(scope: unknown): PassportShareScope {
  const s = (scope && typeof scope === "object" ? scope : {}) as Record<string, unknown>;
  const rawLangs = Array.isArray(s["targetLanguages"]) ? s["targetLanguages"] : [];
  const targetLanguages = [...new Set(rawLangs.filter(isAllowedLang))];
  return {
    targetLanguages,
    includeSummary: s["includeSummary"] === true,
    includeTimeline: s["includeTimeline"] === true,
    includeSamples: s["includeSamples"] === true,
    includePeerFeedback: s["includePeerFeedback"] === true,
    includeSelfReport: s["includeSelfReport"] === true,
    includeAppealsNote: s["includeAppealsNote"] === true,
  };
}

function computeSnapshotDigest(snapshot: Omit<SharedPassportSnapshot, "snapshotDigest">): string {
  const canonical = JSON.stringify({
    methodologyVersion: snapshot.methodologyVersion,
    rubricVersion: snapshot.rubricVersion,
    scope: snapshot.scope,
    sectionScores: snapshot.languageSections.map((sec) => ({
      l: sec.language,
      c: sec.composite.score,
      s: sec.skills.map((sk) => [sk.skill, sk.band, sk.scoreEstimate, sk.substantiveCount]),
    })),
    evidenceSourceKeys: snapshot.evidenceSourceKeys ?? [],
    excludedAppealsCount: snapshot.excludedAppealsCount,
  });
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `lvsnap_${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/**
 * Canonical privacy/scope enforcement shared identically by owner preview,
 * server snapshot creation, and public recipient verification.
 */
export function enforcePassportShareScope(
  snapshot: SharedPassportSnapshot,
  rawScope: PassportShareScope,
): SharedPassportSnapshot {
  const cleanScope = sanitizeShareScope(rawScope);
  const allowedLangs = new Set<Lang>(cleanScope.targetLanguages);
  const hasAnyLang = allowedLangs.size > 0;
  const approvedSampleKeys = new Set(
    (snapshot.selectedSamples ?? []).map((item) => item.sourceKey),
  );

  const languageSections =
    hasAnyLang && cleanScope.includeSummary
      ? (snapshot.languageSections ?? []).filter((sec) => allowedLangs.has(sec.language))
      : [];

  const evidenceTimeline =
    hasAnyLang && cleanScope.includeTimeline
      ? (snapshot.evidenceTimeline ?? [])
          .filter((item) => allowedLangs.has(item.language))
          .slice(0, 60)
          .map((item) => ({
            ...item,
            claimOrigin: item.claimOrigin === "externally_verified" ? "app_estimated" : item.claimOrigin,
            sampleExcerpt:
              cleanScope.includeSamples && approvedSampleKeys.has(item.sourceKey)
                ? item.sampleExcerpt
                : null,
          }))
      : [];

  const selectedSamples =
    hasAnyLang && cleanScope.includeSamples
      ? (snapshot.selectedSamples ?? []).filter(
          (item) =>
            allowedLangs.has(item.language) &&
            approvedSampleKeys.has(item.sourceKey) &&
            item.sampleEligible &&
            Boolean(item.sampleExcerpt),
        )
      : [];

  const peerFeedback =
    hasAnyLang && cleanScope.includePeerFeedback
      ? (snapshot.peerFeedback ?? [])
          .filter((item) => allowedLangs.has(item.language))
          .slice(0, 20)
          .map((item) => ({
            ...item,
            claimOrigin: "peer_reviewed" as const,
            score: null,
            passed: null,
          }))
      : [];

  const evidenceSourceKeys = [
    ...new Set([
      ...evidenceTimeline.map((i) => i.sourceKey),
      ...selectedSamples.map((i) => i.sourceKey),
      ...peerFeedback.map((i) => i.sourceKey),
    ]),
  ];

  const base: Omit<SharedPassportSnapshot, "snapshotDigest"> = {
    schemaVersion: "lv-shared-passport-v1",
    isOfficialCertificate: false,
    portfolioType: "shared_learning_portfolio",
    methodologyVersion: PASSPORT_METHODOLOGY_VERSION,
    rubricVersion: PASSPORT_RUBRIC_VERSION,
    generatedAt: Number.isFinite(snapshot.generatedAt) ? snapshot.generatedAt : Date.now(),
    lastUpdatedAt: snapshot.lastUpdatedAt ?? null,
    learner: {
      displayName: String(snapshot.learner?.displayName ?? "").slice(0, 100),
      avatarUrl: sanitizeAvatarUrl(snapshot.learner?.avatarUrl),
      headline: String(snapshot.learner?.headline ?? "").slice(0, 180),
    },
    scope: cleanScope,
    selfReported:
      hasAnyLang && cleanScope.includeSelfReport && snapshot.selfReported
        ? {
            level: snapshot.selfReported.level,
            updatedAt: snapshot.selfReported.updatedAt,
            origin: "self_reported",
          }
        : null,
    languageSections,
    evidenceTimeline,
    selectedSamples,
    peerFeedback,
    externallyVerified: [],
    userGoals: hasAnyLang ? (snapshot.userGoals ?? []).slice(0, 10) : [],
    excludedAppealsCount:
      hasAnyLang && cleanScope.includeAppealsNote ? Math.max(0, snapshot.excludedAppealsCount ?? 0) : 0,
    methodologyNotice:
      "LinguaVision shared learning portfolio. App-estimated bands are computed from observed attempts and delayed recall (minimum 3 substantive attempts per skill); not an official CEFR exam or accredited certificate.",
    evidenceSourceKeys,
  };

  return {
    ...base,
    snapshotDigest: computeSnapshotDigest(base),
  };
}

/**
 * Produces the exact privacy-filtered portfolio payload stored inside a share link snapshot.
 * Private tutor chats, raw recordings, private session notes, and unapproved work samples
 * are NEVER included.
 */
export function buildShareablePassportSnapshot(
  passport: CompiledLanguagePassport,
  scope: PassportShareScope,
  selectedSampleIds: string[],
  now = Date.now(),
): SharedPassportSnapshot {
  const cleanScope = sanitizeShareScope(scope);
  const allowedLangs = new Set<Lang>(cleanScope.targetLanguages);
  const approvedSamples = new Set(selectedSampleIds);

  const selectedSamples = cleanScope.includeSamples
    ? passport.workSamples.filter(
        (item) => allowedLangs.has(item.language) && approvedSamples.has(item.sourceKey),
      )
    : [];

  return enforcePassportShareScope(
    {
      schemaVersion: "lv-shared-passport-v1",
      isOfficialCertificate: false,
      portfolioType: "shared_learning_portfolio",
      methodologyVersion: passport.methodologyVersion,
      rubricVersion: passport.rubricVersion,
      generatedAt: now,
      lastUpdatedAt: passport.lastUpdatedAt,
      learner: {
        displayName: passport.displayName,
        avatarUrl: passport.avatarUrl,
        headline: passport.headline,
      },
      scope: cleanScope,
      selfReported: passport.selfReported,
      languageSections: passport.languageSections,
      evidenceTimeline: passport.evidenceTimeline,
      selectedSamples,
      peerFeedback: passport.peerFeedback,
      externallyVerified: [],
      userGoals: passport.userGoals,
      excludedAppealsCount: passport.excludedCount,
      methodologyNotice: "",
    },
    cleanScope,
  );
}
