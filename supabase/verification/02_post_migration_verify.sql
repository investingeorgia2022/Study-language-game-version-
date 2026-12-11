-- Read-only post-migration verification audit for the fresh LinguaVision Supabase project.
-- Performs zero mutations. Run after applying supabase/migrations/20260101000000..20260101001700.

-- 1. Confirm all 45 expected tables exist in public and have RLS enabled
SELECT expected.table_name,
       (c.oid IS NOT NULL) AS table_exists,
       COALESCE(c.relrowsecurity, false) AS rls_enabled
FROM (
  VALUES
    ('exchange_profiles'),
    ('exchange_blocks'),
    ('exchange_matches'),
    ('exchange_messages'),
    ('exchange_reviews'),
    ('exchange_reports'),
    ('reading_circles'),
    ('reading_circle_members'),
    ('reading_circle_notes'),
    ('life_sources'),
    ('life_lessons'),
    ('life_lesson_links'),
    ('life_lesson_events'),
    ('learning_events'),
    ('learner_intelligence_profiles'),
    ('tutor_memories'),
    ('tutor_sessions'),
    ('tutor_feedback'),
    ('app_admins'),
    ('ai_provider_settings'),
    ('exchange_sessions'),
    ('exchange_session_consents'),
    ('exchange_session_notes'),
    ('exchange_feedback_reports'),
    ('exchange_shared_highlights'),
    ('exchange_audit_events'),
    ('mission_attempts'),
    ('mission_reward_claims'),
    ('mission_preferences'),
    ('language_passports'),
    ('passport_evidence_snapshots'),
    ('passport_appeals'),
    ('passport_share_links'),
    ('passport_share_access_logs'),
    ('user_preferences'),
    ('learning_courses'),
    ('user_vocabulary'),
    ('user_progress'),
    ('game_profiles'),
    ('game_progress'),
    ('game_achievements'),
    ('game_matches'),
    ('game_match_keys'),
    ('game_match_players'),
    ('game_match_answers')
) AS expected(table_name)
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = expected.table_name AND c.relkind = 'r'
ORDER BY expected.table_name;

-- 2. Confirm ZERO table privileges are held by PUBLIC or anon across all public tables (expect 0 rows)
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon')
ORDER BY table_name, grantee, privilege_type;

-- 3. Confirm server-only and read-only table privilege boundaries for authenticated
--    - ai_provider_settings: expect 0 rows for authenticated
--    - mission_reward_claims: expect SELECT only for authenticated
--    - exchange_audit_events: expect SELECT only for authenticated
--    - passport_share_access_logs: expect SELECT, DELETE only for authenticated
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
  AND table_name IN (
    'app_admins',
    'ai_provider_settings',
    'mission_reward_claims',
    'exchange_audit_events',
    'passport_evidence_snapshots',
    'passport_share_access_logs'
  )
ORDER BY table_name, privilege_type;

-- 4. Confirm column-level UPDATE restriction on reading_circle_members (only name, progress)
SELECT table_name, column_name, grantee, privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name = 'reading_circle_members'
  AND grantee = 'authenticated'
  AND privilege_type = 'UPDATE'
ORDER BY column_name;

-- 5. Confirm both private storage buckets exist and are NOT public
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('exchange-audio', 'life-sources')
ORDER BY id;

SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
ORDER BY policyname;

-- 6. Confirm all 6 realtime tables are registered in supabase_realtime
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
ORDER BY tablename;

-- 7. Confirm execute privileges on all public functions & triggers
SELECT p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef AS is_security_definer,
       p.proconfig AS function_config,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname;

-- 8. Confirm triggers attached across public tables
SELECT c.relname AS table_name,
       t.tgname AS trigger_name,
       pg_get_triggerdef(t.oid) AS trigger_def
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND NOT t.tgisinternal
ORDER BY c.relname, t.tgname;

-- 9. Confirm key foreign keys and integrity constraints
SELECT c.relname AS table_name,
       con.conname AS constraint_name,
       con.contype AS constraint_type,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND con.contype IN ('f', 'u', 'p', 'c')
ORDER BY c.relname, con.contype, con.conname;

-- 10. Confirm indexes on public tables
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
