// Server-only Azure AI Speech Pronunciation Assessment REST adapter.
// Reads AZURE_SPEECH_KEY & AZURE_SPEECH_REGION strictly from server environment variables.
// Returns honest unconfigured/error states and never fabricates acoustic scores or audio telemetry.
import {
  hasRealAcousticMetrics,
  PRONUNCIATION_CAPABILITIES,
  type AcousticPronunciationResult,
  type PhonemeAssessment,
  type PronunciationErrorType,
  type PronunciationServiceResponse,
  type PronunciationSuggestion,
  type WordPronunciationAssessment,
} from "./pronunciation";
import type { Lang } from "./text";

const MAX_AUDIO_BYTES = 2_621_440; // ~2.5 MB (~80s of 16kHz 16-bit mono WAV, safe above short-audio REST limit)
const MIN_AUDIO_BYTES = 256;
const PROVIDER_TIMEOUT_MS = 20_000;
const VALID_REGION_RE = /^[a-z0-9-]{2,40}$/i;

export type PronunciationMime = "audio/wav" | "audio/ogg;codecs=opus";

export type AssessAcousticParams = {
  audioBase64: string;
  mime: PronunciationMime;
  language: Lang;
  targetText: string;
};

export type PronunciationDeps = {
  fetchImpl?: typeof fetch;
  key?: string;
  region?: string;
};

export function isAcousticPronunciationConfigured(): boolean {
  const key = process.env["AZURE_SPEECH_KEY"]?.trim();
  const region = process.env["AZURE_SPEECH_REGION"]?.trim();
  return Boolean(key && region && VALID_REGION_RE.test(region));
}

function normalizeScore(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 100) return null;
  return Math.round(raw);
}

function normalizeConfidence(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw >= 0 && raw <= 1) return Math.round(raw * 100);
  if (raw > 1 && raw <= 100) return Math.round(raw);
  return null;
}

const VALID_ERROR_TYPES = new Set<PronunciationErrorType>([
  "None",
  "Omission",
  "Insertion",
  "Mispronunciation",
  "UnexpectedBreak",
  "MissingBreak",
  "Monotone",
]);

function normalizeErrorType(raw: unknown): PronunciationErrorType {
  if (typeof raw === "string" && VALID_ERROR_TYPES.has(raw as PronunciationErrorType)) {
    return raw as PronunciationErrorType;
  }
  return "None";
}

function parsePhonemes(rawPhonemes: unknown): PhonemeAssessment[] {
  if (!Array.isArray(rawPhonemes)) return [];
  const out: PhonemeAssessment[] = [];
  for (const item of rawPhonemes) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const phoneme = typeof obj["Phoneme"] === "string" ? obj["Phoneme"].trim() : "";
    const pa =
      obj["PronunciationAssessment"] && typeof obj["PronunciationAssessment"] === "object"
        ? (obj["PronunciationAssessment"] as Record<string, unknown>)
        : obj;
    const score = normalizeScore(pa["AccuracyScore"] ?? obj["AccuracyScore"]);
    if (phoneme && score !== null) {
      out.push({ phoneme, accuracyScore: score });
    }
  }
  return out;
}

function parseWords(rawWords: unknown): WordPronunciationAssessment[] {
  if (!Array.isArray(rawWords)) return [];
  const out: WordPronunciationAssessment[] = [];
  for (const item of rawWords) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const word = typeof obj["Word"] === "string" ? obj["Word"].trim() : "";
    if (!word) continue;
    const pa =
      obj["PronunciationAssessment"] && typeof obj["PronunciationAssessment"] === "object"
        ? (obj["PronunciationAssessment"] as Record<string, unknown>)
        : obj;
    const accuracyScore = normalizeScore(pa["AccuracyScore"] ?? obj["AccuracyScore"]);
    const errorType = normalizeErrorType(pa["ErrorType"] ?? obj["ErrorType"]);
    const phonemes = parsePhonemes(obj["Phonemes"]);
    out.push({ word, accuracyScore, errorType, phonemes });
  }
  return out;
}

function buildDeterministicSuggestions(
  result: AcousticPronunciationResult,
): PronunciationSuggestion[] {
  const suggestions: PronunciationSuggestion[] = [];
  const mispronounced = result.words
    .filter(
      (w) =>
        w.errorType === "Mispronunciation" ||
        (w.accuracyScore !== null && w.accuracyScore < 72 && w.errorType !== "Omission"),
    )
    .map((w) => w.word)
    .slice(0, 4);

  const omitted = result.words
    .filter((w) => w.errorType === "Omission")
    .map((w) => w.word)
    .slice(0, 4);

  if (mispronounced.length > 0) {
    suggestions.push({ code: "focus_weak_words", words: mispronounced });
  }
  if (omitted.length > 0) {
    suggestions.push({ code: "practice_omitted_words", words: omitted });
  }
  if (result.fluencyScore !== null && result.fluencyScore < 65) {
    suggestions.push({ code: "keep_steady_pace" });
  }
  if (result.overallAccuracy !== null && result.overallAccuracy < 70 && mispronounced.length === 0) {
    suggestions.push({ code: "slow_down_clarity" });
  }
  if (result.supportTier === "partial" && !hasRealAcousticMetrics(result)) {
    suggestions.push({ code: "partial_language_metrics" });
  }
  if (
    suggestions.length === 0 &&
    result.overallAccuracy !== null &&
    result.overallAccuracy >= 85 &&
    (result.completenessScore === null || result.completenessScore >= 85)
  ) {
    suggestions.push({ code: "strong_pronunciation" });
  }
  return suggestions;
}

