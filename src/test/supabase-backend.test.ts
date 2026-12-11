import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";
import { resolveServerAuthAndBucket } from "@/lib/tutor.server";

const EXPECTED_TABLES = [
  "exchange_profiles",
  "exchange_blocks",
  "exchange_matches",
  "exchange_messages",
  "exchange_reviews",
  "exchange_reports",
  "reading_circles",
  "reading_circle_members",
  "reading_circle_notes",
  "life_sources",
  "life_lessons",
  "life_lesson_links",
  "life_lesson_events",
  "learning_events",
  "learner_intelligence_profiles",
  "tutor_memories",
  "tutor_sessions",
  "tutor_feedback",
  "app_admins",
  "ai_provider_settings",
  "exchange_sessions",
  "exchange_session_consents",
  "exchange_session_notes",
  "exchange_feedback_reports",
  "exchange_shared_highlights",
  "exchange_audit_events",
  "mission_attempts",
  "mission_reward_claims",
  "mission_preferences",
  "language_passports",
  "passport_evidence_snapshots",
  "passport_appeals",
  "passport_share_links",
  "passport_share_access_logs",
  "user_preferences",
  "learning_courses",
  "user_vocabulary",
  "user_progress",
  "game_profiles",
  "game_progress",
  "game_achievements",
  "game_matches",
  "game_match_keys",
  "game_match_players",
  "game_match_answers",
] as const;

