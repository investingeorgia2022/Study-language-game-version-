-- Additive migration for LinguaVision Human + AI Learning Loop
-- Preserves all existing exchange tables, triggers, and RLS policies.

-- 1. Honest availability, timezone, and unsolicited-contact privacy controls on exchange_profiles
ALTER TABLE public.exchange_profiles
  ADD COLUMN IF NOT EXISTS timezone text CHECK (timezone IS NULL OR char_length(timezone) <= 64),
  ADD COLUMN IF NOT EXISTS availability_note text NOT NULL DEFAULT '' CHECK (char_length(availability_note) <= 120),
  ADD COLUMN IF NOT EXISTS accepts_unsolicited boolean NOT NULL DEFAULT true;

-- 2. Structured Learning Loop sessions tied to an existing exchange_match
CREATE TABLE public.exchange_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.exchange_matches(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','completed','cancelled')),
  topic_key text NOT NULL DEFAULT '' CHECK (char_length(topic_key) <= 64),
  topic_title text NOT NULL DEFAULT '' CHECK (char_length(topic_title) <= 160),
  goal text NOT NULL DEFAULT '' CHECK (char_length(goal) <= 240),
  agenda jsonb NOT NULL DEFAULT '[]'::jsonb,
  challenge_prompt text NOT NULL DEFAULT '' CHECK (char_length(challenge_prompt) <= 280),
  starter_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  vocab_preview jsonb NOT NULL DEFAULT '[]'::jsonb,
  scheduled_for timestamptz,
  creator_timezone text NOT NULL DEFAULT '' CHECK (char_length(creator_timezone) <= 64),
  partner_timezone text NOT NULL DEFAULT '' CHECK (char_length(partner_timezone) <= 64),
  ai_provider_label text NOT NULL DEFAULT 'Google Gemini',
  retention_policy text NOT NULL DEFAULT 'Private per learner; sent to AI only when all participants consent.',
  created_by uuid NOT NULL,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exchange_sessions_match_idx ON public.exchange_sessions(match_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.exchange_sessions TO authenticated;
GRANT ALL ON public.exchange_sessions TO service_role;
ALTER TABLE public.exchange_sessions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.exchange_in_session(_session uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.exchange_sessions s
    JOIN public.exchange_matches m ON m.id = s.match_id
    WHERE s.id = _session AND _uid IN (m.user_1_id, m.user_2_id)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.exchange_in_session(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.exchange_in_session(uuid, uuid) TO authenticated, service_role;

CREATE POLICY "Participants see sessions" ON public.exchange_sessions FOR SELECT TO authenticated
  USING (public.exchange_in_match(match_id, (select auth.uid())));

CREATE POLICY "Participants create sessions" ON public.exchange_sessions FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (select auth.uid())
    AND public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_matches m
      WHERE m.id = match_id
        AND m.status IN ('pending','active','completed')
        AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
    )
  );

CREATE POLICY "Participants update sessions" ON public.exchange_sessions FOR UPDATE TO authenticated
  USING (
    public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_matches m
      WHERE m.id = match_id
        AND m.status <> 'declined'
        AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
    )
  )
  WITH CHECK (
    public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_matches m
      WHERE m.id = match_id
        AND m.status <> 'declined'
        AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
    )
  );

CREATE OR REPLACE FUNCTION public.exchange_session_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.match_id <> OLD.match_id OR NEW.created_by <> OLD.created_by OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'session_immutable_fields';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.exchange_session_guard() FROM public, anon, authenticated;
CREATE TRIGGER exchange_session_guard BEFORE UPDATE ON public.exchange_sessions
  FOR EACH ROW EXECUTE FUNCTION public.exchange_session_guard();

ALTER PUBLICATION supabase_realtime ADD TABLE public.exchange_sessions;

-- 3. Explicit per-participant AI consent records
CREATE TABLE public.exchange_session_consents (
  session_id uuid NOT NULL REFERENCES public.exchange_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  consent_status text NOT NULL DEFAULT 'pending' CHECK (consent_status IN ('pending','granted','declined','revoked')),
  process_text boolean NOT NULL DEFAULT false,
  process_voice boolean NOT NULL DEFAULT false,
  disclosed_provider text NOT NULL DEFAULT 'Google Gemini',
  retention_disclosure text NOT NULL DEFAULT 'Processed on demand only after all participants consent; feedback stays private unless shared.',
  responded_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, user_id)
);
CREATE INDEX exchange_session_consents_user_idx ON public.exchange_session_consents(user_id);
GRANT SELECT, INSERT, UPDATE ON public.exchange_session_consents TO authenticated;
GRANT ALL ON public.exchange_session_consents TO service_role;
ALTER TABLE public.exchange_session_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants view session consents" ON public.exchange_session_consents FOR SELECT TO authenticated
  USING (public.exchange_in_session(session_id, (select auth.uid())));

