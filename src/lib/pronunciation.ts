// Shared acoustic pronunciation assessment types, per-language capability matrix,
// and transparent Learning Memory observation builder.
import type { Lang } from "./text";

export type PhonemeAssessment = {
  phoneme: string;
  accuracyScore: number;
};

export type PronunciationErrorType =
  | "None"
  | "Omission"
  | "Insertion"
  | "Mispronunciation"
  | "UnexpectedBreak"
  | "MissingBreak"
  | "Monotone";

export type WordPronunciationAssessment = {
  word: string;
  accuracyScore: number | null;
  errorType: PronunciationErrorType;
  phonemes: PhonemeAssessment[];
};

export type PronunciationSuggestionCode =
  | "focus_weak_words"
  | "practice_omitted_words"
  | "slow_down_clarity"
  | "keep_steady_pace"
  | "strong_pronunciation"
  | "partial_language_metrics";

export type PronunciationSuggestion = {
  code: PronunciationSuggestionCode;
  words?: string[];
};

export type AcousticPronunciationResult = {
  language: Lang;
  locale: string;
  provider: "azure_speech";
  assessedAt: number;
  targetText: string;
  recognizedText: string;
  asrConfidence: number | null;
  overallAccuracy: number | null;
  pronScore: number | null;
  fluencyScore: number | null;
  completenessScore: number | null;
  prosodyScore: number | null;
  words: WordPronunciationAssessment[];
  suggestions: PronunciationSuggestion[];
  supportTier: "full" | "partial";
};

export type PronunciationErrorCode =
  | "unauthorized"
  | "invalid_request"
  | "not_configured"
  | "unsupported_language"
  | "no_speech"
  | "rate_limited"
  | "quota_exceeded"
  | "timeout"
  | "unavailable";

export type PronunciationServiceResponse =
  | { ok: true; data: AcousticPronunciationResult }
  | { ok: false; error: PronunciationErrorCode };

export type LanguagePronunciationCapability = {
  lang: Lang;
  locale: string;
  supportTier: "full" | "partial";
  transcription: boolean;
  wordAccuracy: boolean;
  phonemeDetail: boolean;
  fluency: boolean;
  completeness: boolean;
  prosody: boolean;
};

/**
 * Verified Azure AI Speech Pronunciation Assessment REST capability matrix:
 * - en-US supports comprehensive word, phoneme, fluency, completeness, and prosody scoring.
 * - he-IL supports transcription, word accuracy, fluency, completeness, and provider-returned phonemes (no prosody).
 * - ka-GE supports transcription reliably; granular acoustic pronunciation sub-scores are provider-limited and prosody is unsupported.
 */
export const PRONUNCIATION_CAPABILITIES: Record<Lang, LanguagePronunciationCapability> = {
  en: {
    lang: "en",
    locale: "en-US",
    supportTier: "full",
    transcription: true,
    wordAccuracy: true,
    phonemeDetail: true,
    fluency: true,
    completeness: true,
    prosody: true,
  },
  he: {
    lang: "he",
    locale: "he-IL",
    supportTier: "partial",
    transcription: true,
    wordAccuracy: true,
    phonemeDetail: true,
    fluency: true,
    completeness: true,
    prosody: false,
  },
  ka: {
    lang: "ka",
    locale: "ka-GE",
    supportTier: "partial",
    transcription: true,
    wordAccuracy: false,
    phonemeDetail: false,
    fluency: false,
    completeness: false,
    prosody: false,
  },
};

export function hasRealAcousticMetrics(result: AcousticPronunciationResult): boolean {
  return (
    result.overallAccuracy !== null ||
    result.pronScore !== null ||
    result.fluencyScore !== null ||
    result.completenessScore !== null ||
    result.prosodyScore !== null ||
    result.words.some((w) => w.accuracyScore !== null)
  );
}

/**
 * Formats an explicit, user-controlled observation for Learning Memory based strictly on genuine provider output.
 */
export function buildPronunciationMemoryObservation(result: AcousticPronunciationResult): {
  category: "vocab_pattern" | "session_note";
  content: string;
  reason: string;
} {
  const weakWords = result.words
    .filter(
      (w) =>
        (w.accuracyScore !== null && w.accuracyScore < 75) ||
        w.errorType === "Mispronunciation" ||
        w.errorType === "Omission",
    )
    .map((w) => w.word)
    .filter(Boolean)
    .slice(0, 4);

  if (weakWords.length > 0) {
    const scorePart =
      result.overallAccuracy !== null ? ` (${result.overallAccuracy}%)` : "";
    return {
      category: "vocab_pattern",
      content: `${weakWords.join(", ")}${scorePart}`.slice(0, 200),
      reason: `Acoustic pronunciation check (${result.locale}): "${result.targetText.slice(0, 80)}"`.slice(0, 200),
    };
  }

  const metrics: string[] = [];
  if (result.overallAccuracy !== null) metrics.push(`acc ${result.overallAccuracy}%`);
  if (result.fluencyScore !== null) metrics.push(`fluency ${result.fluencyScore}%`);
  if (result.completenessScore !== null) metrics.push(`complete ${result.completenessScore}%`);

  return {
    category: "session_note",
    content: `${result.targetText.slice(0, 120)}${metrics.length ? ` (${metrics.join(", ")})` : ""}`.slice(0, 200),
    reason: `Acoustic pronunciation check (${result.locale})`.slice(0, 200),
  };
}
