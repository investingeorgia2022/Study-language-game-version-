// Authenticated TanStack Start server functions for Verified Language Passport:
// ownership-enforced (owner_id = auth.uid()) cloud persistence, immutable evidence snapshots,
// appeals, scoped/revocable/expiring share link management, and full deletion.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import {
  DEFAULT_SHARE_SCOPE,
  enforcePassportShareScope,
  PASSPORT_METHODOLOGY_VERSION,
  PASSPORT_RUBRIC_VERSION,
  sanitizeShareScope,
  type PassportAppealRecord,
  type PassportEvidenceItem,
  type PassportProfileSettings,
  type PassportShareScope,
  type PeerFeedbackInput,
  type SharedPassportSnapshot,
} from "./passport";
import type { Lang } from "./text";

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

const shareScopeSchema = z.object({
  targetLanguages: z.array(langSchema).min(1).max(3),
  includeSummary: z.boolean(),
  includeTimeline: z.boolean(),
  includeSamples: z.boolean(),
  includePeerFeedback: z.boolean(),
  includeSelfReport: z.boolean(),
  includeAppealsNote: z.boolean(),
});

const avatarUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (v) =>
      /^https?:\/\//i.test(v) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v),
    "Unsupported avatar URL format",
  )
  .nullable();

const passportProfileSchema = z.object({
  profileId: z.string().trim().min(1).max(64),
  displayName: z.string().trim().max(100),
  avatarUrl: avatarUrlSchema,
  headline: z.string().trim().max(180),
  targetLanguages: z.array(langSchema).min(1).max(3),
  selectedSampleIds: z.array(z.string().trim().min(1).max(160)).max(50),
  nextGoals: z.array(z.string().trim().min(1).max(160)).max(10),
  visibilityDefaults: shareScopeSchema,
});

const evidenceItemSchema = z.object({
  sourceKey: z.string().trim().min(3).max(160),
  skill: skillSchema,
  language: langSchema,
  category: z.enum([
    "reading_comprehension",
    "listening_comprehension",
    "writing_sample",
    "speaking_interaction",
    "vocabulary_context",
    "grammar_productive",
    "mission_outcome",
    "peer_feedback",
    "self_report",
  ]),
  claimOrigin: z.enum([
    "app_estimated",
    "self_reported",
    "peer_reviewed",
    "externally_verified",
  ]),
  assistanceLevel: z.enum(["independent", "hints", "ai_assisted", "peer_assisted"]),
  taskContext: z.string().trim().min(1).max(240),
  date: z.number().int().positive(),
  assessmentMethod: z.string().trim().min(1).max(180),
  resultSummary: z.string().trim().min(1).max(320),
  score: z.number().int().min(0).max(100).nullable(),
  passed: z.boolean().nullable(),
  confidence: z.enum(["none", "low", "moderate", "high"]),
  limitations: z.string().trim().min(1).max(360),
  rubricVersion: z.string().trim().min(2).max(48).default(PASSPORT_RUBRIC_VERSION),
  modelVersion: z.string().trim().max(120).nullable(),
  sourceRoute: z.string().trim().max(120).nullable(),
  sampleExcerpt: z.string().trim().max(600).nullable(),
  sampleEligible: z.boolean().optional().default(false),
  completionOnly: z.boolean().optional(),
});

const skillEstimateSchema = z.object({
  skill: skillSchema,
  band: z.enum([
    "insufficient_evidence",
    "foundational",
    "developing",
    "functional",
    "proficient",
  ]),
  confidence: z.enum(["none", "low", "moderate", "high"]),
  scoreEstimate: z.number().min(0).max(100).nullable(),
  evidenceCount: z.number().int().min(0),
  substantiveCount: z.number().int().min(0),
  evidenceTypes: z.array(
    z.enum(["exposure", "attempt", "delayed_recall", "transfer", "completion", "self_report"]),
  ),
  sources: z.array(z.string().trim().max(40)),
  lastAssessedAt: z.number().nullable(),
  trend: z.enum(["improving", "steady", "declining", "insufficient"]),
  strengths: z.array(z.string().max(240)).max(12),
  gaps: z.array(z.string().max(240)).max(12),
  whyChanged: z.object({
    key: z.string().max(80),
    delta: z.number(),
    sampleCount: z.number().int().min(0),
  }),
  nextActivityId: z.string().max(80),
  unavailableReason: z.enum(["no_acoustic_analysis"]).optional(),
  historicalOnly: z.boolean().optional(),
});

