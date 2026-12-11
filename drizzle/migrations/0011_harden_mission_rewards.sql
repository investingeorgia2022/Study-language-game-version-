-- Real-World Language Missions Security & Atomicity Hardening Migration (0011)
-- Hardens public.mission_reward_claims against direct client writes, enforces strict named constraints
-- and foreign-key referential integrity, and adds an atomic service-role-only transactional RPC.
-- Note: 0010_real_world_missions.sql must be applied before this migration.
-- Rollback note:
--   REVOKE EXECUTE ON FUNCTION public.complete_mission_and_claim_reward(
--     uuid, text, text, text, text, text, text, text, text[], jsonb, jsonb,
--     integer, integer, integer, text, jsonb, timestamptz, timestamptz, text, text, text[]
--   ) FROM service_role;
--   DROP FUNCTION IF EXISTS public.complete_mission_and_claim_reward(
--     uuid, text, text, text, text, text, text, text, text[], jsonb, jsonb,
--     integer, integer, integer, text, jsonb, timestamptz, timestamptz, text, text, text[]
--   );

-- 1. Lock down table-level default privileges for PUBLIC and anon across all mission tables.
REVOKE ALL ON public.mission_attempts FROM PUBLIC, anon;
REVOKE ALL ON public.mission_reward_claims FROM PUBLIC, anon;
REVOKE ALL ON public.mission_preferences FROM PUBLIC, anon;

-- 2. Secure mission_reward_claims: read-only (SELECT owner_id = auth.uid()) for authenticated users;
-- zero direct INSERT/UPDATE/DELETE privileges or RLS policies for authenticated/anon.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.mission_reward_claims FROM authenticated;
GRANT SELECT ON public.mission_reward_claims TO authenticated;
GRANT ALL ON public.mission_reward_claims TO service_role;
ALTER TABLE public.mission_reward_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mission_reward_claims_select ON public.mission_reward_claims;
CREATE POLICY mission_reward_claims_select ON public.mission_reward_claims
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS mission_reward_claims_insert ON public.mission_reward_claims;
DROP POLICY IF EXISTS mission_reward_claims_update ON public.mission_reward_claims;
DROP POLICY IF EXISTS mission_reward_claims_delete ON public.mission_reward_claims;

-- 3. Explicit named constraints & referential integrity on mission_reward_claims.
DO $$
DECLARE
  _con text;
