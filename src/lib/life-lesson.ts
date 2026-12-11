// Life-to-Lesson domain logic, validation, language detection, provenance, and local persistence.
import { useSyncExternalStore } from "react";
import { bump, getActiveProfile } from "./profiles";
import { levelOf, type Level } from "./ocr";
import { canSpeak } from "./speech";
import { detectLang, normalizeWord, sentenceAround, type Lang } from "./text";
import { keyOf } from "./translation-service";
import { addWord, hasWord } from "./vocab";

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type SourceType = "photo" | "pdf" | "document" | "text" | "audio";
export type LessonLengthPref = "short" | "standard" | "deep";
export type LessonEmphasis =
  "balanced" | "vocabulary" | "reading" | "grammar" | "speaking" | "writing";
export type LearningGoal = "general" | "reading" | "speaking" | "vocabulary" | "grammar";
export type LessonSectionKey =
  | "vocab"
  | "expressions"
  | "grammar"
  | "comprehension"
  | "speaking"
  | "writing"
  | "listening"
  | "quiz"
  | "adapted";

export type ExtractedParagraph = {
  index: number;
  text: string;
  confidence?: number;
  uncertain?: boolean;
};

export type UncertainSpan = {
  paragraphIndex: number;
  marker: string;
  reason: "unreadable_marker" | "low_confidence";
};

export type VocabCandidate = {
  word: string;
  meaning: string;
  pos: string;
  difficulty: CefrLevel;
  sourceParagraphIndex: number;
  sourceSpan: string;
  sourceSentence: string;
  aiNote: string;
};

export type ExpressionItem = {
  phrase: string;
  meaning: string;
  note: string;
  sourceParagraphIndex: number;
  sourceSpan: string;
};

export type GrammarNote = {
  title: string;
  explanation: string;
  aiExample: string;
  sourceParagraphIndex: number;
  sourceSpan: string;
  certainty: "high" | "uncertain";
  uncertaintyNote: string;
};

export type ComprehensionQuestion = {
  question: string;
  hint: string;
  answer: string;
  sourceParagraphIndex: number;
  sourceSpan: string;
};

export type SpeakingPrompt = {
  title: string;
  scenario: string;
  starterLine: string;
  targetWords: string[];
  sourceParagraphIndex: number;
};

export type WritingTask = {
  prompt: string;
  targetWords: string[];
  modelHint: string;
  sourceParagraphIndex: number;
};

export type ListeningTask = {
  prompt: string;
  script: string;
  focusQuestion: string;
  sourceParagraphIndex: number;
};

export type QuizItem = {
  prompt: string;
  answer: string;
  options: string[];
  explanation: string;
  sourceParagraphIndex: number;
};

export type AdaptedVersion = {
  text: string;
  level: CefrLevel;
  note: string;
};

export type LessonContent = {
  title: string;
  contextSummary: string;
  vocabCandidates: VocabCandidate[];
  expressions: ExpressionItem[];
  grammarNotes: GrammarNote[];
  comprehensionQuestions: ComprehensionQuestion[];
  speakingPrompts: SpeakingPrompt[];
  writingTasks: WritingTask[];
  listeningTasks: ListeningTask[];
  reviewQuiz: QuizItem[];
  adaptedVersion: AdaptedVersion | null;
};

export type LessonReportRecord = {
  section: LessonSectionKey;
  reason: string;
  createdAt: number;
};

export type LifeLessonRecord = {
  id: string;
  profileId: string;
  sourceId: string;
  idempotencyKey: string;
  title: string;
  sourceType: SourceType;
  sourceLang: Lang;
  langConfidence: number;
  targetLang: Lang;
  rawText: string;
  correctedText: string;
  paragraphs: ExtractedParagraph[];
  uncertainSpans: UncertainSpan[];
  extractionVersion: number;
  hasUploadedAudio: boolean;
  level: CefrLevel;
  lengthPref: LessonLengthPref;
  emphasis: LessonEmphasis;
  goal: LearningGoal;
  lesson: LessonContent;
  linkedVocabKeys: string[];
  completedSections: LessonSectionKey[];
  quizScore: number | null;
  writingDrafts: Record<number, string>;
  reports: LessonReportRecord[];
  status: "ready" | "completed";
  createdAt: number;
  updatedAt: number;
};

export const MAX_TEXT_CHARS = 18_000;
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 30 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 5_500_000;

export const SUPPORTED_AUDIO_MIMES = [
  "audio/webm",
  "audio/webm;codecs=opus",
  "audio/ogg",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/x-m4a",
  "audio/mpeg",
  "audio/wav",
  "audio/wave",
] as const;

