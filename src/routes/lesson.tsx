import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { zodValidator } from "@tanstack/zod-adapter";
import { BookOpen, Clock, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { CourseSwitch } from "@/components/lv/CourseSwitch";
import { LessonCompletionStage } from "@/components/lv/lesson/LessonCompletionStage";
import { LessonImportStage } from "@/components/lv/lesson/LessonImportStage";
import { LessonPlayerStage } from "@/components/lv/lesson/LessonPlayerStage";
import {
  LessonProcessingStage,
  type ProcessingStageKind,
} from "@/components/lv/lesson/LessonProcessingStage";
import { LessonReviewStage, type ReviewConfig } from "@/components/lv/lesson/LessonReviewStage";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { ocrImages } from "@/lib/ai.functions";
import { useAuth } from "@/lib/auth";
import { COURSE_LANG_META, getActiveCourse, useCourseState } from "@/lib/courses";
import { takeLifeLessonDraft } from "@/lib/handoff";
import { translate, useT, useUiLang } from "@/lib/i18n";
import { imageFileToDataUrl, pdfToDataUrls } from "@/lib/images";
import { extractText } from "@/lib/import-file";
import {
  starterLessonsForLang,
  starterLessonToLifeRecord,
  type StarterLessonSpec,
} from "@/lib/starter-lessons";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";
import {
  buildLessonIdempotencyKey,
  classifyInputFile,
  deleteLifeLessonRecord,
  detectSourceLanguage,
  findLifeLessonByIdempotencyKey,
  findUncertainSpans,
  getLifeLessonById,
  linkVocabKeyToLesson,
  markLessonSectionCompleted,
  MAX_TEXT_CHARS,
  parseSubtitleTranscript,
  patchLifeLessonRecord,
  resolveTargetLang,
  sanitizePlainText,
  saveLifeLessonRecord,
  splitParagraphs,
  suggestCefrForLearner,
  useLifeLessons,
  type ExtractedParagraph,
  type LessonSectionKey,
  type LifeLessonRecord,
  type SourceType,
} from "@/lib/life-lesson";
import {
  deleteCloudLifeSource,
  generateLifeLesson,
  recordCloudLessonEvent,
  regenerateLifeLessonSection,
  saveCloudLifeLesson,
  transcribeSourceAudio,
} from "@/lib/life-lesson.functions";
import { recordLearningEvent, type SkillDimension } from "@/lib/intelligence";
import { buildRouteSeoHead } from "@/lib/seo";
import { useActiveProfile } from "@/lib/profiles";
import { earn } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { useMyVocab } from "@/lib/vocab";

export const Route = createFileRoute("/lesson")({
  validateSearch: zodValidator(z.object({ id: z.string().optional() })),
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "ცხოვრებიდან გაკვეთილამდე — LinguaVision"),
      description:
        "Study A1–B1 starter lessons or turn photos, PDFs, texts, and audio into structured language lessons in Georgian, English, and Hebrew.",
      path: "/lesson",
      siteOrigin: match.context.siteOrigin,
    }),
  component: LifeLessonPage,
});

type ScreenMode = "import" | "processing" | "review" | "player" | "complete";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(file);
  });
}

