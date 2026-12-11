-- Read-only supplemental security verification script for LinguaVision (0000-0014).
-- Performs zero writes or schema changes. Explicitly reports missing tables, functions,
-- triggers, constraints, Storage buckets/policies, Realtime tables, and unsafe ACLs.

-- 1. Confirm all 36 expected public tables exist, have RLS enabled, and list policy counts by command
SELECT expected.table_name,
       (c.oid IS NOT NULL) AS table_exists,
       COALESCE(c.relrowsecurity, false) AS rls_enabled,
       COALESCE(c.relforcerowsecurity, false) AS force_rls,
       COUNT(p.policyname) FILTER (WHERE p.cmd = 'SELECT') AS select_policies,
       COUNT(p.policyname) FILTER (WHERE p.cmd = 'INSERT') AS insert_policies,
       COUNT(p.policyname) FILTER (WHERE p.cmd = 'UPDATE') AS update_policies,
       COUNT(p.policyname) FILTER (WHERE p.cmd = 'DELETE') AS delete_policies,
       COUNT(p.policyname) FILTER (WHERE p.cmd = 'ALL') AS all_policies,
       (c.oid IS NULL OR NOT COALESCE(c.relrowsecurity, false)) AS is_missing_or_unprotected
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
    ('learning_courses')
) AS expected(table_name)
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = expected.table_name AND c.relkind = 'r'
LEFT JOIN pg_policies p ON p.schemaname = 'public' AND p.tablename = expected.table_name
GROUP BY expected.table_name, c.oid, c.relrowsecurity, c.relforcerowsecurity
ORDER BY expected.table_name;

-- 2. Full RLS policy inventory across all public tables + permissive/missing-check flags
SELECT tablename,
       policyname,
       permissive,
       roles,
       cmd,
       qual,
       with_check,
       (
         qual = 'true'
         OR with_check = 'true'
         OR (cmd IN ('INSERT', 'UPDATE', 'ALL') AND with_check IS NULL)
         OR NOT (roles <@ ARRAY['authenticated', 'service_role']::name[])
       ) AS needs_review
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd, policyname;

-- 3. Confirm ZERO table-level or column-level privileges are held by PUBLIC or anon in public (expect 0 rows)
SELECT 'table_privilege' AS grant_scope,
       table_name,
       NULL::text AS column_name,
       grantee,
       privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon')
UNION ALL
SELECT 'column_privilege' AS grant_scope,
       table_name,
       column_name,
       grantee,
       privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon')
ORDER BY table_name, grant_scope, column_name, grantee, privilege_type;

-- 4. Full table-level privilege matrix for authenticated across all public tables
SELECT table_name,
       string_agg(privilege_type, ', ' ORDER BY privilege_type) AS table_privileges
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
GROUP BY table_name
ORDER BY table_name;

-- 5. Confirm column-level UPDATE restrictions for authenticated (and verify no unexpected column grants remain)
--    Expected after 0014:
--      exchange_profiles: 12 mutable columns (no id, user_id, is_minor, created_at)
--      exchange_matches: status, session_started_at
--      reading_circle_members: name, progress
--      passport_share_links: label, expires_at, revoked_at
SELECT table_name,
       column_name,
       privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
  AND privilege_type = 'UPDATE'
  AND table_name IN (
    'exchange_profiles',
    'exchange_matches',
    'reading_circle_members',
    'passport_share_links'
  )
ORDER BY table_name, column_name;

