-- Real-World Language Missions additive migration:
-- Owner-scoped mission attempts, idempotent server-side reward claims, and discovery/difficulty preferences.
-- Rollback note:
--   DROP TABLE IF EXISTS public.mission_reward_claims;
--   DROP TABLE IF EXISTS public.mission_attempts;
--   DROP TABLE IF EXISTS public.mission_preferences;

CREATE TABLE IF NOT EXISTS public.mission_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  client_attempt_id text NOT NULL CHECK (char_length(client_attempt_id) BETWEEN 4 AND 120),
  mission_id text NOT NULL CHECK (char_length(mission_id) BETWEEN 2 AND 80),
  target_lang text NOT NULL CHECK (target_lang IN ('he', 'en', 'ka')),
  difficulty text NOT NULL DEFAULT 'standard' CHECK (difficulty IN ('supported', 'standard', 'independent')),
  evaluation_mode text NOT NULL DEFAULT 'deterministic' CHECK (evaluation_mode IN ('deterministic', 'ai_assisted')),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  current_step_id text NOT NULL CHECK (char_length(current_step_id) BETWEEN 1 AND 80),
  step_states jsonb NOT NULL DEFAULT '{}'::jsonb,
  transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
  hints_used integer NOT NULL DEFAULT 0 CHECK (hints_used >= 0 AND hints_used <= 500),
  retries_count integer NOT NULL DEFAULT 0 CHECK (retries_count >= 0 AND retries_count <= 500),
  score integer NULL CHECK (score IS NULL OR score BETWEEN 0 AND 100),
  independent_pass boolean NOT NULL DEFAULT false,
  simulation_only boolean NOT NULL DEFAULT true CHECK (simulation_only = true),
  reflection_note text NOT NULL DEFAULT '' CHECK (char_length(reflection_note) <= 1000),
  real_world_self_report jsonb NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, client_attempt_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mission_attempts TO authenticated;
GRANT ALL ON public.mission_attempts TO service_role;
ALTER TABLE public.mission_attempts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS mission_attempts_owner_profile_updated_idx
  ON public.mission_attempts (owner_id, profile_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS mission_attempts_owner_mission_status_idx
  ON public.mission_attempts (owner_id, mission_id, status);

DROP POLICY IF EXISTS mission_attempts_select ON public.mission_attempts;
CREATE POLICY mission_attempts_select ON public.mission_attempts
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_attempts_insert ON public.mission_attempts;
CREATE POLICY mission_attempts_insert ON public.mission_attempts
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_attempts_update ON public.mission_attempts;
CREATE POLICY mission_attempts_update ON public.mission_attempts
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_attempts_delete ON public.mission_attempts;
CREATE POLICY mission_attempts_delete ON public.mission_attempts
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.mission_reward_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  mission_id text NOT NULL CHECK (char_length(mission_id) BETWEEN 2 AND 80),
  attempt_id text NOT NULL CHECK (char_length(attempt_id) BETWEEN 4 AND 120),
  claim_period_key text NOT NULL CHECK (char_length(claim_period_key) BETWEEN 4 AND 64),
  xp_awarded integer NOT NULL CHECK (xp_awarded BETWEEN 0 AND 200),
  mastery_tier text NOT NULL CHECK (mastery_tier IN ('practice_completion', 'independent_demonstrated')),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id, mission_id, claim_period_key)
);

-- Reward claim ledger is append-only for authenticated learners to prevent replay/delete exploits.
GRANT SELECT, INSERT ON public.mission_reward_claims TO authenticated;
GRANT ALL ON public.mission_reward_claims TO service_role;
ALTER TABLE public.mission_reward_claims ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS mission_reward_claims_owner_profile_idx
  ON public.mission_reward_claims (owner_id, profile_id, claimed_at DESC);

DROP POLICY IF EXISTS mission_reward_claims_select ON public.mission_reward_claims;
CREATE POLICY mission_reward_claims_select ON public.mission_reward_claims
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_reward_claims_insert ON public.mission_reward_claims;
CREATE POLICY mission_reward_claims_insert ON public.mission_reward_claims
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.mission_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  dismissed_mission_ids text[] NOT NULL DEFAULT '{}'::text[],
  preferred_challenge text NOT NULL DEFAULT 'standard' CHECK (preferred_challenge IN ('supported', 'standard', 'independent')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mission_preferences TO authenticated;
GRANT ALL ON public.mission_preferences TO service_role;
ALTER TABLE public.mission_preferences ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS mission_preferences_owner_profile_idx
  ON public.mission_preferences (owner_id, profile_id);

DROP POLICY IF EXISTS mission_preferences_select ON public.mission_preferences;
CREATE POLICY mission_preferences_select ON public.mission_preferences
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_preferences_insert ON public.mission_preferences;
CREATE POLICY mission_preferences_insert ON public.mission_preferences
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_preferences_update ON public.mission_preferences;
CREATE POLICY mission_preferences_update ON public.mission_preferences
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_preferences_delete ON public.mission_preferences;
CREATE POLICY mission_preferences_delete ON public.mission_preferences
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));
