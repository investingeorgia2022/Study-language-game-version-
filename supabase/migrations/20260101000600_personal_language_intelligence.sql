-- Personal Language Intelligence additive migration:
-- Append-only learning events ledger + profile-scoped self-reported calibration & recommendation preferences.

CREATE TABLE IF NOT EXISTS public.learning_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  client_event_id text NOT NULL CHECK (char_length(client_event_id) BETWEEN 4 AND 120),
  target_lang text NOT NULL CHECK (target_lang IN ('he', 'en', 'ka')),
  skill text NOT NULL CHECK (skill IN ('vocabulary', 'grammar', 'reading', 'listening', 'writing', 'speaking', 'pronunciation', 'pragmatic')),
  event_kind text NOT NULL CHECK (event_kind IN ('exposure', 'completion', 'attempt', 'delayed_recall', 'transfer', 'self_report')),
  source text NOT NULL CHECK (source IN ('vocab_sm2', 'practice', 'reader', 'life_lesson', 'write', 'coach', 'walk', 'teacher', 'exchange', 'roots', 'alphabet', 'missions', 'self_report')),
  score integer NULL CHECK (score IS NULL OR score BETWEEN 0 AND 100),
  passed boolean NULL,
  item_id text NULL CHECK (item_id IS NULL OR char_length(item_id) <= 240),
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary text NULL CHECK (summary IS NULL OR char_length(summary) <= 280),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, client_event_id)
);

REVOKE ALL ON public.learning_events FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.learning_events TO authenticated;
GRANT ALL ON public.learning_events TO service_role;
ALTER TABLE public.learning_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS learning_events_owner_profile_occurred_idx
  ON public.learning_events (owner_id, profile_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS learning_events_owner_skill_occurred_idx
  ON public.learning_events (owner_id, skill, occurred_at DESC);

CREATE POLICY learning_events_select ON public.learning_events
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY learning_events_insert ON public.learning_events
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY learning_events_delete ON public.learning_events
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.learner_intelligence_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  self_reported_level text NOT NULL DEFAULT 'unset' CHECK (self_reported_level IN ('unset', 'beginner', 'elementary', 'intermediate', 'advanced')),
  self_reported_updated_at timestamptz NULL,
  learning_goal text NOT NULL DEFAULT 'general' CHECK (learning_goal IN ('general', 'everyday_life', 'reading_texts', 'conversation', 'heritage_study')),
  available_minutes integer NOT NULL DEFAULT 15 CHECK (available_minutes BETWEEN 5 AND 180),
  focus_skills text[] NOT NULL DEFAULT '{}'::text[],
  dismissed_recs text[] NOT NULL DEFAULT '{}'::text[],
  snoozed_recs jsonb NOT NULL DEFAULT '{}'::jsonb,
  accessibility_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, profile_id)
);

REVOKE ALL ON public.learner_intelligence_profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learner_intelligence_profiles TO authenticated;
GRANT ALL ON public.learner_intelligence_profiles TO service_role;
ALTER TABLE public.learner_intelligence_profiles ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS learner_intelligence_profiles_owner_idx
  ON public.learner_intelligence_profiles (owner_id, profile_id);

CREATE POLICY learner_intelligence_profiles_select ON public.learner_intelligence_profiles
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));
CREATE POLICY learner_intelligence_profiles_insert ON public.learner_intelligence_profiles
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY learner_intelligence_profiles_update ON public.learner_intelligence_profiles
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY learner_intelligence_profiles_delete ON public.learner_intelligence_profiles
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));
