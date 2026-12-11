// TanStack Start server functions for AI Tutor conversation, grounded summarization,
// explicit voice transcription (no pronunciation scoring), and owner-scoped cloud persistence.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { transcribeClip } from "./learning.server";
import type {
  CefrLevel,
  CorrectionPreference,
  TutorMemoryCategory,
  TutorMemoryItem,
  TutorMemoryOrigin,
  TutorMessage,
  TutorMode,
  TutorSession,
  TutorSessionSummary,
} from "./tutor";
import {
  checkTutorQuotaAsync,
  resolveServerAuthAndBucket,
  runTutorSummary,
  runTutorTurn,
  type TutorSummaryServiceResult,
  type TutorTurnServiceResult,
} from "./tutor.server";
import type { Lang } from "./text";
import {
  correctionPrefSchema,
  langSchema,
  levelSchema,
  memoryCategorySchema,
  memoryOriginSchema,
  modeSchema,
  tutorTurnInputSchema,
} from "./tutor-schemas";

export { tutorTurnInputSchema };

async function resolveVerifiedBucket(profileId: string) {
  let req: Request | undefined;
  try {
    req = getRequest();
  } catch {
    req = undefined;
  }
  return resolveServerAuthAndBucket(req, profileId);
}

export const tutorConverse = createServerFn({ method: "POST" })
  .inputValidator((d) => tutorTurnInputSchema.parse(d))
  .handler(async ({ data }): Promise<TutorTurnServiceResult> => {
    const authBucket = await resolveVerifiedBucket(data.profileId);
    if (!authBucket.ok) {
      return { ok: false, error: "unauthorized" };
    }
    return runTutorTurn(
      {
        learning: data.learning,
        native: data.native,
        level: data.level,
        mode: data.mode,
        ...(data.scenario ? { scenario: data.scenario } : {}),
        ...(data.photoScene ? { photoScene: data.photoScene } : {}),
        ...(data.topic ? { topic: data.topic } : {}),
        ...(data.goal ? { goal: data.goal } : {}),
        correctionPref: data.correctionPref,
        hintsEnabled: data.hintsEnabled,
        nativeExplanations: data.nativeExplanations,
        childSafe: data.childSafe,
        ...(data.demonstratedLevelNote ? { demonstratedLevelNote: data.demonstratedLevelNote } : {}),
        memories: data.memories,
        messages: data.messages,
      },
      authBucket.bucketKey,
      data.idempotencyKey,
    );
  });

export const tutorSummarizeSession = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        idempotencyKey: z.string().trim().min(4).max(160),
        learning: langSchema,
        native: langSchema,
        level: levelSchema,
        mode: modeSchema,
        topic: z.string().max(200).default(""),
        goal: z.string().max(200).default(""),
        messages: z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              content: z.string().max(2500),
            }),
          )
          .min(1)
          .max(40),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<TutorSummaryServiceResult> => {
    const authBucket = await resolveVerifiedBucket(data.profileId);
    if (!authBucket.ok) {
      return { ok: false, error: "unauthorized" };
    }
    return runTutorSummary({
      idempotencyKey: data.idempotencyKey,
      bucketKey: authBucket.bucketKey,
      learning: data.learning,
      native: data.native,
      level: data.level,
      mode: data.mode,
      topic: data.topic,
      goal: data.goal,
      messages: data.messages,
    });
  });

/** Explicit user-triggered audio-to-text transcription for tutor replies. Audio is never retained and no pronunciation score is produced. */
export const tutorTranscribeVoice = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        audio: z.string().min(1).max(6_000_000).regex(/^[A-Za-z0-9+/=]+$/),
        mime: z.enum([
          "audio/webm",
          "audio/webm;codecs=opus",
          "audio/mp4",
          "audio/ogg",
          "audio/ogg;codecs=opus",
        ]),
        language: langSchema,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const authBucket = await resolveVerifiedBucket(data.profileId);
    if (!authBucket.ok) {
      return { transcript: "", error: "unauthorized" };
    }
    const quota = await checkTutorQuotaAsync(authBucket.bucketKey, "transcribe");
    if (!quota.ok) {
      return { transcript: "", error: quota.error };
    }
    return transcribeClip(data.audio, data.mime, data.language);
  });

