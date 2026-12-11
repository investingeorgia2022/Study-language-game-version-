-- Cloud Sync for Personal Vocabulary (SM-2) and Course/Profile Learning Progress (0016):
-- Preserves local-first offline caching while backing up and syncing user progress across devices.

CREATE TABLE IF NOT EXISTS public.user_vocabulary (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  item_id text NOT NULL CHECK (char_length(item_id) BETWEEN 1 AND 260),
  word text NOT NULL CHECK (char_length(word) BETWEEN 1 AND 200),
  lemma text NULL CHECK (lemma IS NULL OR char_length(lemma) <= 200),
  meaning text NOT NULL CHECK (char_length(meaning) BETWEEN 1 AND 1000),
  ctx text NULL CHECK (ctx IS NULL OR char_length(ctx) <= 1000),
  pos text NULL CHECK (pos IS NULL OR char_length(pos) <= 80),
  note text NULL CHECK (note IS NULL OR char_length(note) <= 1000),
  src text NOT NULL CHECK (src IN ('ka', 'en', 'he')),
  target text NOT NULL CHECK (target IN ('ka', 'en', 'he')),
  source text NOT NULL DEFAULT 'dictionary' CHECK (source IN ('dictionary', 'ai')),
  example text NULL CHECK (example IS NULL OR char_length(example) <= 1000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'learning', 'known')),
  ef numeric(5, 2) NOT NULL DEFAULT 2.50 CHECK (ef >= 1.30 AND ef <= 5.00),
  interval_days integer NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
  reps integer NOT NULL DEFAULT 0 CHECK (reps >= 0),
  due_at bigint NOT NULL,
  created_at_ms bigint NOT NULL,
  last_reviewed_at_ms bigint NULL,
  last_review_mode text NULL CHECK (last_review_mode IS NULL OR last_review_mode IN ('recognition', 'recall')),
  last_confidence text NULL CHECK (last_confidence IS NULL OR last_confidence IN ('low', 'medium', 'high')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id, item_id)
);

REVOKE ALL ON public.user_vocabulary FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_vocabulary TO authenticated;
GRANT ALL ON public.user_vocabulary TO service_role;
ALTER TABLE public.user_vocabulary ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS user_vocabulary_owner_profile_idx
  ON public.user_vocabulary (owner_id, profile_id, created_at_ms DESC);

DROP POLICY IF EXISTS user_vocabulary_select ON public.user_vocabulary;
CREATE POLICY user_vocabulary_select ON public.user_vocabulary
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS user_vocabulary_insert ON public.user_vocabulary;
CREATE POLICY user_vocabulary_insert ON public.user_vocabulary
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS user_vocabulary_update ON public.user_vocabulary;
CREATE POLICY user_vocabulary_update ON public.user_vocabulary
  FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS user_vocabulary_delete ON public.user_vocabulary;
CREATE POLICY user_vocabulary_delete ON public.user_vocabulary
  FOR DELETE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());


CREATE TABLE IF NOT EXISTS public.user_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  days jsonb NOT NULL DEFAULT '{}'::jsonb,
  badges jsonb NOT NULL DEFAULT '[]'::jsonb,
  roots jsonb NOT NULL DEFAULT '[]'::jsonb,
  missions jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at_ms bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id)
);

REVOKE ALL ON public.user_progress FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_progress TO authenticated;
GRANT ALL ON public.user_progress TO service_role;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS user_progress_owner_profile_idx
  ON public.user_progress (owner_id, profile_id);

DROP POLICY IF EXISTS user_progress_select ON public.user_progress;
CREATE POLICY user_progress_select ON public.user_progress
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS user_progress_insert ON public.user_progress;
CREATE POLICY user_progress_insert ON public.user_progress
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS user_progress_update ON public.user_progress;
CREATE POLICY user_progress_update ON public.user_progress
  FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS user_progress_delete ON public.user_progress;
CREATE POLICY user_progress_delete ON public.user_progress
  FOR DELETE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());
