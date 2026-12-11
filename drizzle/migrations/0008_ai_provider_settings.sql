-- Secure AI Provider Settings & Server-Verified Admin Roles
-- Rollback note:
--   DROP TABLE IF EXISTS public.ai_provider_settings;
--   DROP TABLE IF EXISTS public.app_admins;

CREATE TABLE IF NOT EXISTS public.app_admins (
  user_id uuid PRIMARY KEY,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
  granted_by uuid NULL,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.app_admins FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.app_admins TO authenticated;
GRANT ALL ON public.app_admins TO service_role;
ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_admins_self_select ON public.app_admins;
CREATE POLICY app_admins_self_select ON public.app_admins
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.ai_provider_settings (
  id text PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  provider text NOT NULL DEFAULT 'google_gemini' CHECK (provider IN ('google_gemini')),
  encrypted_api_key text NULL,
  key_hint text NULL CHECK (key_hint IS NULL OR char_length(key_hint) <= 32),
  key_updated_at timestamptz NULL,
  generation_model text NOT NULL DEFAULT 'gemini-4-hydrogen' CHECK (char_length(generation_model) BETWEEN 1 AND 120),
  transcription_model text NOT NULL DEFAULT 'gemini-3.5-transcribe' CHECK (char_length(transcription_model) BETWEEN 1 AND 120),
  last_test_status text NULL CHECK (
    last_test_status IS NULL OR last_test_status IN (
      'connected',
      'missing_credentials',
      'invalid_credentials',
      'permission_denied',
      'model_not_found',
      'rate_limited',
      'timeout',
      'provider_unavailable'
    )
  ),
  last_test_at timestamptz NULL,
  last_test_message text NULL CHECK (last_test_message IS NULL OR char_length(last_test_message) <= 500),
  last_generation_test jsonb NULL,
  last_transcription_test jsonb NULL,
  updated_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Strict server-only access: neither anon nor authenticated users may read or write this table directly.
REVOKE ALL ON public.ai_provider_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_provider_settings TO service_role;
ALTER TABLE public.ai_provider_settings ENABLE ROW LEVEL SECURITY;