// ---- Authenticated Owner-Scoped Cloud Persistence ----

const cloudMemorySchema = z.object({
  id: z.string().trim().min(4).max(120),
  profileId: z.string().trim().min(1).max(64),
  category: memoryCategorySchema,
  origin: memoryOriginSchema,
  content: z.string().trim().min(1).max(240),
  reason: z.string().trim().min(1).max(240),
  targetLang: langSchema,
  paused: z.boolean(),
  createdAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  expiresAt: z.number().int().positive().nullable(),
});

const cloudSessionSchema = z.object({
  id: z.string().trim().min(4).max(120),
  profileId: z.string().trim().min(1).max(64),
  targetLang: langSchema,
  nativeLang: langSchema,
  level: levelSchema,
  mode: modeSchema,
  topic: z.string().max(200),
  goal: z.string().max(200),
  correctionPref: correctionPrefSchema,
  status: z.enum(["active", "completed"]),
  messages: z.array(z.unknown()).max(60),
  summary: z.unknown().nullable(),
  startedAt: z.number().int().positive(),
  updatedAt: z.number().int().positive(),
  endedAt: z.number().int().positive().nullable(),
});

export const syncTutorState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        memories: z.array(cloudMemorySchema).max(50).default([]),
        sessions: z.array(cloudSessionSchema).max(15).default([]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.memories.length > 0) {
      const memRows = data.memories.map((m) => ({
        owner_id: context.userId,
        profile_id: m.profileId,
        client_memory_id: m.id,
        category: m.category,
        origin: m.origin,
        content: m.content,
        reason: m.reason,
        target_lang: m.targetLang,
        paused: m.paused,
        expires_at: m.expiresAt ? new Date(m.expiresAt).toISOString() : null,
        created_at: new Date(m.createdAt).toISOString(),
        updated_at: new Date(m.updatedAt).toISOString(),
      }));
      const r1 = await context.supabase
        .from("tutor_memories")
        .upsert(memRows, { onConflict: "owner_id,client_memory_id" });
      if (r1.error) throw new Error("მეხსიერების სინქრონიზაცია ვერ მოხერხდა");
    }

    if (data.sessions.length > 0) {
      const sessRows = data.sessions.map((s) => {
        const sumObj =
          s.summary && typeof s.summary === "object"
            ? (s.summary as { idempotencyKey?: unknown })
            : null;
        return {
          owner_id: context.userId,
          profile_id: s.profileId,
          client_session_id: s.id,
          target_lang: s.targetLang,
          native_lang: s.nativeLang,
          level: s.level,
          mode: s.mode,
          topic: s.topic,
          goal: s.goal,
          correction_pref: s.correctionPref,
          status: s.status,
          messages: s.messages as unknown as Json,
          summary_payload: (s.summary ?? null) as unknown as Json | null,
          summary_idempotency_key:
            typeof sumObj?.idempotencyKey === "string" ? sumObj.idempotencyKey.slice(0, 160) : null,
          started_at: new Date(s.startedAt).toISOString(),
          ended_at: s.endedAt ? new Date(s.endedAt).toISOString() : null,
          updated_at: new Date(s.updatedAt).toISOString(),
        };
      });
      const r2 = await context.supabase
        .from("tutor_sessions")
        .upsert(sessRows, { onConflict: "owner_id,client_session_id" });
      if (r2.error) throw new Error("სესიების სინქრონიზაცია ვერ მოხერხდა");
    }

    return { ok: true };
  });