CREATE POLICY "User creates own consent" ON public.exchange_session_consents FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND public.exchange_in_session(session_id, (select auth.uid())));

CREATE POLICY "User updates own consent" ON public.exchange_session_consents FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()) AND public.exchange_in_session(session_id, (select auth.uid())))
  WITH CHECK (user_id = (select auth.uid()) AND public.exchange_in_session(session_id, (select auth.uid())));

ALTER PUBLICATION supabase_realtime ADD TABLE public.exchange_session_consents;

-- 4. Strictly private learner notes & non-recording self-reflections (NEVER visible to partner)
CREATE TABLE public.exchange_session_notes (
  session_id uuid NOT NULL REFERENCES public.exchange_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  prep_notes text NOT NULL DEFAULT '' CHECK (char_length(prep_notes) <= 2000),
  reflection_what_went_well text NOT NULL DEFAULT '' CHECK (char_length(reflection_what_went_well) <= 1000),
  reflection_was_hard text NOT NULL DEFAULT '' CHECK (char_length(reflection_was_hard) <= 1000),
  reflection_next_goal text NOT NULL DEFAULT '' CHECK (char_length(reflection_next_goal) <= 500),
  self_rating smallint CHECK (self_rating IS NULL OR self_rating BETWEEN 1 AND 5),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exchange_session_notes TO authenticated;
GRANT ALL ON public.exchange_session_notes TO service_role;
ALTER TABLE public.exchange_session_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner reads own session notes" ON public.exchange_session_notes FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) AND public.exchange_in_session(session_id, (select auth.uid())));

CREATE POLICY "Owner inserts own session notes" ON public.exchange_session_notes FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND public.exchange_in_session(session_id, (select auth.uid())));

CREATE POLICY "Owner updates own session notes" ON public.exchange_session_notes FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()) AND public.exchange_in_session(session_id, (select auth.uid())));

CREATE POLICY "Owner deletes own session notes" ON public.exchange_session_notes FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

-- 5. Strictly private post-session feedback reports (owner-only RLS)
CREATE TABLE public.exchange_feedback_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.exchange_sessions(id) ON DELETE CASCADE,
  match_id uuid NOT NULL REFERENCES public.exchange_matches(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  mode text NOT NULL CHECK (mode IN ('ai_assisted','self_reflection')),
  report_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, owner_id)
);
CREATE INDEX exchange_feedback_reports_owner_idx ON public.exchange_feedback_reports(owner_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exchange_feedback_reports TO authenticated;
GRANT ALL ON public.exchange_feedback_reports TO service_role;
ALTER TABLE public.exchange_feedback_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner reads own feedback reports" ON public.exchange_feedback_reports FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) AND public.exchange_in_match(match_id, (select auth.uid())));

CREATE POLICY "Owner writes own feedback reports" ON public.exchange_feedback_reports FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (select auth.uid())
    AND public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_sessions s
      WHERE s.id = session_id AND s.match_id = match_id
    )
  );

CREATE POLICY "Owner updates own feedback reports" ON public.exchange_feedback_reports FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid()))
  WITH CHECK (
    owner_id = (select auth.uid())
    AND public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_sessions s
      WHERE s.id = session_id AND s.match_id = match_id
    )
  );

CREATE POLICY "Owner deletes own feedback reports" ON public.exchange_feedback_reports FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()));

-- 6. Explicitly shared highlights (separate table so private AI diagnostics never leak via column projection)
CREATE TABLE public.exchange_shared_highlights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.exchange_sessions(id) ON DELETE CASCADE,
  match_id uuid NOT NULL REFERENCES public.exchange_matches(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  summary_text text NOT NULL CHECK (char_length(summary_text) BETWEEN 1 AND 800),
  shared_phrases jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, author_id)
);
CREATE INDEX exchange_shared_highlights_match_idx ON public.exchange_shared_highlights(match_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exchange_shared_highlights TO authenticated;
GRANT ALL ON public.exchange_shared_highlights TO service_role;
ALTER TABLE public.exchange_shared_highlights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants read shared highlights" ON public.exchange_shared_highlights FOR SELECT TO authenticated
  USING (
    public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_matches m
      WHERE m.id = match_id
        AND m.status <> 'declined'
        AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
    )
  );

