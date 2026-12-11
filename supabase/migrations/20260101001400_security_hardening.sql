-- Security Hardening Migration (0014):
-- Addresses read-only audit findings across migrations 0000-0012 while preserving
-- existing application behavior and leaving migrations 0000-0013 untouched.

-- ============================================================================
-- 1. Harden exchange_profiles minor-protection, delete/reinsert bypass,
--    and un-onboarded directory enumeration (Migration 0000)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.exchange_has_profile(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.exchange_profiles WHERE user_id = _uid)
$$;

REVOKE EXECUTE ON FUNCTION public.exchange_has_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.exchange_has_profile(uuid) TO authenticated, service_role;

-- Prevent DELETE + re-INSERT bypass by removing client DELETE privileges on exchange_profiles
-- (service_role retains ALL privileges for administrative or GDPR account erasure).
REVOKE DELETE ON public.exchange_profiles FROM authenticated;
DROP POLICY IF EXISTS "Delete own profile" ON public.exchange_profiles;

-- Restrict client UPDATE on exchange_profiles to mutable profile fields only
-- (locks id, user_id, is_minor, and created_at from authenticated updates).
REVOKE UPDATE ON public.exchange_profiles FROM authenticated;
GRANT UPDATE (
  display_name,
  avatar_url,
  bio,
  native_language,
  target_language,
  level,
  interests,
  is_online,
  last_active_at,
  timezone,
  availability_note,
  accepts_unsolicited
) ON public.exchange_profiles TO authenticated;

-- Enforce bidirectional is_minor immutability for authenticated, anon, and
-- untrusted sessions (fail closed on malformed or conflicting JWT claims).
CREATE OR REPLACE FUNCTION public.exchange_minor_lock() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_claims_raw text;
  v_claim_role text;
  v_claims_json json;
  v_claims jsonb;
  v_role_count integer;
  v_json_role text;
  v_effective_role text;
BEGIN
  IF NEW.is_minor IS NOT DISTINCT FROM OLD.is_minor THEN
    RETURN NEW;
  END IF;

  -- Only explicitly allowlisted database roles may proceed to JWT claim validation.
  IF current_user NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    RAISE EXCEPTION 'is_minor_immutable';
  END IF;

  v_claims_raw := current_setting('request.jwt.claims', true);
  IF v_claims_raw IS NOT NULL AND btrim(v_claims_raw) = '' THEN
    v_claims_raw := NULL;
  END IF;

  v_claim_role := current_setting('request.jwt.claim.role', true);
  IF v_claim_role IS NOT NULL AND btrim(v_claim_role) = '' THEN
    v_claim_role := NULL;
  END IF;

  IF v_claims_raw IS NOT NULL THEN
    BEGIN
      v_claims_json := v_claims_raw::json;
      v_claims := v_claims_raw::jsonb;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'is_minor_immutable';
    END;

    IF jsonb_typeof(v_claims) <> 'object' THEN
      RAISE EXCEPTION 'is_minor_immutable';
    END IF;

    SELECT count(*) INTO v_role_count
    FROM json_each(v_claims_json)
    WHERE key = 'role';

    IF v_role_count <> 1 THEN
      RAISE EXCEPTION 'is_minor_immutable';
    END IF;

    IF jsonb_typeof(v_claims -> 'role') <> 'string' THEN
      RAISE EXCEPTION 'is_minor_immutable';
    END IF;

    v_json_role := v_claims ->> 'role';
    IF v_json_role IS NULL OR btrim(v_json_role) = '' THEN
      RAISE EXCEPTION 'is_minor_immutable';
    END IF;

    IF v_claim_role IS NOT NULL AND v_claim_role <> v_json_role THEN
      RAISE EXCEPTION 'is_minor_immutable';
    END IF;

    v_effective_role := v_json_role;
  ELSE
    v_effective_role := v_claim_role;
  END IF;

  -- Reject any active JWT role claim other than an unambiguous 'service_role'
  -- (blocks 'authenticated', 'anon', or any unexpected role even under SECURITY DEFINER).
  IF v_effective_role IS NOT NULL AND v_effective_role <> 'service_role' THEN
    RAISE EXCEPTION 'is_minor_immutable';
  END IF;

  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.exchange_minor_lock() FROM PUBLIC, anon, authenticated;

-- Require completed onboarding (exchange_has_profile) before viewing other profiles.
DROP POLICY IF EXISTS "See own and same-age-group profiles" ON public.exchange_profiles;
CREATE POLICY "See own and same-age-group profiles" ON public.exchange_profiles
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (
      (SELECT public.exchange_has_profile((SELECT auth.uid())))
      AND is_minor = (SELECT public.exchange_is_minor((SELECT auth.uid())))
      AND NOT public.exchange_blocked((SELECT auth.uid()), user_id)
    )
  );

