-- LinguaVision Verified Language Passport additive migration:
-- Private-by-default portfolio settings, immutable/versioned evidence snapshots,
-- assessment correction/appeal records, scoped/revocable/expiring share links,
-- and privacy-preserving share access audit logs.
--
-- Retention & Deletion policy:
--   - Deleting a share link cascades immediately to public.passport_share_access_logs (ON DELETE CASCADE).
--   - Full account / passport deletion removes all rows owned by auth.uid() across all 5 tables.
--
-- Rollback note:
--   REVOKE ALL ON FUNCTION public.record_passport_share_access(uuid, uuid, text, text, boolean, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
--   DROP FUNCTION IF EXISTS public.record_passport_share_access(uuid, uuid, text, text, boolean, timestamptz);
--   DROP TABLE IF EXISTS public.passport_share_access_logs;
--   DROP TABLE IF EXISTS public.passport_share_links;
--   DROP TABLE IF EXISTS public.passport_appeals;
--   DROP TABLE IF EXISTS public.passport_evidence_snapshots;
--   DROP TABLE IF EXISTS public.language_passports;

-- 1. Learner Language Passport profile & default presentation settings (owner-only RLS)
CREATE TABLE IF NOT EXISTS public.language_passports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  display_name text NOT NULL DEFAULT '' CHECK (char_length(display_name) <= 100),
  avatar_url text NULL CHECK (
    avatar_url IS NULL OR (
      char_length(avatar_url) <= 2048
      AND (avatar_url ~* '^https?://' OR avatar_url ~* '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')
    )
  ),
  headline text NOT NULL DEFAULT '' CHECK (char_length(headline) <= 180),
  target_languages text[] NOT NULL DEFAULT ARRAY['he']::text[] CHECK (
    target_languages <@ ARRAY['he', 'en', 'ka']::text[]
  ),
  selected_sample_ids text[] NOT NULL DEFAULT '{}'::text[],
  next_goals text[] NOT NULL DEFAULT '{}'::text[],
  visibility_defaults jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(visibility_defaults) = 'object'),
  methodology_version text NOT NULL DEFAULT 'lv-passport-v1.0' CHECK (char_length(methodology_version) BETWEEN 2 AND 48),
  cefr_mapping_note text NOT NULL DEFAULT 'unvalidated_app_estimate' CHECK (char_length(cefr_mapping_note) BETWEEN 2 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id)
);

CREATE INDEX IF NOT EXISTS language_passports_owner_profile_idx
  ON public.language_passports (owner_id, profile_id);

REVOKE ALL ON public.language_passports FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.language_passports TO authenticated;
GRANT ALL ON public.language_passports TO service_role;
ALTER TABLE public.language_passports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS language_passports_select ON public.language_passports;
CREATE POLICY language_passports_select ON public.language_passports
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS language_passports_insert ON public.language_passports;
CREATE POLICY language_passports_insert ON public.language_passports
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS language_passports_update ON public.language_passports;
CREATE POLICY language_passports_update ON public.language_passports
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS language_passports_delete ON public.language_passports;
CREATE POLICY language_passports_delete ON public.language_passports
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

-- 2. Immutable / versioned evidence snapshots so rubric updates never silently rewrite history
CREATE TABLE IF NOT EXISTS public.passport_evidence_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  source_key text NOT NULL CHECK (char_length(source_key) BETWEEN 3 AND 160),
  target_lang text NOT NULL CHECK (target_lang IN ('he', 'en', 'ka')),
  skill text NOT NULL CHECK (
    skill IN ('vocabulary', 'grammar', 'reading', 'listening', 'writing', 'speaking', 'pronunciation', 'pragmatic')
  ),
  category text NOT NULL CHECK (
    category IN (
      'reading_comprehension',
      'listening_comprehension',
      'writing_sample',
      'speaking_interaction',
      'vocabulary_context',
      'grammar_productive',
      'mission_outcome',
      'peer_feedback',
      'self_report'
    )
  ),
  claim_origin text NOT NULL CHECK (
    claim_origin IN ('app_estimated', 'self_reported', 'peer_reviewed', 'externally_verified')
  ),
  assistance_level text NOT NULL CHECK (
    assistance_level IN ('independent', 'hints', 'ai_assisted', 'peer_assisted')
  ),
  task_context text NOT NULL CHECK (char_length(task_context) BETWEEN 1 AND 240),
  assessment_method text NOT NULL CHECK (char_length(assessment_method) BETWEEN 1 AND 180),
  result_summary text NOT NULL CHECK (char_length(result_summary) BETWEEN 1 AND 320),
  score integer NULL CHECK (score IS NULL OR score BETWEEN 0 AND 100),
  passed boolean NULL,
  confidence text NOT NULL CHECK (confidence IN ('none', 'low', 'moderate', 'high')),
  limitations text NOT NULL CHECK (char_length(limitations) BETWEEN 1 AND 360),
  rubric_version text NOT NULL DEFAULT 'lv-rubric-v1.0' CHECK (char_length(rubric_version) BETWEEN 2 AND 48),
  model_version text NULL CHECK (model_version IS NULL OR char_length(model_version) <= 120),
  source_route text NULL CHECK (source_route IS NULL OR char_length(source_route) <= 120),
  sample_excerpt text NULL CHECK (sample_excerpt IS NULL OR char_length(sample_excerpt) <= 600),
  occurred_at timestamptz NOT NULL,
  snapshot_version integer NOT NULL DEFAULT 1 CHECK (snapshot_version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id, source_key, rubric_version)
);