CREATE POLICY "Author shares own highlight" ON public.exchange_shared_highlights FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (select auth.uid())
    AND public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_matches m
      WHERE m.id = match_id
        AND m.status <> 'declined'
        AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
    )
    AND EXISTS (
      SELECT 1 FROM public.exchange_sessions s
      WHERE s.id = session_id AND s.match_id = match_id
    )
  );

CREATE POLICY "Author updates shared highlight" ON public.exchange_shared_highlights FOR UPDATE TO authenticated
  USING (author_id = (select auth.uid()))
  WITH CHECK (
    author_id = (select auth.uid())
    AND public.exchange_in_match(match_id, (select auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.exchange_matches m
      WHERE m.id = match_id
        AND m.status <> 'declined'
        AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
    )
    AND EXISTS (
      SELECT 1 FROM public.exchange_sessions s
      WHERE s.id = session_id AND s.match_id = match_id
    )
  );

CREATE POLICY "Author revokes shared highlight" ON public.exchange_shared_highlights FOR DELETE TO authenticated
  USING (author_id = (select auth.uid()));

-- 7. Security & consent audit events (metadata only, never stores message content)
CREATE TABLE public.exchange_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  match_id uuid REFERENCES public.exchange_matches(id) ON DELETE SET NULL,
  session_id uuid REFERENCES public.exchange_sessions(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'consent_granted',
    'consent_declined',
    'consent_revoked',
    'session_created',
    'session_started',
    'session_completed',
    'session_cancelled',
    'block_created',
    'report_submitted',
    'feedback_generated',
    'feedback_shared',
    'message_moderated'
  )),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exchange_audit_events_actor_idx ON public.exchange_audit_events(actor_id, created_at DESC);
