-- WordQuest 3D Fantasy Adventure Language Learning Game (0017)
-- Server-authoritative progression, achievements, and multiplayer challenge schema with strict RLS.

-- 1. Player RPG profiles (per-user progression, never directly readable by other users)
CREATE TABLE IF NOT EXISTS public.game_profiles (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'Explorer' CHECK (char_length(display_name) BETWEEN 1 AND 64),
  avatar_badge text NOT NULL DEFAULT 'fox_scout' CHECK (char_length(avatar_badge) BETWEEN 1 AND 48),
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  stars integer NOT NULL DEFAULT 0 CHECK (stars >= 0),
  streak integer NOT NULL DEFAULT 0 CHECK (streak >= 0),
  last_played_date date NULL,
  daily_missions_completed integer NOT NULL DEFAULT 0 CHECK (daily_missions_completed >= 0),
  total_correct integer NOT NULL DEFAULT 0 CHECK (total_correct >= 0),
  total_answered integer NOT NULL DEFAULT 0 CHECK (total_answered >= 0),
  best_combo integer NOT NULL DEFAULT 0 CHECK (best_combo >= 0),
  bosses_defeated integer NOT NULL DEFAULT 0 CHECK (bosses_defeated >= 0),
  selected_island text NOT NULL DEFAULT 'welcome_island' CHECK (char_length(selected_island) BETWEEN 1 AND 64),
  daily_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.game_profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.game_profiles TO authenticated;
GRANT ALL ON public.game_profiles TO service_role;
ALTER TABLE public.game_profiles ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS game_profiles_xp_idx
  ON public.game_profiles (xp DESC, stars DESC);

DROP POLICY IF EXISTS game_profiles_select_own ON public.game_profiles;
CREATE POLICY game_profiles_select_own ON public.game_profiles
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS game_profiles_insert_own ON public.game_profiles;
CREATE POLICY game_profiles_insert_own ON public.game_profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS game_profiles_update_own ON public.game_profiles;
CREATE POLICY game_profiles_update_own ON public.game_profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());


-- 2. Per-course, per-island mission progress (1 row per mission per course per user)
CREATE TABLE IF NOT EXISTS public.game_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_lang text NOT NULL CHECK (course_lang IN ('ka', 'en', 'he')),
  island_id text NOT NULL CHECK (char_length(island_id) BETWEEN 1 AND 64),
  mission_id text NOT NULL CHECK (char_length(mission_id) BETWEEN 1 AND 64),
  mode text NOT NULL CHECK (mode IN ('word_hunt', 'listening', 'sentence_builder', 'memory', 'speaking', 'boss')),
  stars integer NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),
  best_score integer NOT NULL DEFAULT 0 CHECK (best_score >= 0),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_played_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  UNIQUE (owner_id, course_lang, island_id, mission_id)
);

REVOKE ALL ON public.game_progress FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.game_progress TO authenticated;
GRANT ALL ON public.game_progress TO service_role;
ALTER TABLE public.game_progress ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS game_progress_owner_course_idx
  ON public.game_progress (owner_id, course_lang, island_id);

DROP POLICY IF EXISTS game_progress_select_own ON public.game_progress;
CREATE POLICY game_progress_select_own ON public.game_progress
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS game_progress_insert_own ON public.game_progress;
CREATE POLICY game_progress_insert_own ON public.game_progress
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());

DROP POLICY IF EXISTS game_progress_update_own ON public.game_progress;
CREATE POLICY game_progress_update_own ON public.game_progress
  FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid())
  WITH CHECK (auth.uid() IS NOT NULL AND owner_id = auth.uid());


-- 3. Player achievements (server-awarded; users can only read their own rows)
CREATE TABLE IF NOT EXISTS public.game_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_id text NOT NULL CHECK (char_length(achievement_id) BETWEEN 1 AND 64),
  reward_coins integer NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, achievement_id)
);

REVOKE ALL ON public.game_achievements FROM PUBLIC, anon;
GRANT SELECT ON public.game_achievements TO authenticated;
GRANT ALL ON public.game_achievements TO service_role;
ALTER TABLE public.game_achievements ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS game_achievements_owner_idx
  ON public.game_achievements (owner_id, unlocked_at DESC);

DROP POLICY IF EXISTS game_achievements_select_own ON public.game_achievements;
CREATE POLICY game_achievements_select_own ON public.game_achievements
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND owner_id = auth.uid());


