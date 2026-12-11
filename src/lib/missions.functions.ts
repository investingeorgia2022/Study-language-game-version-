// TanStack Start server functions for Real-World Language Missions:
// strict Zod validation, fail-closed caller/ownership resolution, and owner-scoped cloud persistence.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SkillEstimate } from "./intelligence";
import {
  validateCloudClaimRow,
  type ChallengeTier,
  type MissionAttemptRecord,
  type MissionStepEvaluationView,
  type MissionTargetLang,
  type MissionTranscriptTurn,
  type MissionValidatedClaim,
} from "./missions";
import {
  completeAttemptAndClaimReward,
  evaluateMissionStepSubmission,
  getStepHint,
  resolveMissionCaller,
  saveMissionReflectionAndSelfReport,
  startOrResumeMissionAttempt,
} from "./missions.server";

function getSafeRequest(): Request | undefined {
  try {
    return getRequest();
  } catch {
    return undefined;
  }
}

const uiLangSchema = z.enum(["ka", "en", "he"]).default("ka");
const tierSchema = z.enum(["supported", "standard", "independent"]).default("standard");

const skillHintSchema = z.object({
  skill: z.enum([
    "vocabulary",
    "grammar",
    "reading",
    "listening",
    "writing",
    "speaking",
    "pronunciation",
    "pragmatic",
  ]),
  band: z.enum([
    "insufficient_evidence",
    "foundational",
    "developing",
    "functional",
    "proficient",
  ]),
  scoreEstimate: z.number().nullable(),
});

export const missionStart = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        missionId: z.string().trim().min(1).max(64),
        difficulty: tierSchema,
        resumeAttemptId: z.string().trim().max(120).optional(),
        completedMissionIds: z.array(z.string().trim().max(64)).max(32).default([]),
        skills: z.array(skillHintSchema).max(8).default([]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const caller = await resolveMissionCaller(getSafeRequest(), data.profileId);
    return startOrResumeMissionAttempt(
      {
        profileId: data.profileId,
        missionId: data.missionId,
        difficulty: data.difficulty,
        ...(data.resumeAttemptId ? { resumeAttemptId: data.resumeAttemptId } : {}),
        completedMissionIds: data.completedMissionIds,
        skills: data.skills as unknown as SkillEstimate[],
      },
      caller,
    );
  });

export const missionHint = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        attemptId: z.string().trim().min(4).max(120),
        stepId: z.string().trim().min(1).max(64),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const caller = await resolveMissionCaller(getSafeRequest(), data.profileId);
    return getStepHint({ attemptId: data.attemptId, stepId: data.stepId }, caller);
  });

export const missionSubmitStep = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        attemptId: z.string().trim().min(4).max(120),
        stepId: z.string().trim().min(1).max(64),
        idempotencyKey: z.string().trim().min(4).max(160),
        choiceId: z.string().trim().max(40).optional(),
        responseText: z.string().max(1200).optional(),
        uiLang: uiLangSchema,
        useAiEvaluation: z.boolean().default(false),
        aiConsent: z.boolean().default(false),
        childSafe: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const caller = await resolveMissionCaller(getSafeRequest(), data.profileId);
    return evaluateMissionStepSubmission(
      {
        attemptId: data.attemptId,
        stepId: data.stepId,
        idempotencyKey: data.idempotencyKey,
        ...(data.choiceId ? { choiceId: data.choiceId } : {}),
        ...(data.responseText !== undefined ? { responseText: data.responseText } : {}),
        uiLang: data.uiLang,
        useAiEvaluation: data.useAiEvaluation,
        aiConsent: data.aiConsent,
        childSafe: data.childSafe,
      },
      caller,
    );
  });

export const missionComplete = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        attemptId: z.string().trim().min(4).max(120),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const caller = await resolveMissionCaller(getSafeRequest(), data.profileId);
    return completeAttemptAndClaimReward({ attemptId: data.attemptId }, caller);
  });

export const missionReflection = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        attemptId: z.string().trim().min(4).max(120),
        reflectionNote: z.string().max(600).optional(),
        realWorldTryNote: z.string().max(600).optional(),
        uiLang: uiLangSchema,
        childSafe: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const caller = await resolveMissionCaller(getSafeRequest(), data.profileId);
    return saveMissionReflectionAndSelfReport(
      {
        attemptId: data.attemptId,
        ...(data.reflectionNote !== undefined ? { reflectionNote: data.reflectionNote } : {}),
        ...(data.realWorldTryNote !== undefined ? { realWorldTryNote: data.realWorldTryNote } : {}),
        uiLang: data.uiLang,
        childSafe: data.childSafe,
      },
      caller,
    );
  });

export type HydrateCloudMissionsInput = {
  attemptsRows: Record<string, unknown>[];
  claimsRows: unknown[];
  preferencesRow?: {
    dismissed_mission_ids?: string[] | null;
    preferred_challenge?: string | null;
    updated_at?: string | null;
  } | null;
};