-- 6. Confirm all 23 expected public functions exist, have safe search_path (pg_temp for SECURITY DEFINER),
--    and have ZERO PUBLIC EXECUTE privileges via direct pg_proc.proacl inspection
WITH expected_functions(function_name, expected_args) AS (
  VALUES
    ('exchange_is_minor', '_uid uuid'),
    ('exchange_blocked', '_a uuid, _b uuid'),
    ('exchange_in_match', '_match uuid, _uid uuid'),
    ('exchange_in_match_text', '_match text, _uid uuid'),
    ('exchange_match_guard', ''),
    ('exchange_touch_match', ''),
    ('correct_exchange_message', '_message uuid, _corrected text, _explanation text'),
    ('exchange_minor_lock', ''),
    ('exchange_quick_match', ''),
    ('exchange_ratings', '_ids uuid[]'),
    ('my_reading_circles', ''),
    ('join_reading_circle', 'code text, display_name text'),
    ('exchange_in_session', '_session uuid, _uid uuid'),
    ('exchange_session_guard', ''),
    ('exchange_audit_log', ''),
    ('exchange_message_safety_guard', ''),
    ('exchange_report_rate_limit', ''),
    ('complete_mission_and_claim_reward', '_owner_id uuid, _profile_id text, _client_attempt_id text, _mission_id text, _target_lang text, _difficulty text, _evaluation_mode text, _current_step_id text, _completed_step_ids text[], _step_states jsonb, _transcript jsonb, _hints_used integer, _retries_count integer, _score integer, _reflection_note text, _real_world_self_report jsonb, _started_at timestamp with time zone, _completed_at timestamp with time zone, _claim_period_key text, _mastery_tier text, _required_step_ids text[]'),
    ('record_passport_share_access', '_share_link_id uuid, _owner_id uuid, _outcome text, _viewer_hint text, _increment_count boolean, _accessed_at timestamp with time zone'),
    ('exchange_has_profile', '_uid uuid'),
    ('exchange_can_upload_voice_text', '_match text, _uid uuid'),
    ('exchange_can_play_voice_text', '_match text, _uid uuid'),
    ('is_reading_circle_owner', '_circle uuid, _uid uuid')
),
actual_functions AS (
  SELECT p.oid,
         p.proname AS function_name,
         pg_get_function_identity_arguments(p.oid) AS args,
         p.prosecdef AS is_security_definer,
         p.proconfig AS function_config,
         p.proacl
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
)
SELECT COALESCE(ef.function_name, af.function_name) AS function_name,
       COALESCE(ef.expected_args, af.args) AS identity_args,
       (ef.function_name IS NOT NULL) AS is_expected,
       (af.oid IS NOT NULL) AS function_exists,
       COALESCE(af.is_security_definer, false) AS is_security_definer,
       af.function_config,
       (
         af.oid IS NOT NULL
         AND (
           NOT af.is_security_definer
           OR COALESCE(array_to_string(af.function_config, ','), '') ~ 'search_path=.*pg_temp'
         )
       ) AS has_safe_search_path,
       CASE
         WHEN af.oid IS NULL THEN NULL
         ELSE (
           af.proacl IS NULL
           OR EXISTS (
             SELECT 1
             FROM pg_catalog.aclexplode(af.proacl) a
             WHERE a.grantee = 0::oid
               AND a.privilege_type = 'EXECUTE'
           )
         )
       END AS public_exec_direct_acl,
       CASE WHEN af.oid IS NULL THEN NULL ELSE has_function_privilege('anon', af.oid, 'EXECUTE') END AS anon_exec,
       CASE WHEN af.oid IS NULL THEN NULL ELSE has_function_privilege('authenticated', af.oid, 'EXECUTE') END AS auth_exec,
       CASE WHEN af.oid IS NULL THEN NULL ELSE has_function_privilege('service_role', af.oid, 'EXECUTE') END AS service_exec
FROM expected_functions ef
FULL OUTER JOIN actual_functions af
  ON af.function_name = ef.function_name
 AND af.args = ef.expected_args
ORDER BY function_name, identity_args;

-- 7. Confirm both expected Storage buckets exist and are private, and confirm all 6 storage.objects policies exist
SELECT expected.bucket_id,
       (b.id IS NOT NULL) AS bucket_exists,
       COALESCE(NOT b.public, false) AS is_private,
       b.public,
       b.file_size_limit,
       b.allowed_mime_types,
       (b.id IS NULL OR b.public IS DISTINCT FROM false) AS is_missing_or_public