GRANT SELECT ON public.exchange_audit_events TO authenticated;
GRANT ALL ON public.exchange_audit_events TO service_role;
ALTER TABLE public.exchange_audit_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Actor reads own audit events" ON public.exchange_audit_events FOR SELECT TO authenticated
  USING (actor_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.exchange_audit_log() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'exchange_session_consents' THEN
    IF NEW.consent_status IN ('granted','declined','revoked') THEN
      INSERT INTO public.exchange_audit_events (actor_id, session_id, event_type, metadata)
      VALUES (
        NEW.user_id,
        NEW.session_id,
        CASE NEW.consent_status
          WHEN 'granted' THEN 'consent_granted'
          WHEN 'declined' THEN 'consent_declined'
          ELSE 'consent_revoked'
        END,
        jsonb_build_object('process_text', NEW.process_text, 'process_voice', NEW.process_voice)
      );
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'exchange_sessions' THEN
    IF TG_OP = 'INSERT' THEN
      INSERT INTO public.exchange_audit_events (actor_id, match_id, session_id, event_type, metadata)
      VALUES (NEW.created_by, NEW.match_id, NEW.id, 'session_created', jsonb_build_object('status', NEW.status));
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('active','completed','cancelled') THEN
      INSERT INTO public.exchange_audit_events (actor_id, match_id, session_id, event_type, metadata)
      VALUES (
        COALESCE(auth.uid(), NEW.created_by),
        NEW.match_id,
        NEW.id,
        CASE NEW.status
          WHEN 'active' THEN 'session_started'
          WHEN 'completed' THEN 'session_completed'
          ELSE 'session_cancelled'
        END,
        jsonb_build_object('status', NEW.status)
      );
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'exchange_feedback_reports' THEN
    INSERT INTO public.exchange_audit_events (actor_id, match_id, session_id, event_type, metadata)
    VALUES (NEW.owner_id, NEW.match_id, NEW.session_id, 'feedback_generated', jsonb_build_object('mode', NEW.mode));
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'exchange_shared_highlights' THEN
    INSERT INTO public.exchange_audit_events (actor_id, match_id, session_id, event_type, metadata)
    VALUES (NEW.author_id, NEW.match_id, NEW.session_id, 'feedback_shared', jsonb_build_object('shared', true));
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'exchange_blocks' THEN
    INSERT INTO public.exchange_audit_events (actor_id, event_type, metadata)
    VALUES (NEW.blocker_id, 'block_created', jsonb_build_object('blocked_id', NEW.blocked_id));
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'exchange_reports' THEN
    INSERT INTO public.exchange_audit_events (actor_id, match_id, event_type, metadata)
    VALUES (NEW.reporter_id, NEW.match_id, 'report_submitted', jsonb_build_object('reason', NEW.reason));
    RETURN NEW;
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.exchange_audit_log() FROM public, anon, authenticated;

CREATE TRIGGER exchange_consent_audit AFTER INSERT OR UPDATE ON public.exchange_session_consents
  FOR EACH ROW EXECUTE FUNCTION public.exchange_audit_log();
CREATE TRIGGER exchange_session_audit AFTER INSERT OR UPDATE ON public.exchange_sessions
  FOR EACH ROW EXECUTE FUNCTION public.exchange_audit_log();
CREATE TRIGGER exchange_feedback_audit AFTER INSERT ON public.exchange_feedback_reports
  FOR EACH ROW EXECUTE FUNCTION public.exchange_audit_log();
CREATE TRIGGER exchange_share_audit AFTER INSERT ON public.exchange_shared_highlights
  FOR EACH ROW EXECUTE FUNCTION public.exchange_audit_log();
CREATE TRIGGER exchange_block_audit AFTER INSERT ON public.exchange_blocks
  FOR EACH ROW EXECUTE FUNCTION public.exchange_audit_log();
CREATE TRIGGER exchange_report_audit AFTER INSERT ON public.exchange_reports
  FOR EACH ROW EXECUTE FUNCTION public.exchange_audit_log();

-- 8. Respect accepts_unsolicited & enforce qualifying interactions + abuse rate-limits
CREATE OR REPLACE FUNCTION public.exchange_match_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.exchange_profiles; b public.exchange_profiles; me uuid := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO a FROM public.exchange_profiles WHERE user_id = NEW.user_1_id;
    SELECT * INTO b FROM public.exchange_profiles WHERE user_id = NEW.user_2_id;
    IF a.id IS NULL OR b.id IS NULL THEN RAISE EXCEPTION 'both people need an exchange profile'; END IF;
    IF a.native_language <> b.target_language OR a.target_language <> b.native_language THEN RAISE EXCEPTION 'languages are not mirrored'; END IF;
    IF a.is_minor <> b.is_minor THEN RAISE EXCEPTION 'minors can only match with minors'; END IF;
    IF public.exchange_blocked(NEW.user_1_id, NEW.user_2_id) THEN RAISE EXCEPTION 'blocked'; END IF;
    IF NOT b.accepts_unsolicited THEN RAISE EXCEPTION 'partner does not accept unsolicited requests'; END IF;
    IF EXISTS (SELECT 1 FROM public.exchange_matches m WHERE m.status IN ('pending','active')
      AND ((m.user_1_id = NEW.user_1_id AND m.user_2_id = NEW.user_2_id) OR (m.user_1_id = NEW.user_2_id AND m.user_2_id = NEW.user_1_id))) THEN
      RAISE EXCEPTION 'already connected';
    END IF;
    NEW.created_at := now(); NEW.last_interaction_at := now(); NEW.session_started_at := NULL;
    RETURN NEW;
  END IF;
  IF NEW.user_1_id <> OLD.user_1_id OR NEW.user_2_id <> OLD.user_2_id OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'match people cannot change';
  END IF;
  IF NEW.status <> OLD.status AND me IS NOT NULL THEN
    IF OLD.status = 'pending' AND NEW.status = 'active' AND me <> OLD.user_2_id THEN
      RAISE EXCEPTION 'only the invited person can accept';
    ELSIF OLD.status = 'pending' AND NEW.status NOT IN ('active','declined') THEN RAISE EXCEPTION 'invalid status change';
    ELSIF OLD.status = 'active' AND NEW.status NOT IN ('completed','declined') THEN RAISE EXCEPTION 'invalid status change';
    ELSIF OLD.status = 'completed' AND NEW.status NOT IN ('active','declined') THEN RAISE EXCEPTION 'invalid status change';
    ELSIF OLD.status = 'declined' THEN RAISE EXCEPTION 'invalid status change';
    END IF;
    IF NEW.status = 'active' AND public.exchange_blocked(OLD.user_1_id, OLD.user_2_id) THEN RAISE EXCEPTION 'blocked'; END IF;
  END IF;
  IF NEW.session_started_at IS DISTINCT FROM OLD.session_started_at AND NEW.session_started_at IS NOT NULL THEN
    NEW.session_started_at := now();
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.exchange_match_guard() FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.exchange_quick_match() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me public.exchange_profiles; partner uuid; new_id uuid;
BEGIN
  SELECT * INTO me FROM public.exchange_profiles WHERE user_id = auth.uid();
  IF me.id IS NULL THEN RAISE EXCEPTION 'create your exchange profile first'; END IF;
  SELECT p.user_id INTO partner FROM public.exchange_profiles p
   WHERE p.user_id <> me.user_id
     AND p.native_language = me.target_language AND p.target_language = me.native_language
     AND p.is_minor = me.is_minor
     AND p.accepts_unsolicited = true
     AND NOT public.exchange_blocked(me.user_id, p.user_id)
     AND NOT EXISTS (SELECT 1 FROM public.exchange_matches m WHERE m.status IN ('pending','active')
       AND ((m.user_1_id = me.user_id AND m.user_2_id = p.user_id) OR (m.user_2_id = me.user_id AND m.user_1_id = p.user_id)))
   ORDER BY p.is_online DESC, p.last_active_at DESC, (SELECT count(*) FROM unnest(p.interests) i WHERE i = ANY(me.interests)) DESC
   LIMIT 1;
  IF partner IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.exchange_matches (user_1_id, user_2_id, status) VALUES (me.user_id, partner, 'active') RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.exchange_quick_match() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.exchange_quick_match() TO authenticated;

-- Message rate limit & dangerous/obfuscated URI rejection at DB boundary
CREATE OR REPLACE FUNCTION public.exchange_message_safety_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  recent_count integer;
  collapsed text;
BEGIN
  collapsed := regexp_replace(COALESCE(NEW.content, ''), '[\s\x00-\x1F\x7F]+', '', 'g');
  IF collapsed ~* '(javascript:|java%73cript:|vbscript:|data:text/html|data:application/xhtml\+xml|data:image/svg\+xml)'
     OR NEW.content ~* '(https?://)?(bit\.ly|tinyurl\.com|t\.co|goo\.gl|rb\.gy|cutt\.ly|is\.gd)/\S+' THEN
    RAISE EXCEPTION 'unsafe_link_blocked';
  END IF;
  SELECT count(*) INTO recent_count
  FROM public.exchange_messages
  WHERE sender_id = NEW.sender_id AND created_at > now() - interval '60 seconds';
  IF recent_count >= 20 THEN
    RAISE EXCEPTION 'rate_limit_exceeded';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.exchange_message_safety_guard() FROM public, anon, authenticated;
CREATE TRIGGER exchange_message_safety_guard BEFORE INSERT ON public.exchange_messages
  FOR EACH ROW EXECUTE FUNCTION public.exchange_message_safety_guard();

-- Report abuse rate limit (max 5 reports per hour per user)
CREATE OR REPLACE FUNCTION public.exchange_report_rate_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE recent_count integer;
BEGIN
  SELECT count(*) INTO recent_count
  FROM public.exchange_reports
  WHERE reporter_id = NEW.reporter_id AND created_at > now() - interval '1 hour';
  IF recent_count >= 5 THEN
    RAISE EXCEPTION 'report_rate_limit_exceeded';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.exchange_report_rate_limit() FROM public, anon, authenticated;
CREATE TRIGGER exchange_report_rate_limit BEFORE INSERT ON public.exchange_reports
  FOR EACH ROW EXECUTE FUNCTION public.exchange_report_rate_limit();

-- Expand constructive badges cleanly & enforce qualifying interaction before review
ALTER TABLE public.exchange_reviews DROP CONSTRAINT IF EXISTS exchange_reviews_badges_check;
ALTER TABLE public.exchange_reviews
  ADD CONSTRAINT exchange_reviews_badges_check
  CHECK (badges <@ ARRAY['friendly','good_teacher','patient','reliable','helpful']::text[]);

DROP POLICY IF EXISTS "Review a partner" ON public.exchange_reviews;
CREATE POLICY "Review a partner" ON public.exchange_reviews FOR INSERT TO authenticated
  WITH CHECK (
    reviewer_id = (select auth.uid())
    AND reviewer_id <> reviewee_id
    AND EXISTS (
      SELECT 1 FROM public.exchange_matches m
      WHERE m.id = match_id
        AND m.status IN ('active','completed')
        AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)
        AND ((m.user_1_id = (select auth.uid()) AND m.user_2_id = reviewee_id)
          OR (m.user_2_id = (select auth.uid()) AND m.user_1_id = reviewee_id))
        AND (
          SELECT count(*) FROM public.exchange_messages msg WHERE msg.match_id = m.id
        ) >= 2
    )
  );
