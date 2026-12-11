-- Life-to-Lesson additive migration: private source records, extractions/corrections,
-- generated lessons with idempotency, vocab/activity links, learning events, and private storage.

CREATE TABLE IF NOT EXISTS public.life_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 180),
  source_type text NOT NULL CHECK (source_type IN ('photo', 'pdf', 'document', 'text', 'audio')),
  source_lang text NOT NULL CHECK (source_lang IN ('he', 'en', 'ka')),
  lang_confidence integer NOT NULL DEFAULT 80 CHECK (lang_confidence BETWEEN 0 AND 100),
  target_lang text NOT NULL CHECK (target_lang IN ('he', 'en', 'ka')),
  raw_text text NOT NULL CHECK (char_length(raw_text) BETWEEN 1 AND 100000),
  corrected_text text NOT NULL CHECK (char_length(corrected_text) BETWEEN 1 AND 100000),
  uncertain_spans jsonb NOT NULL DEFAULT '[]'::jsonb,
  extraction_version integer NOT NULL DEFAULT 1 CHECK (extraction_version >= 1),
  extraction_status text NOT NULL DEFAULT 'reviewed' CHECK (extraction_status IN ('extracted', 'reviewed', 'failed')),
  storage_path text NULL CHECK (storage_path IS NULL OR char_length(storage_path) <= 512),
  retention_policy text NOT NULL DEFAULT 'keep_until_deleted' CHECK (retention_policy IN ('ephemeral', 'keep_until_deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.life_sources FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.life_sources TO authenticated;
GRANT ALL ON public.life_sources TO service_role;
ALTER TABLE public.life_sources ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS life_sources_owner_created_idx
  ON public.life_sources (owner_id, created_at DESC);

CREATE POLICY life_sources_select ON public.life_sources
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY life_sources_insert ON public.life_sources
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY life_sources_update ON public.life_sources
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY life_sources_delete ON public.life_sources
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.life_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES public.life_sources(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  target_lang text NOT NULL CHECK (target_lang IN ('he', 'en', 'ka')),
  level text NOT NULL CHECK (level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  length_pref text NOT NULL DEFAULT 'standard' CHECK (length_pref IN ('short', 'standard', 'deep')),
  emphasis text NOT NULL DEFAULT 'balanced' CHECK (emphasis IN ('balanced', 'vocabulary', 'reading', 'grammar', 'speaking', 'writing')),
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 8 AND 160),
  context_summary text NOT NULL DEFAULT '',
  lesson_payload jsonb NOT NULL,
  adapted_text text NULL,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, idempotency_key)
);

REVOKE ALL ON public.life_lessons FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.life_lessons TO authenticated;
GRANT ALL ON public.life_lessons TO service_role;
ALTER TABLE public.life_lessons ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS life_lessons_owner_created_idx
  ON public.life_lessons (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS life_lessons_source_idx
  ON public.life_lessons (source_id);

CREATE POLICY life_lessons_select ON public.life_lessons
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY life_lessons_insert ON public.life_lessons
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.life_sources s
      WHERE s.id = source_id AND s.owner_id = (SELECT auth.uid())
    )
  );
CREATE POLICY life_lessons_update ON public.life_lessons
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY life_lessons_delete ON public.life_lessons
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.life_lesson_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL REFERENCES public.life_lessons(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  vocab_key text NOT NULL CHECK (char_length(vocab_key) BETWEEN 1 AND 240),
  activity_type text NOT NULL DEFAULT 'vocab' CHECK (activity_type IN ('vocab', 'practice', 'reader', 'teacher')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lesson_id, vocab_key)
);

REVOKE ALL ON public.life_lesson_links FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.life_lesson_links TO authenticated;
GRANT ALL ON public.life_lesson_links TO service_role;
ALTER TABLE public.life_lesson_links ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS life_lesson_links_lesson_idx
  ON public.life_lesson_links (lesson_id);

CREATE POLICY life_lesson_links_select ON public.life_lesson_links
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY life_lesson_links_insert ON public.life_lesson_links
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.life_lessons l
      WHERE l.id = lesson_id AND l.owner_id = (SELECT auth.uid())
    )
  );
CREATE POLICY life_lesson_links_delete ON public.life_lesson_links
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.life_lesson_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL REFERENCES public.life_lessons(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('started', 'section_completed', 'section_reported', 'section_regenerated', 'quiz_completed', 'lesson_completed', 'vocab_linked')),
  section_key text NULL CHECK (section_key IS NULL OR char_length(section_key) <= 64),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.life_lesson_events FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.life_lesson_events TO authenticated;
GRANT ALL ON public.life_lesson_events TO service_role;
ALTER TABLE public.life_lesson_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS life_lesson_events_lesson_created_idx
  ON public.life_lesson_events (lesson_id, created_at DESC);

CREATE POLICY life_lesson_events_select ON public.life_lesson_events
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY life_lesson_events_insert ON public.life_lesson_events
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.life_lessons l
      WHERE l.id = lesson_id AND l.owner_id = (SELECT auth.uid())
    )
  );

-- Private storage bucket for uploaded originals (never public; signed URLs only).
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('life-sources', 'life-sources', false, 15728640)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY life_sources_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'life-sources' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

CREATE POLICY life_sources_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'life-sources' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

CREATE POLICY life_sources_storage_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'life-sources' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));

CREATE POLICY life_sources_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'life-sources' AND (storage.foldername(name))[1] = (SELECT auth.uid()::text));