const languageCapabilitySectionSchema = z.object({
  language: langSchema,
  skills: z.array(skillEstimateSchema).max(12),
  composite: z.object({
    available: z.boolean(),
    band: z.enum(["foundational", "developing", "functional", "proficient"]).nullable(),
    score: z.number().min(0).max(100).nullable(),
    averageConfidence: z.enum(["none", "low", "moderate", "high"]),
    assessedSkillCount: z.number().int().min(0),
    totalSkillCount: z.number().int().min(0),
  }),
  evidenceCount: z.number().int().min(0),
  substantiveCount: z.number().int().min(0),
  strengths: z.array(z.string().max(240)).max(12),
  nextGoals: z.array(skillSchema).max(8),
  lastAssessedAt: z.number().nullable(),
});

const sharedPassportSnapshotSchema = z.object({
  schemaVersion: z.literal("lv-shared-passport-v1"),
  isOfficialCertificate: z.boolean().optional(),
  portfolioType: z.string().optional(),
  methodologyVersion: z.string().max(48),
  rubricVersion: z.string().max(48),
  generatedAt: z.number().int().positive(),
  lastUpdatedAt: z.number().int().nullable(),
  learner: z.object({
    displayName: z.string().trim().max(100),
    avatarUrl: avatarUrlSchema,
    headline: z.string().trim().max(180),
  }),
  scope: shareScopeSchema,
  selfReported: z
    .object({
      level: z.enum(["beginner", "elementary", "intermediate", "advanced"]).nullable(),
      updatedAt: z.number().nullable(),
      origin: z.literal("self_reported"),
    })
    .nullable(),
  languageSections: z.array(languageCapabilitySectionSchema).max(3),
  evidenceTimeline: z.array(evidenceItemSchema).max(60),
  selectedSamples: z.array(evidenceItemSchema).max(50),
  peerFeedback: z.array(evidenceItemSchema).max(20),
  externallyVerified: z.array(evidenceItemSchema).max(0).optional(),
  userGoals: z.array(z.string().trim().max(160)).max(10),
  excludedAppealsCount: z.number().int().min(0).max(500),
  methodologyNotice: z.string().max(600),
  evidenceSourceKeys: z.array(z.string().max(160)).max(200).optional(),
  snapshotDigest: z.string().max(80).optional(),
});

export type ShareLinkSummary = {
  id: string;
  profileId: string;
  tokenPrefix: string;
  label: string;
  scope: PassportShareScope;
  hasPasscode: boolean;
  expiresAt: string;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  accessCount: number;
  createdAt: string;
};

export type ShareAccessLogSummary = {
  id: string;
  shareLinkId: string;
  outcome: string;
  viewerHint: string;
  accessedAt: string;
};

