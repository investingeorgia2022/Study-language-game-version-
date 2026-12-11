// TanStack Start server functions for Life-to-Lesson AI generation, audio transcription,
// and authenticated Supabase persistence / private storage management.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { LessonContent, LessonSectionKey } from "./life-lesson";
import {
  generateLifeLessonAi,
  regenerateLessonSectionAi,
  transcribeAudioSourceAi,
} from "./life-lesson.server";

const langSchema = z.enum(["he", "en", "ka"]);
const levelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
const lengthSchema = z.enum(["short", "standard", "deep"]);
const emphasisSchema = z.enum([
  "balanced",
  "vocabulary",
  "reading",
  "grammar",
  "speaking",
  "writing",
]);
const goalSchema = z.enum(["general", "reading", "speaking", "vocabulary", "grammar"]);
const sectionSchema = z.enum([
  "vocab",
  "expressions",
  "grammar",
  "comprehension",
  "speaking",
  "writing",
  "listening",
  "quiz",
  "adapted",
]);

export const transcribeSourceAudio = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        audioBase64: z
          .string()
          .min(16)
          .max(8_000_000)
          .regex(/^[A-Za-z0-9+/=]+$/),
        mime: z.enum([
          "audio/webm",
          "audio/webm;codecs=opus",
          "audio/ogg",
          "audio/ogg;codecs=opus",
          "audio/mp4",
          "audio/mpeg",
          "audio/wav",
        ]),
        languageHint: langSchema.optional(),
      })
      .parse(d),
  )
  .handler(({ data }) => transcribeAudioSourceAi(data.audioBase64, data.mime, data.languageHint));

export const generateLifeLesson = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        paragraphs: z
          .array(
            z.object({
              index: z.number().int().min(0).max(200),
              text: z.string().trim().min(1).max(6000),
            }),
          )
          .min(1)
          .max(60),
        sourceLang: langSchema,
        targetLang: langSchema,
        level: levelSchema,
        lengthPref: lengthSchema,
        emphasis: emphasisSchema,
        goal: goalSchema,
        childSafe: z.boolean(),
        includeAdapted: z.boolean(),
        hasAudio: z.boolean(),
        knownWords: z.array(z.string().max(80)).max(60).default([]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const totalChars = data.paragraphs.reduce((sum, p) => sum + p.text.length, 0);
    if (totalChars > 18_000) {
      return { lesson: null, error: "text_too_long" };
    }
    return generateLifeLessonAi(data);
  });

export const regenerateLifeLessonSection = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        section: sectionSchema,
        reportReason: z.string().trim().max(300).default(""),
        paragraphs: z
          .array(
            z.object({
              index: z.number().int().min(0).max(200),
              text: z.string().trim().min(1).max(6000),
            }),
          )
          .min(1)
          .max(60),
        sourceLang: langSchema,
        targetLang: langSchema,
        level: levelSchema,
        childSafe: z.boolean(),
      })
      .parse(d),
  )
  .handler(({ data }) =>
    regenerateLessonSectionAi({
      section: data.section as LessonSectionKey,
      reportReason: data.reportReason,
      paragraphs: data.paragraphs,
      sourceLang: data.sourceLang,
      targetLang: data.targetLang,
      level: data.level,
      childSafe: data.childSafe,
    }),
  );

// ---- Authenticated Cloud Persistence (Supabase + RLS + Private Storage) ----