BEGIN
  -- Rename or create exact named weekly period uniqueness constraint.
  SELECT c.conname INTO _con
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'mission_reward_claims'
    AND c.contype = 'u'
    AND pg_get_constraintdef(c.oid) = 'UNIQUE (owner_id, profile_id, mission_id, claim_period_key)';

  IF _con IS NOT NULL AND _con <> 'mission_reward_claims_period_uidx' THEN
    EXECUTE format(
      'ALTER TABLE public.mission_reward_claims RENAME CONSTRAINT %I TO mission_reward_claims_period_uidx',
      _con
    );
  ELSIF _con IS NULL AND NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.mission_reward_claims'::regclass
      AND conname = 'mission_reward_claims_period_uidx'
  ) THEN
    ALTER TABLE public.mission_reward_claims
      ADD CONSTRAINT mission_reward_claims_period_uidx
      UNIQUE (owner_id, profile_id, mission_id, claim_period_key);
  END IF;

  -- Guarantee at most one reward claim per owned attempt_id.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.mission_reward_claims'::regclass
      AND conname = 'mission_reward_claims_attempt_uidx'
  ) THEN
    ALTER TABLE public.mission_reward_claims
      ADD CONSTRAINT mission_reward_claims_attempt_uidx
      UNIQUE (owner_id, attempt_id);
  END IF;

  -- Tie every reward claim to a persisted owned mission_attempts row (prevents orphan claims and
  -- prevents deleting rewarded attempts to desync history).
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.mission_reward_claims'::regclass
      AND conname = 'mission_reward_claims_attempt_fkey'
  ) THEN
    ALTER TABLE public.mission_reward_claims
      ADD CONSTRAINT mission_reward_claims_attempt_fkey
      FOREIGN KEY (owner_id, attempt_id)
      REFERENCES public.mission_attempts (owner_id, client_attempt_id)
      ON DELETE RESTRICT;
  END IF;

  -- Bound XP, mission_id, and week format at schema level.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.mission_reward_claims'::regclass
      AND conname = 'mission_reward_claims_xp_bound_chk'
  ) THEN
    ALTER TABLE public.mission_reward_claims
      ADD CONSTRAINT mission_reward_claims_xp_bound_chk
      CHECK (xp_awarded BETWEEN 0 AND 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.mission_reward_claims'::regclass
      AND conname = 'mission_reward_claims_period_fmt_chk'
  ) THEN
    ALTER TABLE public.mission_reward_claims
      ADD CONSTRAINT mission_reward_claims_period_fmt_chk
      CHECK (claim_period_key ~ '^week:[0-9]{4}-[0-9]{2}-[0-9]{2}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.mission_reward_claims'::regclass
      AND conname = 'mission_reward_claims_mission_id_chk'
  ) THEN
    ALTER TABLE public.mission_reward_claims
      ADD CONSTRAINT mission_reward_claims_mission_id_chk
      CHECK (mission_id ~ '^[a-z0-9_]{2,80}$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS mission_reward_claims_lookup_idx
  ON public.mission_reward_claims (owner_id, mission_id, claim_period_key);

-- 4. Atomic single-transaction attempt completion + weekly reward claim RPC.
-- Strictly restricted to service_role; direct browser callers cannot invoke it.
CREATE OR REPLACE FUNCTION public.complete_mission_and_claim_reward(
  _owner_id uuid,
  _profile_id text,
  _client_attempt_id text,
  _mission_id text,
  _target_lang text,
  _difficulty text,
  _evaluation_mode text,
  _current_step_id text,
  _completed_step_ids text[],
  _step_states jsonb,
  _transcript jsonb,
  _hints_used integer,
  _retries_count integer,
  _score integer,
  _reflection_note text,
  _real_world_self_report jsonb,
  _started_at timestamptz,
  _completed_at timestamptz,
  _claim_period_key text,
  _mastery_tier text,
  _required_step_ids text[]
)
RETURNS TABLE (
  already_claimed boolean,
  xp_awarded integer,
  mastery_tier text,
  claim_period_key text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _canonical_xp integer;
  _used_ai boolean;
  _computed_independent boolean;
  _final_mastery text;
  _effective_completed timestamptz := COALESCE(_completed_at, now());
  _req_step text;
  _constraint_name text;
  _existing_claim record;
  _period_date date;
  _utc_week_start date;
BEGIN
  IF _owner_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  IF _profile_id IS NULL OR char_length(_profile_id) NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'invalid_profile_id';
  END IF;

  IF _client_attempt_id IS NULL OR char_length(_client_attempt_id) NOT BETWEEN 4 AND 120 THEN
    RAISE EXCEPTION 'invalid_attempt_id';
  END IF;

  IF _target_lang NOT IN ('he', 'en', 'ka') THEN
    RAISE EXCEPTION 'invalid_target_lang';
  END IF;

  IF _difficulty NOT IN ('supported', 'standard', 'independent') THEN
    RAISE EXCEPTION 'invalid_difficulty';
  END IF;

  IF _evaluation_mode NOT IN ('deterministic', 'ai_assisted') THEN
    RAISE EXCEPTION 'invalid_evaluation_mode';
  END IF;

  IF _score IS NULL OR _score NOT BETWEEN 0 AND 100 THEN
    RAISE EXCEPTION 'invalid_score';
  END IF;

  IF _hints_used IS NULL OR _hints_used < 0 OR _hints_used > 500 THEN
    RAISE EXCEPTION 'invalid_hints_used';
  END IF;

  IF _retries_count IS NULL OR _retries_count < 0 OR _retries_count > 500 THEN
    RAISE EXCEPTION 'invalid_retries_count';
  END IF;

  -- Canonical mission XP matrix: SQL never accepts arbitrary client-supplied XP values.
  _canonical_xp := CASE _mission_id
    WHEN 'cafe_order' THEN CASE _difficulty WHEN 'supported' THEN 15 WHEN 'standard' THEN 25 ELSE 35 END
    WHEN 'transit_directions' THEN CASE _difficulty WHEN 'supported' THEN 15 WHEN 'standard' THEN 25 ELSE 35 END
    WHEN 'market_shopping' THEN CASE _difficulty WHEN 'supported' THEN 15 WHEN 'standard' THEN 25 ELSE 35 END
    WHEN 'study_group_plan' THEN CASE _difficulty WHEN 'supported' THEN 20 WHEN 'standard' THEN 30 ELSE 40 END
    WHEN 'hotel_issue' THEN CASE _difficulty WHEN 'supported' THEN 20 WHEN 'standard' THEN 30 ELSE 45 END
    WHEN 'clinic_appointment' THEN CASE _difficulty WHEN 'supported' THEN 20 WHEN 'standard' THEN 30 ELSE 45 END
    WHEN 'job_interview' THEN CASE _difficulty WHEN 'supported' THEN 25 WHEN 'standard' THEN 35 ELSE 50 END
    WHEN 'polite_opinion' THEN CASE _difficulty WHEN 'supported' THEN 25 WHEN 'standard' THEN 35 ELSE 50 END
    ELSE NULL
  END;

  IF _canonical_xp IS NULL THEN
    RAISE EXCEPTION 'unknown_mission';
  END IF;

  -- Verify claim_period_key format, Sunday start, and tight alignment to server time.
  IF _claim_period_key IS NULL OR _claim_period_key !~ '^week:[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'invalid_claim_period_key';
  END IF;
  _period_date := substring(_claim_period_key FROM 6)::date;
  _utc_week_start := (_effective_completed AT TIME ZONE 'UTC')::date
    - extract(dow FROM (_effective_completed AT TIME ZONE 'UTC'))::integer;
  IF extract(dow FROM _period_date)::integer <> 0 OR abs(_period_date - _utc_week_start) > 1 THEN
    RAISE EXCEPTION 'invalid_claim_period_window';
  END IF;

  -- Verify all required mission steps are completed & passed inside _step_states.
  IF COALESCE(array_length(_required_step_ids, 1), 0) < 1 THEN
    RAISE EXCEPTION 'incomplete_steps';
  END IF;

  FOREACH _req_step IN ARRAY _required_step_ids LOOP
    IF NOT (_req_step = ANY(COALESCE(_completed_step_ids, '{}'::text[]))) THEN
      RAISE EXCEPTION 'incomplete_steps';
    END IF;
    IF COALESCE(_step_states #>> ARRAY['stepResults', _req_step, 'passed'], 'false') <> 'true' THEN
      RAISE EXCEPTION 'incomplete_steps';
    END IF;
  END LOOP;

  -- Recompute mastery tier authoritatively in SQL.
  _used_ai := (_evaluation_mode = 'ai_assisted');
  _computed_independent := (_difficulty <> 'supported' AND _hints_used = 0 AND NOT _used_ai AND _score >= 80);
  _final_mastery := CASE WHEN _computed_independent THEN 'independent_demonstrated' ELSE 'practice_completion' END;
  IF _mastery_tier IS NOT NULL AND _mastery_tier <> _final_mastery THEN
    _final_mastery := _final_mastery;
  END IF;

  -- Persist attempt completion atomically in the same transaction before inserting reward claim.
  INSERT INTO public.mission_attempts (
    owner_id,
    profile_id,
    client_attempt_id,
    mission_id,
    target_lang,
    difficulty,
    evaluation_mode,
    status,
    current_step_id,
    step_states,
    transcript,
    hints_used,
    retries_count,
    score,
    independent_pass,
    simulation_only,
    reflection_note,
    real_world_self_report,
    started_at,
    completed_at,
    updated_at
  )
  VALUES (
    _owner_id,
    _profile_id,
    _client_attempt_id,
    _mission_id,
    _target_lang,
    _difficulty,
    _evaluation_mode,
    'completed',
    _current_step_id,
    COALESCE(_step_states, '{}'::jsonb),
    COALESCE(_transcript, '[]'::jsonb),
    _hints_used,
    _retries_count,
    _score,
    _computed_independent,
    true,
    COALESCE(_reflection_note, ''),
    _real_world_self_report,
    COALESCE(_started_at, _effective_completed),
    _effective_completed,
    now()
  )
  ON CONFLICT (owner_id, client_attempt_id) DO UPDATE SET
    evaluation_mode = EXCLUDED.evaluation_mode,
    status = 'completed',
    current_step_id = EXCLUDED.current_step_id,
    step_states = EXCLUDED.step_states,
    transcript = EXCLUDED.transcript,
    hints_used = EXCLUDED.hints_used,
    retries_count = EXCLUDED.retries_count,
    score = EXCLUDED.score,
    independent_pass = EXCLUDED.independent_pass,
    reflection_note = EXCLUDED.reflection_note,
    real_world_self_report = EXCLUDED.real_world_self_report,
    completed_at = COALESCE(public.mission_attempts.completed_at, EXCLUDED.completed_at),
    updated_at = now();

  -- Attempt append-only weekly reward claim; only treat weekly period uniqueness (or an exact
  -- same-attempt retry in the same week) as already_claimed. Any other violation aborts & rolls back.
  BEGIN
    INSERT INTO public.mission_reward_claims (
      owner_id,
      profile_id,
      mission_id,
      attempt_id,
      claim_period_key,
      xp_awarded,
      mastery_tier
    )
    VALUES (
      _owner_id,
      _profile_id,
      _mission_id,
      _client_attempt_id,
      _claim_period_key,
      _canonical_xp,
      _final_mastery
    );

    already_claimed := false;
    xp_awarded := _canonical_xp;
  EXCEPTION
    WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS _constraint_name = CONSTRAINT_NAME;
      IF _constraint_name = 'mission_reward_claims_period_uidx' THEN
        already_claimed := true;
        xp_awarded := 0;
      ELSIF _constraint_name = 'mission_reward_claims_attempt_uidx' THEN
        SELECT c.profile_id, c.mission_id, c.claim_period_key
        INTO _existing_claim
        FROM public.mission_reward_claims c
        WHERE c.owner_id = _owner_id AND c.attempt_id = _client_attempt_id;

        IF _existing_claim.profile_id = _profile_id
           AND _existing_claim.mission_id = _mission_id
           AND _existing_claim.claim_period_key = _claim_period_key THEN
          already_claimed := true;
          xp_awarded := 0;
        ELSE
          RAISE;
        END IF;
      ELSE
        RAISE;
      END IF;
  END;

  mastery_tier := _final_mastery;
  claim_period_key := _claim_period_key;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_mission_and_claim_reward(
  uuid, text, text, text, text, text, text, text, text[], jsonb, jsonb,
  integer, integer, integer, text, jsonb, timestamptz, timestamptz, text, text, text[]
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.complete_mission_and_claim_reward(
  uuid, text, text, text, text, text, text, text, text[], jsonb, jsonb,
  integer, integer, integer, text, jsonb, timestamptz, timestamptz, text, text, text[]
) TO service_role;