export const loadCloudPassport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ profileId: z.string().trim().min(1).max(64).default("parent") }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const isParentProfile = data.profileId === "parent";

    const [
      passportRes,
      snapshotsRes,
      appealsRes,
      linksRes,
      reviewsRes,
      matchesRes,
    ] = await Promise.all([
      context.supabase
        .from("language_passports")
        .select("*")
        .eq("owner_id", context.userId)
        .eq("profile_id", data.profileId)
        .maybeSingle(),
      context.supabase
        .from("passport_evidence_snapshots")
        .select("*")
        .eq("owner_id", context.userId)
        .eq("profile_id", data.profileId)
        .order("occurred_at", { ascending: false })
        .limit(300),
      context.supabase
        .from("passport_appeals")
        .select("*")
        .eq("owner_id", context.userId)
        .eq("profile_id", data.profileId)
        .order("updated_at", { ascending: false }),
      context.supabase
        .from("passport_share_links")
        .select(
          "id,profile_id,token_prefix,label,scope,passcode_hash,expires_at,revoked_at,last_accessed_at,access_count,created_at",
        )
        .eq("owner_id", context.userId)
        .eq("profile_id", data.profileId)
        .order("created_at", { ascending: false })
        .limit(50),
      isParentProfile
        ? context.supabase
            .from("exchange_reviews")
            .select("id,match_id,rating,badges,comment,created_at")
            .eq("reviewee_id", context.userId)
            .order("created_at", { ascending: false })
            .limit(20)
        : Promise.resolve({ data: [], error: null }),
      isParentProfile
        ? context.supabase
            .from("exchange_profiles")
            .select("target_language")
            .eq("user_id", context.userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (passportRes.error || snapshotsRes.error || appealsRes.error || linksRes.error) {
      throw new Error("პასპორტის ჩატვირთვა ვერ მოხერხდა");
    }

    const row = passportRes.data;
    const settings: PassportProfileSettings | null = row
      ? {
          profileId: row.profile_id,
          displayName: row.display_name,
          avatarUrl: row.avatar_url,
          headline: row.headline,
          targetLanguages: (row.target_languages as Lang[]) || ["he"],
          selectedSampleIds: row.selected_sample_ids ?? [],
          nextGoals: row.next_goals ?? [],
          visibilityDefaults: sanitizeShareScope(row.visibility_defaults ?? DEFAULT_SHARE_SCOPE),
          updatedAt: Date.parse(row.updated_at) || Date.now(),
        }
      : null;

    const snapshots: PassportEvidenceItem[] = (snapshotsRes.data ?? []).map((s) => ({
      sourceKey: s.source_key,
      skill: s.skill as PassportEvidenceItem["skill"],
      language: s.target_lang as Lang,
      category: s.category as PassportEvidenceItem["category"],
      claimOrigin: s.claim_origin as PassportEvidenceItem["claimOrigin"],
      assistanceLevel: s.assistance_level as PassportEvidenceItem["assistanceLevel"],
      taskContext: s.task_context,
      date: Date.parse(s.occurred_at) || Date.now(),
      assessmentMethod: s.assessment_method,
      resultSummary: s.result_summary,
      score: s.score,
      passed: s.passed,
      confidence: s.confidence as PassportEvidenceItem["confidence"],
      limitations: s.limitations,
      rubricVersion: s.rubric_version,
      modelVersion: s.model_version,
      sourceRoute: s.source_route,
      sampleExcerpt: s.sample_excerpt,
      sampleEligible: Boolean(s.sample_excerpt),
    }));

    const appeals: PassportAppealRecord[] = (appealsRes.data ?? []).map((a) => ({
      id: a.id,
      profileId: a.profile_id,
      evidenceSourceKey: a.evidence_source_key,
      reason: a.reason as PassportAppealRecord["reason"],
      explanation: a.explanation,
      status: a.status as PassportAppealRecord["status"],
      excludeFromSummary: a.exclude_from_summary,
      createdAt: Date.parse(a.created_at) || Date.now(),
      updatedAt: Date.parse(a.updated_at) || Date.now(),
    }));

    const shareLinks: ShareLinkSummary[] = (linksRes.data ?? []).map((l) => ({
      id: l.id,
      profileId: l.profile_id,
      tokenPrefix: l.token_prefix,
      label: l.label,
      scope: sanitizeShareScope(l.scope),
      hasPasscode: Boolean(l.passcode_hash),
      expiresAt: l.expires_at,
      revokedAt: l.revoked_at,
      lastAccessedAt: l.last_accessed_at,
      accessCount: l.access_count,
      createdAt: l.created_at,
    }));

    const linkIds = shareLinks.map((l) => l.id);
    const logsRes =
      linkIds.length > 0
        ? await context.supabase
            .from("passport_share_access_logs")
            .select("id,share_link_id,outcome,viewer_hint,accessed_at")
            .eq("owner_id", context.userId)
            .in("share_link_id", linkIds)
            .order("accessed_at", { ascending: false })
            .limit(50)
        : { data: [], error: null };

    const accessLogs: ShareAccessLogSummary[] = (logsRes.data ?? []).map((log) => ({
      id: log.id,
      shareLinkId: log.share_link_id,
      outcome: log.outcome,
      viewerHint: log.viewer_hint,
      accessedAt: log.accessed_at,
    }));

    const fallbackLang = (matchesRes.data?.target_language as Lang | undefined) ?? "he";
    const peerFeedback: PeerFeedbackInput[] = isParentProfile
      ? (reviewsRes.data ?? []).map((rev) => ({
          id: rev.id,
          matchId: rev.match_id,
          targetLang: fallbackLang,
          rating: rev.rating,
          badges: rev.badges ?? [],
          ...(rev.comment ? { comment: rev.comment } : {}),
          createdAt: Date.parse(rev.created_at) || Date.now(),
        }))
      : [];

    return {
      settings,
      snapshots,
      appeals,
      shareLinks,
      accessLogs,
      peerFeedback,
    };
  });

export const saveCloudPassportProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => passportProfileSchema.parse(d))
  .handler(async ({ data, context }) => {
    const res = await context.supabase.from("language_passports").upsert(
      {
        owner_id: context.userId,
        profile_id: data.profileId,
        display_name: data.displayName,
        avatar_url: data.avatarUrl,
        headline: data.headline,
        target_languages: data.targetLanguages,
        selected_sample_ids: data.selectedSampleIds,
        next_goals: data.nextGoals,
        visibility_defaults: data.visibilityDefaults as unknown as Json,
        methodology_version: PASSPORT_METHODOLOGY_VERSION,
        cefr_mapping_note: "unvalidated_app_estimate",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id,profile_id" },
    );
    if (res.error) {
      throw new Error("პასპორტის პროფილის შენახვა ვერ მოხერხდა");
    }
    return { ok: true };
  });

export const syncPassportSnapshots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64),
        items: z.array(evidenceItemSchema).min(1).max(150),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const rows = data.items.map((item) => ({
      owner_id: context.userId,
      profile_id: data.profileId,
      source_key: item.sourceKey,
      target_lang: item.language,
      skill: item.skill,
      category: item.category,
      claim_origin: item.claimOrigin,
      assistance_level: item.assistanceLevel,
      task_context: item.taskContext,
      assessment_method: item.assessmentMethod,
      result_summary: item.resultSummary,
      score: item.score,
      passed: item.passed,
      confidence: item.confidence,
      limitations: item.limitations,
      rubric_version: item.rubricVersion,
      model_version: item.modelVersion,
      source_route: item.sourceRoute,
      sample_excerpt: item.sampleExcerpt,
      occurred_at: new Date(item.date).toISOString(),
      snapshot_version: 1,
    }));

    // Immutable insert-only upsert (ignoreDuplicates: true so historical snapshots cannot be silently mutated)
    const res = await context.supabase
      .from("passport_evidence_snapshots")
      .upsert(rows, {
        onConflict: "owner_id,profile_id,source_key,rubric_version",
        ignoreDuplicates: true,
      });

    if (res.error) {
      throw new Error("მტკიცებულების ასლების შენახვა ვერ მოხერხდა");
    }
    return { synced: rows.length };
  });