export async function assessAcousticPronunciation(
  params: AssessAcousticParams,
  deps?: PronunciationDeps,
): Promise<PronunciationServiceResponse> {
  const key = (deps?.key ?? process.env["AZURE_SPEECH_KEY"] ?? "").trim();
  const region = (deps?.region ?? process.env["AZURE_SPEECH_REGION"] ?? "").trim();

  if (!key || !region || !VALID_REGION_RE.test(region)) {
    return { ok: false, error: "not_configured" };
  }

  const targetText = params.targetText.trim().slice(0, 400);
  if (!targetText) {
    return { ok: false, error: "invalid_request" };
  }

  let audioBytes: Buffer;
  try {
    audioBytes = Buffer.from(params.audioBase64, "base64");
  } catch {
    return { ok: false, error: "invalid_request" };
  }

  if (audioBytes.byteLength < MIN_AUDIO_BYTES || audioBytes.byteLength > MAX_AUDIO_BYTES) {
    return { ok: false, error: "invalid_request" };
  }

  const cap = PRONUNCIATION_CAPABILITIES[params.language];
  const locale = cap.locale;

  const assessmentConfig = {
    ReferenceText: targetText,
    GradingSystem: "HundredMark",
    Granularity: "Phoneme",
    Dimension: "Comprehensive",
    EnableMiscue: true,
    ...(cap.prosody ? { EnableProsodyAssessment: true } : {}),
  };

  const assessmentHeader = Buffer.from(JSON.stringify(assessmentConfig), "utf8").toString("base64");
  const contentType =
    params.mime === "audio/ogg;codecs=opus"
      ? "audio/ogg; codecs=opus"
      : "audio/wav; codecs=audio/pcm; samplerate=16000";

  const endpoint = `https://${encodeURIComponent(region)}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(locale)}&format=detailed`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  const fetchFn = deps?.fetchImpl ?? fetch;

  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": contentType,
        "Ocp-Apim-Subscription-Key": key,
        "Pronunciation-Assessment": assessmentHeader,
      },
      body: new Uint8Array(audioBytes),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    const isAbort = err instanceof Error && err.name === "AbortError";
    return { ok: false, error: isAbort ? "timeout" : "unavailable" };
  }
  clearTimeout(timer);

  if (response.status === 429) {
    return { ok: false, error: "rate_limited" };
  }
  if (response.status === 402) {
    return { ok: false, error: "quota_exceeded" };
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, error: "not_configured" };
  }
  if (response.status === 400) {
    return { ok: false, error: "unsupported_language" };
  }
  if (!response.ok) {
    return { ok: false, error: "unavailable" };
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, error: "unavailable" };
  }

  const recognitionStatus =
    typeof payload["RecognitionStatus"] === "string" ? payload["RecognitionStatus"] : "";
  if (
    recognitionStatus === "NoMatch" ||
    recognitionStatus === "InitialSilenceTimeout" ||
    recognitionStatus === "BabbleTimeout"
  ) {
    return { ok: false, error: "no_speech" };
  }

  const nbestList = Array.isArray(payload["NBest"]) ? payload["NBest"] : [];
  const top =
    nbestList[0] && typeof nbestList[0] === "object"
      ? (nbestList[0] as Record<string, unknown>)
      : null;

  const paBlock =
    top && top["PronunciationAssessment"] && typeof top["PronunciationAssessment"] === "object"
      ? (top["PronunciationAssessment"] as Record<string, unknown>)
      : top;

  const recognizedText =
    (top && typeof top["Display"] === "string" && top["Display"].trim()) ||
    (typeof payload["DisplayText"] === "string" && payload["DisplayText"].trim()) ||
    (top && typeof top["Lexical"] === "string" && top["Lexical"].trim()) ||
    "";

  const asrConfidence = top ? normalizeConfidence(top["Confidence"]) : null;
  const overallAccuracy = paBlock
    ? normalizeScore(paBlock["AccuracyScore"] ?? top?.["AccuracyScore"])
    : null;
  const pronScore = paBlock ? normalizeScore(paBlock["PronScore"] ?? top?.["PronScore"]) : null;
  const fluencyScore = paBlock
    ? normalizeScore(paBlock["FluencyScore"] ?? top?.["FluencyScore"])
    : null;
  const completenessScore = paBlock
    ? normalizeScore(paBlock["CompletenessScore"] ?? top?.["CompletenessScore"])
    : null;
  const prosodyScore =
    cap.prosody && paBlock
      ? normalizeScore(paBlock["ProsodyScore"] ?? top?.["ProsodyScore"])
      : null;

  const words = top ? parseWords(top["Words"]) : [];

  if (
    !recognizedText &&
    overallAccuracy === null &&
    pronScore === null &&
    words.length === 0
  ) {
    return { ok: false, error: "no_speech" };
  }

  const result: AcousticPronunciationResult = {
    language: params.language,
    locale,
    provider: "azure_speech",
    assessedAt: Date.now(),
    targetText,
    recognizedText,
    asrConfidence,
    overallAccuracy,
    pronScore,
    fluencyScore,
    completenessScore,
    prosodyScore,
    words,
    suggestions: [],
    supportTier: cap.supportTier,
  };

  result.suggestions = buildDeterministicSuggestions(result);
  return { ok: true, data: result };
}
