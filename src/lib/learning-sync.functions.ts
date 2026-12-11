// Authenticated server functions for syncing user vocabulary (SM-2) and profile/course progress to Supabase.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type { VocabEntry } from "./vocab";
import type { ProgressState } from "./progress";

const langSchema = z.enum(["ka", "en", "he"]);

const vocabEntrySchema = z.object({
  id: z.string().min(1).max(260),
  profileId: z.string().min(1).max(64).default("parent"),
  word: z.string().min(1).max(200),
  lemma: z.string().max(200).optional(),
  meaning: z.string().min(1).max(1000),
  ctx: z.string().max(1000).optional(),
  pos: z.string().max(80).optional(),
  note: z.string().max(1000).optional(),
  src: langSchema,
  target: langSchema,
  source: z.enum(["dictionary", "ai"]).default("dictionary"),
  example: z.string().max(1000).optional(),
  status: z.enum(["new", "learning", "known"]).default("new"),
  ef: z.number().min(1.3).max(5).default(2.5),
  interval: z.number().int().min(0).default(0),
  reps: z.number().int().min(0).default(0),
  due: z.number().int().min(0),
  created: z.number().int().min(0),
  lastReviewedAt: z.number().int().min(0).optional(),
  lastReviewMode: z.enum(["recognition", "recall"]).optional(),
  lastConfidence: z.enum(["low", "medium", "high"]).optional(),
});

const progressStateSchema = z.object({
  xp: z.number().int().min(0).default(0),
  days: z
    .record(
      z.string().max(20),
      z.object({
        xp: z.number().int().min(0),
        acts: z.record(z.string().max(32), z.number().int().min(0)),
      }),
    )
    .default({}),
  badges: z.array(z.string().max(64)).max(100).default([]),
  roots: z.array(z.string().max(32)).max(500).optional(),
  missions: z.record(z.string().max(64), z.string().max(20)).optional(),
});

export const loadCloudLearningState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [vocabRes, progressRes] = await Promise.all([
      context.supabase
        .from("user_vocabulary")
        .select("*")
        .eq("owner_id", context.userId)
        .order("created_at_ms", { ascending: false })
        .limit(5000),
      context.supabase
        .from("user_progress")
        .select("*")
        .eq("owner_id", context.userId)
        .limit(50),
    ]);

    if (vocabRes.error || progressRes.error) {
      throw new Error("ღრუბლოვანი პროგრესის ჩატვირთვა ვერ მოხერხდა.");
    }

    const vocab: VocabEntry[] = (vocabRes.data ?? []).map((r) => ({
      id: r.item_id,
      profileId: r.profile_id,
      word: r.word,
      ...(r.lemma ? { lemma: r.lemma } : {}),
      meaning: r.meaning,
      ...(r.ctx ? { ctx: r.ctx } : {}),
      ...(r.pos ? { pos: r.pos } : {}),
      ...(r.note ? { note: r.note } : {}),
      src: r.src as VocabEntry["src"],
      target: r.target as VocabEntry["target"],
      source: (r.source === "ai" ? "ai" : "dictionary") as VocabEntry["source"],
      ...(r.example ? { example: r.example } : {}),
      status: (r.status === "known" ? "known" : r.status === "learning" ? "learning" : "new") as VocabEntry["status"],
      ef: Number(r.ef) || 2.5,
      interval: r.interval_days ?? 0,
      reps: r.reps ?? 0,
      due: r.due_at ?? Date.now(),
      created: r.created_at_ms ?? Date.now(),
      ...(r.last_reviewed_at_ms ? { lastReviewedAt: r.last_reviewed_at_ms } : {}),
      ...(r.last_review_mode === "recognition" || r.last_review_mode === "recall"
        ? { lastReviewMode: r.last_review_mode }
        : {}),
      ...(r.last_confidence === "low" || r.last_confidence === "medium" || r.last_confidence === "high"
        ? { lastConfidence: r.last_confidence }
        : {}),
    }));

    const progressByProfile: Record<string, ProgressState> = {};
    for (const row of progressRes.data ?? []) {
      const days =
        row.days && typeof row.days === "object" && !Array.isArray(row.days)
          ? (row.days as ProgressState["days"])
          : {};
      const badges = Array.isArray(row.badges) ? (row.badges as string[]) : [];
      const roots = Array.isArray(row.roots) ? (row.roots as string[]) : undefined;
      const missions =
        row.missions && typeof row.missions === "object" && !Array.isArray(row.missions)
          ? (row.missions as Record<string, string>)
          : undefined;
      progressByProfile[row.profile_id] = {
        xp: row.xp ?? 0,
        days,
        badges,
        ...(roots ? { roots } : {}),
        ...(missions ? { missions } : {}),
      };
    }

    return { vocab, progressByProfile };
  });

export const syncCloudLearningState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        vocab: z.array(vocabEntrySchema).max(2000),
        progressByProfile: z.record(z.string().min(1).max(64), progressStateSchema),
        deletedVocabKeys: z
          .array(
            z.object({
              profileId: z.string().min(1).max(64),
              itemId: z.string().min(1).max(260),
            }),
          )
          .max(200)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    if (data.deletedVocabKeys?.length) {
      for (const del of data.deletedVocabKeys) {
        await context.supabase
          .from("user_vocabulary")
          .delete()
          .eq("owner_id", context.userId)
          .eq("profile_id", del.profileId)
          .eq("item_id", del.itemId);
      }
    }

    if (data.vocab.length > 0) {
      const rows = data.vocab.map((v) => ({
        owner_id: context.userId,
        profile_id: v.profileId || "parent",
        item_id: v.id,
        word: v.word,
        lemma: v.lemma ?? null,
        meaning: v.meaning,
        ctx: v.ctx ?? null,
        pos: v.pos ?? null,
        note: v.note ?? null,
        src: v.src,
        target: v.target,
        source: v.source,
        example: v.example ?? null,
        status: v.status,
        ef: Number(Math.max(1.3, Math.min(5, v.ef)).toFixed(2)),
        interval_days: v.interval,
        reps: v.reps,
        due_at: v.due,
        created_at_ms: v.created,
        last_reviewed_at_ms: v.lastReviewedAt ?? null,
        last_review_mode: v.lastReviewMode ?? null,
        last_confidence: v.lastConfidence ?? null,
        updated_at: nowIso,
      }));

      const vRes = await context.supabase
        .from("user_vocabulary")
        .upsert(rows, { onConflict: "owner_id,profile_id,item_id" });
      if (vRes.error) {
        throw new Error("ლექსიკონის სინქრონიზაცია ვერ მოხერხდა.");
      }
    }

    const progressEntries = Object.entries(data.progressByProfile);
    if (progressEntries.length > 0) {
      const pRows = progressEntries.map(([profileId, state]) => ({
        owner_id: context.userId,
        profile_id: profileId,
        xp: state.xp,
        days: state.days as unknown as Json,
        badges: state.badges as unknown as Json,
        roots: (state.roots ?? []) as unknown as Json,
        missions: (state.missions ?? {}) as unknown as Json,
        updated_at_ms: nowMs,
        updated_at: nowIso,
      }));

      const pRes = await context.supabase
        .from("user_progress")
        .upsert(pRows, { onConflict: "owner_id,profile_id" });
      if (pRes.error) {
        throw new Error("პროგრესის სინქრონიზაცია ვერ მოხერხდა.");
      }
    }

    return { ok: true };
  });
