// Authenticated server functions for Personal Language Intelligence persistence,
// ownership enforcement (owner_id = auth.uid()), and cloud export/delete consistency.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import type {
  AssessmentConditions,
  LearnerGoal,
  LearningEvent,
  ProfileIntelligencePrefs,
  SelfReportedLevel,
  SkillDimension,
} from "./intelligence";

const langSchema = z.enum(["he", "en", "ka"]);
const skillSchema = z.enum([
  "vocabulary",
  "grammar",
  "reading",
  "listening",
  "writing",
  "speaking",
  "pronunciation",
  "pragmatic",
]);
const eventKindSchema = z.enum([
  "exposure",
  "completion",
  "attempt",
  "delayed_recall",
  "transfer",
  "self_report",
]);
const sourceSchema = z.enum([
  "vocab_sm2",
  "practice",
  "reader",
  "life_lesson",
  "write",
  "coach",
  "walk",
  "teacher",
  "exchange",
  "roots",
  "alphabet",
  "missions",
  "self_report",
]);

const conditionsSchema = z
  .object({
    hintUsed: z.boolean().optional(),
    retries: z.number().int().min(0).max(50).optional(),
    durationMs: z.number().int().min(0).max(3_600_000).optional(),
    difficulty: z
      .enum(["A1", "A2", "B1", "B2", "C1", "C2", "basic", "intermediate", "advanced"])
      .optional(),
    aiAssisted: z.boolean().optional(),
    mode: z
      .enum([
        "recognition",
        "recall",
        "cloze",
        "scramble",
        "typing",
        "reading",
        "listening",
        "conversation",
        "writing",
        "tracing",
      ])
      .optional(),
    confidenceRated: z.enum(["low", "medium", "high"]).optional(),
    delayDays: z.number().min(0).max(3650).optional(),
    novelContext: z.boolean().optional(),
    transcriptOnly: z.boolean().optional(),
  })
  .strict();

const learningEventSchema = z.object({
  id: z.string().trim().min(4).max(120),
  profileId: z.string().trim().min(1).max(64),
  targetLang: langSchema,
  timestamp: z.number().int().positive(),
  skill: skillSchema,
  eventKind: eventKindSchema,
  source: sourceSchema,
  score: z.number().int().min(0).max(100).nullable(),
  passed: z.boolean().nullable(),
  itemId: z.string().trim().max(240).optional(),
  conditions: conditionsSchema,
  summary: z.string().trim().max(280).optional(),
});

const prefsSchema = z.object({
  profileId: z.string().trim().min(1).max(64),
  selfReportedLevel: z.enum(["unset", "beginner", "elementary", "intermediate", "advanced"]),
  selfReportedUpdatedAt: z.number().int().positive().nullable(),
  learningGoal: z.enum(["general", "everyday_life", "reading_texts", "conversation", "heritage_study"]),
  availableMinutes: z.number().int().min(5).max(180),
  focusSkills: z.array(skillSchema).max(8),
  dismissedRecs: z.array(z.string().trim().min(1).max(64)).max(20),
  snoozedRecs: z.record(z.string().trim().min(1).max(64), z.number().int().positive()),
  preferNoAudio: z.boolean(),
  preferNoMic: z.boolean(),
});

export const syncLearningEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ events: z.array(learningEventSchema).min(1).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const rows = data.events.map((ev) => ({
      owner_id: context.userId,
      profile_id: ev.profileId,
      client_event_id: ev.id,
      target_lang: ev.targetLang,
      skill: ev.skill,
      event_kind: ev.eventKind,
      source: ev.source,
      score: ev.score,
      passed: ev.passed,
      item_id: ev.itemId ?? null,
      conditions: ev.conditions as unknown as Json,
      summary: ev.summary ?? null,
      occurred_at: new Date(ev.timestamp).toISOString(),
    }));

    const res = await context.supabase
      .from("learning_events")
      .upsert(rows, { onConflict: "owner_id,client_event_id", ignoreDuplicates: true });

    if (res.error) {
      throw new Error("მოვლენების სინქრონიზაცია ვერ მოხერხდა");
    }
    return { synced: rows.length };
  });

