-- Stage 1 Multi-Course Foundation, Preferences & Course-Free Onboarding:
-- 1. Independent user preferences (interface language, default explanation language, optional active course).
-- 2. Per-profile learning courses supporting multiple simultaneous languages per user.
-- 3. Idempotent, evidence-based backfill of existing users without inferring direction solely from settings.

CREATE TABLE IF NOT EXISTS public.user_preferences (
  owner_id uuid PRIMARY KEY,
  interface_lang text NOT NULL DEFAULT 'ka' CHECK (interface_lang IN ('ka', 'en', 'he')),
  default_explanation_lang text NOT NULL DEFAULT 'ka' CHECK (default_explanation_lang IN ('ka', 'en', 'he')),
  active_course_id uuid NULL,
  onboarding_completed boolean NOT NULL DEFAULT false,
  migration_version integer NOT NULL DEFAULT 1 CHECK (migration_version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.user_preferences FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_preferences TO authenticated;
GRANT ALL ON public.user_preferences TO service_role;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_preferences_select ON public.user_preferences;
CREATE POLICY user_preferences_select ON public.user_preferences
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS user_preferences_insert ON public.user_preferences;
CREATE POLICY user_preferences_insert ON public.user_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS user_preferences_update ON public.user_preferences;
CREATE POLICY user_preferences_update ON public.user_preferences
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS user_preferences_delete ON public.user_preferences;
CREATE POLICY user_preferences_delete ON public.user_preferences
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.learning_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  profile_id text NOT NULL DEFAULT 'parent' CHECK (char_length(profile_id) BETWEEN 1 AND 64),
  learning_lang text NOT NULL CHECK (learning_lang IN ('ka', 'en', 'he')),
  explanation_lang text NOT NULL CHECK (explanation_lang IN ('ka', 'en', 'he')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  origin text NOT NULL DEFAULT 'user_created' CHECK (origin IN ('user_created', 'migrated_verified')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (learning_lang <> explanation_lang),
  UNIQUE (owner_id, profile_id, learning_lang)
);

CREATE INDEX IF NOT EXISTS learning_courses_owner_profile_status_idx
  ON public.learning_courses (owner_id, profile_id, status, updated_at DESC);

REVOKE ALL ON public.learning_courses FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learning_courses TO authenticated;
GRANT ALL ON public.learning_courses TO service_role;
ALTER TABLE public.learning_courses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS learning_courses_select ON public.learning_courses;
CREATE POLICY learning_courses_select ON public.learning_courses
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS learning_courses_insert ON public.learning_courses;
CREATE POLICY learning_courses_insert ON public.learning_courses
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS learning_courses_update ON public.learning_courses;
CREATE POLICY learning_courses_update ON public.learning_courses
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()))
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS learning_courses_delete ON public.learning_courses;
CREATE POLICY learning_courses_delete ON public.learning_courses
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL AND owner_id = (SELECT auth.uid()));

-- Idempotent evidence-based backfill for existing users.
-- Never infers a learning course solely from default settings or unverified rows.
WITH raw_evidence AS (
  SELECT owner_id, profile_id, target_lang AS learning_lang, NULL::text AS explanation_lang, occurred_at AS seen_at
  FROM public.learning_events
  UNION ALL
  SELECT owner_id, profile_id, target_lang AS learning_lang,
         CASE WHEN native_lang <> target_lang THEN native_lang ELSE NULL END AS explanation_lang,
         updated_at AS seen_at
  FROM public.tutor_sessions
  UNION ALL
  SELECT owner_id, profile_id, target_lang AS learning_lang, NULL::text AS explanation_lang, updated_at AS seen_at
  FROM public.mission_attempts
  UNION ALL
  SELECT owner_id, profile_id, target_lang AS learning_lang, NULL::text AS explanation_lang, created_at AS seen_at
  FROM public.passport_evidence_snapshots
  UNION ALL
  SELECT owner_id, profile_id, source_lang AS learning_lang,
         CASE WHEN target_lang <> source_lang THEN target_lang ELSE NULL END AS explanation_lang,
         updated_at AS seen_at
  FROM public.life_sources
  WHERE lang_confidence >= 60 AND source_lang <> target_lang
  UNION ALL
  SELECT user_id AS owner_id, 'parent'::text AS profile_id, target_language AS learning_lang,
         CASE WHEN native_language <> target_language THEN native_language ELSE NULL END AS explanation_lang,
         last_active_at AS seen_at
  FROM public.exchange_profiles
  WHERE native_language <> target_language
),
aggregated AS (
  SELECT
    owner_id,
    profile_id,
    learning_lang,
    COALESCE(
      (ARRAY_AGG(explanation_lang ORDER BY seen_at DESC) FILTER (WHERE explanation_lang IS NOT NULL AND explanation_lang <> learning_lang))[1],
      CASE WHEN learning_lang <> 'ka' THEN 'ka' ELSE 'en' END
    ) AS explanation_lang,
    MIN(seen_at) AS first_seen,
    MAX(seen_at) AS last_seen
  FROM raw_evidence
  WHERE learning_lang IN ('ka', 'en', 'he')
  GROUP BY owner_id, profile_id, learning_lang
)
INSERT INTO public.learning_courses (
  owner_id,
  profile_id,
  learning_lang,
  explanation_lang,
  status,
  origin,
  created_at,
  updated_at
)
SELECT
  owner_id,
  profile_id,
  learning_lang,
  explanation_lang,
  'active',
  'migrated_verified',
  first_seen,
  last_seen
FROM aggregated
WHERE learning_lang <> explanation_lang
ON CONFLICT (owner_id, profile_id, learning_lang) DO NOTHING;

WITH known_owners AS (
  SELECT owner_id FROM public.learning_courses
  UNION
  SELECT owner_id FROM public.learner_intelligence_profiles
  UNION
  SELECT owner_id FROM public.language_passports
  UNION
  SELECT user_id AS owner_id FROM public.exchange_profiles
),
preferred_course AS (
  SELECT DISTINCT ON (owner_id)
    owner_id,
    id AS course_id,
    explanation_lang
  FROM public.learning_courses
  WHERE status = 'active'
  ORDER BY
    owner_id,
    CASE WHEN profile_id = 'parent' THEN 0 ELSE 1 END,
    CASE WHEN learning_lang = 'he' THEN 0 ELSE 1 END,
    updated_at DESC
)
INSERT INTO public.user_preferences (
  owner_id,
  interface_lang,
  default_explanation_lang,
  active_course_id,
  onboarding_completed,
  migration_version
)
SELECT
  k.owner_id,
  'ka',
  COALESCE(p.explanation_lang, 'ka'),
  p.course_id,
  (p.course_id IS NOT NULL),
  1
FROM known_owners k
LEFT JOIN preferred_course p ON p.owner_id = k.owner_id
ON CONFLICT (owner_id) DO NOTHING;