FROM (
  VALUES ('exchange-audio'), ('life-sources')
) AS expected(bucket_id)
LEFT JOIN storage.buckets b ON b.id = expected.bucket_id
ORDER BY expected.bucket_id;

SELECT COALESCE(ep.policyname, p.policyname) AS policy_name,
       (ep.policyname IS NOT NULL) AS is_expected,
       (p.policyname IS NOT NULL) AS policy_exists,
       p.permissive,
       p.roles,
       p.cmd,
       p.qual,
       p.with_check
FROM (
  VALUES
    ('Match participants upload voice notes', 'INSERT'),
    ('Match participants play voice notes', 'SELECT'),
    ('life_sources_storage_select', 'SELECT'),
    ('life_sources_storage_insert', 'INSERT'),
    ('life_sources_storage_update', 'UPDATE'),
    ('life_sources_storage_delete', 'DELETE')
) AS ep(policyname, expected_cmd)
FULL OUTER JOIN pg_policies p
  ON p.schemaname = 'storage'
 AND p.tablename = 'objects'
 AND p.policyname = ep.policyname
ORDER BY policy_name;

-- 8. Confirm all 4 expected Realtime tables are present in supabase_realtime, with RLS enabled and replica identity
SELECT expected.table_name,
       (c.oid IS NOT NULL) AS table_exists,
       (pt.tablename IS NOT NULL) AS in_realtime_publication,
       COALESCE(c.relrowsecurity, false) AS rls_enabled,
       CASE c.relreplident
         WHEN 'd' THEN 'default'
         WHEN 'n' THEN 'nothing'
         WHEN 'f' THEN 'full'
         WHEN 'i' THEN 'index'
         ELSE COALESCE(c.relreplident::text, 'missing')
       END AS replica_identity,
       (c.oid IS NULL OR pt.tablename IS NULL OR NOT COALESCE(c.relrowsecurity, false)) AS is_missing_or_unsafe
FROM (
  VALUES
    ('exchange_matches'),
    ('exchange_messages'),
    ('exchange_session_consents'),
    ('exchange_sessions')
) AS expected(table_name)
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = expected.table_name AND c.relkind = 'r'
LEFT JOIN pg_publication_tables pt
  ON pt.pubname = 'supabase_realtime'
 AND pt.schemaname = 'public'
 AND pt.tablename = expected.table_name
ORDER BY expected.table_name;

-- 9. Confirm key constraints and all 12 expected triggers exist (reporting missing objects explicitly)
SELECT expected.table_name,
       expected.constraint_name,
       (con.oid IS NOT NULL) AS constraint_exists,
       pg_get_constraintdef(con.oid) AS definition
FROM (
  VALUES
    ('exchange_messages', 'exchange_messages_audio_url_chk'),
    ('learning_courses', 'learning_courses_learning_lang_explanation_lang_check'),
    ('learning_courses', 'learning_courses_owner_id_profile_id_learning_lang_key')
) AS expected(table_name, constraint_name)
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = expected.table_name AND c.relkind = 'r'
LEFT JOIN pg_constraint con ON con.conrelid = c.oid AND con.conname = expected.constraint_name
ORDER BY expected.table_name, expected.constraint_name;

SELECT expected.table_name,
       expected.trigger_name,
       (t.oid IS NOT NULL) AS trigger_exists,
       p.proname AS function_name,
       pg_get_triggerdef(t.oid) AS trigger_def