-- 4. Multiplayer matches (sanitized public prompts only; answer keys live in game_match_keys)
CREATE TABLE IF NOT EXISTS public.game_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code text NOT NULL UNIQUE CHECK (char_length(invite_code) BETWEEN 8 AND 24),
  host_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  learning_lang text NOT NULL CHECK (learning_lang IN ('ka', 'en', 'he')),
  explanation_lang text NOT NULL CHECK (explanation_lang IN ('ka', 'en', 'he')),
  island_id text NOT NULL DEFAULT 'welcome_island' CHECK (char_length(island_id) BETWEEN 1 AND 64),
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'countdown', 'active', 'finished', 'cancelled')),
  question_prompts jsonb NOT NULL DEFAULT '[]'::jsonb,
  question_count integer NOT NULL DEFAULT 6 CHECK (question_count BETWEEN 3 AND 15),
  max_players integer NOT NULL DEFAULT 4 CHECK (max_players BETWEEN 2 AND 4),
  countdown_started_at timestamptz NULL,
  started_at timestamptz NULL,
  finished_at timestamptz NULL,
  winner_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  rematch_from_id uuid NULL REFERENCES public.game_matches(id) ON DELETE SET NULL,
  next_match_id uuid NULL REFERENCES public.game_matches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.game_matches FROM PUBLIC, anon;
GRANT SELECT ON public.game_matches TO authenticated;
GRANT ALL ON public.game_matches TO service_role;
ALTER TABLE public.game_matches ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS game_matches_invite_code_idx
  ON public.game_matches (invite_code);
CREATE INDEX IF NOT EXISTS game_matches_status_created_idx
  ON public.game_matches (status, created_at DESC);


-- 5. Server-only answer keys for multiplayer matches (never exposed to anon/authenticated)
CREATE TABLE IF NOT EXISTS public.game_match_keys (
  match_id uuid PRIMARY KEY REFERENCES public.game_matches(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.game_match_keys FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.game_match_keys TO service_role;
ALTER TABLE public.game_match_keys ENABLE ROW LEVEL SECURITY;


-- 6. Match participants
CREATE TABLE IF NOT EXISTS public.game_match_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.game_matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 64),
  avatar_badge text NOT NULL DEFAULT 'fox_scout' CHECK (char_length(avatar_badge) BETWEEN 1 AND 48),
  is_ready boolean NOT NULL DEFAULT false,
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  correct_count integer NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  streak integer NOT NULL DEFAULT 0 CHECK (streak >= 0),
  best_streak integer NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
  answered_count integer NOT NULL DEFAULT 0 CHECK (answered_count >= 0),
  finished_at timestamptz NULL,
  reward_claimed boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, user_id)
);

REVOKE ALL ON public.game_match_players FROM PUBLIC, anon;
GRANT SELECT ON public.game_match_players TO authenticated;
GRANT ALL ON public.game_match_players TO service_role;
ALTER TABLE public.game_match_players ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS game_match_players_match_idx
  ON public.game_match_players (match_id, score DESC, joined_at ASC);
CREATE INDEX IF NOT EXISTS game_match_players_user_idx
  ON public.game_match_players (user_id, joined_at DESC);


-- 7. Immutable per-player answer log (unique per user+question prevents replay or overwriting opponents)
CREATE TABLE IF NOT EXISTS public.game_match_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.game_matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_index integer NOT NULL CHECK (question_index >= 0 AND question_index < 30),
  selected_choice text NOT NULL CHECK (char_length(selected_choice) BETWEEN 1 AND 240),
  is_correct boolean NOT NULL,
  response_ms integer NOT NULL CHECK (response_ms >= 0 AND response_ms <= 600000),
  points_awarded integer NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  answered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (match_id, user_id, question_index)
);

REVOKE ALL ON public.game_match_answers FROM PUBLIC, anon;
GRANT SELECT ON public.game_match_answers TO authenticated;
GRANT ALL ON public.game_match_answers TO service_role;
ALTER TABLE public.game_match_answers ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS game_match_answers_match_user_idx
  ON public.game_match_answers (match_id, user_id, question_index);


-- Helper function to avoid RLS recursion when checking match membership
CREATE OR REPLACE FUNCTION public.is_game_match_participant(p_match_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.game_match_players p
      WHERE p.match_id = p_match_id AND p.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.game_matches m
      WHERE m.id = p_match_id AND m.host_id = auth.uid()
    )
  );
$$;

REVOKE ALL ON FUNCTION public.is_game_match_participant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_game_match_participant(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS game_matches_select_participant ON public.game_matches;
CREATE POLICY game_matches_select_participant ON public.game_matches
  FOR SELECT TO authenticated
  USING (public.is_game_match_participant(id));

DROP POLICY IF EXISTS game_match_players_select_participant ON public.game_match_players;
CREATE POLICY game_match_players_select_participant ON public.game_match_players
  FOR SELECT TO authenticated
  USING (public.is_game_match_participant(match_id));

DROP POLICY IF EXISTS game_match_answers_select_own ON public.game_match_answers;
CREATE POLICY game_match_answers_select_own ON public.game_match_answers
  FOR SELECT TO authenticated
  USING (auth.uid() IS NOT NULL AND user_id = auth.uid());


-- Add realtime streaming for match state & live opponent scoreboards
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'game_matches'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.game_matches;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'game_match_players'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.game_match_players;
    END IF;
  END IF;
END $$;
