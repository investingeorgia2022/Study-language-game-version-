-- Read-only SQL preflight verification script for Verified Language Passport (0012).
-- Safe to run in Supabase SQL Editor or psql: performs ZERO mutations.
-- Works safely both BEFORE 0012 is applied (prerequisite audit) and AFTER 0012 is applied (post-migration audit).

-- 1. Confirm all expected tables across migrations 0000–0012 (prerequisite + Passport)
SELECT expected.migration_tag,
       expected.table_name,
       (t.table_name IS NOT NULL) AS exists_in_public
FROM (
  VALUES
    ('0000', 'exchange_profiles'),
    ('0000', 'exchange_blocks'),
    ('0000', 'exchange_matches'),
    ('0000', 'exchange_messages'),
    ('0000', 'exchange_reviews'),
    ('0000', 'exchange_reports'),
    ('0003', 'reading_circles'),
    ('0003', 'reading_circle_members'),
    ('0003', 'reading_circle_notes'),
    ('0005', 'life_sources'),
    ('0005', 'life_lessons'),
    ('0005', 'life_lesson_links'),
    ('0005', 'life_lesson_events'),
    ('0006', 'learning_events'),
    ('0006', 'learner_intelligence_profiles'),
    ('0007', 'tutor_memories'),
    ('0007', 'tutor_sessions'),
    ('0007', 'tutor_feedback'),
    ('0008', 'app_admins'),
    ('0008', 'ai_provider_settings'),
    ('0009', 'exchange_sessions'),
    ('0009', 'exchange_session_consents'),
    ('0009', 'exchange_session_notes'),
    ('0009', 'exchange_feedback_reports'),
    ('0009', 'exchange_shared_highlights'),
    ('0009', 'exchange_audit_events'),
    ('0010', 'mission_attempts'),
    ('0010', 'mission_reward_claims'),
    ('0010', 'mission_preferences'),
    ('0012', 'language_passports'),
    ('0012', 'passport_evidence_snapshots'),
    ('0012', 'passport_appeals'),
    ('0012', 'passport_share_links'),
    ('0012', 'passport_share_access_logs')
) AS expected(migration_tag, table_name)
LEFT JOIN information_schema.tables t
  ON t.table_schema = 'public' AND t.table_name = expected.table_name
ORDER BY expected.migration_tag, expected.table_name;

-- 2. Confirm prerequisite schema additions (0009 columns on exchange_profiles) and all Passport columns
SELECT c.table_name,
       c.column_name,
       c.data_type,
       c.is_nullable,
       c.column_default
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND (
    (c.table_name = 'exchange_profiles' AND c.column_name IN ('timezone', 'availability_note', 'accepts_unsolicited'))
    OR c.table_name IN (
      'language_passports',
      'passport_evidence_snapshots',
      'passport_appeals',
      'passport_share_links',
      'passport_share_access_logs'
    )
  )
ORDER BY c.table_name, c.ordinal_position;

-- 3. Confirm required PostgreSQL extensions (pgcrypto, etc.) & core auth/crypto functions
SELECT extname, extversion
FROM pg_extension
ORDER BY extname;

SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef AS is_security_definer
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE (n.nspname = 'pg_catalog' AND p.proname = 'gen_random_uuid')
   OR (n.nspname IN ('public', 'extensions') AND p.proname IN ('gen_random_uuid', 'gen_random_bytes'))
   OR (n.nspname = 'auth' AND p.proname = 'uid')
   OR (
     n.nspname = 'public' AND p.proname IN (
       'exchange_is_minor',
       'exchange_blocked',
       'exchange_in_match',
       'exchange_match_guard',
       'exchange_touch_match',
       'my_reading_circles',
       'join_reading_circle',
       'exchange_in_session',
       'complete_mission_and_claim_reward',
       'record_passport_share_access'
     )
   )
ORDER BY n.nspname, p.proname;

-- 4. Confirm expected Supabase database roles exist
SELECT expected.rolname,
       (r.rolname IS NOT NULL) AS role_exists
FROM (
  VALUES ('anon'), ('authenticated'), ('service_role'), ('authenticator')
) AS expected(rolname)
LEFT JOIN pg_roles r ON r.rolname = expected.rolname
ORDER BY expected.rolname;