export function normalizeCloudMissionsPayload(input: HydrateCloudMissionsInput) {
  const claims: MissionValidatedClaim[] = [];
  const claimByAttempt = new Map<string, MissionValidatedClaim>();
  for (const raw of input.claimsRows) {
    const validated = validateCloudClaimRow(raw);
    if (!validated) continue;
    claims.push(validated);
    claimByAttempt.set(validated.attemptId, validated);
  }

  const attempts: MissionAttemptRecord[] = input.attemptsRows.map((row) => {
    const rawStates =
      row["step_states"] && typeof row["step_states"] === "object" && !Array.isArray(row["step_states"])
        ? (row["step_states"] as Record<string, unknown>)
        : {};
    const clientAttemptId = String(row["client_attempt_id"] ?? "");
    const validatedClaim = claimByAttempt.get(clientAttemptId);
    const status = String(row["status"] ?? "in_progress") as MissionAttemptRecord["status"];
    const independentPass = Boolean(row["independent_pass"]);
    return {
      attemptId: clientAttemptId,
      profileId: String(row["profile_id"] ?? "parent"),
      missionId: String(row["mission_id"] ?? ""),
      targetLang: String(row["target_lang"] ?? "he") as MissionTargetLang,
      difficulty: String(row["difficulty"] ?? "standard") as ChallengeTier,
      evaluationMode: String(row["evaluation_mode"] ?? "deterministic") as "deterministic" | "ai_assisted",
      status,
      currentStepId: String(row["current_step_id"] ?? ""),
      completedStepIds: Array.isArray(rawStates["completedStepIds"])
        ? rawStates["completedStepIds"].filter((s): s is string => typeof s === "string")
        : [],
      stepResults:
        rawStates["stepResults"] && typeof rawStates["stepResults"] === "object" && !Array.isArray(rawStates["stepResults"])
          ? (rawStates["stepResults"] as Record<string, MissionStepEvaluationView>)
          : {},
      transcript: Array.isArray(row["transcript"])
        ? (row["transcript"] as unknown as MissionTranscriptTurn[])
        : [],
      hintsUsed: Number(row["hints_used"] ?? 0),
      retriesCount: Number(row["retries_count"] ?? 0),
      score: typeof row["score"] === "number" ? row["score"] : null,
      independentPass,
      simulationOnly: true,
      xpAwarded: validatedClaim?.xpAwarded ?? 0,
      rewardVerified: Boolean(validatedClaim),
      xpSource: validatedClaim ? "verified_server" : "local_practice",
      masteryTier:
        validatedClaim?.masteryTier ??
        (status === "completed"
          ? independentPass
            ? "independent_demonstrated"
            : "practice_completion"
          : null),
      ...(validatedClaim ? { rewardPeriodKey: validatedClaim.periodKey } : {}),
      reflectionNote: typeof row["reflection_note"] === "string" ? row["reflection_note"] : "",
      realWorldSelfReport:
        row["real_world_self_report"] && typeof row["real_world_self_report"] === "object"
          ? (row["real_world_self_report"] as unknown as MissionAttemptRecord["realWorldSelfReport"])
          : null,
      startedAt: typeof row["started_at"] === "string" ? Date.parse(row["started_at"]) || Date.now() : Date.now(),
      completedAt: typeof row["completed_at"] === "string" ? Date.parse(row["completed_at"]) : null,
      updatedAt: typeof row["updated_at"] === "string" ? Date.parse(row["updated_at"]) || Date.now() : Date.now(),
      syncedToCloud: true,
    };
  });

  const pref = input.preferencesRow;
  const parsedPrefUpdated = pref?.updated_at ? Date.parse(pref.updated_at) : 0;

  return {
    attempts,
    claims,
    dismissedMissionIds: pref?.dismissed_mission_ids ?? [],
    preferredTier: (pref?.preferred_challenge as ChallengeTier | undefined) ?? "standard",
    preferencesUpdatedAt: Number.isFinite(parsedPrefUpdated) ? parsedPrefUpdated : 0,
  };
}

export const missionCloudList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ profileId: z.string().trim().min(1).max(64).default("parent") }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const [attRes, claimRes, prefRes] = await Promise.all([
      context.supabase
        .from("mission_attempts")
        .select("*")
        .eq("owner_id", context.userId)
        .eq("profile_id", data.profileId)
        .order("updated_at", { ascending: false })
        .limit(60),
      context.supabase
        .from("mission_reward_claims")
        .select("*")
        .eq("owner_id", context.userId)
        .eq("profile_id", data.profileId)
        .order("claimed_at", { ascending: false })
        .limit(60),
      context.supabase
        .from("mission_preferences")
        .select("*")
        .eq("owner_id", context.userId)
        .eq("profile_id", data.profileId)
        .maybeSingle(),
    ]);

    if (attRes.error || claimRes.error || prefRes.error) {
      throw new Error("მისიების ჩატვირთვა ვერ მოხერხდა");
    }

    return normalizeCloudMissionsPayload({
      attemptsRows: (attRes.data ?? []) as unknown as Record<string, unknown>[],
      claimsRows: claimRes.data ?? [],
      preferencesRow: prefRes.data,
    });
  });

export const missionSavePrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64).default("parent"),
        dismissedMissionIds: z.array(z.string().trim().max(64)).max(32),
        preferredTier: tierSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const res = await context.supabase.from("mission_preferences").upsert(
      {
        owner_id: context.userId,
        profile_id: data.profileId,
        dismissed_mission_ids: data.dismissedMissionIds,
        preferred_challenge: data.preferredTier,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id,profile_id" },
    );
    if (res.error) throw new Error("პარამეტრების შენახვა ვერ მოხერხდა");
    return { ok: true };
  });