export type FileClassification =
  | { kind: "image"; ok: true }
  | { kind: "pdf"; ok: true }
  | { kind: "document"; ok: true }
  | { kind: "subtitle"; ok: true }
  | { kind: "audio"; ok: true; normalizedMime: string }
  | { kind: "video"; ok: false; reason: "video_unsupported" }
  | { kind: "unsupported"; ok: false; reason: "unsupported_format" | "too_large" | "empty_file" };

/** Classify uploaded files strictly and truthfully according to real stack capabilities. */
export function classifyInputFile(file: Pick<File, "name" | "type" | "size">): FileClassification {
  const name = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();

  if (file.size <= 0) return { kind: "unsupported", ok: false, reason: "empty_file" };

  // Video files (explicitly unsupported — never fabricate transcripts)
  if (mime.startsWith("video/") || /\.(mp4|mov|avi|mkv|m4v|wmv|flv)$/.test(name)) {
    return { kind: "video", ok: false, reason: "video_unsupported" };
  }

  // Supported audio files
  if (mime.startsWith("audio/") || /\.(mp3|wav|ogg|oga|m4a|webm)$/.test(name)) {
    if (file.size > MAX_AUDIO_BYTES) return { kind: "unsupported", ok: false, reason: "too_large" };
    let normalizedMime = mime;
    if (!normalizedMime) {
      if (name.endsWith(".mp3")) normalizedMime = "audio/mpeg";
      else if (name.endsWith(".wav")) normalizedMime = "audio/wav";
      else if (name.endsWith(".ogg") || name.endsWith(".oga")) normalizedMime = "audio/ogg";
      else if (name.endsWith(".m4a")) normalizedMime = "audio/mp4";
      else if (name.endsWith(".webm")) normalizedMime = "audio/webm";
    }
    const baseMime = normalizedMime.split(";")[0]?.trim() || normalizedMime;
    const allowed = new Set<string>([
      "audio/webm",
      "audio/ogg",
      "audio/mp4",
      "audio/x-m4a",
      "audio/mpeg",
      "audio/wav",
      "audio/wave",
    ]);
    if (!allowed.has(baseMime))
      return { kind: "unsupported", ok: false, reason: "unsupported_format" };
    return {
      kind: "audio",
      ok: true,
      normalizedMime:
        baseMime === "audio/x-m4a"
          ? "audio/mp4"
          : baseMime === "audio/wave"
            ? "audio/wav"
            : baseMime,
    };
  }

  // Images
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/.test(name)) {
    if (file.size > MAX_IMAGE_BYTES) return { kind: "unsupported", ok: false, reason: "too_large" };
    if (mime && !/^image\/(jpeg|jpg|png|webp|gif|bmp)$/.test(mime)) {
      return { kind: "unsupported", ok: false, reason: "unsupported_format" };
    }
    return { kind: "image", ok: true };
  }

  // PDFs
  if (mime === "application/pdf" || name.endsWith(".pdf")) {
    if (file.size > MAX_DOCUMENT_BYTES)
      return { kind: "unsupported", ok: false, reason: "too_large" };
    return { kind: "pdf", ok: true };
  }

  // Transcripts (.vtt / .srt)
  if (/\.(vtt|srt)$/.test(name)) {
    if (file.size > MAX_DOCUMENT_BYTES)
      return { kind: "unsupported", ok: false, reason: "too_large" };
    return { kind: "subtitle", ok: true };
  }

  // Documents (.txt, .md, .csv, .epub)
  if (
    mime === "application/epub+zip" ||
    mime.startsWith("text/") ||
    /\.(epub|txt|md|csv)$/.test(name)
  ) {
    if (file.size > MAX_DOCUMENT_BYTES)
      return { kind: "unsupported", ok: false, reason: "too_large" };
    return { kind: "document", ok: true };
  }

  return { kind: "unsupported", ok: false, reason: "unsupported_format" };
}

/** Strips unsafe HTML tags/control chars while preserving paragraph breaks, punctuation, niqqud, and speaker labels. */
export function sanitizePlainText(raw: string): string {
  return (
    raw
      .replace(/\r\n?/g, "\n")
      // Remove invisible/control chars except newline and tab
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      // Strip raw HTML/script blocks if pasted from rich text
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<\/?(?:p|div|br|li|h[1-6]|tr)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

/** Parse .vtt or .srt transcript files into clean text preserving speaker labels and line order. */
export function parseSubtitleTranscript(raw: string): string {
  const withSpeakers = raw.replace(/<v\s+([^>]+)>/gi, "$1: ").replace(/<\/v>/gi, "");
  const lines = sanitizePlainText(withSpeakers).split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed === "WEBVTT" || /^NOTE\b/i.test(trimmed)) continue;
    if (/^\d+$/.test(trimmed)) continue;
    if (/^\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s*-->\s*\d{1,2}:\d{2}/.test(trimmed)) continue;
    out.push(trimmed);
  }
  return out.join("\n").trim();
}