CREATE INDEX IF NOT EXISTS passport_evidence_snapshots_owner_occurred_idx
  ON public.passport_evidence_snapshots (owner_id, profile_id, occurred_at DESC);

-- Append-only + owner delete (no UPDATE so historical rubric snapshots stay immutable)
REVOKE ALL ON public.passport_evidence_snapshots FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.passport_evidence_snapshots TO authenticated;
GRANT ALL ON public.passport_evidence_snapshots TO service_role;
ALTER TABLE public.passport_evidence_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS passport_evidence_snapshots_select ON public.passport_evidence_snapshots;
CREATE POLICY passport_evidence_snapshots_select ON public.passport_evidence_snapshots
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_evidence_snapshots_insert ON public.passport_evidence_snapshots;
CREATE POLICY passport_evidence_snapshots_insert ON public.passport_evidence_snapshots
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_evidence_snapshots_delete ON public.passport_evidence_snapshots;
CREATE POLICY passport_evidence_snapshots_delete ON public.passport_evidence_snapshots
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

-- 3. Learner correction / appeal records for inaccurate or disputed assessments
CREATE TABLE IF NOT EXISTS public.passport_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  evidence_source_key text NOT NULL CHECK (char_length(evidence_source_key) BETWEEN 3 AND 160),
  reason text NOT NULL CHECK (
    reason IN ('inaccurate_score', 'wrong_language', 'technical_glitch', 'unfair_assistance_flag', 'other')
  ),
  explanation text NOT NULL CHECK (char_length(explanation) BETWEEN 5 AND 1000),
  status text NOT NULL DEFAULT 'submitted' CHECK (
    status IN ('submitted', 'acknowledged', 'excluded_from_summary', 'resolved')
  ),
  exclude_from_summary boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id, evidence_source_key)
);

CREATE INDEX IF NOT EXISTS passport_appeals_owner_profile_idx
  ON public.passport_appeals (owner_id, profile_id, updated_at DESC);

REVOKE ALL ON public.passport_appeals FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.passport_appeals TO authenticated;
GRANT ALL ON public.passport_appeals TO service_role;
ALTER TABLE public.passport_appeals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS passport_appeals_select ON public.passport_appeals;
CREATE POLICY passport_appeals_select ON public.passport_appeals
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_appeals_insert ON public.passport_appeals;
CREATE POLICY passport_appeals_insert ON public.passport_appeals
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_appeals_update ON public.passport_appeals;
CREATE POLICY passport_appeals_update ON public.passport_appeals
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_appeals_delete ON public.passport_appeals;
CREATE POLICY passport_appeals_delete ON public.passport_appeals
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

-- 4. Scoped, revocable, expiring share links (token stored ONLY as SHA-256 hash; never direct anon access)
CREATE TABLE IF NOT EXISTS public.passport_share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  token_prefix text NOT NULL CHECK (token_prefix ~ '^lvp_[A-Za-z0-9_-]{2,16}$'),
  label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 120),
  scope jsonb NOT NULL CHECK (jsonb_typeof(scope) = 'object'),
  passcode_hash text NULL CHECK (
    passcode_hash IS NULL OR passcode_hash ~ '^scrypt:[a-f0-9]{32}:[a-f0-9]{64}$'
  ),
  snapshot_payload jsonb NOT NULL CHECK (jsonb_typeof(snapshot_payload) = 'object'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz NULL,
  last_accessed_at timestamptz NULL,
  access_count integer NOT NULL DEFAULT 0 CHECK (access_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at),
  CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);