describe("Standalone Supabase Backend Package & Decoupling", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("includes an ordered 18-file PostgreSQL 17 migration package covering all 45 tables with RLS, revocations, buckets, and extensions", () => {
    const migDir = resolve(process.cwd(), "supabase/migrations");
    expect(existsSync(migDir)).toBe(true);

    const files = readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
    expect(files).toEqual([
      "20260101000000_exchange_module.sql",
      "20260101000100_index_exchange_reports_match_id.sql",
      "20260101000200_revoke_trigger_function_execute.sql",
      "20260101000300_reading_circles.sql",
      "20260101000400_apply_imported_schema.sql",
      "20260101000500_life_to_lesson.sql",
      "20260101000600_personal_language_intelligence.sql",
      "20260101000700_ai_tutor_memory.sql",
      "20260101000800_ai_provider_settings.sql",
      "20260101000900_human_ai_learning_loop.sql",
      "20260101001000_real_world_missions.sql",
      "20260101001100_harden_mission_rewards.sql",
      "20260101001200_verified_language_passport.sql",
      "20260101001300_multi_course_foundation.sql",
      "20260101001400_security_hardening.sql",
      "20260101001500_reading_circles_hardening.sql",
      "20260101001600_user_vocab_and_progress_sync.sql",
      "20260101001700_wordquest_game.sql",
    ]);

    const combinedSql = files
      .map((f) => readFileSync(resolve(migDir, f), "utf8"))
      .join("\n");

    // All 34 tables exist, enable RLS, and revoke PUBLIC/anon privileges
    for (const table of EXPECTED_TABLES) {
      expect(combinedSql).toMatch(
        new RegExp(`CREATE TABLE (?:IF NOT EXISTS )?public\\.${table}\\b`, "i"),
      );
      expect(combinedSql).toMatch(
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`, "i"),
      );
      expect(combinedSql).toMatch(
        new RegExp(`REVOKE ALL ON public\\.${table} FROM PUBLIC, anon`, "i"),
      );
    }

    // Both private storage buckets are explicitly created with public = false
    expect(combinedSql).toContain("'exchange-audio'");
    expect(combinedSql).toContain("'life-sources'");
    expect(combinedSql).toMatch(
      /INSERT INTO storage\.buckets[\s\S]*'exchange-audio'[\s\S]*false/i,
    );
    expect(combinedSql).toMatch(
      /INSERT INTO storage\.buckets[\s\S]*'life-sources'[\s\S]*false/i,
    );

    // PG17 schema-qualified pgcrypto for reading circles invite codes
    expect(combinedSql).toContain("CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions");
    expect(combinedSql).toContain("extensions.gen_random_bytes(12)");

    // Critical SECURITY DEFINER RPCs stay strictly service_role only
    expect(combinedSql).toMatch(
      /REVOKE ALL ON FUNCTION public\.complete_mission_and_claim_reward[\s\S]*FROM PUBLIC, anon, authenticated/i,
    );
    expect(combinedSql).toMatch(
      /REVOKE ALL ON FUNCTION public\.record_passport_share_access[\s\S]*FROM PUBLIC, anon, authenticated/i,
    );
  });

  it("matches the TypeScript Supabase Database schema 1-to-1", () => {
    const typesSrc = readFileSync(
      resolve(process.cwd(), "src/integrations/supabase/types.ts"),
      "utf8",
    );
    const tablesBlock = typesSrc.match(/Tables:\s*\{([\s\S]*?)Views:/)?.[1] ?? "";
    const tsTables = [...tablesBlock.matchAll(/^ {6}([a-z_]+): \{/gm)].map((m) => m[1]).sort();
    expect(tsTables).toEqual([...EXPECTED_TABLES].sort());
  });

  it("decouples supabase/config.toml and .env.example from the old Lovable backend", () => {
    const configToml = readFileSync(resolve(process.cwd(), "supabase/config.toml"), "utf8");
    expect(configToml).not.toContain("pvduqoubnfhwczihjrtx");
    expect(configToml).toContain("major_version = 17");
    expect(configToml).toContain("[storage.buckets.exchange-audio]");
    expect(configToml).toContain("[storage.buckets.life-sources]");

    const envExample = readFileSync(resolve(process.cwd(), ".env.example"), "utf8");
    for (const key of [
      "VITE_SUPABASE_URL=",
      "VITE_SUPABASE_PUBLISHABLE_KEY=",
      "SUPABASE_URL=",
      "SUPABASE_PUBLISHABLE_KEY=",
      "SUPABASE_SERVICE_ROLE_KEY=",
      "AI_SETTINGS_ENCRYPTION_KEY=",
      "RATE_LIMIT_REDIS_URL=",
      "RATE_LIMIT_REDIS_TOKEN=",
      "PASSPORT_RATE_LIMIT_MODE=",
      "GEMINI_API_KEY=",
    ]) {
      expect(envExample).toContain(key);
    }
    expect(envExample).not.toContain("LOVABLE_");
  });

  it("provides read-only preflight and post-migration verification SQL covering all 34 tables", () => {
    const preflightSql = readFileSync(
      resolve(process.cwd(), "supabase/verification/01_clean_project_preflight.sql"),
      "utf8",
    );
    const verifySql = readFileSync(
      resolve(process.cwd(), "supabase/verification/02_post_migration_verify.sql"),
      "utf8",
    );

    const stripCommentsAndStrings = (sql: string) =>
      sql.replace(/--.*$/gm, "").replace(/'[^']*'/g, "''");

    expect(stripCommentsAndStrings(preflightSql)).not.toMatch(
      /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE)\b/i,
    );
    expect(stripCommentsAndStrings(verifySql)).not.toMatch(
      /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE)\b/i,
    );

    for (const table of EXPECTED_TABLES) {
      expect(verifySql).toContain(`'${table}'`);
    }
    expect(verifySql).toContain("exchange-audio");
    expect(verifySql).toContain("life-sources");
    expect(verifySql).toContain("supabase_realtime");
  });

  it("switches Google OAuth in auth.tsx to native Supabase Auth without Lovable Cloud auth", () => {
    const authSrc = readFileSync(resolve(process.cwd(), "src/routes/auth.tsx"), "utf8");
    expect(authSrc).not.toContain("@/integrations/lovable");
    expect(authSrc).not.toContain("cloud-auth-js");
    expect(authSrc).toContain("signInWithOAuth");
    expect(authSrc).toContain('provider: "google"');
  });

  it("rejects unsigned bearer JWTs in tutor.server.ts when Supabase verification is unavailable outside Vitest override", async () => {
    delete process.env["SUPABASE_URL"];
    delete process.env["SUPABASE_PUBLISHABLE_KEY"];
    process.env["TUTOR_STRICT_JWT"] = "true";

    const fakePayload = Buffer.from(JSON.stringify({ sub: "forged-user" })).toString("base64url");
    const req = new Request("http://localhost:3000/api/tutor-stream", {
      method: "POST",
      headers: { Authorization: `Bearer eyJhbGciOiJub25lIn0.${fakePayload}.forgedsig` },
    });

    const result = await resolveServerAuthAndBucket(req, "parent");
    expect(result).toEqual({ ok: false, error: "unauthorized" });
  });
});