export const listCloudTutorState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ profileId: z.string().trim().min(1).max(64).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    let mQuery = context.supabase
      .from("tutor_memories")
      .select("*")
      .eq("owner_id", context.userId)
      .order("updated_at", { ascending: false })
      .limit(50);

    let sQuery = context.supabase
      .from("tutor_sessions")
      .select("*")
      .eq("owner_id", context.userId)
      .order("updated_at", { ascending: false })
      .limit(15);

    if (data.profileId) {
      mQuery = mQuery.eq("profile_id", data.profileId);
      sQuery = sQuery.eq("profile_id", data.profileId);
    }

    const [mRes, sRes] = await Promise.all([mQuery, sQuery]);
    if (mRes.error || sRes.error) {
      throw new Error("მონაცემების ჩატვირთვა ვერ მოხერხდა");
    }

    const memories: TutorMemoryItem[] = (mRes.data ?? []).map((row) => ({
      id: row.client_memory_id,
      profileId: row.profile_id,
      category: row.category as TutorMemoryCategory,
      origin: row.origin as TutorMemoryOrigin,
      content: row.content,
      reason: row.reason,
      targetLang: row.target_lang as Lang,
      paused: row.paused,
      createdAt: Date.parse(row.created_at) || Date.now(),
      updatedAt: Date.parse(row.updated_at) || Date.now(),
      expiresAt: row.expires_at ? Date.parse(row.expires_at) : null,
    }));

    const sessions: TutorSession[] = (sRes.data ?? []).map((row) => ({
      id: row.client_session_id,
      profileId: row.profile_id,
      targetLang: row.target_lang as Lang,
      nativeLang: row.native_lang as Lang,
      level: row.level as CefrLevel,
      mode: row.mode as TutorMode,
      topic: row.topic,
      goal: row.goal,
      correctionPref: row.correction_pref as CorrectionPreference,
      status: row.status === "completed" ? "completed" : "active",
      messages: Array.isArray(row.messages) ? (row.messages as unknown as TutorMessage[]) : [],
      summary:
        row.summary_payload && typeof row.summary_payload === "object"
          ? (row.summary_payload as unknown as TutorSessionSummary)
          : null,
      startedAt: Date.parse(row.started_at) || Date.now(),
      updatedAt: Date.parse(row.updated_at) || Date.now(),
      endedAt: row.ended_at ? Date.parse(row.ended_at) : null,
    }));

    return { memories, sessions };
  });

export const deleteCloudTutorData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).optional(),
        memoryId: z.string().trim().min(4).max(120).optional(),
        sessionId: z.string().trim().min(4).max(120).optional(),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    if (data.memoryId) {
      const r = await context.supabase
        .from("tutor_memories")
        .delete()
        .eq("owner_id", context.userId)
        .eq("client_memory_id", data.memoryId);
      if (r.error) throw new Error("წაშლა ვერ მოხერხდა");
      return { ok: true };
    }
    if (data.sessionId) {
      const r = await context.supabase
        .from("tutor_sessions")
        .delete()
        .eq("owner_id", context.userId)
        .eq("client_session_id", data.sessionId);
      if (r.error) throw new Error("წაშლა ვერ მოხერხდა");
      return { ok: true };
    }

    let mDel = context.supabase.from("tutor_memories").delete().eq("owner_id", context.userId);
    let sDel = context.supabase.from("tutor_sessions").delete().eq("owner_id", context.userId);
    if (data.profileId) {
      mDel = mDel.eq("profile_id", data.profileId);
      sDel = sDel.eq("profile_id", data.profileId);
    }
    const [r1, r2] = await Promise.all([mDel, sDel]);
    if (r1.error || r2.error) throw new Error("წაშლა ვერ მოხერხდა");
    return { ok: true };
  });

export const submitTutorFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        sessionId: z.string().trim().min(1).max(120),
        messageId: z.string().trim().min(1).max(120),
        reason: z.enum([
          "inaccurate_grammar",
          "wrong_translation",
          "too_complex",
          "unsafe_or_harmful",
          "other",
        ]),
        details: z.string().trim().max(500).default(""),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("tutor_feedback").insert({
      owner_id: context.userId,
      profile_id: data.profileId,
      session_id: data.sessionId,
      message_id: data.messageId,
      reason: data.reason,
      details: data.details,
    });
    if (r.error) throw new Error("უკუკავშირის გაგზავნა ვერ მოხერხდა");
    return { ok: true };
  });