export const submitPassportAppeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64),
        evidenceSourceKey: z.string().trim().min(3).max(160),
        reason: z.enum([
          "inaccurate_score",
          "wrong_language",
          "technical_glitch",
          "unfair_assistance_flag",
          "other",
        ]),
        explanation: z.string().trim().min(5).max(1000),
        excludeFromSummary: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const status = data.excludeFromSummary ? "excluded_from_summary" : "submitted";
    const res = await context.supabase.from("passport_appeals").upsert(
      {
        owner_id: context.userId,
        profile_id: data.profileId,
        evidence_source_key: data.evidenceSourceKey,
        reason: data.reason,
        explanation: data.explanation,
        status,
        exclude_from_summary: data.excludeFromSummary,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id,profile_id,evidence_source_key" },
    );
    if (res.error) {
      throw new Error("აპელაციის გაგზავნა ვერ მოხერხდა");
    }
    return { ok: true, status };
  });

export const deletePassportAppealCloud = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64),
        evidenceSourceKey: z.string().trim().min(3).max(160),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const res = await context.supabase
      .from("passport_appeals")
      .delete()
      .eq("owner_id", context.userId)
      .eq("profile_id", data.profileId)
      .eq("evidence_source_key", data.evidenceSourceKey);
    if (res.error) {
      throw new Error("აპელაციის გაუქმება ვერ მოხერხდა");
    }
    return { ok: true };
  });