export type LanguageDetection = {
  lang: Lang;
  confidence: number;
  ambiguous: boolean;
};

/** Honest language detection with confidence score and ambiguity flag. */
export function detectSourceLanguage(
  text: string,
  hintedLanguages: string[] = [],
): LanguageDetection {
  let he = 0;
  let ka = 0;
  let en = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if (c >= 0x0590 && c <= 0x05ff) he++;
    else if ((c >= 0x10a0 && c <= 0x10ff) || (c >= 0x1c90 && c <= 0x1cbf)) ka++;
    else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) en++;
  }
  const total = he + ka + en;
  if (total === 0) {
    const hint =
      hintedLanguages.find((l): l is Lang => l === "he" || l === "en" || l === "ka") ?? "he";
    return { lang: hint, confidence: 20, ambiguous: true };
  }
  const ranked = [
    { lang: "he" as const, count: he },
    { lang: "ka" as const, count: ka },
    { lang: "en" as const, count: en },
  ].sort((a, b) => b.count - a.count);

  const top = ranked[0]!;
  const second = ranked[1]!;
  const share = top.count / total;
  const margin = (top.count - second.count) / total;
  const confidence = Math.max(15, Math.min(99, Math.round(share * 100)));
  // Ambiguous when short text (<12 letters) or mixed scripts (top share < 70% or close runner-up)
  const ambiguous = total < 12 || share < 0.7 || margin < 0.25;
  return { lang: top.lang, confidence, ambiguous };
}

/** Identify paragraphs containing explicit OCR uncertainty markers ([?]) or low confidence scores. */
export function findUncertainSpans(paragraphs: ExtractedParagraph[]): UncertainSpan[] {
  const spans: UncertainSpan[] = [];
  for (const p of paragraphs) {
    if (p.text.includes("[?]")) {
      spans.push({ paragraphIndex: p.index, marker: "[?]", reason: "unreadable_marker" });
    }
    if (typeof p.confidence === "number" && levelOf(p.confidence) !== "high") {
      spans.push({ paragraphIndex: p.index, marker: `${p.confidence}%`, reason: "low_confidence" });
    }
  }
  return spans;
}

export function splitParagraphs(
  text: string,
  previous?: ExtractedParagraph[],
): ExtractedParagraph[] {
  const cleaned = sanitizePlainText(text);
  if (!cleaned) return [];
  return cleaned
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk, idx) => {
      const prev = previous?.[idx];
      const hasMarker = chunk.includes("[?]");
      return {
        index: idx,
        text: chunk,
        ...(typeof prev?.confidence === "number" ? { confidence: prev.confidence } : {}),
        ...(hasMarker ||
        (typeof prev?.confidence === "number" && levelOf(prev.confidence) !== "high")
          ? { uncertain: true }
          : {}),
      };
    });
}

/** Default target language derived from user settings without matching sourceLang identically. */
export function resolveTargetLang(sourceLang: Lang, preferredTarget: Lang): Lang {
  if (preferredTarget !== sourceLang) return preferredTarget;
  return sourceLang === "ka" ? "en" : "ka";
}

