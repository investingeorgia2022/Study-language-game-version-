-- Read-only preflight audit for a brand-new Supabase PostgreSQL 17 project BEFORE running migrations 0000–0012.
-- Performs zero writes or schema changes.

-- 1. Confirm PostgreSQL version (17.x expected for a clean Supabase project)
SELECT current_setting('server_version') AS server_version,
       current_setting('server_version_num')::integer AS server_version_num;

-- 2. Confirm required Supabase schemas exist
SELECT expected.schema_name,
       (n.nspname IS NOT NULL) AS schema_exists
FROM (
  VALUES ('public'), ('auth'), ('storage'), ('extensions')
) AS expected(schema_name)
LEFT JOIN pg_namespace n ON n.nspname = expected.schema_name
ORDER BY expected.schema_name;

-- 3. Confirm supabase_realtime publication exists
SELECT pubname, puballtables, pubinsert, pubupdate, pubdelete
FROM pg_publication
WHERE pubname = 'supabase_realtime';

-- 4. Confirm expected Supabase roles exist
SELECT expected.rolname,
       (r.rolname IS NOT NULL) AS role_exists
FROM (
  VALUES ('anon'), ('authenticated'), ('service_role'), ('authenticator')
) AS expected(rolname)
LEFT JOIN pg_roles r ON r.rolname = expected.rolname
ORDER BY expected.rolname;

-- 5. Confirm pgcrypto and core Supabase helper functions are available
SELECT e.name, e.default_version, e.installed_version
FROM pg_available_extensions e
WHERE e.name IN ('pgcrypto', 'uuid-ossp');

SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE (n.nspname = 'auth' AND p.proname = 'uid')
   OR (n.nspname = 'storage' AND p.proname = 'foldername')
   OR (n.nspname = 'pg_catalog' AND p.proname = 'gen_random_uuid')
ORDER BY n.nspname, p.proname;

-- 6. Confirm public schema is clean (0 user tables before applying supabase/migrations/20260101000000..20260101001200)
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- 7. Inspect whether Supabase CLI migration tracking table already exists
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_schema = 'supabase_migrations' AND table_name = 'schema_migrations';