CREATE INDEX IF NOT EXISTS passport_share_links_owner_profile_idx
  ON public.passport_share_links (owner_id, profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS passport_share_links_expires_idx
  ON public.passport_share_links (expires_at);

-- Owners manage their own links; public verification happens strictly via server-side service_role endpoint
REVOKE ALL ON public.passport_share_links FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.passport_share_links TO authenticated;
GRANT ALL ON public.passport_share_links TO service_role;
ALTER TABLE public.passport_share_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS passport_share_links_select ON public.passport_share_links;
CREATE POLICY passport_share_links_select ON public.passport_share_links
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_share_links_insert ON public.passport_share_links;
CREATE POLICY passport_share_links_insert ON public.passport_share_links
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_share_links_update ON public.passport_share_links;
CREATE POLICY passport_share_links_update ON public.passport_share_links
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_share_links_delete ON public.passport_share_links;
CREATE POLICY passport_share_links_delete ON public.passport_share_links
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

-- 5. Privacy-preserving public share access audit log
CREATE TABLE IF NOT EXISTS public.passport_share_access_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_link_id uuid NOT NULL REFERENCES public.passport_share_links(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  outcome text NOT NULL CHECK (
    outcome IN ('granted', 'denied_passcode', 'expired', 'revoked', 'rate_limited')
  ),
  viewer_hint text NOT NULL DEFAULT '' CHECK (char_length(viewer_hint) <= 120),
  accessed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS passport_share_access_logs_link_idx
  ON public.passport_share_access_logs (share_link_id, accessed_at DESC);
CREATE INDEX IF NOT EXISTS passport_share_access_logs_owner_idx
  ON public.passport_share_access_logs (owner_id, accessed_at DESC);

-- Authenticated owners can read/delete their audit logs; writes happen only via service_role on public verification
REVOKE ALL ON public.passport_share_access_logs FROM PUBLIC, anon;
GRANT SELECT, DELETE ON public.passport_share_access_logs TO authenticated;
GRANT ALL ON public.passport_share_access_logs TO service_role;
ALTER TABLE public.passport_share_access_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS passport_share_access_logs_select ON public.passport_share_access_logs;
CREATE POLICY passport_share_access_logs_select ON public.passport_share_access_logs
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS passport_share_access_logs_delete ON public.passport_share_access_logs;
CREATE POLICY passport_share_access_logs_delete ON public.passport_share_access_logs
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

-- 6. Atomic single-statement share access counter & audit log RPC (strictly service_role only).
-- Only updates access_count & last_accessed_at; cannot alter owner_id, scope, expiry, revocation, or snapshot.
CREATE OR REPLACE FUNCTION public.record_passport_share_access(
  _share_link_id uuid,
  _owner_id uuid,
  _outcome text,
  _viewer_hint text,
  _increment_count boolean,
  _accessed_at timestamptz DEFAULT now()
)
RETURNS TABLE (
  access_count integer,
  last_accessed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _effective_at timestamptz := COALESCE(_accessed_at, now());
  _safe_hint text := left(COALESCE(_viewer_hint, ''), 120);
  _new_count integer;
  _new_last timestamptz;
BEGIN
  IF _share_link_id IS NULL OR _owner_id IS NULL THEN
    RAISE EXCEPTION 'invalid_share_access_target';
  END IF;

  IF _outcome NOT IN ('granted', 'denied_passcode', 'expired', 'revoked', 'rate_limited') THEN
    RAISE EXCEPTION 'invalid_share_access_outcome';
  END IF;

  IF _increment_count THEN
    UPDATE public.passport_share_links AS l
    SET
      access_count = l.access_count + 1,
      last_accessed_at = GREATEST(COALESCE(l.last_accessed_at, _effective_at), _effective_at)
    WHERE l.id = _share_link_id
      AND l.owner_id = _owner_id
      AND l.revoked_at IS NULL
      AND l.expires_at > _effective_at
    RETURNING l.access_count, l.last_accessed_at
    INTO _new_count, _new_last;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'share_link_not_active_or_mismatch';
    END IF;
  ELSE
    SELECT l.access_count, l.last_accessed_at
    INTO _new_count, _new_last
    FROM public.passport_share_links AS l
    WHERE l.id = _share_link_id
      AND l.owner_id = _owner_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'share_link_not_found';
    END IF;
  END IF;

  INSERT INTO public.passport_share_access_logs (
    share_link_id,
    owner_id,
    outcome,
    viewer_hint,
    accessed_at
  )
  VALUES (
    _share_link_id,
    _owner_id,
    _outcome,
    _safe_hint,
    _effective_at
  );

  access_count := _new_count;
  last_accessed_at := _new_last;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.record_passport_share_access(
  uuid, uuid, text, text, boolean, timestamptz
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.record_passport_share_access(
  uuid, uuid, text, text, boolean, timestamptz
) TO service_role;

