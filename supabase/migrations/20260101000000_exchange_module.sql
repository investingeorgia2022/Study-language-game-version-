CREATE TABLE public.exchange_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
  avatar_url text,
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 300),
  native_language text NOT NULL CHECK (native_language IN ('ka','en','he')),
  target_language text NOT NULL CHECK (target_language IN ('ka','en','he')),
  level text NOT NULL DEFAULT 'A1' CHECK (level IN ('A1','A2','B1','B2','C1','C2')),
  interests text[] NOT NULL DEFAULT '{}',
  is_online boolean NOT NULL DEFAULT false,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  is_minor boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (native_language <> target_language)
);
REVOKE ALL ON public.exchange_profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exchange_profiles TO authenticated;
GRANT ALL ON public.exchange_profiles TO service_role;
ALTER TABLE public.exchange_profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.exchange_blocks (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
REVOKE ALL ON public.exchange_blocks FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.exchange_blocks TO authenticated;
GRANT ALL ON public.exchange_blocks TO service_role;
ALTER TABLE public.exchange_blocks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.exchange_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_1_id uuid NOT NULL,
  user_2_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','completed','declined')),
  session_started_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_interaction_at timestamptz NOT NULL DEFAULT now(),
  CHECK (user_1_id <> user_2_id)
);
CREATE INDEX exchange_matches_u1 ON public.exchange_matches(user_1_id);
CREATE INDEX exchange_matches_u2 ON public.exchange_matches(user_2_id);
REVOKE ALL ON public.exchange_matches FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.exchange_matches TO authenticated;
GRANT ALL ON public.exchange_matches TO service_role;
ALTER TABLE public.exchange_matches ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.exchange_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.exchange_matches(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 2000),
  audio_url text,
  correction jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (content <> '' OR audio_url IS NOT NULL)
);
CREATE INDEX exchange_messages_match ON public.exchange_messages(match_id, created_at);
REVOKE ALL ON public.exchange_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.exchange_messages TO authenticated;
GRANT ALL ON public.exchange_messages TO service_role;
ALTER TABLE public.exchange_messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.exchange_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.exchange_matches(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL,
  reviewee_id uuid NOT NULL,
  badges text[] NOT NULL DEFAULT '{}' CHECK (badges <@ ARRAY['friendly','good_teacher','patient']::text[]),
  comment text NOT NULL DEFAULT '' CHECK (char_length(comment) <= 300),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, reviewer_id)
);
CREATE INDEX exchange_reviews_reviewee ON public.exchange_reviews(reviewee_id);
REVOKE ALL ON public.exchange_reviews FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.exchange_reviews TO authenticated;
GRANT ALL ON public.exchange_reviews TO service_role;
ALTER TABLE public.exchange_reviews ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.exchange_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL,
  reported_id uuid NOT NULL,
  match_id uuid REFERENCES public.exchange_matches(id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (reason IN ('spam','rude','inappropriate','unsafe','other')),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exchange_reports_reporter ON public.exchange_reports(reporter_id);
REVOKE ALL ON public.exchange_reports FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.exchange_reports TO authenticated;
GRANT ALL ON public.exchange_reports TO service_role;
ALTER TABLE public.exchange_reports ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.exchange_is_minor(_uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT is_minor FROM public.exchange_profiles WHERE user_id = _uid), false)
$$;
CREATE OR REPLACE FUNCTION public.exchange_blocked(_a uuid, _b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.exchange_blocks WHERE (blocker_id = _a AND blocked_id = _b) OR (blocker_id = _b AND blocked_id = _a))
$$;
CREATE OR REPLACE FUNCTION public.exchange_in_match(_match uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.exchange_matches WHERE id = _match AND (user_1_id = _uid OR user_2_id = _uid))
$$;
CREATE OR REPLACE FUNCTION public.exchange_in_match_text(_match text, _uid uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public.exchange_in_match(_match::uuid, _uid);
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END $$;
REVOKE EXECUTE ON FUNCTION public.exchange_is_minor(uuid), public.exchange_blocked(uuid, uuid), public.exchange_in_match(uuid, uuid), public.exchange_in_match_text(text, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.exchange_is_minor(uuid), public.exchange_blocked(uuid, uuid), public.exchange_in_match(uuid, uuid), public.exchange_in_match_text(text, uuid) TO authenticated, service_role;

CREATE POLICY "See own and same-age-group profiles" ON public.exchange_profiles FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (is_minor = (select public.exchange_is_minor((select auth.uid()))) AND NOT public.exchange_blocked((select auth.uid()), user_id)));
CREATE POLICY "Create own profile" ON public.exchange_profiles FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Update own profile" ON public.exchange_profiles FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Delete own profile" ON public.exchange_profiles FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE POLICY "See own blocks" ON public.exchange_blocks FOR SELECT TO authenticated USING (blocker_id = (select auth.uid()));
CREATE POLICY "Block someone" ON public.exchange_blocks FOR INSERT TO authenticated WITH CHECK (blocker_id = (select auth.uid()));
CREATE POLICY "Unblock" ON public.exchange_blocks FOR DELETE TO authenticated USING (blocker_id = (select auth.uid()));

CREATE POLICY "Participants see matches" ON public.exchange_matches FOR SELECT TO authenticated USING ((select auth.uid()) IN (user_1_id, user_2_id));
CREATE POLICY "Request a partner" ON public.exchange_matches FOR INSERT TO authenticated WITH CHECK (user_1_id = (select auth.uid()) AND status = 'pending');
CREATE POLICY "Participants update matches" ON public.exchange_matches FOR UPDATE TO authenticated USING ((select auth.uid()) IN (user_1_id, user_2_id)) WITH CHECK ((select auth.uid()) IN (user_1_id, user_2_id));

CREATE POLICY "Participants read messages" ON public.exchange_messages FOR SELECT TO authenticated USING (public.exchange_in_match(match_id, (select auth.uid())));
CREATE POLICY "Participants send messages" ON public.exchange_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = (select auth.uid()) AND correction IS NULL AND EXISTS (
    SELECT 1 FROM public.exchange_matches m WHERE m.id = match_id AND m.status = 'active'
      AND (select auth.uid()) IN (m.user_1_id, m.user_2_id)
      AND NOT public.exchange_blocked(m.user_1_id, m.user_2_id)));