-- 5. Confirm Row Level Security (RLS) is enabled on all 5 Passport tables
SELECT c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'language_passports',
    'passport_evidence_snapshots',
    'passport_appeals',
    'passport_share_links',
    'passport_share_access_logs'
  )
ORDER BY c.relname;

-- 6. Confirm anonymous / PUBLIC roles have zero privileges on any Passport table
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon')
  AND table_name IN (
    'language_passports',
    'passport_evidence_snapshots',
    'passport_appeals',
    'passport_share_links',
    'passport_share_access_logs'
  )
ORDER BY table_name, grantee, privilege_type;

-- 7. Inspect effective grants for authenticated and service_role across Passport tables
SELECT table_name, grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee IN ('authenticated', 'service_role')
  AND table_name IN (
    'language_passports',
    'passport_evidence_snapshots',
    'passport_appeals',
    'passport_share_links',
    'passport_share_access_logs'
  )
ORDER BY table_name, grantee, privilege_type;

-- 8. Confirm all expected RLS policies and non-null owner_id auth.uid() checks exist
SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'language_passports',
    'passport_evidence_snapshots',
    'passport_appeals',
    'passport_share_links',
    'passport_share_access_logs'
  )
ORDER BY tablename, cmd, policyname;

-- 9. Confirm required CHECK / UNIQUE / PRIMARY KEY constraints on Passport tables & 0011 mission_reward_claims
--    (Uses pg_class + pg_namespace join so result never depends on search_path formatting.)
SELECT c.relname AS table_name,
       con.conname AS constraint_name,
       con.contype AS constraint_type,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'mission_reward_claims',
    'language_passports',
    'passport_evidence_snapshots',
    'passport_appeals',
    'passport_share_links',
    'passport_share_access_logs'
  )
ORDER BY c.relname, con.contype, con.conname;

-- 10. Confirm foreign keys on Passport tables and 0011 mission_reward_claims
SELECT c.relname AS table_name,
       con.conname AS fk_name,
       ref_c.relname AS referenced_table,
       con.confdeltype AS on_delete_code,
       pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_class ref_c ON ref_c.oid = con.confrelid
WHERE n.nspname = 'public'
  AND con.contype = 'f'
  AND c.relname IN (
    'mission_reward_claims',
    'language_passports',
    'passport_evidence_snapshots',
    'passport_appeals',
    'passport_share_links',
    'passport_share_access_logs'
  )
ORDER BY c.relname, con.conname;

-- 11. Confirm indexes required for owner lookups, timeline ordering, expiry checks, and 0001/0011 prerequisites
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND (
    tablename IN (
      'language_passports',
      'passport_evidence_snapshots',
      'passport_appeals',
      'passport_share_links',
      'passport_share_access_logs'
    )
    OR indexname IN ('exchange_reports_match_id_idx', 'mission_reward_claims_lookup_idx')
  )
ORDER BY tablename, indexname;

-- 12. Confirm atomic RPC public.record_passport_share_access (SECURITY DEFINER + service_role-only EXECUTE)
--     Guards role checks with pg_roles so query stays safe on any PostgreSQL instance.
SELECT p.proname,
       p.prosecdef AS is_security_definer,
       p.proconfig AS function_config,
       CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
            THEN has_function_privilege('anon', p.oid, 'EXECUTE')
       END AS anon_can_execute,
       CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
            THEN has_function_privilege('authenticated', p.oid, 'EXECUTE')
       END AS authenticated_can_execute,
       CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
            THEN has_function_privilege('service_role', p.oid, 'EXECUTE')
       END AS service_role_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('record_passport_share_access', 'complete_mission_and_claim_reward')
ORDER BY p.proname;

-- 13. Inspect migration ledger tables without failing if a ledger schema is absent
SELECT table_schema, table_name
FROM information_schema.tables
WHERE (table_schema = 'supabase_migrations' AND table_name = 'schema_migrations')
   OR (table_schema = 'drizzle' AND table_name = '__drizzle_migrations')
ORDER BY table_schema, table_name;

-- If supabase_migrations.schema_migrations exists above, run manually (read-only):
--   SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
-- If drizzle.__drizzle_migrations exists above, run manually (read-only):
--   SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at;
