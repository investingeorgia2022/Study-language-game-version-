-- Reading Circles Hardening Migration (0015):
-- 1. Hides invite_code from ordinary circle members (owner-only via RPC)
-- 2. Adds invite_revoked_at / invite_expires_at + atomic rotate/revoke/get RPCs
-- 3. Replaces join_reading_circle with row-locked clock_timestamp() expiry & non-empty validation
-- 4. Adds owner member/note moderation & allows circle owners to create/edit/delete notes without joining
-- 5. Ensures auth.uid() IS NOT NULL guards across all reading circle RLS policies

ALTER TABLE public.reading_circles
  ADD COLUMN IF NOT EXISTS invite_revoked_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS invite_expires_at timestamptz NULL;

ALTER TABLE public.reading_circles
  DROP CONSTRAINT IF EXISTS reading_circles_invite_code_format_chk;

ALTER TABLE public.reading_circles
  ADD CONSTRAINT reading_circles_invite_code_format_chk
  CHECK (invite_code ~ '^[a-f0-9]{24,64}$');

-- Hide invite_code, invite_revoked_at, and invite_expires_at from general SELECT by authenticated users
REVOKE SELECT ON public.reading_circles FROM authenticated;
GRANT SELECT (id, owner_id, title, text, created_at) ON public.reading_circles TO authenticated;

-- Restrict UPDATE on reading_circles to title and text only
REVOKE UPDATE ON public.reading_circles FROM authenticated;
GRANT UPDATE (title, text) ON public.reading_circles TO authenticated;

-- Harden helper functions with explicit pg_catalog, pg_temp safety
CREATE OR REPLACE FUNCTION public.my_reading_circles() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_catalog, pg_temp AS $$
  SELECT m.circle_id
  FROM public.reading_circle_members m
  WHERE auth.uid() IS NOT NULL AND m.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.my_reading_circles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_reading_circles() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_reading_circle_owner(_circle uuid, _uid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_catalog, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.reading_circles rc
    WHERE rc.id = _circle
      AND _uid IS NOT NULL
      AND rc.owner_id = _uid
  )
$$;
REVOKE ALL ON FUNCTION public.is_reading_circle_owner(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_reading_circle_owner(uuid, uuid) TO authenticated;

-- Recreate all 14 RLS policies with explicit auth.uid() IS NOT NULL guards and owner moderation

-- reading_circles (4)
DROP POLICY IF EXISTS circles_select ON public.reading_circles;
CREATE POLICY circles_select ON public.reading_circles
  FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      owner_id = auth.uid()
      OR id IN (SELECT public.my_reading_circles())
    )
  );

DROP POLICY IF EXISTS circles_insert ON public.reading_circles;
CREATE POLICY circles_insert ON public.reading_circles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND owner_id = auth.uid()
  );

DROP POLICY IF EXISTS circles_update ON public.reading_circles;
CREATE POLICY circles_update ON public.reading_circles
  FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS circles_delete ON public.reading_circles;
CREATE POLICY circles_delete ON public.reading_circles
  FOR DELETE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());

-- reading_circle_members (3)
DROP POLICY IF EXISTS circle_members_select ON public.reading_circle_members;
CREATE POLICY circle_members_select ON public.reading_circle_members
  FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      circle_id IN (SELECT public.my_reading_circles())
      OR public.is_reading_circle_owner(circle_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS circle_members_update ON public.reading_circle_members;
CREATE POLICY circle_members_update ON public.reading_circle_members
  FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND user_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());

DROP POLICY IF EXISTS circle_members_delete ON public.reading_circle_members;
CREATE POLICY circle_members_delete ON public.reading_circle_members
  FOR DELETE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      user_id = auth.uid()
      OR public.is_reading_circle_owner(circle_id, auth.uid())
    )
  );