CREATE POLICY "See own reviews" ON public.exchange_reviews FOR SELECT TO authenticated USING ((select auth.uid()) IN (reviewer_id, reviewee_id));
CREATE POLICY "Review a partner" ON public.exchange_reviews FOR INSERT TO authenticated WITH CHECK (
  reviewer_id = (select auth.uid()) AND EXISTS (
    SELECT 1 FROM public.exchange_matches m WHERE m.id = match_id AND m.status IN ('active','completed')
      AND ((m.user_1_id = (select auth.uid()) AND m.user_2_id = reviewee_id) OR (m.user_2_id = (select auth.uid()) AND m.user_1_id = reviewee_id))));

CREATE POLICY "See own reports" ON public.exchange_reports FOR SELECT TO authenticated USING (reporter_id = (select auth.uid()));
CREATE POLICY "Report someone" ON public.exchange_reports FOR INSERT TO authenticated WITH CHECK (reporter_id = (select auth.uid()) AND reporter_id <> reported_id);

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
CREATE TRIGGER exchange_match_guard BEFORE INSERT OR UPDATE ON public.exchange_matches FOR EACH ROW EXECUTE FUNCTION public.exchange_match_guard();

CREATE OR REPLACE FUNCTION public.exchange_touch_match() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.exchange_matches SET last_interaction_at = now() WHERE id = NEW.match_id;
  RETURN NEW;
END $$;
CREATE TRIGGER exchange_touch_match AFTER INSERT ON public.exchange_messages FOR EACH ROW EXECUTE FUNCTION public.exchange_touch_match();

CREATE OR REPLACE FUNCTION public.correct_exchange_message(_message uuid, _corrected text, _explanation text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE msg public.exchange_messages;
BEGIN
  SELECT * INTO msg FROM public.exchange_messages WHERE id = _message;
  IF msg.id IS NULL OR NOT public.exchange_in_match(msg.match_id, auth.uid()) THEN RAISE EXCEPTION 'not found'; END IF;
  IF msg.sender_id = auth.uid() THEN RAISE EXCEPTION 'you cannot correct your own message'; END IF;
  IF char_length(_corrected) NOT BETWEEN 1 AND 2000 OR char_length(COALESCE(_explanation, '')) > 500 THEN RAISE EXCEPTION 'invalid correction'; END IF;
  UPDATE public.exchange_messages
    SET correction = jsonb_build_object('original', msg.content, 'corrected', _corrected, 'explanation', COALESCE(_explanation, ''), 'by', auth.uid())
    WHERE id = _message;
END $$;
REVOKE EXECUTE ON FUNCTION public.correct_exchange_message(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.correct_exchange_message(uuid, text, text) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'exchange-audio',
  'exchange-audio',
  false,
  10485760,
  ARRAY['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav']::text[]
)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 10485760;

CREATE POLICY "Match participants upload voice notes" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'exchange-audio' AND public.exchange_in_match_text((storage.foldername(name))[1], (select auth.uid())));
CREATE POLICY "Match participants play voice notes" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'exchange-audio' AND public.exchange_in_match_text((storage.foldername(name))[1], (select auth.uid())));

ALTER PUBLICATION supabase_realtime ADD TABLE public.exchange_messages;

CREATE OR REPLACE FUNCTION public.exchange_minor_lock() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.is_minor AND NOT NEW.is_minor THEN NEW.is_minor := true; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.exchange_minor_lock() FROM public, anon, authenticated;
CREATE TRIGGER exchange_minor_lock BEFORE UPDATE ON public.exchange_profiles FOR EACH ROW EXECUTE FUNCTION public.exchange_minor_lock();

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

CREATE OR REPLACE FUNCTION public.exchange_ratings(_ids uuid[])
RETURNS TABLE (user_id uuid, avg_rating numeric, reviews bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.reviewee_id, round(avg(r.rating)::numeric, 1), count(r.rating)
  FROM public.exchange_reviews r
  WHERE r.reviewee_id = ANY(_ids) AND r.rating IS NOT NULL
  GROUP BY r.reviewee_id
$$;
REVOKE EXECUTE ON FUNCTION public.exchange_ratings(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.exchange_ratings(uuid[]) TO authenticated, service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.exchange_matches;

COMMENT ON TABLE public.exchange_profiles IS 'Language exchange partner profiles';
