-- AI Tutor With Learning Memory additive migration:
-- Structured minimal learning memories, resumable tutor sessions, and response safety feedback.
-- Rollback note:
--   DROP TABLE IF EXISTS public.tutor_feedback;
--   DROP TABLE IF EXISTS public.tutor_sessions;
--   DROP TABLE IF EXISTS public.tutor_memories;

CREATE TABLE IF NOT EXISTS public.tutor_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  client_memory_id text NOT NULL CHECK (char_length(client_memory_id) BETWEEN 4 AND 120),
  category text NOT NULL CHECK (category IN ('goal', 'topic', 'vocab_pattern', 'grammar_pattern', 'session_note')),
  origin text NOT NULL CHECK (origin IN ('user_profile', 'explicit_saved', 'inferred_observation')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 240),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 240),
  target_lang text NOT NULL CHECK (target_lang IN ('he', 'en', 'ka')),
  paused boolean NOT NULL DEFAULT false,
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, client_memory_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tutor_memories TO authenticated;
GRANT ALL ON public.tutor_memories TO service_role;
ALTER TABLE public.tutor_memories ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS tutor_memories_owner_profile_idx
  ON public.tutor_memories (owner_id, profile_id, updated_at DESC);

CREATE POLICY tutor_memories_select ON public.tutor_memories
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_memories_insert ON public.tutor_memories
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_memories_update ON public.tutor_memories
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_memories_delete ON public.tutor_memories
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.tutor_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  client_session_id text NOT NULL CHECK (char_length(client_session_id) BETWEEN 4 AND 120),
  target_lang text NOT NULL CHECK (target_lang IN ('he', 'en', 'ka')),
  native_lang text NOT NULL CHECK (native_lang IN ('he', 'en', 'ka')),
  level text NOT NULL CHECK (level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  mode text NOT NULL CHECK (mode IN ('free_conversation', 'guided', 'roleplay', 'vocabulary', 'grammar', 'exam_prep')),
  topic text NOT NULL DEFAULT '' CHECK (char_length(topic) <= 200),
  goal text NOT NULL DEFAULT '' CHECK (char_length(goal) <= 200),
  correction_pref text NOT NULL DEFAULT 'after_response' CHECK (correction_pref IN ('immediate', 'after_response', 'on_request')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary_payload jsonb NULL,
  summary_idempotency_key text NULL CHECK (summary_idempotency_key IS NULL OR char_length(summary_idempotency_key) <= 160),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, client_session_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tutor_sessions TO authenticated;
GRANT ALL ON public.tutor_sessions TO service_role;
ALTER TABLE public.tutor_sessions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS tutor_sessions_owner_profile_updated_idx
  ON public.tutor_sessions (owner_id, profile_id, updated_at DESC);

CREATE POLICY tutor_sessions_select ON public.tutor_sessions
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_sessions_insert ON public.tutor_sessions
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_sessions_update ON public.tutor_sessions
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_sessions_delete ON public.tutor_sessions
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.tutor_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  session_id text NOT NULL CHECK (char_length(session_id) BETWEEN 1 AND 120),
  message_id text NOT NULL CHECK (char_length(message_id) BETWEEN 1 AND 120),
  reason text NOT NULL CHECK (reason IN ('inaccurate_grammar', 'wrong_translation', 'too_complex', 'unsafe_or_harmful', 'other')),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON public.tutor_feedback TO authenticated;
GRANT ALL ON public.tutor_feedback TO service_role;
ALTER TABLE public.tutor_feedback ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS tutor_feedback_owner_created_idx
  ON public.tutor_feedback (owner_id, created_at DESC);

CREATE POLICY tutor_feedback_select ON public.tutor_feedback
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_feedback_insert ON public.tutor_feedback
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY tutor_feedback_delete ON public.tutor_feedback
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));