function LifeLessonPage() {
  const t = useT();
  const { lang: uiLang } = useUiLang();
  const search = Route.useSearch();
  const auth = useAuth();
  const settings = useSettings();
  const profile = useActiveProfile();
  useCourseState();
  const activeCourse = getActiveCourse(profile.id);
  const courseLearningLang: Lang = activeCourse?.learningLang ?? "he";
  const courseExplanationLang: Lang =
    activeCourse?.explanationLang ?? resolveTargetLang(courseLearningLang, settings.target);
  const myVocab = useMyVocab(profile.id);
  const savedLessons = useLifeLessons(profile.id);
  const [starterFilterLang, setStarterFilterLang] = useState<Lang>(() => courseLearningLang);
  const prevCourseKeyRef = useRef(`${activeCourse?.id ?? ""}:${courseLearningLang}:${courseExplanationLang}`);

  const runOcr = useServerFn(ocrImages);
  const runAudioTranscribe = useServerFn(transcribeSourceAudio);
  const runGenerateLesson = useServerFn(generateLifeLesson);
  const runRegenerateSection = useServerFn(regenerateLifeLessonSection);
  const runSaveCloud = useServerFn(saveCloudLifeLesson);
  const runDeleteCloud = useServerFn(deleteCloudLifeSource);
  const runRecordEvent = useServerFn(recordCloudLessonEvent);

  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const [mode, setMode] = useState<ScreenMode>("import");
  const [procStage, setProcStage] = useState<ProcessingStageKind>("reading_file");
  const [procError, setProcError] = useState<string | null>(null);
  const [regeneratingSection, setRegeneratingSection] = useState<LessonSectionKey | null>(null);

  const [sourceType, setSourceType] = useState<SourceType>("text");
  const [rawText, setRawText] = useState("");
  const [paragraphs, setParagraphs] = useState<ExtractedParagraph[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [hasUploadedAudio, setHasUploadedAudio] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [lastXp, setLastXp] = useState(0);

  const [config, setConfig] = useState<ReviewConfig>(() => ({
    title: "",
    sourceLang: courseLearningLang,
    langConfirmed: false,
    targetLang: courseExplanationLang,
    level: suggestCefrForLearner(profile.ageGroup, myVocab.length),
    lengthPref: "standard",
    emphasis: "balanced",
    goal: "general",
    includeAdapted: false,
  }));

  useEffect(() => {
    const key = `${activeCourse?.id ?? ""}:${courseLearningLang}:${courseExplanationLang}`;
    if (prevCourseKeyRef.current !== key) {
      prevCourseKeyRef.current = key;
      setStarterFilterLang(courseLearningLang);
      if (mode === "import") {
        setConfig((prev) => ({
          ...prev,
          sourceLang: courseLearningLang,
          targetLang: courseExplanationLang,
        }));
      }
    }
  }, [activeCourse?.id, courseLearningLang, courseExplanationLang, mode]);

  const opTokenRef = useRef(0);
  const lastActionRef = useRef<"extract" | "generate">("extract");
  const cloudIdMapRef = useRef<Map<string, { sourceId: string; lessonId: string }>>(new Map());
  const audioUrlRef = useRef<string | null>(null);

  const replaceAudioUrl = (nextUrl: string | null) => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
    }
    audioUrlRef.current = nextUrl;
    setAudioUrl(nextUrl);
  };

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  const errorMessageFor = (code: string): string => {
    if (code === "unconfigured") return t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.");
    if (code === "rate_limited") return t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.");
    if (code === "credits") return t("AI კრედიტი ამოიწურა.");
    if (code === "empty_transcript")
      return t("აუდიოში საუბარი ვერ ამოიცნო. სცადე უფრო მკაფიო ჩანაწერი.");
    if (code === "text_too_long")
      return t("ტექსტი აღემატება მაქსიმალურ ზომას (18 000 სიმბოლო). შეამცირე მოცულობა.");
    if (code === "invalid_size") return t("აუდიო ფაილი ცარიელია ან ძალიან დიდია.");
    if (code === "offline") return t("ამ მოქმედებისთვის საჭიროა ინტერნეტ-კავშირი.");
    return t("სერვისი დროებით მიუწვდომელია. სცადე ხელახლა.");
  };

  const enterReviewWithText = (params: {
    cleaned: string;
    type: SourceType;
    title?: string;
    paras?: ExtractedParagraph[];
    previewImgs?: string[];
    hasAudio?: boolean;
    note?: string | null;
  }) => {
    const cleaned = params.cleaned.slice(0, MAX_TEXT_CHARS);
    const paras = params.paras && params.paras.length > 0 ? params.paras : splitParagraphs(cleaned);
    const combined = paras.map((p) => p.text).join("\n\n");
    const det = detectSourceLanguage(combined);
    setSourceType(params.type);
    setRawText(combined);
    setParagraphs(paras);
    setPreviews(params.previewImgs ?? []);
    setHasUploadedAudio(Boolean(params.hasAudio));
    setSourceNote(params.note ?? null);
    setConfig((prev) => ({
      ...prev,
      title: params.title ?? prev.title,
      sourceLang: det.lang,
      langConfirmed: !det.ambiguous,
      targetLang:
        activeCourse && activeCourse.learningLang === det.lang
          ? activeCourse.explanationLang
          : resolveTargetLang(det.lang, settings.target),
      level: suggestCefrForLearner(profile.ageGroup, myVocab.length),
    }));
    setMode("review");
  };

  const openStarterLesson = (spec: StarterLessonSpec) => {
    const explanationLang =
      activeCourse && activeCourse.learningLang === spec.targetLang
        ? activeCourse.explanationLang
        : resolveTargetLang(spec.targetLang, settings.target);
    const expectedId = `starter_${spec.id}_${explanationLang}`;
    const existing =
      savedLessons.find((l) => l.id === expectedId) ?? getLifeLessonById(expectedId, profile.id);
    if (existing) {
      setActiveLessonId(existing.id);
      setMode("player");
      return;
    }
    const record = starterLessonToLifeRecord(spec, explanationLang, profile.id);
    const saved = saveLifeLessonRecord(record);
    setActiveLessonId(saved.id);
    setMode("player");
  };

  // Load handoff draft from Scan / Read / Library OR ?id= query param
  useEffect(() => {
    const draft = takeLifeLessonDraft();
    if (draft) {
      const cleaned = sanitizePlainText(draft.text);
      const paras = draft.paragraphs?.length
        ? draft.paragraphs.map((p, idx) => ({
            index: idx,
            text: sanitizePlainText(p.text),
            ...(typeof p.confidence === "number" ? { confidence: p.confidence } : {}),
            ...(p.text.includes("[?]") || (typeof p.confidence === "number" && p.confidence < 80)
              ? { uncertain: true }
              : {}),
          }))
        : splitParagraphs(cleaned);
      enterReviewWithText({
        cleaned,
        type: draft.sourceType,
        ...(draft.title ? { title: draft.title } : {}),
        paras,
        ...(draft.previews ? { previewImgs: draft.previews } : {}),
      });
      return;
    }

    if (search.id) {
      const found = getLifeLessonById(search.id, profile.id);
      if (found) {
        setActiveLessonId(found.id);
        setMode("player");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.id]);

  const activeLesson = activeLessonId
    ? (savedLessons.find((l) => l.id === activeLessonId) ??
      getLifeLessonById(activeLessonId, profile.id))
    : undefined;

  const extractFromFile = async (file: File) => {
    const cls = classifyInputFile(file);
    if (!cls.ok) return;

    const token = ++opTokenRef.current;
    lastActionRef.current = "extract";
    setPendingFile(file);
    setProcError(null);
    setProcStage("reading_file");
    setMode("processing");

    try {
      if (cls.kind === "subtitle") {
        replaceAudioUrl(null);
        const text = parseSubtitleTranscript(await file.text());
        if (token !== opTokenRef.current) return;
        if (!text) {
          setProcError(t("ფაილში წასაკითხი ტექსტი ვერ მოიძებნა."));
          return;
        }
        enterReviewWithText({ cleaned: text, type: "document", title: file.name });
        return;
      }

      if (cls.kind === "document") {
        replaceAudioUrl(null);
        const { text, pages } = await extractText(file);
        if (token !== opTokenRef.current) return;
        const cleaned = sanitizePlainText(text);
        if (!cleaned) {
          setProcError(t("დოკუმენტში ტექსტი ვერ მოიძებნა."));
          return;
        }
        enterReviewWithText({
          cleaned,
          type: "document",
          title: file.name,
          note: pages ? t("ამოღებულია {n} გვერდი / თავი.", { n: pages }) : null,
        });
        return;
      }

      if (cls.kind === "pdf") {
        replaceAudioUrl(null);
        const extracted = await extractText(file);
        if (token !== opTokenRef.current) return;
        const cleanedDigital = sanitizePlainText(extracted.text);
        if (cleanedDigital.length >= 25) {
          enterReviewWithText({
            cleaned: cleanedDigital,
            type: "pdf",
            title: file.name,
            note: extracted.pages
              ? t("PDF-დან ამოღებულია {n} გვერდი.", { n: extracted.pages })
              : null,
          });
          return;
        }
        // Scanned PDF -> OCR
        if (!online) {
          setProcError(errorMessageFor("offline"));
          return;
        }
        if (!settings.aiConsent) {
          setProcError(t("სკანირებული PDF-ის ამოსაცნობად ჩართე AI დამუშავების თანხმობა."));
          return;
        }
        setProcStage("rendering_pdf");
        const rendered = await pdfToDataUrls(file, { grayscale: true, contrast: 1.3 }, 6);
        if (token !== opTokenRef.current) return;
        setProcStage("running_ocr");
        const ocrRes = await runOcr({ data: { images: rendered.urls } });
        if (token !== opTokenRef.current) return;
        if (ocrRes.error || ocrRes.paragraphs.length === 0) {
          setProcError(
            ocrRes.error
              ? errorMessageFor(ocrRes.error)
              : t("ტექსტი ვერ მოიძებნა. სცადე უფრო მკაფიო ფოტო."),
          );
          return;
        }
        const paras: ExtractedParagraph[] = ocrRes.paragraphs.map((p, idx) => ({
          index: idx,
          text: sanitizePlainText(p.text),
          confidence: p.score,
          ...(p.confidence !== "high" || p.text.includes("[?]") ? { uncertain: true } : {}),
        }));
        enterReviewWithText({
          cleaned: paras.map((p) => p.text).join("\n\n"),
          type: "pdf",
          title: file.name,
          paras,
          previewImgs: rendered.urls,
          note:
            rendered.total > rendered.urls.length
              ? t("ამოიცნობა პირველი {n} გვერდი {total}-დან.", {
                  n: rendered.urls.length,
                  total: rendered.total,
                })
              : null,
        });
        return;
      }

      if (cls.kind === "image") {
        replaceAudioUrl(null);
        if (!online) {
          setProcError(errorMessageFor("offline"));
          return;
        }
        if (!settings.aiConsent) {
          setProcError(t("სურათიდან ტექსტის ამოსაცნობად ჩართე AI დამუშავების თანხმობა."));
          return;
        }
        setProcStage("running_ocr");
        const dataUrl = await imageFileToDataUrl(file, { grayscale: true, contrast: 1.3 });
        if (token !== opTokenRef.current) return;
        const ocrRes = await runOcr({ data: { images: [dataUrl] } });
        if (token !== opTokenRef.current) return;
        if (ocrRes.error || ocrRes.paragraphs.length === 0) {
          setProcError(
            ocrRes.error
              ? errorMessageFor(ocrRes.error)
              : t("ტექსტი ვერ მოიძებნა. სცადე უფრო მკაფიო ფოტო."),
          );
          return;
        }
        const paras: ExtractedParagraph[] = ocrRes.paragraphs.map((p, idx) => ({
          index: idx,
          text: sanitizePlainText(p.text),
          confidence: p.score,
          ...(p.confidence !== "high" || p.text.includes("[?]") ? { uncertain: true } : {}),
        }));
        enterReviewWithText({
          cleaned: paras.map((p) => p.text).join("\n\n"),
          type: "photo",
          title: file.name,
          paras,
          previewImgs: [dataUrl],
        });
        return;
      }

      if (cls.kind === "audio") {
        if (!online) {
          setProcError(errorMessageFor("offline"));
          return;
        }
        if (!settings.aiConsent) {
          setProcError(t("აუდიო ტრანსკრიპციისთვის ჩართე AI დამუშავების თანხმობა."));
          return;
        }
        replaceAudioUrl(URL.createObjectURL(file));
        setProcStage("transcribing_audio");
        const base64 = await fileToBase64(file);
        if (token !== opTokenRef.current) return;
        const allowedMime = cls.normalizedMime as
          "audio/webm" | "audio/ogg" | "audio/mp4" | "audio/mpeg" | "audio/wav";
        const res = await runAudioTranscribe({
          data: { audioBase64: base64, mime: allowedMime },
        });
        if (token !== opTokenRef.current) return;
        if (res.error || !res.transcript.trim()) {
          setProcError(errorMessageFor(res.error ?? "empty_transcript"));
          return;
        }
        enterReviewWithText({
          cleaned: sanitizePlainText(res.transcript),
          type: "audio",
          title: file.name,
          hasAudio: true,
        });
      }
    } catch {
      if (token !== opTokenRef.current) return;
      setProcError(t("ფაილის დამუშავება ვერ მოხერხდა."));
    }
  };

  const handleGenerateLesson = async () => {
    const cleanParas = paragraphs
      .map((p) => ({ ...p, text: sanitizePlainText(p.text) }))
      .filter((p) => p.text.length > 0)
      .map((p, idx) => ({ ...p, index: idx }));
    if (cleanParas.length === 0) return;

    const correctedText = cleanParas.map((p) => p.text).join("\n\n");
    const idempotencyKey = buildLessonIdempotencyKey({
      correctedText,
      sourceLang: config.sourceLang,
      targetLang: config.targetLang,
      level: config.level,
      lengthPref: config.lengthPref,
      emphasis: config.emphasis,
    });

    // Local idempotent retry deduplication
    const existingLocal = findLifeLessonByIdempotencyKey(idempotencyKey, profile.id);
    if (existingLocal) {
      setActiveLessonId(existingLocal.id);
      setMode("player");
      toast(t("იგივე პარამეტრებით უკვე შექმნილი გაკვეთილი გაიხსნა."));
      return;
    }

    if (!online) {
      setProcError(errorMessageFor("offline"));
      setMode("processing");
      return;
    }

    const token = ++opTokenRef.current;
    lastActionRef.current = "generate";
    setProcError(null);
    setProcStage("generating_lesson");
    setMode("processing");

    try {
      const childSafe =
        profile.kind === "child" || profile.ageGroup === "4-7" || profile.ageGroup === "8-12";
      const knownWords = myVocab
        .filter((v) => v.status === "known")
        .slice(0, 50)
        .map((v) => v.word);

      const res = await runGenerateLesson({
        data: {
          paragraphs: cleanParas.map((p) => ({ index: p.index, text: p.text })),
          sourceLang: config.sourceLang,
          targetLang: config.targetLang,
          level: config.level,
          lengthPref: config.lengthPref,
          emphasis: config.emphasis,
          goal: config.goal,
          childSafe,
          includeAdapted: config.includeAdapted,
          hasAudio: hasUploadedAudio,
          knownWords,
        },
      });
      if (token !== opTokenRef.current) return;

      if (res.error || !res.lesson) {
        setProcError(errorMessageFor(res.error ?? "unavailable"));
        return;
      }

      const now = Date.now();
      const det = detectSourceLanguage(correctedText, [config.sourceLang]);
      const uncertainSpans = findUncertainSpans(cleanParas);
      const localRecord: LifeLessonRecord = {
        id: `ll_${now}_${Math.random().toString(36).slice(2, 7)}`,
        profileId: profile.id,
        sourceId: `src_${now}`,
        idempotencyKey,
        title: res.lesson.title || config.title || t("გაკვეთილი"),
        sourceType,
        sourceLang: config.sourceLang,
        langConfidence: det.confidence,
        targetLang: config.targetLang,
        rawText,
        correctedText,
        paragraphs: cleanParas,
        uncertainSpans,
        extractionVersion: 1,
        hasUploadedAudio,
        level: config.level,
        lengthPref: config.lengthPref,
        emphasis: config.emphasis,
        goal: config.goal,
        lesson: res.lesson,
        linkedVocabKeys: [],
        completedSections: [],
        quizScore: null,
        writingDrafts: {},
        reports: [],
        status: "ready",
        createdAt: now,
        updatedAt: now,
      };

      const saved = saveLifeLessonRecord(localRecord);
      setActiveLessonId(saved.id);
      setMode("player");

      // Optional authenticated cloud persistence (private bucket + RLS tables)
      if (auth.user) {
        void (async () => {
          let storagePath: string | null = null;
          if (pendingFile) {
            const safeExt =
              pendingFile.name
                .split(".")
                .pop()
                ?.replace(/[^a-z0-9]/gi, "") || "bin";
            const candidatePath = `${auth.user!.id}/${crypto.randomUUID()}.${safeExt}`;
            const up = await supabase.storage
              .from("life-sources")
              .upload(candidatePath, pendingFile, {
                upsert: false,
              });
            if (!up.error) storagePath = candidatePath;
          }
          const cloudRes = await runSaveCloud({
            data: {
              profileId: profile.id,
              title: saved.title,
              sourceType: saved.sourceType,
              sourceLang: saved.sourceLang,
              langConfidence: saved.langConfidence,
              targetLang: saved.targetLang,
              rawText: saved.rawText,
              correctedText: saved.correctedText,
              uncertainSpans: saved.uncertainSpans,
              extractionVersion: saved.extractionVersion,
              storagePath,
              idempotencyKey: saved.idempotencyKey,
              level: saved.level,
              lengthPref: saved.lengthPref,
              emphasis: saved.emphasis,
              lessonPayload: saved.lesson,
            },
          });
          cloudIdMapRef.current.set(saved.id, {
            sourceId: cloudRes.sourceId,
            lessonId: cloudRes.lessonId,
          });
        })().catch(() => {
          /* Local persistence already succeeded; cloud sync failure is non-fatal */
        });
      }
    } catch {
      if (token !== opTokenRef.current) return;
      setProcError(errorMessageFor("unavailable"));
    }
  };

  const handleReportAndRegenerate = async (
    section: LessonSectionKey,
    reason: string,
  ): Promise<boolean> => {
    if (!activeLesson) return false;
    setRegeneratingSection(section);
    try {
      const childSafe =
        profile.kind === "child" || profile.ageGroup === "4-7" || profile.ageGroup === "8-12";
      const res = await runRegenerateSection({
        data: {
          section,
          reportReason: reason,
          paragraphs: activeLesson.paragraphs.map((p) => ({ index: p.index, text: p.text })),
          sourceLang: activeLesson.sourceLang,
          targetLang: activeLesson.targetLang,
          level: activeLesson.level,
          childSafe,
        },
      });
      if (res.error || !res.patch) {
        toast.error(errorMessageFor(res.error ?? "unavailable"));
        return false;
      }
      const nextLesson = { ...activeLesson.lesson, ...res.patch };
      const nextReports = [
        ...activeLesson.reports,
        { section, reason: reason.trim() || "Regenerated", createdAt: Date.now() },
      ];
      patchLifeLessonRecord(
        activeLesson.id,
        { lesson: nextLesson, reports: nextReports },
        profile.id,
      );
      toast.success(t("სექცია განახლდა."));
      const cloudIds = cloudIdMapRef.current.get(activeLesson.id);
      if (auth.user && cloudIds) {
        void runRecordEvent({
          data: {
            lessonId: cloudIds.lessonId,
            eventType: "section_regenerated",
            sectionKey: section,
            payload: { reason: reason.slice(0, 120) },
          },
        }).catch(() => {});
      }
      return true;
    } catch {
      toast.error(errorMessageFor("unavailable"));
      return false;
    } finally {
      setRegeneratingSection(null);
    }
  };

  const handleDeleteLesson = (target: LifeLessonRecord) => {
    deleteLifeLessonRecord(target.id, profile.id);
    if (activeLessonId === target.id) {
      setActiveLessonId(null);
      setMode("import");
    }
    const cloudIds = cloudIdMapRef.current.get(target.id);
    if (auth.user && cloudIds) {
      void runDeleteCloud({ data: { sourceId: cloudIds.sourceId } }).catch(() => {});
      cloudIdMapRef.current.delete(target.id);
    }
    toast.success(t("წყარო და გაკვეთილი წაიშალა"));
  };

  const resetToImport = () => {
    opTokenRef.current += 1;
    setProcError(null);
    setActiveLessonId(null);
    setPendingFile(null);
    setPreviews([]);
    replaceAudioUrl(null);
    setMode("import");
  };

  return (
    <main
      dir={uiLang === "he" ? "rtl" : "ltr"}
      className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-10"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            {t("ცხოვრებიდან გაკვეთილამდე")}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {t("რეალური მასალა — სრული გაკვეთილი")}
          </h1>
        </div>
        <CourseSwitch />
      </div>

      {mode === "import" && (
        <div className="space-y-6">
          <section
            aria-label={t("საწყისი კურიკულუმი (A1–B1)")}
            className="rounded-3xl luxury-card p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground">
                  <BookOpen className="h-5 w-5 text-primary" />
                  <span>{t("საწყისი კურიკულუმი (A1–B1)")}</span>
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("სტრუქტურირებული გაკვეთილები დიალოგით, ლექსიკით, გრამატიკითა და ქვიზით — მუშაობს ოფლაინაც.")}
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 p-1">
                {(["he", "en", "ka"] as const).map((langOpt) => (
                  <button
                    key={langOpt}
                    type="button"
                    aria-pressed={starterFilterLang === langOpt}
                    onClick={() => setStarterFilterLang(langOpt)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                      starterFilterLang === langOpt
                        ? "bg-gold text-primary-foreground shadow-glow"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {COURSE_LANG_META[langOpt].flag} {COURSE_LANG_META[langOpt].nativeLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {starterLessonsForLang(starterFilterLang).map((spec) => {
                const expLang =
                  activeCourse && activeCourse.learningLang === spec.targetLang
                    ? activeCourse.explanationLang
                    : resolveTargetLang(spec.targetLang, settings.target);
                const existing = savedLessons.find(
                  (l) => l.id === `starter_${spec.id}_${expLang}`,
                );
                const titleLang = uiLang === spec.targetLang ? expLang : uiLang;
                return (
                  <div
                    key={spec.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-secondary/40 p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-lg border border-primary/35 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          {spec.level}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {spec.estMinutes} {t("წთ")}
                          {existing?.status === "completed" && (
                            <span className="ms-1.5 font-semibold text-verified">
                              · {t("დასრულებული")}
                            </span>
                          )}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-base font-semibold text-foreground">
                        {spec.title[titleLang] || spec.title.ka}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {spec.summary[titleLang] || spec.summary.ka}
                      </p>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/70 pt-3">
                      <span className="text-[11px] text-subtle">
                        {spec.vocab.length} {t("სიტყვა")} · {spec.quiz.length} {t("ქვიზი")}
                      </span>
                      <Button
                        size="sm"
                        className="rounded-xl bg-gold text-primary-foreground shadow-glow"
                        onClick={() => openStarterLesson(spec)}
                      >
                        {existing ? t("გაგრძელება") : t("დაწყება")}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <LessonImportStage
            online={online}
            savedLessons={savedLessons}
            onSubmitText={(txt) => {
              setPendingFile(null);
              replaceAudioUrl(null);
              const cleaned = sanitizePlainText(txt);
              if (!cleaned) return;
              enterReviewWithText({ cleaned, type: "text" });
            }}
            onSelectFile={(f) => void extractFromFile(f)}
            onOpenLesson={(item) => {
              setActiveLessonId(item.id);
              setMode("player");
            }}
            onDeleteLesson={handleDeleteLesson}
          />
        </div>
      )}

      {mode === "processing" && (
        <LessonProcessingStage
          stage={procStage}
          error={procError}
          canRetry={
            lastActionRef.current === "generate" ||
            (lastActionRef.current === "extract" && pendingFile !== null)
          }
          onRetry={() => {
            if (lastActionRef.current === "generate") void handleGenerateLesson();
            else if (pendingFile) void extractFromFile(pendingFile);
          }}
          onCancel={() => {
            opTokenRef.current += 1;
            setProcError(null);
            setMode(lastActionRef.current === "generate" ? "review" : "import");
          }}
        />
      )}

      {mode === "review" && (
        <LessonReviewStage
          sourceType={sourceType}
          rawText={rawText}
          paragraphs={paragraphs}
          previews={previews}
          audioUrl={audioUrl}
          note={sourceNote}
          config={config}
          online={online}
          aiConsent={settings.aiConsent}
          onParagraphsChange={setParagraphs}
          onConfigChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
          onBack={resetToImport}
          onGenerate={() => void handleGenerateLesson()}
        />
      )}

      {mode === "player" && activeLesson && (
        <LessonPlayerStage
          record={activeLesson}
          audioUrl={activeLesson.hasUploadedAudio ? audioUrl : null}
          online={online}
          aiConsent={settings.aiConsent}
          regeneratingSection={regeneratingSection}
          onMarkSection={(sec) => {
            markLessonSectionCompleted(activeLesson.id, sec, profile.id);
            const skillForSection: SkillDimension =
              sec === "grammar"
                ? "grammar"
                : sec === "writing"
                  ? "writing"
                  : sec === "speaking"
                    ? "speaking"
                    : sec === "listening"
                      ? "listening"
                      : sec === "vocab" || sec === "expressions"
                        ? "vocabulary"
                        : "reading";
            const hasWritingContent =
              sec === "writing" &&
              Object.values(activeLesson.writingDrafts).some((v) => v.trim().length >= 8);
            recordLearningEvent({
              profileId: profile.id,
              targetLang: activeLesson.sourceLang,
              skill: skillForSection,
              eventKind: hasWritingContent ? "attempt" : "completion",
              source: "life_lesson",
              score: hasWritingContent ? 75 : null,
              passed: hasWritingContent ? true : null,
              itemId: `lesson:${activeLesson.id}:${sec}`,
              conditions: {
                difficulty: activeLesson.level,
                mode: sec === "writing" ? "writing" : "reading",
                aiAssisted: true,
              },
              summary: `${activeLesson.title} (${sec})`,
            });
            const cloudIds = cloudIdMapRef.current.get(activeLesson.id);
            if (auth.user && cloudIds) {
              void runRecordEvent({
                data: {
                  lessonId: cloudIds.lessonId,
                  eventType: "section_completed",
                  sectionKey: sec,
                },
              }).catch(() => {});
            }
          }}
          onLinkVocab={(vocabKey) => {
            linkVocabKeyToLesson(activeLesson.id, vocabKey, profile.id);
            const cloudIds = cloudIdMapRef.current.get(activeLesson.id);
            if (auth.user && cloudIds) {
              void runRecordEvent({
                data: { lessonId: cloudIds.lessonId, eventType: "vocab_linked", vocabKey },
              }).catch(() => {});
            }
          }}
          onUpdateDraft={(taskIndex, value) => {
            patchLifeLessonRecord(
              activeLesson.id,
              { writingDrafts: { ...activeLesson.writingDrafts, [taskIndex]: value } },
              profile.id,
            );
          }}
          onReportAndRegenerate={handleReportAndRegenerate}
          onCompleteQuiz={(score) => {
            const firstCompletion = activeLesson.status !== "completed";
            patchLifeLessonRecord(
              activeLesson.id,
              { quizScore: score, status: "completed" },
              profile.id,
            );
            recordLearningEvent({
              profileId: profile.id,
              targetLang: activeLesson.sourceLang,
              skill: "reading",
              eventKind: "transfer",
              source: "life_lesson",
              score,
              passed: score >= 70,
              itemId: `lesson-quiz:${activeLesson.id}`,
              conditions: {
                difficulty: activeLesson.level,
                novelContext: true,
                mode: "reading",
                aiAssisted: false,
              },
              summary: activeLesson.title,
            });
            const xp = firstCompletion ? 25 : 0;
            if (firstCompletion) {
              earn(profile.id, "lesson", 25);
            }
            setLastXp(xp);
            setMode("complete");
            const cloudIds = cloudIdMapRef.current.get(activeLesson.id);
            if (auth.user && cloudIds) {
              void runRecordEvent({
                data: {
                  lessonId: cloudIds.lessonId,
                  eventType: "lesson_completed",
                  payload: { score },
                },
              }).catch(() => {});
            }
          }}
          onDeleteLesson={() => handleDeleteLesson(activeLesson)}
          onCreateNew={resetToImport}
        />
      )}

      {mode === "complete" && activeLesson && (
        <LessonCompletionStage
          record={activeLesson}
          xpEarned={lastXp}
          onBackToLesson={() => setMode("player")}
          onCreateNew={resetToImport}
        />
      )}
    </main>
  );
}