-- reading_circle_notes (4)
DROP POLICY IF EXISTS circle_notes_select ON public.reading_circle_notes;
CREATE POLICY circle_notes_select ON public.reading_circle_notes
  FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      circle_id IN (SELECT public.my_reading_circles())
      OR public.is_reading_circle_owner(circle_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS circle_notes_insert ON public.reading_circle_notes;
CREATE POLICY circle_notes_insert ON public.reading_circle_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND (
      circle_id IN (SELECT public.my_reading_circles())
      OR public.is_reading_circle_owner(circle_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS circle_notes_update ON public.reading_circle_notes;
CREATE POLICY circle_notes_update ON public.reading_circle_notes
  FOR UPDATE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND (
      circle_id IN (SELECT public.my_reading_circles())
      OR public.is_reading_circle_owner(circle_id, auth.uid())
    )
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND (
      circle_id IN (SELECT public.my_reading_circles())
      OR public.is_reading_circle_owner(circle_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS circle_notes_delete ON public.reading_circle_notes;
CREATE POLICY circle_notes_delete ON public.reading_circle_notes
  FOR DELETE TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      public.is_reading_circle_owner(circle_id, auth.uid())
      OR (
        user_id = auth.uid()
        AND circle_id IN (SELECT public.my_reading_circles())
      )
    )
  );

-- Owner-safe creation RPC (creates circle and joins owner without client reading invite_code column)
CREATE OR REPLACE FUNCTION public.create_reading_circle(
  _title text,
  _text text,
  _display_name text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_catalog, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_title text := pg_catalog.btrim(COALESCE(_title, ''));
  v_text text := pg_catalog.btrim(COALESCE(_text, ''));
  v_name text := pg_catalog.btrim(COALESCE(_display_name, ''));
  v_circle_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  IF pg_catalog.char_length(v_title) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Title required';
  END IF;
  IF pg_catalog.char_length(v_text) NOT BETWEEN 1 AND 100000 THEN
    RAISE EXCEPTION 'Text required';
  END IF;
  IF pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Name required';
  END IF;

  INSERT INTO public.reading_circles (owner_id, title, text)
  VALUES (v_uid, v_title, v_text)
  RETURNING id INTO v_circle_id;

  INSERT INTO public.reading_circle_members (circle_id, user_id, name)
  VALUES (v_circle_id, v_uid, v_name)
  ON CONFLICT (circle_id, user_id) DO NOTHING;

  RETURN v_circle_id;
END $$;
REVOKE ALL ON FUNCTION public.create_reading_circle(text, text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.create_reading_circle(text, text, text) TO authenticated;

-- Owner-only invite read RPC
CREATE OR REPLACE FUNCTION public.get_reading_circle_invite(_circle_id uuid)
RETURNS TABLE (invite_code text, invite_revoked_at timestamptz, invite_expires_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  RETURN QUERY
  SELECT rc.invite_code, rc.invite_revoked_at, rc.invite_expires_at
  FROM public.reading_circles rc
  WHERE rc.id = _circle_id
    AND rc.owner_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.get_reading_circle_invite(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_reading_circle_invite(uuid) TO authenticated;

-- Owner-only invite rotation RPC (acquires FOR UPDATE lock before validating _expires_at against clock_timestamp())
CREATE OR REPLACE FUNCTION public.rotate_reading_circle_invite(
  _circle_id uuid,
  _expires_at timestamptz DEFAULT NULL
)
RETURNS TABLE (invite_code text, invite_expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, pg_catalog, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_locked_id uuid;
  v_new_code text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  SELECT rc.id INTO v_locked_id
  FROM public.reading_circles rc
  WHERE rc.id = _circle_id
    AND rc.owner_id = v_uid
  FOR UPDATE;

  IF v_locked_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF _expires_at IS NOT NULL AND _expires_at <= pg_catalog.clock_timestamp() THEN
    RAISE EXCEPTION 'Expiration must be in the future';
  END IF;

  v_new_code := pg_catalog.encode(extensions.gen_random_bytes(16), 'hex');

  UPDATE public.reading_circles rc
  SET invite_code = v_new_code,
      invite_revoked_at = NULL,
      invite_expires_at = _expires_at
  WHERE rc.id = v_locked_id;

  invite_code := v_new_code;
  invite_expires_at := _expires_at;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.rotate_reading_circle_invite(uuid, timestamptz) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rotate_reading_circle_invite(uuid, timestamptz) TO authenticated;

-- Owner-only invite revocation RPC
CREATE OR REPLACE FUNCTION public.revoke_reading_circle_invite(_circle_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_locked_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  SELECT rc.id INTO v_locked_id
  FROM public.reading_circles rc
  WHERE rc.id = _circle_id
    AND rc.owner_id = v_uid
  FOR UPDATE;

  IF v_locked_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE public.reading_circles rc
  SET invite_revoked_at = pg_catalog.clock_timestamp()
  WHERE rc.id = v_locked_id;
END $$;
REVOKE ALL ON FUNCTION public.revoke_reading_circle_invite(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_reading_circle_invite(uuid) TO authenticated;

-- Harden join_reading_circle: row lock + clock_timestamp() expiry + revocation + non-empty invite validation
CREATE OR REPLACE FUNCTION public.join_reading_circle(code text, display_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := pg_catalog.btrim(COALESCE(code, ''));
  v_name text := pg_catalog.btrim(COALESCE(display_name, ''));
  v_cid uuid;
  v_revoked_at timestamptz;
  v_expires_at timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  IF v_code !~ '^[a-f0-9]{24,64}$' THEN
    RAISE EXCEPTION 'Invitation not found';
  END IF;
  IF pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Name required';
  END IF;

  SELECT rc.id, rc.invite_revoked_at, rc.invite_expires_at
  INTO v_cid, v_revoked_at, v_expires_at
  FROM public.reading_circles rc
  WHERE rc.invite_code = v_code
  FOR UPDATE;

  IF v_cid IS NULL THEN
    RAISE EXCEPTION 'Invitation not found';
  END IF;
  IF v_revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invitation revoked';
  END IF;
  IF v_expires_at IS NOT NULL AND v_expires_at <= pg_catalog.clock_timestamp() THEN
    RAISE EXCEPTION 'Invitation expired';
  END IF;

  INSERT INTO public.reading_circle_members(circle_id, user_id, name)
  VALUES (v_cid, v_uid, v_name)
  ON CONFLICT (circle_id, user_id) DO NOTHING;

  RETURN v_cid;
END $$;
REVOKE ALL ON FUNCTION public.join_reading_circle(text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.join_reading_circle(text, text) TO authenticated;

-- Owner member moderation RPC
CREATE OR REPLACE FUNCTION public.remove_reading_circle_member(_circle_id uuid, _member_user_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  SELECT rc.owner_id INTO v_owner_id
  FROM public.reading_circles rc
  WHERE rc.id = _circle_id
    AND rc.owner_id = v_uid;

  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF _member_user_id = v_owner_id THEN
    RAISE EXCEPTION 'Owner cannot remove self';
  END IF;

  DELETE FROM public.reading_circle_members
  WHERE circle_id = _circle_id AND user_id = _member_user_id;
END $$;
REVOKE ALL ON FUNCTION public.remove_reading_circle_member(uuid, uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.remove_reading_circle_member(uuid, uuid) TO authenticated;