export const saveCloudIntelligencePrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => prefsSchema.parse(d))
  .handler(async ({ data, context }) => {
    const res = await context.supabase.from("learner_intelligence_profiles").upsert(
      {
        owner_id: context.userId,
        profile_id: data.profileId,
        self_reported_level: data.selfReportedLevel,
        self_reported_updated_at: data.selfReportedUpdatedAt
          ? new Date(data.selfReportedUpdatedAt).toISOString()
          : null,
        learning_goal: data.learningGoal,
        available_minutes: data.availableMinutes,
        focus_skills: data.focusSkills,
        dismissed_recs: data.dismissedRecs,
        snoozed_recs: data.snoozedRecs as unknown as Json,
        accessibility_prefs: {
          preferNoAudio: data.preferNoAudio,
          preferNoMic: data.preferNoMic,
        } as unknown as Json,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id,profile_id" },
    );

    if (res.error) {
      throw new Error("პროფილის პარამეტრების შენახვა ვერ მოხერხდა");
    }
    return { ok: true };
  });

export const listCloudIntelligence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ profileId: z.string().trim().min(1).max(64).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    let evQuery = context.supabase
      .from("learning_events")
      .select("*")
      .eq("owner_id", context.userId)
      .order("occurred_at", { ascending: false })
      .limit(500);

    let prefQuery = context.supabase
      .from("learner_intelligence_profiles")
      .select("*")
      .eq("owner_id", context.userId);

    if (data.profileId) {
      evQuery = evQuery.eq("profile_id", data.profileId);
      prefQuery = prefQuery.eq("profile_id", data.profileId);
    }

    const [evRes, prefRes] = await Promise.all([evQuery, prefQuery]);
    if (evRes.error || prefRes.error) {
      throw new Error("ანალიტიკის ჩატვირთვა ვერ მოხერხდა");
    }

    const events: LearningEvent[] = (evRes.data ?? []).map((row) => ({
      id: row.client_event_id,
      profileId: row.profile_id,
      targetLang: row.target_lang as LearningEvent["targetLang"],
      timestamp: Date.parse(row.occurred_at) || Date.now(),
      skill: row.skill as SkillDimension,
      eventKind: row.event_kind as LearningEvent["eventKind"],
      source: row.source as LearningEvent["source"],
      score: row.score,
      passed: row.passed,
      ...(row.item_id ? { itemId: row.item_id } : {}),
      conditions: (row.conditions && typeof row.conditions === "object"
        ? row.conditions
        : {}) as AssessmentConditions,
      ...(row.summary ? { summary: row.summary } : {}),
    }));

    const prefs: Record<string, ProfileIntelligencePrefs> = {};
    for (const row of prefRes.data ?? []) {
      const acc =
        row.accessibility_prefs && typeof row.accessibility_prefs === "object"
          ? (row.accessibility_prefs as Record<string, unknown>)
          : {};
      prefs[row.profile_id] = {
        profileId: row.profile_id,
        selfReportedLevel: row.self_reported_level as SelfReportedLevel,
        selfReportedUpdatedAt: row.self_reported_updated_at
          ? Date.parse(row.self_reported_updated_at)
          : null,
        learningGoal: row.learning_goal as LearnerGoal,
        availableMinutes: row.available_minutes,
        focusSkills: row.focus_skills as SkillDimension[],
        dismissedRecs: row.dismissed_recs,
        snoozedRecs:
          row.snoozed_recs && typeof row.snoozed_recs === "object"
            ? (row.snoozed_recs as Record<string, number>)
            : {},
        preferNoAudio: Boolean(acc["preferNoAudio"]),
        preferNoMic: Boolean(acc["preferNoMic"]),
      };
    }

    return { events, prefs };
  });

export const deleteCloudIntelligence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ profileId: z.string().trim().min(1).max(64).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    let evDel = context.supabase.from("learning_events").delete().eq("owner_id", context.userId);
    let prefDel = context.supabase
      .from("learner_intelligence_profiles")
      .delete()
      .eq("owner_id", context.userId);

    if (data.profileId) {
      evDel = evDel.eq("profile_id", data.profileId);
      prefDel = prefDel.eq("profile_id", data.profileId);
    }

    const [r1, r2] = await Promise.all([evDel, prefDel]);
    if (r1.error || r2.error) {
      throw new Error("ანალიტიკის წაშლა ვერ მოხერხდა");
    }
    return { ok: true };
  });