FROM (
  VALUES
    ('exchange_profiles', 'exchange_minor_lock'),
    ('exchange_matches', 'exchange_match_guard'),
    ('exchange_messages', 'exchange_touch_match'),
    ('exchange_messages', 'exchange_message_safety_guard'),
    ('exchange_sessions', 'exchange_session_guard'),
    ('exchange_reports', 'exchange_report_rate_limit'),
    ('exchange_session_consents', 'exchange_consent_audit'),
    ('exchange_sessions', 'exchange_session_audit'),
    ('exchange_feedback_reports', 'exchange_feedback_audit'),
    ('exchange_shared_highlights', 'exchange_share_audit'),
    ('exchange_blocks', 'exchange_block_audit'),
    ('exchange_reports', 'exchange_report_audit')
) AS expected(table_name, trigger_name)
LEFT JOIN pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = expected.table_name AND c.relkind = 'r'
LEFT JOIN pg_trigger t ON t.tgrelid = c.oid AND t.tgname = expected.trigger_name AND NOT t.tgisinternal
LEFT JOIN pg_proc p ON p.oid = t.tgfoid
ORDER BY expected.table_name, expected.trigger_name;

-- 10. Confirm public.exchange_minor_lock() preserves trigger, OID binding, grants, search_path,
--     bidirectional service_role/postgres/supabase_admin updates (no forced revert),
--     bidirectional authenticated/anon blocking, and fail-closed JWT claim logic (read-only)
WITH fn_ctx AS (
  SELECT p.oid AS function_oid,
         p.proname AS function_name,
         pg_get_function_identity_arguments(p.oid) AS identity_args,
         pg_get_function_result(p.oid) AS return_type,
         l.lanname AS language,
         p.prosecdef AS is_security_definer,
         p.proconfig AS function_config,
         p.proacl,
         btrim(
           regexp_replace(
             regexp_replace(
               regexp_replace(p.prosrc, '/\*.*?\*/', '', 'gs'),
               '--[^\r\n]*',
               '',
               'g'
             ),
             '\s+',
             ' ',
             'g'
           )
         ) AS norm_src,
         c.oid AS table_oid,
         t.oid AS trigger_oid,
         t.tgname AS trigger_name,
         t.tgenabled AS trigger_enabled,
         t.tgtype AS trigger_type,
         t.tgfoid AS trigger_fn_oid,
         pg_get_triggerdef(t.oid) AS trigger_def
  FROM pg_namespace n
  JOIN pg_proc p
    ON p.pronamespace = n.oid
   AND p.proname = 'exchange_minor_lock'
   AND pg_get_function_identity_arguments(p.oid) = ''
  JOIN pg_language l ON l.oid = p.prolang
  LEFT JOIN pg_class c
    ON c.relnamespace = n.oid
   AND c.relname = 'exchange_profiles'
   AND c.relkind = 'r'
  LEFT JOIN pg_trigger t
    ON t.tgrelid = c.oid
   AND t.tgname = 'exchange_minor_lock'
   AND NOT t.tgisinternal
  WHERE n.nspname = 'public'
),
checks AS (
  SELECT *,
         COALESCE(array_to_string(function_config, ','), '') ~ 'search_path=public,\s*pg_temp' AS has_expected_search_path,
         (
           proacl IS NOT NULL
           AND NOT EXISTS (
             SELECT 1
             FROM pg_catalog.aclexplode(proacl) a
             WHERE a.grantee = 0::oid
               AND a.privilege_type = 'EXECUTE'
           )
           AND NOT has_function_privilege('anon', function_oid, 'EXECUTE')
           AND NOT has_function_privilege('authenticated', function_oid, 'EXECUTE')
         ) AS has_safe_function_grants,
         (
           table_oid IS NOT NULL
           AND NOT has_table_privilege('anon', table_oid, 'UPDATE')
           AND NOT has_column_privilege('anon', table_oid, 'is_minor', 'UPDATE')
           AND NOT has_column_privilege('authenticated', table_oid, 'is_minor', 'UPDATE')
           AND has_column_privilege('service_role', table_oid, 'is_minor', 'UPDATE')
         ) AS has_safe_column_privileges,
         (
           trigger_oid IS NOT NULL
           AND trigger_fn_oid = function_oid
           AND trigger_enabled = 'O'
           AND (trigger_type & 1) <> 0   -- FOR EACH ROW
           AND (trigger_type & 2) <> 0   -- BEFORE
           AND (trigger_type & 16) <> 0  -- UPDATE
         ) AS has_valid_trigger_binding,
         (
           norm_src !~* '\mNEW\s*\.\s*is_minor\s*:='
           AND norm_src !~* '\mOLD\s*\.\s*is_minor\s+AND\s+NOT\s+NEW\s*\.\s*is_minor\M'
         ) AS no_forced_minor_revert,
         (
           norm_src ~* 'IF\s+NEW\.is_minor\s+IS\s+NOT\s+DISTINCT\s+FROM\s+OLD\.is_minor\s+THEN\s+RETURN\s+NEW;\s+END\s+IF;'
           AND norm_src ~* 'IF\s+current_user\s+NOT\s+IN\s*\(\s*''service_role''\s*,\s*''postgres''\s*,\s*''supabase_admin''\s*\)\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END\s+IF;'
           AND norm_src ~* 'BEGIN\s+v_claims_json\s*:=\s*v_claims_raw::json;\s+v_claims\s*:=\s*v_claims_raw::jsonb;\s+EXCEPTION\s+WHEN\s+OTHERS\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END;'
           AND norm_src ~* 'IF\s+jsonb_typeof\(v_claims\)\s*<>\s*''object''\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END\s+IF;'
           AND norm_src ~* 'FROM\s+json_each\(v_claims_json\)\s+WHERE\s+key\s*=\s*''role'';\s+IF\s+v_role_count\s*<>\s*1\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END\s+IF;'
           AND norm_src ~* 'IF\s+jsonb_typeof\(v_claims\s*->\s*''role''\)\s*<>\s*''string''\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END\s+IF;'
           AND norm_src ~* 'IF\s+v_json_role\s+IS\s+NULL\s+OR\s+btrim\(v_json_role\)\s*=\s*''''\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END\s+IF;'
           AND norm_src ~* 'IF\s+v_claim_role\s+IS\s+NOT\s+NULL\s+AND\s+v_claim_role\s*<>\s*v_json_role\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END\s+IF;'
           AND norm_src ~* 'IF\s+v_effective_role\s+IS\s+NOT\s+NULL\s+AND\s+v_effective_role\s*<>\s*''service_role''\s+THEN\s+RAISE\s+EXCEPTION\s+''is_minor_immutable'';\s+END\s+IF;\s+RETURN\s+NEW;\s+END\s*$'
           AND strpos(norm_src, 'NEW.is_minor IS NOT DISTINCT FROM OLD.is_minor') > 0
           AND strpos(norm_src, 'NEW.is_minor IS NOT DISTINCT FROM OLD.is_minor') < strpos(norm_src, 'current_user NOT IN')
           AND strpos(norm_src, 'current_user NOT IN') < strpos(norm_src, 'request.jwt.claims')
           AND strpos(norm_src, 'request.jwt.claims') < strpos(norm_src, 'v_effective_role <> ''service_role''')
           AND strpos(norm_src, 'v_effective_role <> ''service_role''') < strpos(norm_src, 'END IF; RETURN NEW; END')
         ) AS has_valid_fail_closed_logic
  FROM fn_ctx
)
SELECT function_oid,
       function_name,
       identity_args,
       return_type,
       language,
       is_security_definer,
       function_config,
       has_expected_search_path,
       has_safe_function_grants,
       has_safe_column_privileges,
       trigger_oid,
       trigger_name,
       trigger_enabled,
       trigger_def,
       has_valid_trigger_binding,
       no_forced_minor_revert,
       has_valid_fail_closed_logic,
       (
         return_type = 'trigger'
         AND language = 'plpgsql'
         AND NOT is_security_definer
         AND has_expected_search_path
         AND has_safe_function_grants
         AND has_safe_column_privileges
         AND has_valid_trigger_binding
         AND no_forced_minor_revert
         AND has_valid_fail_closed_logic
       ) AS all_checks_passed
FROM checks;