/** Deterministic idempotency key for identical generation request params (safe retries). */
export function buildLessonIdempotencyKey(params: {
  correctedText: string;
  sourceLang: Lang;
  targetLang: Lang;
  level: CefrLevel;
  lengthPref: LessonLengthPref;
  emphasis: LessonEmphasis;
}): string {
  const input = `${params.sourceLang}>${params.targetLang}|${params.level}|${params.lengthPref}|${params.emphasis}|${params.correctedText}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `ltl_${(h1 >>> 0).toString(16).padStart(8, "0")}_${(h2 >>> 0).toString(16).padStart(8, "0")}_${input.length}`;
}

/** Whether listening playback is genuinely available for this lesson on this device. */
export function isListeningAvailable(hasUploadedAudio: boolean): boolean {
  return hasUploadedAudio || canSpeak();
}

/** Save a lesson vocabulary candidate into the single shared Personal Vocabulary store without duplicates. */
export function saveLessonVocabCandidate(
  candidate: VocabCandidate,
  lesson: Pick<LifeLessonRecord, "sourceLang" | "targetLang" | "correctedText" | "paragraphs">,
): { added: boolean; duplicate: boolean; vocabKey: string } {
  const norm = normalizeWord(candidate.word);
  const vocabKey = keyOf(norm || candidate.word, lesson.sourceLang, lesson.targetLang);
  if (hasWord(vocabKey)) {
    return { added: false, duplicate: true, vocabKey };
  }
  const paraText = lesson.paragraphs[candidate.sourceParagraphIndex]?.text ?? lesson.correctedText;
  const example = candidate.sourceSentence.trim() || sentenceAround(paraText, candidate.word);
  const added = addWord({
    id: vocabKey,
    word: candidate.word.trim(),
    meaning: candidate.meaning.trim(),
    src: lesson.sourceLang,
    target: lesson.targetLang,
    source: "ai",
    example,
    ...(candidate.pos.trim() ? { pos: candidate.pos.trim() } : {}),
    ...(candidate.aiNote.trim() ? { note: candidate.aiNote.trim() } : {}),
  });
  return { added, duplicate: !added, vocabKey };
}

/** Compute suggested CEFR level from active family profile + existing vocab size (never inferring sensitive traits). */
export function suggestCefrForLearner(
  ageGroup: "4-7" | "8-12" | "13-17" | "adult",
  savedCount: number,
): CefrLevel {
  if (ageGroup === "4-7") return "A1";
  if (savedCount >= 120) return "B2";
  if (savedCount >= 45) return "B1";
  if (savedCount >= 12) return "A2";
  return "A1";
}

// ---- Local profile-scoped persistence store (works offline / without Supabase login too) ----
const KEY = "lv.life_lessons";
let store: LifeLessonRecord[] = [];
let loaded = false;
const subs = new Set<() => void>();
const EMPTY: LifeLessonRecord[] = [];

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    store = raw ? (JSON.parse(raw) as LifeLessonRecord[]) : [];
  } catch {
    store = [];
  }
}

function commit(next: LifeLessonRecord[]) {
  store = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      /* ignore quota errors */
    }
  }
  subs.forEach((f) => f());
}

export function getLifeLessons(profileId = getActiveProfile().id): LifeLessonRecord[] {
  load();
  return store
    .filter((item) => item.profileId === profileId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getLifeLessonById(
  id: string,
  profileId = getActiveProfile().id,
): LifeLessonRecord | undefined {
  return getLifeLessons(profileId).find((item) => item.id === id);
}

export function findLifeLessonByIdempotencyKey(
  idempotencyKey: string,
  profileId = getActiveProfile().id,
): LifeLessonRecord | undefined {
  return getLifeLessons(profileId).find((item) => item.idempotencyKey === idempotencyKey);
}

export function saveLifeLessonRecord(record: LifeLessonRecord): LifeLessonRecord {
  load();
  // Deduplicate by idempotencyKey within the same profile or replace matching id
  const existing = store.find(
    (item) =>
      item.profileId === record.profileId &&
      (item.id === record.id || item.idempotencyKey === record.idempotencyKey),
  );
  const merged: LifeLessonRecord = existing
    ? { ...record, id: existing.id, sourceId: existing.sourceId, createdAt: existing.createdAt }
    : record;
  const next = [merged, ...store.filter((item) => item.id !== merged.id)].slice(0, 40);
  commit(next);
  return merged;
}

export function patchLifeLessonRecord(
  id: string,
  patch: Partial<LifeLessonRecord>,
  profileId = getActiveProfile().id,
): LifeLessonRecord | undefined {
  load();
  let updated: LifeLessonRecord | undefined;
  const next = store.map((item) => {
    if (item.id === id && item.profileId === profileId) {
      updated = { ...item, ...patch, updatedAt: Date.now() };
      return updated;
    }
    return item;
  });
  if (updated) commit(next);
  return updated;
}

export function deleteLifeLessonRecord(id: string, profileId = getActiveProfile().id): boolean {
  load();
  const next = store.filter((item) => !(item.id === id && item.profileId === profileId));
  if (next.length === store.length) return false;
  commit(next);
  return true;
}

export function replaceAllLifeLessons(next: LifeLessonRecord[]) {
  load();
  commit(next);
}

export function linkVocabKeyToLesson(
  lessonId: string,
  vocabKey: string,
  profileId = getActiveProfile().id,
) {
  const cur = getLifeLessonById(lessonId, profileId);
  if (!cur || cur.linkedVocabKeys.includes(vocabKey)) return;
  patchLifeLessonRecord(
    lessonId,
    { linkedVocabKeys: [...cur.linkedVocabKeys, vocabKey] },
    profileId,
  );
}

export function markLessonSectionCompleted(
  lessonId: string,
  section: LessonSectionKey,
  profileId = getActiveProfile().id,
) {
  const cur = getLifeLessonById(lessonId, profileId);
  if (!cur) return;
  if (!cur.completedSections.includes(section)) {
    bump("read", 1);
    patchLifeLessonRecord(
      lessonId,
      { completedSections: [...cur.completedSections, section] },
      profileId,
    );
  }
}

export function useLifeLessons(profileId: string): LifeLessonRecord[] {
  const all = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => {
      load();
      return store;
    },
    () => EMPTY,
  );
  return all
    .filter((item) => item.profileId === profileId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