export const createPassportShareLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        profileId: z.string().trim().min(1).max(64),
        label: z.string().trim().max(120).default(""),
        scope: shareScopeSchema,
        expiresInHours: z.number().int().min(1).max(24 * 180),
        passcode: z
          .string()
          .trim()
          .min(4)
          .max(64)
          .optional()
          .or(z.literal("")),
        snapshot: sharedPassportSnapshotSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { generateShareToken, hashPasscode, shareRowToJsonSnapshot } = await import(
      "./passport.server"
    );
    const { token, tokenHash, tokenPrefix } = generateShareToken();
    const cleanPasscode = data.passcode?.trim() || "";
    const passcodeHash = cleanPasscode ? hashPasscode(cleanPasscode) : null;
    const expiresAt = new Date(Date.now() + data.expiresInHours * 3_600_000).toISOString();

    const cleanScope = sanitizeShareScope(data.scope);
    const snapshot = enforcePassportShareScope(
      data.snapshot as unknown as SharedPassportSnapshot,
      cleanScope,
    );
    const { data: inserted, error } = await context.supabase
      .from("passport_share_links")
      .insert({
        owner_id: context.userId,
        profile_id: data.profileId,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        label: data.label,
        scope: cleanScope as unknown as Json,
        passcode_hash: passcodeHash,
        snapshot_payload: shareRowToJsonSnapshot(snapshot),
        expires_at: expiresAt,
      })
      .select(
        "id,profile_id,token_prefix,label,scope,passcode_hash,expires_at,revoked_at,last_accessed_at,access_count,created_at",
      )
      .single();

    if (error || !inserted) {
      throw new Error("გაზიარების ბმულის შექმნა ვერ მოხერხდა");
    }

    return {
      shareToken: token,
      link: {
        id: inserted.id,
        profileId: inserted.profile_id,
        tokenPrefix: inserted.token_prefix,
        label: inserted.label,
        scope: cleanScope,
        hasPasscode: Boolean(inserted.passcode_hash),
        expiresAt: inserted.expires_at,
        revokedAt: inserted.revoked_at,
        lastAccessedAt: inserted.last_accessed_at,
        accessCount: inserted.access_count,
        createdAt: inserted.created_at,
      } satisfies ShareLinkSummary,
    };
  });

export const revokePassportShareLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ linkId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const revokedAt = new Date().toISOString();
    const res = await context.supabase
      .from("passport_share_links")
      .update({ revoked_at: revokedAt })
      .eq("id", data.linkId)
      .eq("owner_id", context.userId);
    if (res.error) {
      throw new Error("ბმულის გაუქმება ვერ მოხერხდა");
    }
    return { ok: true, revokedAt };
  });

export const deleteCloudPassportData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ profileId: z.string().trim().min(1).max(64).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const runDelete = async (
      table:
        | "passport_share_links"
        | "passport_appeals"
        | "passport_evidence_snapshots"
        | "language_passports",
    ) => {
      let q = context.supabase.from(table).delete().eq("owner_id", context.userId);
      if (data.profileId) q = q.eq("profile_id", data.profileId);
      return q;
    };

    const results = await Promise.all([
      runDelete("passport_share_links"),
      runDelete("passport_appeals"),
      runDelete("passport_evidence_snapshots"),
      runDelete("language_passports"),
    ]);

    if (results.some((r) => r.error)) {
      throw new Error("პასპორტის ღრუბლოვანი მონაცემების წაშლა ვერ მოხერხდა");
    }
    return { ok: true };
  });
