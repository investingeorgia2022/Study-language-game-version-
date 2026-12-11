CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.reading_circles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 100000),
  invite_code text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(12), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.reading_circles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reading_circles TO authenticated;
GRANT ALL ON public.reading_circles TO service_role;
ALTER TABLE public.reading_circles ENABLE ROW LEVEL SECURITY;
CREATE INDEX reading_circles_owner_idx ON public.reading_circles(owner_id, created_at DESC);

CREATE TABLE public.reading_circle_members (
  circle_id uuid NOT NULL REFERENCES public.reading_circles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (circle_id, user_id)
);
REVOKE ALL ON public.reading_circle_members FROM PUBLIC, anon;
GRANT SELECT, UPDATE, DELETE ON public.reading_circle_members TO authenticated;
GRANT ALL ON public.reading_circle_members TO service_role;
ALTER TABLE public.reading_circle_members ENABLE ROW LEVEL SECURITY;
CREATE INDEX reading_circle_members_user_idx ON public.reading_circle_members(user_id, circle_id);

CREATE FUNCTION public.my_reading_circles() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT circle_id FROM public.reading_circle_members WHERE user_id = (select auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.my_reading_circles() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_reading_circles() TO authenticated, service_role;

CREATE POLICY circles_select ON public.reading_circles FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) OR id IN (select public.my_reading_circles()));
CREATE POLICY circles_insert ON public.reading_circles FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY circles_update ON public.reading_circles FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY circles_delete ON public.reading_circles FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()));

CREATE POLICY circle_members_select ON public.reading_circle_members FOR SELECT TO authenticated
  USING (circle_id IN (select public.my_reading_circles()));
CREATE POLICY circle_members_update ON public.reading_circle_members FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY circle_members_delete ON public.reading_circle_members FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));
REVOKE UPDATE ON public.reading_circle_members FROM authenticated;
GRANT UPDATE(name, progress) ON public.reading_circle_members TO authenticated;

CREATE FUNCTION public.join_reading_circle(code text, display_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF char_length(trim(display_name)) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Name required'; END IF;
  SELECT id INTO cid FROM public.reading_circles WHERE invite_code = code;
  IF cid IS NULL THEN RAISE EXCEPTION 'Invitation not found'; END IF;
  INSERT INTO public.reading_circle_members(circle_id, user_id, name)
  VALUES (cid, auth.uid(), trim(display_name))
  ON CONFLICT (circle_id, user_id) DO NOTHING;
  RETURN cid;
END $$;
REVOKE EXECUTE ON FUNCTION public.join_reading_circle(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_reading_circle(text, text) TO authenticated, service_role;

CREATE TABLE public.reading_circle_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id uuid NOT NULL REFERENCES public.reading_circles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  quote text NOT NULL DEFAULT '' CHECK (char_length(quote) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.reading_circle_notes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reading_circle_notes TO authenticated;
GRANT ALL ON public.reading_circle_notes TO service_role;
ALTER TABLE public.reading_circle_notes ENABLE ROW LEVEL SECURITY;
CREATE INDEX reading_circle_notes_circle_idx ON public.reading_circle_notes(circle_id, created_at DESC);
CREATE INDEX reading_circle_notes_user_idx ON public.reading_circle_notes(user_id);

CREATE POLICY circle_notes_select ON public.reading_circle_notes FOR SELECT TO authenticated
  USING (circle_id IN (select public.my_reading_circles()));
CREATE POLICY circle_notes_insert ON public.reading_circle_notes FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND circle_id IN (select public.my_reading_circles()));
CREATE POLICY circle_notes_update ON public.reading_circle_notes FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()) AND circle_id IN (select public.my_reading_circles()))
  WITH CHECK (user_id = (select auth.uid()) AND circle_id IN (select public.my_reading_circles()));
CREATE POLICY circle_notes_delete ON public.reading_circle_notes FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));