DROP POLICY IF EXISTS "Create own profile" ON public.exchange_profiles;
CREATE POLICY "Create own profile" ON public.exchange_profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Update own profile" ON public.exchange_profiles;
CREATE POLICY "Update own profile" ON public.exchange_profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND user_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND user_id = (SELECT auth.uid()));

-- Tighten exchange_ratings so authenticated callers can only query own or
-- same-age-group, non-blocked partner ratings after onboarding.
CREATE OR REPLACE FUNCTION public.exchange_ratings(_ids uuid[])
RETURNS TABLE (user_id uuid, avg_rating numeric, reviews bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT r.reviewee_id, round(avg(r.rating)::numeric, 1), count(r.rating)
  FROM public.exchange_reviews r
  WHERE r.reviewee_id = ANY(_ids)
    AND r.rating IS NOT NULL
    AND (
      auth.uid() IS NULL
      OR r.reviewee_id = auth.uid()
      OR (
        public.exchange_has_profile(auth.uid())
        AND EXISTS (
          SELECT 1
          FROM public.exchange_profiles p
          WHERE p.user_id = r.reviewee_id
            AND p.is_minor = public.exchange_is_minor(auth.uid())
            AND NOT public.exchange_blocked(auth.uid(), p.user_id)
        )
      )
    )
  GROUP BY r.reviewee_id
$$;

REVOKE EXECUTE ON FUNCTION public.exchange_ratings(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.exchange_ratings(uuid[]) TO authenticated, service_role;

-- ============================================================================
-- 2. Lock immutable columns on exchange_matches & exchange_sessions (0000, 0009)
-- ============================================================================

REVOKE UPDATE ON public.exchange_matches FROM authenticated;
GRANT UPDATE (status, session_started_at) ON public.exchange_matches TO authenticated;

CREATE OR REPLACE FUNCTION public.exchange_session_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.match_id <> OLD.match_id
     OR NEW.created_by <> OLD.created_by
     OR NEW.created_at <> OLD.created_at
     OR NEW.ai_provider_label IS DISTINCT FROM OLD.ai_provider_label
     OR NEW.retention_policy IS DISTINCT FROM OLD.retention_policy THEN
    RAISE EXCEPTION 'session_immutable_fields';
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.exchange_session_guard() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 3. Validate exchange_messages.audio_url (Migrations 0000 & 0009)
-- ============================================================================

ALTER TABLE public.exchange_messages
  DROP CONSTRAINT IF EXISTS exchange_messages_audio_url_chk;

ALTER TABLE public.exchange_messages
  ADD CONSTRAINT exchange_messages_audio_url_chk
  CHECK (
    audio_url IS NULL
    OR (
      char_length(audio_url) BETWEEN 3 AND 300
      AND position('..' IN audio_url) = 0
      AND audio_url ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]+\.(webm|ogg|mp4|m4a|mpeg|mp3|wav)$'
    )
  );

CREATE OR REPLACE FUNCTION public.exchange_message_safety_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  recent_count integer;
  collapsed text;
BEGIN
  collapsed := regexp_replace(COALESCE(NEW.content, ''), '[\s\x00-\x1F\x7F]+', '', 'g');
  IF collapsed ~* '(javascript:|java%73cript:|vbscript:|data:text/html|data:application/xhtml\+xml|data:image/svg\+xml)'
     OR NEW.content ~* '(https?://)?(bit\.ly|tinyurl\.com|t\.co|goo\.gl|rb\.gy|cutt\.ly|is\.gd)/\S+' THEN
    RAISE EXCEPTION 'unsafe_link_blocked';
  END IF;

  IF NEW.audio_url IS NOT NULL THEN
    IF char_length(NEW.audio_url) > 300
       OR position('..' IN NEW.audio_url) > 0
       OR NEW.audio_url ~* '(javascript:|vbscript:|data:|https?://)'
       OR split_part(NEW.audio_url, '/', 1) <> NEW.match_id::text
       OR NEW.audio_url !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]+\.(webm|ogg|mp4|m4a|mpeg|mp3|wav)$' THEN
      RAISE EXCEPTION 'unsafe_audio_url_blocked';
    END IF;
  END IF;

  SELECT count(*) INTO recent_count
  FROM public.exchange_messages
  WHERE sender_id = NEW.sender_id AND created_at > now() - interval '60 seconds';
  IF recent_count >= 20 THEN
    RAISE EXCEPTION 'rate_limit_exceeded';
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.exchange_message_safety_guard() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 4. Tighten exchange-audio and life-sources Storage policies (0000 & 0005)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.exchange_can_upload_voice_text(_match text, _uid uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE _mid uuid;
BEGIN
  _mid := _match::uuid;
  RETURN EXISTS (
    SELECT 1
    FROM public.exchange_matches m
    WHERE m.id = _mid
      AND m.status = 'active'
      AND _uid IN (m.user_1_id, m.user_2_id)
      AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
  );
EXCEPTION WHEN invalid_text_representation THEN
  RETURN false;
END $$;

REVOKE EXECUTE ON FUNCTION public.exchange_can_upload_voice_text(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.exchange_can_upload_voice_text(text, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.exchange_can_play_voice_text(_match text, _uid uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE _mid uuid;
BEGIN
  _mid := _match::uuid;
  RETURN EXISTS (
    SELECT 1
    FROM public.exchange_matches m
    WHERE m.id = _mid
      AND m.status IN ('active', 'completed')
      AND _uid IN (m.user_1_id, m.user_2_id)
      AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
  );
EXCEPTION WHEN invalid_text_representation THEN
  RETURN false;
END $$;

REVOKE EXECUTE ON FUNCTION public.exchange_can_play_voice_text(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.exchange_can_play_voice_text(text, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Match participants upload voice notes" ON storage.objects;
CREATE POLICY "Match participants upload voice notes" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'exchange-audio'
    AND array_length(storage.foldername(name), 1) = 1
    AND public.exchange_can_upload_voice_text((storage.foldername(name))[1], (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Match participants play voice notes" ON storage.objects;
CREATE POLICY "Match participants play voice notes" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'exchange-audio'
    AND array_length(storage.foldername(name), 1) = 1
    AND public.exchange_can_play_voice_text((storage.foldername(name))[1], (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS life_sources_storage_update ON storage.objects;
CREATE POLICY life_sources_storage_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'life-sources'
    AND array_length(storage.foldername(name), 1) = 1
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  )
  WITH CHECK (
    bucket_id = 'life-sources'
    AND array_length(storage.foldername(name), 1) = 1
    AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
  );

-- ============================================================================
-- 5. Other confirmed RLS & privilege fixes (reading_circles, life_lessons,
--    passport_share_links) (Migrations 0003, 0005, 0012)
-- ============================================================================

-- Reading circles: grant circle owner SELECT visibility on members & notes safely (non-recursive).
CREATE OR REPLACE FUNCTION public.is_reading_circle_owner(_circle uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.reading_circles rc
    WHERE rc.id = _circle AND rc.owner_id = _uid
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_reading_circle_owner(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_reading_circle_owner(uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS circle_members_select ON public.reading_circle_members;
CREATE POLICY circle_members_select ON public.reading_circle_members
  FOR SELECT TO authenticated
  USING (
    circle_id IN (SELECT public.my_reading_circles())
    OR public.is_reading_circle_owner(circle_id, (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS circle_notes_select ON public.reading_circle_notes;
CREATE POLICY circle_notes_select ON public.reading_circle_notes
  FOR SELECT TO authenticated
  USING (
    circle_id IN (SELECT public.my_reading_circles())
    OR public.is_reading_circle_owner(circle_id, (SELECT auth.uid()))
  );

-- life_lessons UPDATE: verify source_id belongs to owner (matches INSERT policy).
DROP POLICY IF EXISTS life_lessons_update ON public.life_lessons;
CREATE POLICY life_lessons_update ON public.life_lessons
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.life_sources s
      WHERE s.id = source_id AND s.owner_id = (SELECT auth.uid())
    )
  );

-- passport_share_links: restrict client UPDATE to revoking/labeling/expiring;
-- access_count, last_accessed_at, token_hash, and snapshot_payload cannot be tampered via PostgREST.
REVOKE UPDATE ON public.passport_share_links FROM authenticated;
GRANT UPDATE (label, expires_at, revoked_at) ON public.passport_share_links TO authenticated;

-- ============================================================================
-- 6. Harden all remaining SECURITY DEFINER functions with search_path = public, pg_temp
-- ============================================================================

ALTER FUNCTION public.exchange_is_minor(uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_blocked(uuid, uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_in_match(uuid, uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_in_match_text(text, uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_match_guard() SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_touch_match() SET search_path = public, pg_temp;
ALTER FUNCTION public.correct_exchange_message(uuid, text, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_quick_match() SET search_path = public, pg_temp;
ALTER FUNCTION public.my_reading_circles() SET search_path = public, pg_temp;
ALTER FUNCTION public.join_reading_circle(text, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_in_session(uuid, uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_audit_log() SET search_path = public, pg_temp;
ALTER FUNCTION public.exchange_report_rate_limit() SET search_path = public, pg_temp;
