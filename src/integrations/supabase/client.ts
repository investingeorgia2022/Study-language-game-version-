// Do not edit manually unless maintaining the client configuration.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';

function normalizeSupabaseUrl(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\/+$/, '').replace(/\/rest\/v1$/i, '').replace(/\/+$/, '') || undefined;
}

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith('sb_publishable_');
}

function decodeJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const json =
      typeof atob === 'function'
        ? atob(padded)
        : typeof Buffer !== 'undefined'
          ? Buffer.from(padded, 'base64').toString('utf8')
          : '';
    if (!json) return null;
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload?.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function isSecretSupabaseKey(value: string | undefined): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;
  const role = decodeJwtRole(trimmed);
  return role === 'service_role' || role === 'supabase_admin';
}

// The public URL can be reachable only from the browser, so server requests go to the runtime URL of the same backend.
function serverSupabaseUrl(publicUrl: string, supabaseKey: string): string | undefined {
  if (typeof window !== 'undefined' || typeof process === 'undefined') return undefined;
  const serverUrl = normalizeSupabaseUrl(process.env['SUPABASE_URL']);
  if (!serverUrl || serverUrl === publicUrl || process.env['SUPABASE_PUBLISHABLE_KEY'] !== supabaseKey) return undefined;
  return serverUrl;
}

function createSupabaseFetch(supabaseUrl: string, supabaseKey: string): typeof fetch {
  const publicUrl = supabaseUrl.replace(/\/+$/, '');
  const serverUrl = serverSupabaseUrl(publicUrl, supabaseKey);
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    // New Supabase publishable API keys are opaque strings, not bearer JWTs.
    if (isNewSupabaseApiKey(supabaseKey) && headers.get('Authorization') === `Bearer ${supabaseKey}`) {
      headers.delete('Authorization');
    }

    headers.set('apikey', supabaseKey);
    if (serverUrl) {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith(`${publicUrl}/`)) {
        const target = serverUrl + url.slice(publicUrl.length);
        const request = typeof input === 'string' || input instanceof URL ? target : new Request(target, input);
        return fetch(request, { ...init, headers });
      }
    }
    return fetch(input, { ...init, headers });
  };
}