export const saveCloudLifeLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64),
        title: z.string().trim().min(1).max(180),
        sourceType: z.enum(["photo", "pdf", "document", "text", "audio"]),
        sourceLang: langSchema,
        langConfidence: z.number().int().min(0).max(100),
        targetLang: langSchema,
        rawText: z.string().trim().min(1).max(100_000),
        correctedText: z.string().trim().min(1).max(100_000),
        uncertainSpans: z.array(z.unknown()).max(100).default([]),
        extractionVersion: z.number().int().min(1).default(1),
        storagePath: z.string().max(512).nullable().default(null),
        idempotencyKey: z.string().trim().min(8).max(160),
        level: levelSchema,
        lengthPref: lengthSchema,
        emphasis: emphasisSchema,
        lessonPayload: z.custom<LessonContent>(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // Idempotency check: never create duplicate lesson rows on retry
    const existing = await context.supabase
      .from("life_lessons")
      .select("id, source_id")
      .eq("owner_id", context.userId)
      .eq("idempotency_key", data.idempotencyKey)
      .maybeSingle();

    if (existing.data) {
      return { sourceId: existing.data.source_id, lessonId: existing.data.id, deduplicated: true };
    }

    if (data.storagePath && !data.storagePath.startsWith(`${context.userId}/`)) {
      throw new Error("Unauthorized storage path");
    }

    const srcInsert = await context.supabase
      .from("life_sources")
      .insert({
        owner_id: context.userId,
        profile_id: data.profileId,
        title: data.title,
        source_type: data.sourceType,
        source_lang: data.sourceLang,
        lang_confidence: data.langConfidence,
        target_lang: data.targetLang,
        raw_text: data.rawText,
        corrected_text: data.correctedText,
        uncertain_spans: data.uncertainSpans as Json,
        extraction_version: data.extractionVersion,
        extraction_status: "reviewed",
        storage_path: data.storagePath,
      })
      .select("id")
      .single();

    if (srcInsert.error || !srcInsert.data) {
      throw new Error("წყაროს შენახვა ვერ მოხერხდა");
    }

    const lessonInsert = await context.supabase
      .from("life_lessons")
      .insert({
        source_id: srcInsert.data.id,
        owner_id: context.userId,
        target_lang: data.targetLang,
        level: data.level,
        length_pref: data.lengthPref,
        emphasis: data.emphasis,
        idempotency_key: data.idempotencyKey,
        context_summary: data.lessonPayload.contextSummary,
        lesson_payload: data.lessonPayload as unknown as Json,
        adapted_text: data.lessonPayload.adaptedVersion?.text ?? null,
        status: "ready",
      })
      .select("id")
      .single();

    if (lessonInsert.error || !lessonInsert.data) {
      throw new Error("გაკვეთილის შენახვა ვერ მოხერხდა");
    }

    return { sourceId: srcInsert.data.id, lessonId: lessonInsert.data.id, deduplicated: false };
  });

export const listCloudLifeLessons = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [sources, lessons] = await Promise.all([
      context.supabase
        .from("life_sources")
        .select("*")
        .eq("owner_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(40),
      context.supabase
        .from("life_lessons")
        .select("*")
        .eq("owner_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);
    if (sources.error || lessons.error) throw new Error("გაკვეთილების ჩატვირთვა ვერ მოხერხდა");
    return { sources: sources.data ?? [], lessons: lessons.data ?? [] };
  });

export const deleteCloudLifeSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sourceId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const owned = await context.supabase
      .from("life_sources")
      .select("id, storage_path")
      .eq("id", data.sourceId)
      .eq("owner_id", context.userId)
      .maybeSingle();

    if (owned.error || !owned.data) {
      throw new Error("წყარო ვერ მოიძებნა ან წვდომა აკრძალულია");
    }

    if (owned.data.storage_path) {
      await context.supabase.storage.from("life-sources").remove([owned.data.storage_path]);
    }

    const del = await context.supabase
      .from("life_sources")
      .delete()
      .eq("id", data.sourceId)
      .eq("owner_id", context.userId);
    if (del.error) throw new Error("წყაროს წაშლა ვერ მოხერხდა");
    return { ok: true };
  });

export const recordCloudLessonEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        lessonId: z.string().uuid(),
        eventType: z.enum([
          "started",
          "section_completed",
          "section_reported",
          "section_regenerated",
          "quiz_completed",
          "lesson_completed",
          "vocab_linked",
        ]),
        sectionKey: sectionSchema.optional(),
        vocabKey: z.string().max(240).optional(),
        payload: z.record(z.string(), z.unknown()).default({}),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const owned = await context.supabase
      .from("life_lessons")
      .select("id")
      .eq("id", data.lessonId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (owned.error || !owned.data) throw new Error("Unauthorized lesson access");

    if (data.vocabKey) {
      await context.supabase.from("life_lesson_links").upsert(
        {
          lesson_id: data.lessonId,
          owner_id: context.userId,
          vocab_key: data.vocabKey,
          activity_type: "vocab",
        },
        { onConflict: "lesson_id,vocab_key", ignoreDuplicates: true },
      );
    }

    const ev = await context.supabase.from("life_lesson_events").insert({
      lesson_id: data.lessonId,
      owner_id: context.userId,
      event_type: data.eventType,
      section_key: data.sectionKey ?? null,
      payload: data.payload as Json,
    });
    if (ev.error) throw new Error("მოვლენის ჩაწერა ვერ მოხერხდა");
    return { ok: true };
  });

export const getPrivateSourceSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ storagePath: z.string().min(3).max(512) }).parse(d))
  .handler(async ({ data, context }) => {
    if (!data.storagePath.startsWith(`${context.userId}/`)) {
      throw new Error("Unauthorized storage path");
    }
    const r = await context.supabase.storage
      .from("life-sources")
      .createSignedUrl(data.storagePath, 300);
    if (r.error || !r.data?.signedUrl) throw new Error("ბმულის შექმნა ვერ მოხერხდა");
    return { signedUrl: r.data.signedUrl };
  });