export function createMockSupabaseClient(): ReturnType<typeof createClient<Database>> {
  const unconfiguredError = {
    message: 'Supabase is not configured in this environment. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    name: 'ConfigError',
    status: 503,
  };

  const makeQuery = (singleMode = false): Record<string, unknown> => {
    const result = { data: singleMode ? null : [], error: null };
    const promise = Promise.resolve(result);
    const chain: Record<string, unknown> = {
      then: promise.then.bind(promise),
      catch: promise.catch.bind(promise),
      finally: promise.finally.bind(promise),
      select: () => makeQuery(singleMode),
      insert: () => makeQuery(singleMode),
      update: () => makeQuery(singleMode),
      upsert: () => makeQuery(singleMode),
      delete: () => makeQuery(singleMode),
      eq: () => chain,
      neq: () => chain,
      in: () => chain,
      order: () => chain,
      limit: () => chain,
      single: () => makeQuery(true),
      maybeSingle: () => makeQuery(true),
    };
    return chain;
  };

  const makeChannel = () => {
    const ch: Record<string, unknown> = {
      on: () => ch,
      subscribe: () => ch,
      unsubscribe: async () => 'ok',
    };
    return ch;
  };

  return {
    auth: {
      initialize: async () => ({ error: null }),
      getUser: async () => ({ data: { user: null }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      getClaims: async () => ({ data: null, error: unconfiguredError }),
      onAuthStateChange: (callback?: (event: string, session: null) => void) => {
        if (typeof callback === 'function') {
          queueMicrotask(() => callback('INITIAL_SESSION', null));
        }
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signInWithOAuth: async (credentials?: { provider?: string }) => ({
        data: { provider: credentials?.provider ?? 'google', url: null },
        error: unconfiguredError,
      }),
      signInWithPassword: async () => ({ data: { user: null, session: null }, error: unconfiguredError }),
      signUp: async () => ({ data: { user: null, session: null }, error: unconfiguredError }),
      resetPasswordForEmail: async () => ({ data: {}, error: unconfiguredError }),
      updateUser: async () => ({ data: { user: null }, error: unconfiguredError }),
      setSession: async () => ({ data: { user: null, session: null }, error: unconfiguredError }),
      refreshSession: async () => ({ data: { user: null, session: null }, error: unconfiguredError }),
      exchangeCodeForSession: async () => ({ data: { user: null, session: null }, error: unconfiguredError }),
      signOut: async () => ({ error: null }),
    },
    from: () => makeQuery(false),
    rpc: async () => ({ data: null, error: unconfiguredError }),
    channel: () => makeChannel(),
    removeChannel: async () => 'ok',
    storage: {
      from: () => ({
        createSignedUrl: async () => ({ data: null, error: null }),
        upload: async () => ({ data: null, error: unconfiguredError }),
      }),
    },
  } as unknown as ReturnType<typeof createClient<Database>>;
}

export function validateSupabaseClientConfig(params: {
  supabaseUrl: string | undefined;
  supabaseKey: string | undefined;
  isProduction: boolean;
  isBrowser: boolean;
}): 'configured' | 'mock' {
  const { supabaseUrl, supabaseKey, isProduction, isBrowser } = params;

  if (!supabaseUrl || !supabaseKey) {
    const missing: string[] = [];
    if (!supabaseUrl) missing.push('VITE_SUPABASE_URL');
    if (!supabaseKey) missing.push('VITE_SUPABASE_PUBLISHABLE_KEY');

    if (isProduction) {
      const message = `[Supabase] Configuration error: missing required environment variable(s): ${missing.join(', ')}.`;
      console.error(message);
      throw new Error(message);
    }

    return 'mock';
  }

  if (isSecretSupabaseKey(supabaseKey)) {
    const message =
      '[Supabase] Configuration error: VITE_SUPABASE_PUBLISHABLE_KEY must be a public publishable (sb_publishable_...) or anon key; secret or service_role keys are forbidden in browser code.';
    if (isBrowser || isProduction) {
      console.error(message);
      throw new Error(message);
    }
  }

  return 'configured';
}

function getConfiguredSupabaseEnv() {
  const SUPABASE_URL =
    normalizeSupabaseUrl(import.meta.env['VITE_SUPABASE_URL']) ||
    (typeof process !== 'undefined' ? normalizeSupabaseUrl(process.env['SUPABASE_URL']) : undefined);
  const SUPABASE_PUBLISHABLE_KEY =
    import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY']?.trim() ||
    (typeof process !== 'undefined' ? process.env['SUPABASE_PUBLISHABLE_KEY']?.trim() : undefined);
  return { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };
}

export function isSupabaseConfigured(): boolean {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = getConfiguredSupabaseEnv();
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}

function createSupabaseClient() {
  // Use import.meta.env for client-side (Vite build-time replacement)
  // Fall back to process.env for SSR (server-side rendering)
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = getConfiguredSupabaseEnv();

  const isVitest =
    Boolean(import.meta.env['VITEST']) ||
    (typeof process !== 'undefined' && Boolean(process.env['VITEST']));
  const isProduction = Boolean(import.meta.env.PROD) && !isVitest;
  const isBrowser = typeof window !== 'undefined';

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    console.warn('[AI Studio] Supabase env vars not configured — using offline mock client.');
    return createMockSupabaseClient();
  }

  const mode = validateSupabaseClientConfig({
    supabaseUrl: SUPABASE_URL,
    supabaseKey: SUPABASE_PUBLISHABLE_KEY,
    isProduction,
    isBrowser,
  });

  if (mode === 'mock') {
    console.warn('[AI Studio] Supabase env vars not configured — using offline mock client.');
    return createMockSupabaseClient();
  }

  return createClient<Database>(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_URL!, SUPABASE_PUBLISHABLE_KEY!),
    },
    auth: {
      storage: brokeredPreviewStorage(),
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});

