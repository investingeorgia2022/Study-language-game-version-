// Server-only AI Provider Settings manager:
// - AES-256-GCM encrypted persistence in public.ai_provider_settings (via service_role)
// - Fail-closed server-side Bearer JWT + administrator role enforcement
// - Real Google Gemini API key authentication, model discovery, and per-model probing
// - Never exposes full API keys, never falls back to plaintext DB or client storage, never logs secrets.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { ApiError, GoogleGenAI, type Model } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import type { Json } from "@/integrations/supabase/types";
import {
  DEFAULT_GENERATION_MODEL,
  DEFAULT_OPENAI_GENERATION_MODEL,
  DEFAULT_TRANSCRIPTION_MODEL,
  normalizeConfiguredApiKey,
  resolveGenerationFallbackModel,
  type AccessibleGeminiModel,
  type AccessibleOpenAiModel,
  type AiAuthProbeResult,
  type AiConnectionTestResult,
  type AiCredentialSource,
  type AiDiagnosticStatus,
  type AiModelProbeResult,
  type AiPersistenceStatus,
  type AiProviderId,
  type AiProviderSettingsView,
} from "./ai-provider-settings";

const ENCRYPTION_PREFIX = "v1";
const HKDF_SALT = Buffer.from("linguavision-ai-provider-settings-v1", "utf8");
const HKDF_INFO = Buffer.from("aes-256-gcm-gemini-api-key", "utf8");
const MIN_ENCRYPTION_SECRET_LEN = 16;
const PROBE_TIMEOUT_MS = 12_000;
const GENERATION_PROBE_TIMEOUT_MS = 5_000;
const RUNTIME_CACHE_TTL_MS = 30_000;
const MAX_503_RETRIES = 2;
const DEFAULT_503_BACKOFF_BASE_MS = 150;

export type StoredGenerationProbe = AiModelProbeResult & {
  fallback?: AiModelProbeResult | null;
};

export type StoredOpenAiMeta = {
  activeProvider?: AiProviderId;
  openaiKeyHint?: string | null;
  openaiKeyUpdatedAt?: string | null;
  openaiModel?: string;
  openaiFallbackToGemini?: boolean;
  lastOpenaiTest?: {
    status: AiDiagnosticStatus | null;
    testedAt: string | null;
    message: string | null;
    generation: AiModelProbeResult | null;
  };
};

export type StoredAiProviderRecord = {
  encryptedApiKey: string | null;
  keyHint: string | null;
  keyUpdatedAt: string | null;
  generationModel: string;
  transcriptionModel: string;
  lastTestStatus: AiDiagnosticStatus | null;
  lastTestAt: string | null;
  lastTestMessage: string | null;
  lastGenerationTest: StoredGenerationProbe | null;
  lastTranscriptionTest: AiModelProbeResult | null;
  openaiMeta?: StoredOpenAiMeta | null;
  updatedBy: string | null;
  updatedAt: string;
};

export type AiProviderStoreAdapter = {
  mode: "encrypted_store" | "unconfigured";
  missingConfig: () => string[];
  load: () => Promise<StoredAiProviderRecord | null>;
  save: (record: StoredAiProviderRecord) => Promise<void>;
};

export type VerifiedAuthUser = {
  id: string;
  email: string | null;
  emailConfirmed: boolean;
  appMetadata: Record<string, unknown>;
};

export type GeminiProbeClient = {
  models: {
    list: (params?: { config?: { pageSize?: number } }) => Promise<AsyncIterable<Model> | { page?: Model[] }>;
    generateContent: (params: {
      model: string;
      contents: string;
      config?: { abortSignal?: AbortSignal };
    }) => Promise<{ text?: string | undefined }>;
  };
  interactions: {
    create: (
      params: Record<string, unknown>,
      options?: { signal?: AbortSignal },
    ) => Promise<{
      output_text?: string | undefined;
      steps?: Array<{ type?: string | undefined; content?: Array<{ type?: string | undefined; text?: string | undefined }> | undefined }> | undefined;
    }>;
  };
};

export type AiSettingsServerDeps = {
  store?: AiProviderStoreAdapter;
  encryptionSecret?: string;
  verifyUser?: (token: string) => Promise<
    | { ok: true; user: VerifiedAuthUser }
    | { ok: false; status: 401 | 503; error: "unauthorized" | "auth_unconfigured"; message: string }
  >;
  checkAdminTable?: (userId: string) => Promise<boolean>;
  countAdminRows?: () => Promise<number | null>;
  insertAdminRow?: (userId: string, note: string) => Promise<boolean>;
  bootstrapSecret?: string;
  createGeminiClient?: (apiKey: string, apiVersion: "v1" | "v1beta") => GeminiProbeClient;
  fetchOpenAi?: typeof fetch;
  fallbackModel?: string;
  retryBaseDelayMs?: number;
  now?: () => Date;
};

// ---- Encryption & Secret Redaction ----

function deriveAesKey(secret: string): Buffer {
  const clean = secret.trim();
  if (clean.length < MIN_ENCRYPTION_SECRET_LEN) {
    throw new Error("AI_SETTINGS_ENCRYPTION_KEY must be at least 16 characters");
  }
  const derived = hkdfSync("sha256", Buffer.from(clean, "utf8"), HKDF_SALT, HKDF_INFO, 32);
  return Buffer.from(derived);
}

export function getEncryptionSecret(override?: string): string {
  return (override ?? process.env["AI_SETTINGS_ENCRYPTION_KEY"] ?? "").trim();
}

export function isValidEncryptionSecret(secret: string): boolean {
  return secret.trim().length >= MIN_ENCRYPTION_SECRET_LEN;
}

export function encryptApiKey(plaintext: string, encryptionSecret: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    throw new Error("Cannot encrypt an empty API key");
  }
  const key = deriveAesKey(encryptionSecret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTION_PREFIX}:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptApiKey(payload: string, encryptionSecret: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_PREFIX) {
    throw new Error("Invalid encrypted credential envelope");
  }
  const iv = Buffer.from(parts[1]!, "base64url");
  const tag = Buffer.from(parts[2]!, "base64url");
  const ciphertext = Buffer.from(parts[3]!, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Corrupted encrypted credential envelope");
  }
  const key = deriveAesKey(encryptionSecret);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8").trim();
}

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (!trimmed) return "";
  if (trimmed.length >= 12) {
    return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
  }
  return "••••••••";
}

export function redactSensitiveText(raw: string, knownSecrets: string[] = []): string {
  let out = raw;
  for (const secret of knownSecrets) {
    const trimmed = secret.trim();
    if (trimmed.length >= 6) {
      out = out.split(trimmed).join("[REDACTED]");
    }
  }
  out = out.replace(/AIza[0-9A-Za-z_-]{8,}/g, "[REDACTED_KEY]");
  out = out.replace(/sk-(?:proj-|svcacct-)?[0-9A-Za-z_-]{8,}/g, "[REDACTED_KEY]");
  out = out.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
  out = out.replace(/([?&]key=)[^&\s]+/gi, "$1[REDACTED]");
  return out.replace(/\s+/g, " ").trim().slice(0, 320);
}

type DecryptedCredentialBundle = {
  geminiApiKey: string;
  openaiApiKey: string;
};

export function encryptCredentialBundle(
  bundle: { geminiApiKey?: string | null; openaiApiKey?: string | null },
  encryptionSecret: string,
): string | null {
  const gemini = (bundle.geminiApiKey ?? "").trim();
  const openai = (bundle.openaiApiKey ?? "").trim();
  if (!gemini && !openai) {
    return null;
  }
  if (!openai) {
    return encryptApiKey(gemini, encryptionSecret);
  }
  return encryptApiKey(
    JSON.stringify({
      __lv_bundle: 2,
      geminiApiKey: gemini || null,
      openaiApiKey: openai,
    }),
    encryptionSecret,
  );
}

export function decryptCredentialBundle(
  payload: string | null | undefined,
  encryptionSecret: string,
): DecryptedCredentialBundle {
  if (!payload) {
    return { geminiApiKey: "", openaiApiKey: "" };
  }
  const decrypted = decryptApiKey(payload, encryptionSecret);
  if (decrypted.startsWith("{")) {
    try {
      const parsed = JSON.parse(decrypted) as Record<string, unknown>;
      if (parsed && parsed["__lv_bundle"] === 2) {
        return {
          geminiApiKey: typeof parsed["geminiApiKey"] === "string" ? parsed["geminiApiKey"].trim() : "",
          openaiApiKey: typeof parsed["openaiApiKey"] === "string" ? parsed["openaiApiKey"].trim() : "",
        };
      }
    } catch {
      // Fall through and treat as raw Gemini key
    }
  }
  return { geminiApiKey: decrypted, openaiApiKey: "" };
}

// ---- Runtime Cache & Store Override ----

export type RuntimeGeminiConfigResult =
  | {
      ok: true;
      apiKey: string;
      generationModel: string;
      generationFallbackModel: string;
      transcriptionModel: string;
      source: AiCredentialSource;
    }
  | {
      ok: false;
      error: "configuration_error" | "persistence_unavailable";
      message: string;
    };

export type RuntimeAiConfigResult =
  | {
      ok: true;
      activeProvider: AiProviderId;
      gemini: {
        apiKey: string;
        generationModel: string;
        generationFallbackModel: string;
        transcriptionModel: string;
        source: AiCredentialSource;
      };
      openai: {
        apiKey: string;
        model: string;
        fallbackToGemini: boolean;
        source: AiCredentialSource;
      };
    }
  | {
      ok: false;
      error: "configuration_error" | "persistence_unavailable";
      message: string;
    };

let storeOverrideForTests: AiProviderStoreAdapter | null = null;
let runtimeAiCache: {
  expiresAt: number;
  envSignature: string;
  config: Extract<RuntimeAiConfigResult, { ok: true }>;
} | null = null;

export function invalidateRuntimeGeminiConfigCache(): void {
  runtimeAiCache = null;
}

export function setAiProviderStoreOverrideForTests(adapter: AiProviderStoreAdapter | null): void {
  storeOverrideForTests = adapter;
  invalidateRuntimeGeminiConfigCache();
}

function getSupabasePersistenceMissingConfig(encryptionSecretOverride?: string): string[] {
  const missing: string[] = [];
  if (!process.env["SUPABASE_URL"]?.trim()) missing.push("SUPABASE_URL");
  if (!process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  const enc = getEncryptionSecret(encryptionSecretOverride);
  if (!isValidEncryptionSecret(enc)) missing.push("AI_SETTINGS_ENCRYPTION_KEY");
  return missing;
}

function parseModelProbe(raw: unknown): AiModelProbeResult | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj["status"] !== "string" ||
    typeof obj["model"] !== "string" ||
    typeof obj["testedAt"] !== "string" ||
    typeof obj["message"] !== "string"
  ) {
    return null;
  }
  return {
    status: obj["status"] as AiDiagnosticStatus,
    model: obj["model"],
    testedAt: obj["testedAt"],
    message: obj["message"],
  };
}

function parseStoredGenerationProbe(raw: unknown): StoredGenerationProbe | null {
  const primary = parseModelProbe(raw);
  if (!primary) return null;
  const obj = raw as Record<string, unknown>;
  const fallback = parseModelProbe(obj["fallback"]);
  return fallback ? { ...primary, fallback } : primary;
}

function parseOpenAiMeta(raw: unknown): StoredOpenAiMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const root = raw as Record<string, unknown>;
  const meta =
    root["__openaiMeta"] && typeof root["__openaiMeta"] === "object"
      ? (root["__openaiMeta"] as Record<string, unknown>)
      : null;
  if (!meta) return null;

  const out: StoredOpenAiMeta = {};
  if (meta["activeProvider"] === "google_gemini" || meta["activeProvider"] === "openai") {
    out.activeProvider = meta["activeProvider"];
  }
  if (typeof meta["openaiKeyHint"] === "string" || meta["openaiKeyHint"] === null) {
    out.openaiKeyHint = meta["openaiKeyHint"] as string | null;
  }
  if (typeof meta["openaiKeyUpdatedAt"] === "string" || meta["openaiKeyUpdatedAt"] === null) {
    out.openaiKeyUpdatedAt = meta["openaiKeyUpdatedAt"] as string | null;
  }
  if (typeof meta["openaiModel"] === "string" && meta["openaiModel"].trim()) {
    out.openaiModel = meta["openaiModel"].trim();
  }
  if (typeof meta["openaiFallbackToGemini"] === "boolean") {
    out.openaiFallbackToGemini = meta["openaiFallbackToGemini"];
  }
  if (meta["lastOpenaiTest"] && typeof meta["lastOpenaiTest"] === "object") {
    const t = meta["lastOpenaiTest"] as Record<string, unknown>;
    out.lastOpenaiTest = {
      status: typeof t["status"] === "string" ? (t["status"] as AiDiagnosticStatus) : null,
      testedAt: typeof t["testedAt"] === "string" ? t["testedAt"] : null,
      message: typeof t["message"] === "string" ? t["message"] : null,
      generation: parseModelProbe(t["generation"]),
    };
  }
  return Object.keys(out).length > 0 ? out : null;
}

function serializeGenerationProbeWithOpenAiMeta(
  probe: StoredGenerationProbe | null,
  openaiMeta: StoredOpenAiMeta | null | undefined,
): Json | null {
  const hasMeta = Boolean(openaiMeta && Object.keys(openaiMeta).length > 0);
  if (!probe && !hasMeta) return null;
  if (probe && !hasMeta) return probe as unknown as Json;
  if (!probe && hasMeta) return { __openaiMeta: openaiMeta } as unknown as Json;
  return { ...probe, __openaiMeta: openaiMeta } as unknown as Json;
}

function createDefaultStoreAdapter(encryptionSecretOverride?: string): AiProviderStoreAdapter {
  if (storeOverrideForTests) {
    return storeOverrideForTests;
  }

  const missing = getSupabasePersistenceMissingConfig(encryptionSecretOverride);
  if (missing.length > 0) {
    return {
      mode: "unconfigured",
      missingConfig: () => missing,
      load: async () => null,
      save: async () => {
        throw new Error(`persistence_unavailable:${missing.join(",")}`);
      },
    };
  }

  return {
    mode: "encrypted_store",
    missingConfig: () => [],
    load: async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin
        .from("ai_provider_settings")
        .select("*")
        .eq("id", "global")
        .maybeSingle();
      if (error) {
        throw new Error(`db_load_failed:${error.message}`);
      }
      if (!data) return null;
      return {
        encryptedApiKey: data.encrypted_api_key,
        keyHint: data.key_hint,
        keyUpdatedAt: data.key_updated_at,
        generationModel: data.generation_model || DEFAULT_GENERATION_MODEL,
        transcriptionModel: data.transcription_model || DEFAULT_TRANSCRIPTION_MODEL,
        lastTestStatus: (data.last_test_status as AiDiagnosticStatus | null) ?? null,
        lastTestAt: data.last_test_at,
        lastTestMessage: data.last_test_message,
        lastGenerationTest: parseStoredGenerationProbe(data.last_generation_test),
        lastTranscriptionTest: parseModelProbe(data.last_transcription_test),
        openaiMeta: parseOpenAiMeta(data.last_generation_test),
        updatedBy: data.updated_by,
        updatedAt: data.updated_at,
      };
    },
    save: async (record: StoredAiProviderRecord) => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("ai_provider_settings").upsert(
        {
          id: "global",
          provider: "google_gemini",
          encrypted_api_key: record.encryptedApiKey,
          key_hint: record.keyHint,
          key_updated_at: record.keyUpdatedAt,
          generation_model: record.generationModel,
          transcription_model: record.transcriptionModel,
          last_test_status: record.lastTestStatus,
          last_test_at: record.lastTestAt,
          last_test_message: record.lastTestMessage,
          last_generation_test: serializeGenerationProbeWithOpenAiMeta(
            record.lastGenerationTest,
            record.openaiMeta,
          ),
          last_transcription_test: record.lastTranscriptionTest as unknown as Json,
          updated_by: record.updatedBy,
          updated_at: record.updatedAt,
        },
        { onConflict: "id" },
      );
      if (error) {
        throw new Error(`db_save_failed:${error.message}`);
      }
    },
  };
}

export function getPersistenceStatus(deps?: AiSettingsServerDeps): AiPersistenceStatus {
  const store = deps?.store ?? createDefaultStoreAdapter(deps?.encryptionSecret);
  const missing = store.missingConfig();
  return {
    available: store.mode === "encrypted_store" && missing.length === 0,
    mode: store.mode,
    missingConfig: missing,
  };
}

// ---- Runtime AI Resolution (called by src/lib/ai.server.ts) ----

export async function resolveRuntimeAiConfig(
  deps?: AiSettingsServerDeps,
): Promise<RuntimeAiConfigResult> {
  const envGeminiKey = normalizeConfiguredApiKey(process.env["GEMINI_API_KEY"]);
  const envGeminiModel = process.env["GEMINI_MODEL"]?.trim() || DEFAULT_GENERATION_MODEL;
  const envGeminiFallback = process.env["GEMINI_FALLBACK_MODEL"]?.trim() ?? "";
  const envGeminiTranscribe = process.env["GEMINI_TRANSCRIBE_MODEL"]?.trim() || DEFAULT_TRANSCRIPTION_MODEL;
  const envOpenAiKey = normalizeConfiguredApiKey(process.env["OPENAI_API_KEY"]);
  const envOpenAiModel = process.env["OPENAI_MODEL"]?.trim() || DEFAULT_OPENAI_GENERATION_MODEL;
  const envProvider = process.env["AI_PROVIDER"]?.trim().toLowerCase() === "openai" ? "openai" : "google_gemini";
  const envSignature = `${envProvider}|${envGeminiModel}|${envGeminiFallback}|${envGeminiTranscribe}|${envGeminiKey ? "1" : "0"}|${envOpenAiModel}|${envOpenAiKey ? "1" : "0"}`;

  const nowMs = Date.now();
  if (
    !deps?.store &&
    !deps?.encryptionSecret &&
    !deps?.fallbackModel &&
    runtimeAiCache &&
    runtimeAiCache.expiresAt > nowMs &&
    runtimeAiCache.envSignature === envSignature
  ) {
    return runtimeAiCache.config;
  }

  const store = deps?.store ?? createDefaultStoreAdapter(deps?.encryptionSecret);
  if (store.mode !== "encrypted_store") {
    const dbConfiguredOrExpected =
      Boolean(deps?.store) ||
      Boolean(process.env["SUPABASE_URL"]?.trim()) ||
      Boolean(process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim());

    if (dbConfiguredOrExpected) {
      runtimeAiCache = null;
      const missing = store.missingConfig();
      return {
        ok: false,
        error: "persistence_unavailable",
        message: `AI provider settings persistence is unavailable (${missing.join(", ") || "unconfigured"}). Refusing silent fallback to environment credentials.`,
      };
    }

    const generationFallbackModel = resolveGenerationFallbackModel(
      envGeminiModel,
      deps?.fallbackModel ?? process.env["GEMINI_FALLBACK_MODEL"],
    );
    const resolved: Extract<RuntimeAiConfigResult, { ok: true }> = {
      ok: true,
      activeProvider: envProvider,
      gemini: {
        apiKey: envGeminiKey,
        generationModel: envGeminiModel,
        generationFallbackModel,
        transcriptionModel: envGeminiTranscribe,
        source: envGeminiKey ? "environment_secret" : "none",
      },
      openai: {
        apiKey: envOpenAiKey,
        model: envOpenAiModel,
        fallbackToGemini: true,
        source: envOpenAiKey ? "environment_secret" : "none",
      },
    };
    if (!deps?.store && !deps?.encryptionSecret && !deps?.fallbackModel) {
      runtimeAiCache = { expiresAt: nowMs + RUNTIME_CACHE_TTL_MS, envSignature, config: resolved };
    }
    return resolved;
  }

  let record: StoredAiProviderRecord | null;
  try {
    record = await store.load();
  } catch (err) {
    runtimeAiCache = null;
    console.error(
      "AI provider settings database unavailable during runtime resolution",
      err instanceof Error ? err.name : "error",
    );
    return {
      ok: false,
      error: "persistence_unavailable",
      message: "AI provider settings database is unavailable; refusing silent fallback to environment credentials.",
    };
  }

  const generationModel = record?.generationModel?.trim() || envGeminiModel;
  const transcriptionModel = record?.transcriptionModel?.trim() || envGeminiTranscribe;
  const openaiModel = record?.openaiMeta?.openaiModel?.trim() || envOpenAiModel;
  const openaiFallbackToGemini = record?.openaiMeta?.openaiFallbackToGemini ?? true;
  const activeProvider: AiProviderId = record?.openaiMeta?.activeProvider ?? envProvider;

  let geminiApiKey = envGeminiKey;
  let geminiSource: AiCredentialSource = envGeminiKey ? "environment_secret" : "none";
  let openaiApiKey = envOpenAiKey;
  let openaiSource: AiCredentialSource = envOpenAiKey ? "environment_secret" : "none";

  if (record?.encryptedApiKey) {
    const encSecret = getEncryptionSecret(deps?.encryptionSecret);
    let bundle: DecryptedCredentialBundle;
    try {
      bundle = decryptCredentialBundle(record.encryptedApiKey, encSecret);
    } catch (err) {
      runtimeAiCache = null;
      console.error(
        "Failed to decrypt stored AI provider credential",
        err instanceof Error ? err.name : "error",
      );
      return {
        ok: false,
        error: "configuration_error",
        message:
          "Stored encrypted AI provider credential could not be decrypted; check AI_SETTINGS_ENCRYPTION_KEY or re-save the key in Settings.",
      };
    }
    if (!bundle.geminiApiKey && !bundle.openaiApiKey) {
      runtimeAiCache = null;
      return {
        ok: false,
        error: "configuration_error",
        message: "Stored encrypted AI provider credential decrypted to an empty value.",
      };
    }
    if (bundle.geminiApiKey) {
      geminiApiKey = bundle.geminiApiKey;
      geminiSource = "encrypted_store";
    }
    if (bundle.openaiApiKey) {
      openaiApiKey = bundle.openaiApiKey;
      openaiSource = "encrypted_store";
    }
  }

  const generationFallbackModel = resolveGenerationFallbackModel(
    generationModel,
    deps?.fallbackModel ?? process.env["GEMINI_FALLBACK_MODEL"],
  );

  const resolved: Extract<RuntimeAiConfigResult, { ok: true }> = {
    ok: true,
    activeProvider,
    gemini: {
      apiKey: geminiApiKey,
      generationModel,
      generationFallbackModel,
      transcriptionModel,
      source: geminiSource,
    },
    openai: {
      apiKey: openaiApiKey,
      model: openaiModel,
      fallbackToGemini: openaiFallbackToGemini,
      source: openaiSource,
    },
  };
  if (!deps?.store && !deps?.encryptionSecret && !deps?.fallbackModel) {
    runtimeAiCache = {
      expiresAt: nowMs + RUNTIME_CACHE_TTL_MS,
      envSignature,
      config: resolved,
    };
  }
  return resolved;
}

export async function resolveRuntimeGeminiConfig(
  deps?: AiSettingsServerDeps,
): Promise<RuntimeGeminiConfigResult> {
  const res = await resolveRuntimeAiConfig(deps);
  if (!res.ok) return res;
  return {
    ok: true,
    apiKey: res.gemini.apiKey,
    generationModel: res.gemini.generationModel,
    generationFallbackModel: res.gemini.generationFallbackModel,
    transcriptionModel: res.gemini.transcriptionModel,
    source: res.gemini.source,
  };
}

// ---- Server-Side Authentication & Admin Authorization ----

async function verifySupabaseBearerUser(token: string): Promise<
  | { ok: true; user: VerifiedAuthUser }
  | { ok: false; status: 401 | 503; error: "unauthorized" | "auth_unconfigured"; message: string }
> {
  const supabaseUrl = (process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"])
    ?.trim()
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/i, "")
    .replace(/\/+$/, "");

  const candidateKeys = Array.from(
    new Set(
      [
        process.env["SUPABASE_PUBLISHABLE_KEY"]?.trim(),
        process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim(),
        process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim(),
      ].filter((v): v is string => Boolean(v)),
    ),
  );

  if (!supabaseUrl || candidateKeys.length === 0) {
    return {
      ok: false,
      status: 503,
      error: "auth_unconfigured",
      message: "Server authentication is not configured (SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY/SUPABASE_SERVICE_ROLE_KEY are required).",
    };
  }

  let sawServerKeyError = false;

  for (const supabaseKey of candidateKeys) {
    try {
      const isNewKey = supabaseKey.startsWith("sb_publishable_") || supabaseKey.startsWith("sb_secret_");
      const supabase = createClient(supabaseUrl, supabaseKey, {
        global: {
          fetch: (input, init) => {
            const headers = new Headers(
              typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
            );
            if (init?.headers) {
              new Headers(init.headers).forEach((v, k) => headers.set(k, v));
            }
            if (isNewKey && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
              headers.delete("Authorization");
            }
            headers.set("apikey", supabaseKey);
            return fetch(input, { ...init, headers });
          },
        },
        auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      });

      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data?.user?.id) {
        const u = data.user;
        return {
          ok: true,
          user: {
            id: u.id,
            email: u.email ?? null,
            emailConfirmed: Boolean(u.email_confirmed_at || u.confirmed_at),
            appMetadata: (u.app_metadata && typeof u.app_metadata === "object"
              ? u.app_metadata
              : {}) as Record<string, unknown>,
          },
        };
      }

      const errMsg = error?.message ?? "";
      const isApiKeyRejection =
        /invalid api key|forbidden use of secret api key|no api key found/i.test(errMsg);
      if (isApiKeyRejection) {
        sawServerKeyError = true;
        continue;
      }

      return {
        ok: false,
        status: 401,
        error: "unauthorized",
        message: "Invalid or expired session token.",
      };
    } catch {
      sawServerKeyError = true;
    }
  }

  if (sawServerKeyError) {
    return {
      ok: false,
      status: 503,
      error: "auth_unconfigured",
      message: "Server Supabase API key was rejected while verifying the session. Check SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY.",
    };
  }

  return {
    ok: false,
    status: 401,
    error: "unauthorized",
    message: "Authentication verification failed.",
  };
}

async function checkSupabaseAdminTable(userId: string): Promise<boolean> {
  if (!process.env["SUPABASE_URL"]?.trim() || !process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()) {
    return false;
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("app_admins")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return false;
    return data?.role === "admin";
  } catch {
    return false;
  }
}

function parseCsvList(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function countSupabaseAdminRows(): Promise<number | null> {
  if (!process.env["SUPABASE_URL"]?.trim() || !process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()) {
    return null;
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error } = await supabaseAdmin
      .from("app_admins")
      .select("user_id", { count: "exact", head: true });
    if (error) return null;
    return typeof count === "number" ? count : null;
  } catch {
    return null;
  }
}

async function insertSupabaseAdminRow(userId: string, note: string): Promise<boolean> {
  if (!process.env["SUPABASE_URL"]?.trim() || !process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim()) {
    return false;
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("app_admins").insert({
      user_id: userId,
      role: "admin",
      granted_by: userId,
      note: note.slice(0, 200),
    });
    return !error;
  } catch {
    return false;
  }
}

function getBootstrapSecret(override?: string): string {
  return (override ?? process.env["AI_ADMIN_BOOTSTRAP_SECRET"] ?? "").trim();
}

function hasConfiguredEnvAdminAllowlist(): boolean {
  return (
    parseCsvList(process.env["AI_ADMIN_USER_IDS"]).size > 0 ||
    parseCsvList(process.env["AI_ADMIN_EMAILS"] || process.env["ADMIN_EMAILS"]).size > 0
  );
}

function safeSecretMatch(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export async function getOwnerBootstrapAvailability(
  deps?: AiSettingsServerDeps,
): Promise<boolean> {
  const secret = getBootstrapSecret(deps?.bootstrapSecret);
  if (secret.length < MIN_ENCRYPTION_SECRET_LEN) {
    return false;
  }
  if (hasConfiguredEnvAdminAllowlist()) {
    return false;
  }
  const countRows = deps?.countAdminRows ?? countSupabaseAdminRows;
  const count = await countRows();
  return count === 0;
}

export async function isVerifiedAdminUser(
  user: VerifiedAuthUser,
  deps?: AiSettingsServerDeps,
): Promise<boolean> {
  // 1. Trusted server-controlled app_metadata (never user_metadata)
  if (user.appMetadata["role"] === "admin" || user.appMetadata["is_admin"] === true) {
    return true;
  }

  // 2. Explicit server env allowlist by user ID
  const adminIds = parseCsvList(process.env["AI_ADMIN_USER_IDS"]);
  if (adminIds.has(user.id.toLowerCase())) {
    return true;
  }

  // 3. Explicit server env allowlist by verified email
  if (user.emailConfirmed && user.email) {
    const adminEmails = parseCsvList(process.env["AI_ADMIN_EMAILS"] || process.env["ADMIN_EMAILS"]);
    if (adminEmails.has(user.email.toLowerCase())) {
      return true;
    }
  }

  // 4. Database-backed app_admins table (checked via service_role on server)
  const checkTable = deps?.checkAdminTable ?? checkSupabaseAdminTable;
  return await checkTable(user.id);
}

export type AdminAuthResult =
  | { ok: true; user: VerifiedAuthUser }
  | {
      ok: false;
      status: 401 | 403 | 503;
      error: "unauthorized" | "forbidden" | "auth_unconfigured";
      message: string;
      bootstrapAvailable?: boolean;
    };

export async function authenticateBearerRequest(
  request: Request,
  deps?: AiSettingsServerDeps,
): Promise<
  | { ok: true; user: VerifiedAuthUser }
  | {
      ok: false;
      status: 401 | 503;
      error: "unauthorized" | "auth_unconfigured";
      message: string;
    }
> {
  const authHeader = request.headers.get("authorization")?.trim() ?? "";
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "unauthorized",
      message: "Authentication required.",
    };
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.split(".").length !== 3) {
    return {
      ok: false,
      status: 401,
      error: "unauthorized",
      message: "Invalid bearer token.",
    };
  }

  return deps?.verifyUser
    ? await deps.verifyUser(token)
    : await verifySupabaseBearerUser(token);
}

export async function requireAiAdmin(
  request: Request,
  deps?: AiSettingsServerDeps,
): Promise<AdminAuthResult> {
  const verified = await authenticateBearerRequest(request, deps);
  if (!verified.ok) {
    return verified;
  }

  const isAdmin = await isVerifiedAdminUser(verified.user, deps);
  if (!isAdmin) {
    const bootstrapAvailable = await getOwnerBootstrapAvailability(deps);
    return {
      ok: false,
      status: 403,
      error: "forbidden",
      message: "Administrator privileges are required to manage AI provider settings.",
      bootstrapAvailable,
    };
  }

  return { ok: true, user: verified.user };
}

export async function bootstrapOwnerAdminAccount(
  request: Request,
  submittedSecret: string,
  deps?: AiSettingsServerDeps,
): Promise<AdminAuthResult> {
  const verified = await authenticateBearerRequest(request, deps);
  if (!verified.ok) {
    return verified;
  }

  if (!verified.user.emailConfirmed) {
    return {
      ok: false,
      status: 403,
      error: "forbidden",
      message: "A verified email address is required to claim owner administrator access.",
      bootstrapAvailable: false,
    };
  }

  const expectedSecret = getBootstrapSecret(deps?.bootstrapSecret);
  if (expectedSecret.length < MIN_ENCRYPTION_SECRET_LEN) {
    return {
      ok: false,
      status: 403,
      error: "forbidden",
      message: "Owner bootstrap is not enabled on the server.",
      bootstrapAvailable: false,
    };
  }

  const available = await getOwnerBootstrapAvailability(deps);
  if (!available) {
    return {
      ok: false,
      status: 403,
      error: "forbidden",
      message: "Owner bootstrap is locked because an administrator is already configured.",
      bootstrapAvailable: false,
    };
  }

  const candidate = submittedSecret.trim();
  if (!candidate || !safeSecretMatch(candidate, expectedSecret)) {
    return {
      ok: false,
      status: 403,
      error: "forbidden",
      message: "Invalid owner bootstrap secret.",
      bootstrapAvailable: true,
    };
  }

  const insertRow = deps?.insertAdminRow ?? insertSupabaseAdminRow;
  const inserted = await insertRow(verified.user.id, "Owner bootstrap claim");
  if (!inserted) {
    return {
      ok: false,
      status: 503,
      error: "auth_unconfigured",
      message: "Could not persist administrator record. Verify SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and migration 0008_ai_provider_settings.sql.",
    };
  }

  return { ok: true, user: verified.user };
}

// ---- Gemini Diagnostic Classification & Probing ----

function defaultCreateGeminiClient(apiKey: string, apiVersion: "v1" | "v1beta"): GeminiProbeClient {
  const ai = new GoogleGenAI({
    apiKey,
    ...(apiVersion === "v1beta" ? { apiVersion: "v1beta" } : {}),
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
  return ai as unknown as GeminiProbeClient;
}

export function classifyGeminiDiagnosticsError(
  err: unknown,
  knownSecrets: string[] = [],
): { status: AiDiagnosticStatus; message: string } {
  if (err instanceof Error) {
    if (err.name === "AbortError" || err.name === "TimeoutError" || /timed?\s*out|abort/i.test(err.message)) {
      return { status: "timeout", message: "The provider request timed out before completing." };
    }
  }

  const obj = err && typeof err === "object" ? (err as Record<string, unknown>) : null;
  const httpStatus =
    err instanceof ApiError
      ? err.status
      : typeof obj?.["status"] === "number"
        ? obj["status"]
        : typeof obj?.["statusCode"] === "number"
          ? obj["statusCode"]
          : typeof obj?.["httpStatus"] === "number"
            ? obj["httpStatus"]
            : undefined;
  const code = typeof obj?.["code"] === "string" ? obj["code"] : "";
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof obj?.["message"] === "string"
        ? obj["message"]
        : "";
  const bodyStr =
    typeof obj?.["body"] === "string"
      ? obj["body"]
      : obj?.["error"] && typeof obj["error"] === "object"
        ? JSON.stringify(obj["error"])
        : "";
  const combined = `${code}\n${rawMessage}\n${bodyStr}`;

  if (
    httpStatus === 401 ||
    code === "UNAUTHENTICATED" ||
    code === "API_KEY_INVALID" ||
    /API_KEY_INVALID|API key not valid|invalid api key|UNAUTHENTICATED/i.test(combined)
  ) {
    return {
      status: "invalid_credentials",
      message: "The Google Gemini API key was rejected as invalid.",
    };
  }

  if (httpStatus === 403 || code === "PERMISSION_DENIED" || /PERMISSION_DENIED|not authorized|forbidden|disabled/i.test(combined)) {
    return {
      status: "permission_denied",
      message: "Permission denied for this API key or requested resource.",
    };
  }

  if (
    httpStatus === 404 ||
    code === "NOT_FOUND" ||
    /NOT_FOUND|model.*not found|is not found for API version|not supported for generateContent|unsupported model/i.test(
      combined,
    )
  ) {
    return {
      status: "model_not_found",
      message: "The configured model was not found or is not accessible to this API key.",
    };
  }

  if (httpStatus === 429 || code === "RESOURCE_EXHAUSTED" || /RESOURCE_EXHAUSTED|rate.?limit|quota/i.test(combined)) {
    return {
      status: "rate_limited",
      message: "Google Gemini rate limit or quota exceeded for this key.",
    };
  }

  if (httpStatus === 408 || httpStatus === 504 || code === "DEADLINE_EXCEEDED" || /DEADLINE_EXCEEDED|timed?\s*out/i.test(combined)) {
    return {
      status: "timeout",
      message: "The Google Gemini request timed out.",
    };
  }

  const safeSnippet = redactSensitiveText(rawMessage, knownSecrets);
  return {
    status: "provider_unavailable",
    message: safeSnippet
      ? `Google Gemini provider error: ${safeSnippet}`
      : "Google Gemini provider is currently unavailable.",
  };
}

function normalizeModelId(name: string): string {
  return name.replace(/^models\//, "").trim();
}

function buildMinimalSilentWavBase64(): string {
  // 0.1s of 16kHz 16-bit mono silence (3200 bytes PCM + 44-byte RIFF/WAVE header)
  const numSamples = 1600;
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes, 0);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(16_000, 24);
  buf.writeUInt32LE(32_000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  return buf.toString("base64");
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, abortCtrl: AbortController): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          abortCtrl.abort();
          const err = new Error("timeout");
          err.name = "TimeoutError";
          reject(err);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function collectModelsFromPager(pagerOrList: AsyncIterable<Model> | { page?: Model[] }): Promise<Model[]> {
  const out: Model[] = [];
  if (Symbol.asyncIterator in pagerOrList) {
    for await (const m of pagerOrList as AsyncIterable<Model>) {
      out.push(m);
      if (out.length >= 250) break;
    }
    return out;
  }
  if (Array.isArray(pagerOrList.page)) {
    return pagerOrList.page;
  }
  return out;
}

export async function listAccessibleGeminiModels(
  apiKey: string,
  deps?: AiSettingsServerDeps,
): Promise<
  | { ok: true; testedAt: string; models: AccessibleGeminiModel[] }
  | { ok: false; status: AiDiagnosticStatus; testedAt: string; message: string; models: [] }
> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      ok: false,
      status: "missing_credentials",
      testedAt,
      message: "No Gemini API key is configured.",
      models: [],
    };
  }

  const factory = deps?.createGeminiClient ?? defaultCreateGeminiClient;
  const merged = new Map<string, AccessibleGeminiModel>();
  let anySucceeded = false;
  let lastError: unknown = null;

  const baseDelayMs = deps?.retryBaseDelayMs ?? DEFAULT_503_BACKOFF_BASE_MS;

  for (const apiVersion of ["v1", "v1beta"] as const) {
    for (let attempt = 0; attempt <= MAX_503_RETRIES; attempt++) {
      const abortCtrl = new AbortController();
      try {
        const client = factory(cleanKey, apiVersion);
        const pager = await withTimeout(client.models.list({ config: { pageSize: 100 } }), PROBE_TIMEOUT_MS, abortCtrl);
        const models = await collectModelsFromPager(pager);
        anySucceeded = true;

        for (const m of models) {
          const rawName = m.name ?? "";
          const id = normalizeModelId(rawName);
          if (!id) continue;
          const actions = Array.isArray(m.supportedActions)
            ? m.supportedActions.filter((a): a is string => typeof a === "string")
            : [];
          const existing = merged.get(id);
          const combinedActions = Array.from(new Set([...(existing?.supportedActions ?? []), ...actions]));
          const combinedVersions = Array.from(new Set([...(existing?.apiVersions ?? []), apiVersion])) as (
            | "v1"
            | "v1beta"
          )[];

          const lowerId = id.toLowerCase();
          const isNonTextUtility =
            lowerId.includes("embedding") ||
            lowerId.includes("-tts") ||
            lowerId.includes("imagen") ||
            lowerId.includes("-image") ||
            lowerId.includes("lyria");
          const hasGenAction =
            combinedActions.includes("generateContent") ||
            combinedActions.includes("streamGenerateContent") ||
            combinedActions.includes("createInteraction") ||
            combinedActions.includes("bidiGenerateContent");

          const supportsGeneration =
            !isNonTextUtility && (hasGenAction || (combinedActions.length === 0 && lowerId.includes("gemini")));

          const supportsTranscription =
            lowerId.includes("transcribe") ||
            (combinedVersions.includes("v1beta") &&
              !isNonTextUtility &&
              (lowerId.includes("gemini-3") || lowerId.includes("gemini-4") || lowerId.includes("gemini-2.5")) &&
              (hasGenAction || combinedActions.length === 0));

          merged.set(id, {
            id,
            displayName: (m.displayName || existing?.displayName || id).trim(),
            description: (m.description || existing?.description || "").trim(),
            supportedActions: combinedActions,
            apiVersions: combinedVersions,
            supportsGeneration,
            supportsTranscription,
          });
        }
        break;
      } catch (err) {
        lastError = err;
        if (attempt < MAX_503_RETRIES && is503UnavailableError(err)) {
          const delayMs = baseDelayMs * Math.pow(2, attempt);
          if (delayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
          continue;
        }
        break;
      }
    }
  }

  if (!anySucceeded) {
    const classified = classifyGeminiDiagnosticsError(lastError, [cleanKey]);
    return {
      ok: false,
      status: classified.status,
      testedAt,
      message: classified.message,
      models: [],
    };
  }

  const list = Array.from(merged.values()).sort((a, b) => a.id.localeCompare(b.id));
  return { ok: true, testedAt, models: list };
}

export async function probeGeminiAuth(
  apiKey: string,
  deps?: AiSettingsServerDeps,
): Promise<AiAuthProbeResult> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      status: "missing_credentials",
      testedAt,
      message: "No Gemini API key is configured.",
    };
  }

  const factory = deps?.createGeminiClient ?? defaultCreateGeminiClient;
  const abortCtrl = new AbortController();
  try {
    const client = factory(cleanKey, "v1beta");
    const pager = await withTimeout(client.models.list({ config: { pageSize: 5 } }), PROBE_TIMEOUT_MS, abortCtrl);
    await collectModelsFromPager(pager);
    return {
      status: "connected",
      testedAt,
      message: "API key authenticated with Google Gemini.",
    };
  } catch (err) {
    const classified = classifyGeminiDiagnosticsError(err, [cleanKey]);
    return {
      status: classified.status,
      testedAt,
      message: classified.message,
    };
  }
}

function is503UnavailableError(err: unknown, depth = 0): boolean {
  const obj = err && typeof err === "object" ? (err as Record<string, unknown>) : null;
  const httpStatus =
    err instanceof ApiError
      ? err.status
      : typeof obj?.["status"] === "number"
        ? obj["status"]
        : typeof obj?.["statusCode"] === "number"
          ? obj["statusCode"]
          : typeof obj?.["httpStatus"] === "number"
            ? obj["httpStatus"]
            : undefined;
  if (httpStatus === 503) return true;
  if (httpStatus !== undefined && httpStatus >= 400 && httpStatus < 500) return false;
  const code = typeof obj?.["code"] === "string" ? obj["code"] : "";
  const msg = err instanceof Error ? err.message : typeof obj?.["message"] === "string" ? obj["message"] : "";
  if (code === "UNAVAILABLE" || /\b503\b|UNAVAILABLE|high demand/i.test(msg)) {
    return true;
  }
  if (depth < 2 && obj?.["cause"] !== undefined) {
    return is503UnavailableError(obj["cause"], depth + 1);
  }
  return false;
}

function isFallbackEligibleProbeStatus(status: AiDiagnosticStatus): boolean {
  return status === "provider_unavailable" || status === "timeout" || status === "model_not_found";
}

async function probeSingleGenerationModel(
  cleanKey: string,
  cleanModel: string,
  deps?: AiSettingsServerDeps,
): Promise<AiModelProbeResult> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const factory = deps?.createGeminiClient ?? defaultCreateGeminiClient;
  const baseDelayMs = deps?.retryBaseDelayMs ?? DEFAULT_503_BACKOFF_BASE_MS;

  for (let attempt = 0; attempt <= MAX_503_RETRIES; attempt++) {
    const abortCtrl = new AbortController();
    try {
      const client = factory(cleanKey, "v1");
      await withTimeout(
        client.models.generateContent({
          model: cleanModel,
          contents: "Reply with OK.",
          config: { abortSignal: abortCtrl.signal },
        }),
        GENERATION_PROBE_TIMEOUT_MS,
        abortCtrl,
      );
      return {
        status: "connected",
        model: cleanModel,
        testedAt: (deps?.now?.() ?? new Date()).toISOString(),
        message: `Generation model "${cleanModel}" responded to a live request.`,
      };
    } catch (err) {
      if (attempt < MAX_503_RETRIES && is503UnavailableError(err)) {
        const delayMs = baseDelayMs * Math.pow(2, attempt);
        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
        continue;
      }
      const classified = classifyGeminiDiagnosticsError(err, [cleanKey]);
      return {
        status: classified.status,
        model: cleanModel,
        testedAt: (deps?.now?.() ?? new Date()).toISOString(),
        message: classified.message,
      };
    }
  }

  return {
    status: "provider_unavailable",
    model: cleanModel,
    testedAt,
    message: "Google Gemini provider is currently unavailable.",
  };
}

export async function probeGenerationWithFallback(
  apiKey: string,
  primaryModel: string,
  fallbackModelInput?: string | null,
  deps?: AiSettingsServerDeps,
): Promise<{
  primary: AiModelProbeResult;
  fallback?: AiModelProbeResult;
  usedFallback: boolean;
  operational: boolean;
}> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const cleanKey = apiKey.trim();
  const cleanPrimary = normalizeModelId(primaryModel);
  if (!cleanKey) {
    return {
      primary: {
        status: "missing_credentials",
        model: cleanPrimary,
        testedAt,
        message: "No Gemini API key is configured.",
      },
      usedFallback: false,
      operational: false,
    };
  }

  const primary = await probeSingleGenerationModel(cleanKey, cleanPrimary, deps);
  const resolvedFallback = resolveGenerationFallbackModel(
    cleanPrimary,
    fallbackModelInput ?? deps?.fallbackModel ?? process.env["GEMINI_FALLBACK_MODEL"],
  );

  let fallback: AiModelProbeResult | undefined;
  const shouldProbeFallback =
    Boolean(resolvedFallback && resolvedFallback !== cleanPrimary) &&
    primary.status !== "invalid_credentials" &&
    primary.status !== "permission_denied";

  if (shouldProbeFallback) {
    fallback = await probeSingleGenerationModel(cleanKey, resolvedFallback, deps);
  }

  const usedFallback =
    primary.status !== "connected" &&
    isFallbackEligibleProbeStatus(primary.status) &&
    fallback?.status === "connected";
  const operational = primary.status === "connected" || usedFallback;

  return {
    primary,
    ...(fallback ? { fallback } : {}),
    usedFallback,
    operational,
  };
}

export async function probeGenerationModel(
  apiKey: string,
  model: string,
  deps?: AiSettingsServerDeps,
  opts?: { allowFallback?: boolean; fallbackModel?: string },
): Promise<AiModelProbeResult> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const cleanKey = apiKey.trim();
  const cleanModel = normalizeModelId(model);
  if (!cleanKey) {
    return {
      status: "missing_credentials",
      model: cleanModel,
      testedAt,
      message: "No Gemini API key is configured.",
    };
  }

  const primary = await probeSingleGenerationModel(cleanKey, cleanModel, deps);
  if (primary.status === "connected" || !opts?.allowFallback) {
    return primary;
  }

  if (!isFallbackEligibleProbeStatus(primary.status)) {
    return primary;
  }

  const fallbackModel = resolveGenerationFallbackModel(
    cleanModel,
    opts.fallbackModel ?? deps?.fallbackModel ?? process.env["GEMINI_FALLBACK_MODEL"],
  );
  if (!fallbackModel || fallbackModel === cleanModel) {
    return primary;
  }

  const fallback = await probeSingleGenerationModel(cleanKey, fallbackModel, deps);
  if (fallback.status === "connected") {
    return {
      status: "connected",
      model: fallbackModel,
      testedAt: fallback.testedAt,
      message: `Primary model "${cleanModel}" was unavailable (${primary.message}); fallback model "${fallbackModel}" responded to a live request.`,
    };
  }

  return primary;
}

export async function probeTranscriptionModel(
  apiKey: string,
  model: string,
  deps?: AiSettingsServerDeps,
): Promise<AiModelProbeResult> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const cleanKey = apiKey.trim();
  const cleanModel = normalizeModelId(model);
  if (!cleanKey) {
    return {
      status: "missing_credentials",
      model: cleanModel,
      testedAt,
      message: "No Gemini API key is configured.",
    };
  }

  const factory = deps?.createGeminiClient ?? defaultCreateGeminiClient;
  const abortCtrl = new AbortController();
  try {
    const audioClient = factory(cleanKey, "v1beta");
    const silentWav = buildMinimalSilentWavBase64();
    await withTimeout(
      audioClient.interactions.create(
        {
          model: cleanModel,
          store: false,
          input: [
            { type: "audio", data: silentWav, mime_type: "audio/wav" },
            { type: "text", text: "Transcribe verbatim. Return empty string if silent." },
          ],
        },
        { signal: abortCtrl.signal },
      ),
      PROBE_TIMEOUT_MS,
      abortCtrl,
    );
    return {
      status: "connected",
      model: cleanModel,
      testedAt,
      message: `Transcription model "${cleanModel}" accepted a live v1beta audio probe.`,
    };
  } catch (err) {
    const classified = classifyGeminiDiagnosticsError(err, [cleanKey]);
    return {
      status: classified.status,
      model: cleanModel,
      testedAt,
      message: classified.message,
    };
  }
}

// ---- OpenAI Diagnostic Classification, Discovery & Probing ----

export function classifyOpenAiDiagnosticsError(
  err: unknown,
  knownSecrets: string[] = [],
): { status: AiDiagnosticStatus; message: string } {
  if (err instanceof Error) {
    if (err.name === "AbortError" || err.name === "TimeoutError" || /timed?\s*out|abort/i.test(err.message)) {
      return { status: "timeout", message: "The OpenAI request timed out before completing." };
    }
  }

  const obj = err && typeof err === "object" ? (err as Record<string, unknown>) : null;
  const httpStatus =
    typeof obj?.["status"] === "number"
      ? obj["status"]
      : typeof obj?.["statusCode"] === "number"
        ? obj["statusCode"]
        : typeof obj?.["httpStatus"] === "number"
          ? obj["httpStatus"]
          : undefined;
  const code = typeof obj?.["code"] === "string" ? obj["code"] : "";
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof obj?.["message"] === "string"
        ? obj["message"]
        : "";
  const combined = `${code}\n${rawMessage}`;

  if (
    httpStatus === 401 ||
    code === "invalid_api_key" ||
    /incorrect api key|invalid api key|invalid_api_key|authentication/i.test(combined)
  ) {
    return {
      status: "invalid_credentials",
      message: "The OpenAI API key was rejected as invalid.",
    };
  }

  if (httpStatus === 403 || code === "insufficient_permissions" || /forbidden|permission|not allowed/i.test(combined)) {
    return {
      status: "permission_denied",
      message: "Permission denied for this OpenAI API key or organization.",
    };
  }

  if (httpStatus === 404 || code === "model_not_found" || /model.*does not exist|model_not_found/i.test(combined)) {
    return {
      status: "model_not_found",
      message: "The configured OpenAI model was not found or is not accessible to this API key.",
    };
  }

  if (httpStatus === 429 || code === "rate_limit_exceeded" || code === "insufficient_quota" || /rate.?limit|quota/i.test(combined)) {
    return {
      status: "rate_limited",
      message: "OpenAI rate limit or quota exceeded for this key.",
    };
  }

  if (httpStatus === 408 || httpStatus === 504 || /timed?\s*out/i.test(combined)) {
    return {
      status: "timeout",
      message: "The OpenAI request timed out.",
    };
  }

  const safeSnippet = redactSensitiveText(rawMessage, knownSecrets);
  return {
    status: "provider_unavailable",
    message: safeSnippet
      ? `OpenAI provider error: ${safeSnippet}`
      : "OpenAI provider is currently unavailable.",
  };
}

function isSuitableOpenAiChatModel(id: string): boolean {
  const lower = id.toLowerCase();
  if (
    lower.includes("embedding") ||
    lower.includes("whisper") ||
    lower.includes("dall-e") ||
    lower.includes("tts") ||
    lower.includes("moderation") ||
    lower.includes("sora") ||
    lower.includes("realtime") ||
    lower.includes("transcribe") ||
    lower.includes("-audio") ||
    lower.includes("babbage") ||
    lower.includes("davinci")
  ) {
    return false;
  }
  return (
    lower.startsWith("gpt-") ||
    lower.startsWith("chatgpt-") ||
    /^o[1-9](?:-|$)/.test(lower) ||
    lower.startsWith("ft:")
  );
}

export async function listAccessibleOpenAiModels(
  apiKey: string,
  deps?: AiSettingsServerDeps,
): Promise<
  | { ok: true; testedAt: string; models: AccessibleOpenAiModel[] }
  | { ok: false; status: AiDiagnosticStatus; testedAt: string; message: string; models: [] }
> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      ok: false,
      status: "missing_credentials",
      testedAt,
      message: "No OpenAI API key is configured.",
      models: [],
    };
  }

  const fetcher = deps?.fetchOpenAi ?? fetch;
  const abortCtrl = new AbortController();
  try {
    const res = await withTimeout(
      fetcher("https://api.openai.com/v1/models", {
        method: "GET",
        headers: { Authorization: `Bearer ${cleanKey}` },
        signal: abortCtrl.signal,
      }),
      PROBE_TIMEOUT_MS,
      abortCtrl,
    );

    const payload = (await res.json().catch(() => ({}))) as {
      data?: Array<{ id?: string; owned_by?: string; created?: number }>;
      error?: { code?: string; message?: string };
    };
    if (!res.ok) {
      const classified = classifyOpenAiDiagnosticsError(
        {
          status: res.status,
          code: payload.error?.code,
          message: payload.error?.message || `HTTP ${res.status}`,
        },
        [cleanKey],
      );
      return {
        ok: false,
        status: classified.status,
        testedAt,
        message: classified.message,
        models: [],
      };
    }

    const rawList = Array.isArray(payload.data) ? payload.data : [];
    const models: AccessibleOpenAiModel[] = rawList
      .filter((m): m is { id: string; owned_by?: string; created?: number } => Boolean(m?.id && isSuitableOpenAiChatModel(m.id)))
      .map((m) => ({
        id: m.id.trim(),
        ownedBy: (m.owned_by || "openai").trim(),
        ...(typeof m.created === "number" ? { created: m.created } : {}),
      }))
      .sort((a, b) => a.id.localeCompare(b.id));

    return { ok: true, testedAt, models };
  } catch (err) {
    const classified = classifyOpenAiDiagnosticsError(err, [cleanKey]);
    return {
      ok: false,
      status: classified.status,
      testedAt,
      message: classified.message,
      models: [],
    };
  }
}

export async function probeOpenAiAuth(
  apiKey: string,
  deps?: AiSettingsServerDeps,
): Promise<AiAuthProbeResult> {
  const listed = await listAccessibleOpenAiModels(apiKey, deps);
  if (!listed.ok) {
    return {
      status: listed.status,
      testedAt: listed.testedAt,
      message: listed.message,
    };
  }
  return {
    status: "connected",
    testedAt: listed.testedAt,
    message: "API key authenticated with OpenAI.",
  };
}

export async function probeOpenAiGenerationModel(
  apiKey: string,
  model: string,
  deps?: AiSettingsServerDeps,
): Promise<AiModelProbeResult> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const cleanKey = apiKey.trim();
  const cleanModel = model.trim() || DEFAULT_OPENAI_GENERATION_MODEL;
  if (!cleanKey) {
    return {
      status: "missing_credentials",
      model: cleanModel,
      testedAt,
      message: "No OpenAI API key is configured.",
    };
  }

  const fetcher = deps?.fetchOpenAi ?? fetch;
  const usesMaxCompletionTokens = /^(?:o[1-9]|gpt-5)/i.test(cleanModel);
  const abortCtrl = new AbortController();

  try {
    const res = await withTimeout(
      fetcher("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cleanKey}`,
        },
        body: JSON.stringify({
          model: cleanModel,
          messages: [{ role: "user", content: "Reply with OK." }],
          ...(usesMaxCompletionTokens ? { max_completion_tokens: 32 } : { max_tokens: 16 }),
        }),
        signal: abortCtrl.signal,
      }),
      GENERATION_PROBE_TIMEOUT_MS,
      abortCtrl,
    );

    const payload = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string | null } }>;
      error?: { code?: string; message?: string };
    };
    if (!res.ok) {
      const classified = classifyOpenAiDiagnosticsError(
        {
          status: res.status,
          code: payload.error?.code,
          message: payload.error?.message || `HTTP ${res.status}`,
        },
        [cleanKey],
      );
      return {
        status: classified.status,
        model: cleanModel,
        testedAt: (deps?.now?.() ?? new Date()).toISOString(),
        message: classified.message,
      };
    }

    return {
      status: "connected",
      model: cleanModel,
      testedAt: (deps?.now?.() ?? new Date()).toISOString(),
      message: `OpenAI model "${cleanModel}" responded to a live request.`,
    };
  } catch (err) {
    const classified = classifyOpenAiDiagnosticsError(err, [cleanKey]);
    return {
      status: classified.status,
      model: cleanModel,
      testedAt: (deps?.now?.() ?? new Date()).toISOString(),
      message: classified.message,
    };
  }
}

// ---- Admin Settings Service Operations ----

export async function getAdminAiProviderSettingsView(
  deps?: AiSettingsServerDeps,
): Promise<AiProviderSettingsView> {
  const persistence = getPersistenceStatus(deps);
  const store = deps?.store ?? createDefaultStoreAdapter(deps?.encryptionSecret);
  let record: StoredAiProviderRecord | null = null;
  if (store.mode === "encrypted_store") {
    try {
      record = await store.load();
    } catch {
      throw new Error("persistence_unavailable:AI provider settings database is unavailable.");
    }
  }

  const envGeminiKey = normalizeConfiguredApiKey(process.env["GEMINI_API_KEY"]);
  const envOpenAiKey = normalizeConfiguredApiKey(process.env["OPENAI_API_KEY"]);
  const envOpenAiModel = process.env["OPENAI_MODEL"]?.trim() || DEFAULT_OPENAI_GENERATION_MODEL;
  const envActiveProvider: AiProviderId =
    process.env["AI_PROVIDER"]?.trim().toLowerCase() === "openai" ? "openai" : "google_gemini";

  // Check Gemini key availability (keyHint reflects stored Gemini key when bundle is used, or raw legacy record)
  let hasStoredGeminiKey = false;
  let hasStoredOpenAiKey = Boolean(record?.openaiMeta?.openaiKeyHint);
  if (record?.encryptedApiKey) {
    const encSecret = getEncryptionSecret(deps?.encryptionSecret);
    if (isValidEncryptionSecret(encSecret)) {
      try {
        const bundle = decryptCredentialBundle(record.encryptedApiKey, encSecret);
        hasStoredGeminiKey = Boolean(bundle.geminiApiKey);
        hasStoredOpenAiKey = Boolean(bundle.openaiApiKey);
      } catch {
        hasStoredGeminiKey = Boolean(record.keyHint);
      }
    } else {
      hasStoredGeminiKey = Boolean(record.keyHint);
    }
  }

  const hasEnvKey = Boolean(envGeminiKey);
  let credentialSource: AiCredentialSource = "none";
  let maskedKey: string | null = null;
  if (hasStoredGeminiKey) {
    credentialSource = "encrypted_store";
    maskedKey = record?.keyHint || "••••••••";
  } else if (hasEnvKey) {
    credentialSource = "environment_secret";
    maskedKey = maskApiKey(envGeminiKey);
  }

  const hasEnvOpenAiKey = Boolean(envOpenAiKey);
  let openAiCredentialSource: AiCredentialSource = "none";
  let openAiMaskedKey: string | null = null;
  if (hasStoredOpenAiKey) {
    openAiCredentialSource = "encrypted_store";
    openAiMaskedKey = record?.openaiMeta?.openaiKeyHint || "••••••••";
  } else if (hasEnvOpenAiKey) {
    openAiCredentialSource = "environment_secret";
    openAiMaskedKey = maskApiKey(envOpenAiKey);
  }

  const generationModel =
    record?.generationModel?.trim() ||
    process.env["GEMINI_MODEL"]?.trim() ||
    DEFAULT_GENERATION_MODEL;
  const generationFallbackModel = resolveGenerationFallbackModel(
    generationModel,
    deps?.fallbackModel ?? process.env["GEMINI_FALLBACK_MODEL"],
  );
  const transcriptionModel =
    record?.transcriptionModel?.trim() ||
    process.env["GEMINI_TRANSCRIBE_MODEL"]?.trim() ||
    DEFAULT_TRANSCRIPTION_MODEL;

  const lastPrimaryGen = record?.lastGenerationTest ? parseModelProbe(record.lastGenerationTest) : null;
  const lastFallbackGen = record?.lastGenerationTest?.fallback
    ? parseModelProbe(record.lastGenerationTest.fallback)
    : null;
  const lastUsedFallback = Boolean(
    record?.lastTestStatus === "connected" &&
      lastPrimaryGen &&
      lastPrimaryGen.status !== "connected" &&
      isFallbackEligibleProbeStatus(lastPrimaryGen.status) &&
      lastFallbackGen?.status === "connected",
  );

  const openaiMeta = record?.openaiMeta ?? null;

  return {
    provider: "google_gemini",
    activeProvider: openaiMeta?.activeProvider ?? envActiveProvider,
    scope: "global",
    hasStoredKey: hasStoredGeminiKey,
    hasEnvKey,
    credentialSource,
    maskedKey,
    keyUpdatedAt: hasStoredGeminiKey ? (record?.keyUpdatedAt ?? null) : null,
    generationModel,
    generationFallbackModel,
    transcriptionModel,
    persistence,
    lastTest: {
      status: record?.lastTestStatus ?? null,
      testedAt: record?.lastTestAt ?? null,
      message: record?.lastTestMessage ?? null,
      generation: lastPrimaryGen,
      generationFallback: lastFallbackGen,
      usedFallback: lastUsedFallback,
      transcription: record?.lastTranscriptionTest ?? null,
    },
    openai: {
      hasStoredKey: hasStoredOpenAiKey,
      hasEnvKey: hasEnvOpenAiKey,
      credentialSource: openAiCredentialSource,
      maskedKey: openAiMaskedKey,
      keyUpdatedAt: hasStoredOpenAiKey ? (openaiMeta?.openaiKeyUpdatedAt ?? null) : null,
      model: openaiMeta?.openaiModel?.trim() || envOpenAiModel,
      fallbackToGemini: openaiMeta?.openaiFallbackToGemini ?? true,
      lastTest: {
        status: openaiMeta?.lastOpenaiTest?.status ?? null,
        testedAt: openaiMeta?.lastOpenaiTest?.testedAt ?? null,
        message: openaiMeta?.lastOpenaiTest?.message ?? null,
        generation: openaiMeta?.lastOpenaiTest?.generation ?? null,
      },
    },
  };
}

export async function resolveAdminCandidateApiKey(
  suppliedApiKey: string | undefined,
  deps?: AiSettingsServerDeps,
  provider: AiProviderId = "google_gemini",
): Promise<
  | { ok: true; apiKey: string; fromStoredOrEnv: boolean }
  | { ok: false; error: "configuration_error" | "persistence_unavailable"; message: string }
> {
  const trimmed = suppliedApiKey?.trim();
  if (trimmed) {
    return { ok: true, apiKey: trimmed, fromStoredOrEnv: false };
  }
  const runtime = await resolveRuntimeAiConfig(deps);
  if (!runtime.ok) {
    return runtime;
  }
  return {
    ok: true,
    apiKey: provider === "openai" ? runtime.openai.apiKey : runtime.gemini.apiKey,
    fromStoredOrEnv: true,
  };
}

export async function saveAdminAiProviderSettings(
  input: {
    provider?: AiProviderId | undefined;
    activeProvider?: AiProviderId | undefined;
    apiKey?: string | undefined;
    generationModel?: string | undefined;
    transcriptionModel?: string | undefined;
    verifyModelsAgainstProvider?: boolean | undefined;
    openaiApiKey?: string | undefined;
    openaiModel?: string | undefined;
    openaiFallbackToGemini?: boolean | undefined;
  },
  adminUserId: string,
  deps?: AiSettingsServerDeps,
): Promise<
  | { ok: true; settings: AiProviderSettingsView }
  | { ok: false; status: 400 | 422 | 503; error: string; message: string; diagnosticStatus?: AiDiagnosticStatus }
> {
  const persistence = getPersistenceStatus(deps);
  const store = deps?.store ?? createDefaultStoreAdapter(deps?.encryptionSecret);
  if (!persistence.available || store.mode !== "encrypted_store") {
    return {
      ok: false,
      status: 503,
      error: "persistence_unavailable",
      message: `Secure server-side persistence is not configured. Missing required server configuration: ${persistence.missingConfig.join(", ")}. Plaintext database or browser storage is disabled.`,
    };
  }

  let existing: StoredAiProviderRecord | null;
  try {
    existing = await store.load();
  } catch {
    return {
      ok: false,
      status: 503,
      error: "persistence_unavailable",
      message: "AI provider settings database is unavailable.",
    };
  }
  const encSecret = getEncryptionSecret(deps?.encryptionSecret);
  const nowIso = (deps?.now?.() ?? new Date()).toISOString();

  let existingGeminiKey = "";
  let existingOpenAiKey = "";
  if (existing?.encryptedApiKey) {
    try {
      const bundle = decryptCredentialBundle(existing.encryptedApiKey, encSecret);
      existingGeminiKey = bundle.geminiApiKey;
      existingOpenAiKey = bundle.openaiApiKey;
    } catch {
      const replacingCurrentTarget =
        (input.provider === "openai" && Boolean(input.openaiApiKey?.trim())) ||
        (input.provider !== "openai" && Boolean(input.apiKey?.trim()));
      if (!replacingCurrentTarget) {
        return {
          ok: false,
          status: 503,
          error: "configuration_error",
          message:
            "Stored encrypted API key could not be decrypted. Enter a new API key to replace it or verify AI_SETTINGS_ENCRYPTION_KEY.",
        };
      }
    }
  }

  // ---- OpenAI Save Flow ----
  if (input.provider === "openai") {
    const incomingOpenAiKey = input.openaiApiKey?.trim() || input.apiKey?.trim();
    const effectiveOpenAiKey =
      incomingOpenAiKey || existingOpenAiKey || normalizeConfiguredApiKey(process.env["OPENAI_API_KEY"]);
    const nextOpenAiModel = (
      input.openaiModel?.trim() ||
      existing?.openaiMeta?.openaiModel ||
      process.env["OPENAI_MODEL"]?.trim() ||
      DEFAULT_OPENAI_GENERATION_MODEL
    ).trim();
    const openAiModelChanged =
      nextOpenAiModel !== (existing?.openaiMeta?.openaiModel ?? DEFAULT_OPENAI_GENERATION_MODEL);

    if (effectiveOpenAiKey && (input.verifyModelsAgainstProvider || openAiModelChanged)) {
      const listed = await listAccessibleOpenAiModels(effectiveOpenAiKey, deps);
      if (!listed.ok) {
        const definitiveAuthFailure =
          listed.status === "invalid_credentials" || listed.status === "permission_denied";
        if (definitiveAuthFailure || input.verifyModelsAgainstProvider) {
          return {
            ok: false,
            status: definitiveAuthFailure ? 422 : 503,
            error: listed.status,
            diagnosticStatus: listed.status,
            message: listed.message,
          };
        }
      } else {
        const availableIds = new Set(listed.models.map((m) => m.id));
        if (!availableIds.has(nextOpenAiModel)) {
          const probe = await probeOpenAiGenerationModel(effectiveOpenAiKey, nextOpenAiModel, deps);
          const definitiveInvalid =
            probe.status === "invalid_credentials" ||
            probe.status === "permission_denied" ||
            probe.status === "model_not_found";
          if (probe.status !== "connected" && (definitiveInvalid || input.verifyModelsAgainstProvider)) {
            return {
              ok: false,
              status: 422,
              error: probe.status,
              diagnosticStatus: probe.status,
              message: `OpenAI model "${nextOpenAiModel}" is not accessible to this API key (${probe.message}).`,
            };
          }
        }
      }
    }

    const nextOpenAiKey = incomingOpenAiKey || existingOpenAiKey;
    const encryptedBundle = encryptCredentialBundle(
      { geminiApiKey: existingGeminiKey, openaiApiKey: nextOpenAiKey },
      encSecret,
    );
    const resetOpenAiTests = Boolean(incomingOpenAiKey) || openAiModelChanged;
    const prevMeta = existing?.openaiMeta ?? {};
    const nextMeta: StoredOpenAiMeta = {
      ...prevMeta,
      activeProvider: input.activeProvider ?? prevMeta.activeProvider ?? "google_gemini",
      openaiKeyHint: incomingOpenAiKey ? maskApiKey(incomingOpenAiKey) : (prevMeta.openaiKeyHint ?? null),
      openaiKeyUpdatedAt: incomingOpenAiKey ? nowIso : (prevMeta.openaiKeyUpdatedAt ?? null),
      openaiModel: nextOpenAiModel,
      openaiFallbackToGemini: input.openaiFallbackToGemini ?? prevMeta.openaiFallbackToGemini ?? true,
      ...(resetOpenAiTests
        ? {
            lastOpenaiTest: {
              status: null,
              testedAt: null,
              message: null,
              generation: null,
            },
          }
        : {}),
    };

    try {
      await store.save({
        encryptedApiKey: encryptedBundle,
        keyHint: existing?.keyHint ?? null,
        keyUpdatedAt: existing?.keyUpdatedAt ?? null,
        generationModel: existing?.generationModel ?? DEFAULT_GENERATION_MODEL,
        transcriptionModel: existing?.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL,
        lastTestStatus: existing?.lastTestStatus ?? null,
        lastTestAt: existing?.lastTestAt ?? null,
        lastTestMessage: existing?.lastTestMessage ?? null,
        lastGenerationTest: existing?.lastGenerationTest ?? null,
        lastTranscriptionTest: existing?.lastTranscriptionTest ?? null,
        openaiMeta: nextMeta,
        updatedBy: adminUserId,
        updatedAt: nowIso,
      });
    } catch {
      return {
        ok: false,
        status: 503,
        error: "persistence_unavailable",
        message: "Failed to persist AI provider settings to the database.",
      };
    }

    invalidateRuntimeGeminiConfigCache();
    return { ok: true, settings: await getAdminAiProviderSettingsView(deps) };
  }

  // ---- Google Gemini Save Flow ----
  const incomingKey = input.apiKey?.trim();
  let effectiveKeyForValidation = incomingKey ?? existingGeminiKey;
  if (!effectiveKeyForValidation && !existingGeminiKey) {
    effectiveKeyForValidation = normalizeConfiguredApiKey(process.env["GEMINI_API_KEY"]);
  }

  const genModel = normalizeModelId(
    input.generationModel ?? existing?.generationModel ?? DEFAULT_GENERATION_MODEL,
  );
  const transModel = normalizeModelId(
    input.transcriptionModel ?? existing?.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL,
  );

  const modelsChanged =
    genModel !== (existing?.generationModel ?? DEFAULT_GENERATION_MODEL) ||
    transModel !== (existing?.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL);

  if (effectiveKeyForValidation && (input.verifyModelsAgainstProvider || modelsChanged)) {
    const listed = await listAccessibleGeminiModels(effectiveKeyForValidation, deps);
    if (!listed.ok) {
      const definitiveAuthFailure =
        listed.status === "invalid_credentials" || listed.status === "permission_denied";
      if (definitiveAuthFailure || input.verifyModelsAgainstProvider) {
        return {
          ok: false,
          status: definitiveAuthFailure ? 422 : 503,
          error: listed.status,
          diagnosticStatus: listed.status,
          message: listed.message,
        };
      }
    } else {
      const availableIds = new Set(listed.models.map((m) => m.id));
      if (!availableIds.has(genModel)) {
        const genProbe = await probeGenerationModel(effectiveKeyForValidation, genModel, deps, {
          allowFallback: false,
        });
        const definitiveInvalidModel =
          genProbe.status === "invalid_credentials" ||
          genProbe.status === "permission_denied" ||
          genProbe.status === "model_not_found";
        if (genProbe.status !== "connected" && (definitiveInvalidModel || input.verifyModelsAgainstProvider)) {
          return {
            ok: false,
            status: 422,
            error: genProbe.status,
            diagnosticStatus: genProbe.status,
            message: `Generation model "${genModel}" is not accessible to this API key (${genProbe.message}).`,
          };
        }
      }
      if (!availableIds.has(transModel)) {
        const transProbe = await probeTranscriptionModel(effectiveKeyForValidation, transModel, deps);
        const definitiveInvalidModel =
          transProbe.status === "invalid_credentials" ||
          transProbe.status === "permission_denied" ||
          transProbe.status === "model_not_found";
        if (transProbe.status !== "connected" && (definitiveInvalidModel || input.verifyModelsAgainstProvider)) {
          return {
            ok: false,
            status: 422,
            error: transProbe.status,
            diagnosticStatus: transProbe.status,
            message: `Transcription model "${transModel}" is not accessible to this API key (${transProbe.message}).`,
          };
        }
      }
    }
  }

  const nextGeminiKey = incomingKey || existingGeminiKey;
  const encryptedApiKey = encryptCredentialBundle(
    { geminiApiKey: nextGeminiKey, openaiApiKey: existingOpenAiKey },
    encSecret,
  );
  let keyHint = existing?.keyHint ?? null;
  let keyUpdatedAt = existing?.keyUpdatedAt ?? null;
  let resetTests = modelsChanged;

  if (incomingKey) {
    keyHint = maskApiKey(incomingKey);
    keyUpdatedAt = nowIso;
    resetTests = true;
  }

  const nextMeta: StoredOpenAiMeta | null =
    existing?.openaiMeta || input.activeProvider || input.openaiFallbackToGemini !== undefined
      ? {
          ...(existing?.openaiMeta ?? {}),
          ...(input.activeProvider ? { activeProvider: input.activeProvider } : {}),
          ...(input.openaiFallbackToGemini !== undefined
            ? { openaiFallbackToGemini: input.openaiFallbackToGemini }
            : {}),
        }
      : null;

  const nextRecord: StoredAiProviderRecord = {
    encryptedApiKey,
    keyHint,
    keyUpdatedAt,
    generationModel: genModel,
    transcriptionModel: transModel,
    lastTestStatus: resetTests ? null : (existing?.lastTestStatus ?? null),
    lastTestAt: resetTests ? null : (existing?.lastTestAt ?? null),
    lastTestMessage: resetTests ? null : (existing?.lastTestMessage ?? null),
    lastGenerationTest: resetTests ? null : (existing?.lastGenerationTest ?? null),
    lastTranscriptionTest: resetTests ? null : (existing?.lastTranscriptionTest ?? null),
    ...(nextMeta ? { openaiMeta: nextMeta } : {}),
    updatedBy: adminUserId,
    updatedAt: nowIso,
  };

  try {
    await store.save(nextRecord);
  } catch {
    return {
      ok: false,
      status: 503,
      error: "persistence_unavailable",
      message: "Failed to persist AI provider settings to the database.",
    };
  }
  invalidateRuntimeGeminiConfigCache();

  const view = await getAdminAiProviderSettingsView(deps);
  return { ok: true, settings: view };
}

export async function clearAdminAiProviderKey(
  adminUserId: string,
  deps?: AiSettingsServerDeps,
  provider: AiProviderId = "google_gemini",
): Promise<
  | { ok: true; settings: AiProviderSettingsView }
  | { ok: false; status: 503; error: string; message: string }
> {
  const persistence = getPersistenceStatus(deps);
  const store = deps?.store ?? createDefaultStoreAdapter(deps?.encryptionSecret);
  if (!persistence.available || store.mode !== "encrypted_store") {
    return {
      ok: false,
      status: 503,
      error: "persistence_unavailable",
      message: `Secure server-side persistence is not configured. Missing: ${persistence.missingConfig.join(", ")}.`,
    };
  }

  let existing: StoredAiProviderRecord | null;
  try {
    existing = await store.load();
    const nowIso = (deps?.now?.() ?? new Date()).toISOString();
    const encSecret = getEncryptionSecret(deps?.encryptionSecret);

    let existingGeminiKey = "";
    let existingOpenAiKey = "";
    if (existing?.encryptedApiKey && isValidEncryptionSecret(encSecret)) {
      try {
        const bundle = decryptCredentialBundle(existing.encryptedApiKey, encSecret);
        existingGeminiKey = bundle.geminiApiKey;
        existingOpenAiKey = bundle.openaiApiKey;
      } catch {
        existingGeminiKey = "";
        existingOpenAiKey = "";
      }
    }

    const nextGeminiKey = provider === "google_gemini" ? "" : existingGeminiKey;
    const nextOpenAiKey = provider === "openai" ? "" : existingOpenAiKey;
    const nextEncrypted = encryptCredentialBundle(
      { geminiApiKey: nextGeminiKey, openaiApiKey: nextOpenAiKey },
      encSecret,
    );

    if (provider === "openai") {
      const prevMeta = existing?.openaiMeta ?? {};
      await store.save({
        encryptedApiKey: nextEncrypted,
        keyHint: existing?.keyHint ?? null,
        keyUpdatedAt: existing?.keyUpdatedAt ?? null,
        generationModel: existing?.generationModel ?? DEFAULT_GENERATION_MODEL,
        transcriptionModel: existing?.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL,
        lastTestStatus: existing?.lastTestStatus ?? null,
        lastTestAt: existing?.lastTestAt ?? null,
        lastTestMessage: existing?.lastTestMessage ?? null,
        lastGenerationTest: existing?.lastGenerationTest ?? null,
        lastTranscriptionTest: existing?.lastTranscriptionTest ?? null,
        openaiMeta: {
          ...prevMeta,
          openaiKeyHint: null,
          openaiKeyUpdatedAt: nowIso,
          lastOpenaiTest: {
            status: null,
            testedAt: null,
            message: null,
            generation: null,
          },
        },
        updatedBy: adminUserId,
        updatedAt: nowIso,
      });
    } else {
      await store.save({
        encryptedApiKey: nextEncrypted,
        keyHint: null,
        keyUpdatedAt: nowIso,
        generationModel: existing?.generationModel ?? DEFAULT_GENERATION_MODEL,
        transcriptionModel: existing?.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL,
        lastTestStatus: null,
        lastTestAt: null,
        lastTestMessage: null,
        lastGenerationTest: null,
        lastTranscriptionTest: null,
        ...(existing?.openaiMeta ? { openaiMeta: existing.openaiMeta } : {}),
        updatedBy: adminUserId,
        updatedAt: nowIso,
      });
    }
  } catch {
    return {
      ok: false,
      status: 503,
      error: "persistence_unavailable",
      message: "AI provider settings database is unavailable.",
    };
  }

  invalidateRuntimeGeminiConfigCache();
  const view = await getAdminAiProviderSettingsView(deps);
  return { ok: true, settings: view };
}

export async function runAdminOpenAiConnectionTest(
  input: {
    scope: "all" | "auth" | "generation" | "transcription";
    apiKey?: string | undefined;
    model?: string | undefined;
    generationModel?: string | undefined;
  },
  adminUserId: string,
  deps?: AiSettingsServerDeps,
): Promise<{ test: AiConnectionTestResult; settings: AiProviderSettingsView }> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const candidate = await resolveAdminCandidateApiKey(input.apiKey, deps, "openai");
  const currentView = await getAdminAiProviderSettingsView(deps).catch(() => null);

  if (!candidate.ok) {
    const auth: AiAuthProbeResult = {
      status: "provider_unavailable",
      testedAt,
      message: candidate.message,
    };
    const test: AiConnectionTestResult = {
      ok: false,
      provider: "openai",
      overallStatus: "provider_unavailable",
      testedAt,
      message: candidate.message,
      auth,
    };
    return {
      test,
      settings: currentView ?? (await getAdminAiProviderSettingsView(deps)),
    };
  }

  const { apiKey, fromStoredOrEnv } = candidate;
  const targetModel = (
    input.model ??
    input.generationModel ??
    currentView?.openai?.model ??
    DEFAULT_OPENAI_GENERATION_MODEL
  ).trim();

  if (!apiKey) {
    const auth: AiAuthProbeResult = {
      status: "missing_credentials",
      testedAt,
      message: "No OpenAI API key is configured.",
    };
    const test: AiConnectionTestResult = {
      ok: false,
      provider: "openai",
      overallStatus: "missing_credentials",
      testedAt,
      message: auth.message,
      auth,
    };
    await persistOpenAiTestOutcomeIfStored(test, adminUserId, deps, fromStoredOrEnv);
    return { test, settings: await getAdminAiProviderSettingsView(deps) };
  }

  const auth = await probeOpenAiAuth(apiKey, deps);
  let generation: AiModelProbeResult | undefined;

  if (input.scope === "generation") {
    generation = await probeOpenAiGenerationModel(apiKey, targetModel, deps);
  } else if (input.scope === "all" && auth.status === "connected") {
    generation = await probeOpenAiGenerationModel(apiKey, targetModel, deps);
  }

  let overallStatus: AiDiagnosticStatus = auth.status;
  let message = auth.message;
  if (input.scope === "generation" && generation) {
    overallStatus = generation.status;
    message = generation.message;
  } else if (input.scope === "all") {
    if (auth.status !== "connected") {
      overallStatus = auth.status;
      message = auth.message;
    } else if (generation && generation.status !== "connected") {
      overallStatus = generation.status;
      message = generation.message;
    } else {
      overallStatus = "connected";
      message = `Connected: OpenAI API key and model (${targetModel}) verified.`;
    }
  }

  const test: AiConnectionTestResult = {
    ok: overallStatus === "connected",
    provider: "openai",
    overallStatus,
    testedAt,
    message,
    auth,
    ...(generation ? { generation } : {}),
  };

  await persistOpenAiTestOutcomeIfStored(test, adminUserId, deps, fromStoredOrEnv);
  return { test, settings: await getAdminAiProviderSettingsView(deps) };
}

export async function runAdminGeminiConnectionTest(
  input: {
    scope: "all" | "auth" | "generation" | "transcription";
    apiKey?: string | undefined;
    generationModel?: string | undefined;
    transcriptionModel?: string | undefined;
  },
  adminUserId: string,
  deps?: AiSettingsServerDeps,
): Promise<{ test: AiConnectionTestResult; settings: AiProviderSettingsView }> {
  const testedAt = (deps?.now?.() ?? new Date()).toISOString();
  const candidate = await resolveAdminCandidateApiKey(input.apiKey, deps, "google_gemini");
  let currentView: AiProviderSettingsView;
  try {
    currentView = await getAdminAiProviderSettingsView(deps);
  } catch {
    currentView = {
      provider: "google_gemini",
      scope: "global",
      hasStoredKey: false,
      hasEnvKey: Boolean(normalizeConfiguredApiKey(process.env["GEMINI_API_KEY"])),
      credentialSource: "none",
      maskedKey: null,
      keyUpdatedAt: null,
      generationModel: normalizeModelId(input.generationModel ?? DEFAULT_GENERATION_MODEL),
      generationFallbackModel: resolveGenerationFallbackModel(
        normalizeModelId(input.generationModel ?? DEFAULT_GENERATION_MODEL),
        deps?.fallbackModel ?? process.env["GEMINI_FALLBACK_MODEL"],
      ),
      transcriptionModel: normalizeModelId(input.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL),
      persistence: { available: false, mode: "unconfigured", missingConfig: ["DATABASE_UNAVAILABLE"] },
      lastTest: { status: null, testedAt: null, message: null, generation: null, transcription: null },
    };
  }

  if (!candidate.ok) {
    const auth: AiAuthProbeResult = {
      status: "provider_unavailable",
      testedAt,
      message: candidate.message,
    };
    const test: AiConnectionTestResult = {
      ok: false,
      provider: "google_gemini",
      overallStatus: "provider_unavailable",
      testedAt,
      message: candidate.message,
      auth,
    };
    return { test, settings: currentView };
  }

  const { apiKey, fromStoredOrEnv } = candidate;
  const genModel = normalizeModelId(input.generationModel ?? currentView.generationModel);
  const genFallbackModel = resolveGenerationFallbackModel(
    genModel,
    deps?.fallbackModel ?? process.env["GEMINI_FALLBACK_MODEL"],
  );
  const transModel = normalizeModelId(input.transcriptionModel ?? currentView.transcriptionModel);

  if (!apiKey) {
    const auth: AiAuthProbeResult = {
      status: "missing_credentials",
      testedAt,
      message: "No Gemini API key is configured.",
    };
    const test: AiConnectionTestResult = {
      ok: false,
      provider: "google_gemini",
      overallStatus: "missing_credentials",
      testedAt,
      message: auth.message,
      auth,
    };
    await persistTestOutcomeIfStored(test, adminUserId, deps, fromStoredOrEnv);
    return { test, settings: await getAdminAiProviderSettingsView(deps) };
  }

  const auth = await probeGeminiAuth(apiKey, deps);
  let generation: AiModelProbeResult | undefined;
  let generationFallback: AiModelProbeResult | undefined;
  let usedFallback = false;
  let generationOperational = true;
  let transcription: AiModelProbeResult | undefined;

  if (input.scope === "generation") {
    const probed = await probeGenerationWithFallback(apiKey, genModel, genFallbackModel, deps);
    generation = probed.primary;
    generationFallback = probed.fallback;
    usedFallback = probed.usedFallback;
    generationOperational = probed.operational;
  } else if (input.scope === "transcription") {
    transcription = await probeTranscriptionModel(apiKey, transModel, deps);
  } else if (input.scope === "all") {
    if (auth.status === "connected") {
      const [genProbed, transProbed] = await Promise.all([
        probeGenerationWithFallback(apiKey, genModel, genFallbackModel, deps),
        probeTranscriptionModel(apiKey, transModel, deps),
      ]);
      generation = genProbed.primary;
      generationFallback = genProbed.fallback;
      usedFallback = genProbed.usedFallback;
      generationOperational = genProbed.operational;
      transcription = transProbed;
    }
  }

  let overallStatus: AiDiagnosticStatus = auth.status;
  let message = auth.message;
  if (input.scope === "generation" && generation) {
    if (usedFallback && generationFallback) {
      overallStatus = "connected";
      message = `Operational via fallback: primary model "${generation.model}" is unavailable (${generation.message}), while fallback model "${generationFallback.model}" responded to a live request.`;
    } else if (generationOperational) {
      overallStatus = "connected";
      message = generation.message;
    } else {
      overallStatus = generation.status;
      message = generation.message;
    }
  } else if (input.scope === "transcription" && transcription) {
    overallStatus = transcription.status;
    message = transcription.message;
  } else if (input.scope === "all") {
    if (auth.status !== "connected") {
      overallStatus = auth.status;
      message = auth.message;
    } else if (generation && !generationOperational) {
      overallStatus = generation.status;
      message = generation.message;
    } else if (transcription && transcription.status !== "connected") {
      overallStatus = transcription.status;
      message = transcription.message;
    } else if (usedFallback && generation && generationFallback) {
      overallStatus = "connected";
      message = `Operational via fallback: primary generation (${generation.model}) is unavailable, fallback generation (${generationFallback.model}) and transcription (${transModel}) verified.`;
    } else {
      overallStatus = "connected";
      message = `Connected: API key, generation (${generation?.model || genModel}), and transcription (${transModel}) verified.`;
    }
  }

  const test: AiConnectionTestResult = {
    ok: overallStatus === "connected",
    provider: "google_gemini",
    overallStatus,
    testedAt,
    message,
    auth,
    ...(generation ? { generation } : {}),
    ...(generationFallback ? { generationFallback } : {}),
    ...(usedFallback ? { usedFallback: true } : {}),
    ...(transcription ? { transcription } : {}),
  };

  await persistTestOutcomeIfStored(test, adminUserId, deps, fromStoredOrEnv);
  return { test, settings: await getAdminAiProviderSettingsView(deps) };
}

async function persistOpenAiTestOutcomeIfStored(
  test: AiConnectionTestResult,
  adminUserId: string,
  deps: AiSettingsServerDeps | undefined,
  fromStoredOrEnv: boolean,
): Promise<void> {
  if (!fromStoredOrEnv) return;
  const store = deps?.store ?? createDefaultStoreAdapter(deps?.encryptionSecret);
  if (store.mode !== "encrypted_store") return;
  try {
    const existing = await store.load();
    const prevMeta = existing?.openaiMeta ?? {};
    await store.save({
      encryptedApiKey: existing?.encryptedApiKey ?? null,
      keyHint: existing?.keyHint ?? null,
      keyUpdatedAt: existing?.keyUpdatedAt ?? null,
      generationModel: existing?.generationModel ?? DEFAULT_GENERATION_MODEL,
      transcriptionModel: existing?.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL,
      lastTestStatus: existing?.lastTestStatus ?? null,
      lastTestAt: existing?.lastTestAt ?? null,
      lastTestMessage: existing?.lastTestMessage ?? null,
      lastGenerationTest: existing?.lastGenerationTest ?? null,
      lastTranscriptionTest: existing?.lastTranscriptionTest ?? null,
      openaiMeta: {
        ...prevMeta,
        lastOpenaiTest: {
          status: test.overallStatus,
          testedAt: test.testedAt,
          message: test.message.slice(0, 480),
          generation: test.generation ?? prevMeta.lastOpenaiTest?.generation ?? null,
        },
      },
      updatedBy: adminUserId,
      updatedAt: test.testedAt,
    });
  } catch {
    // Non-fatal if saving diagnostic metadata fails
  }
}

async function persistTestOutcomeIfStored(
  test: AiConnectionTestResult,
  adminUserId: string,
  deps: AiSettingsServerDeps | undefined,
  fromStoredOrEnv: boolean,
): Promise<void> {
  if (!fromStoredOrEnv) return; // Don't overwrite stored metadata when testing an unsaved candidate key
  const store = deps?.store ?? createDefaultStoreAdapter(deps?.encryptionSecret);
  if (store.mode !== "encrypted_store") return;
  try {
    const existing = await store.load();
    const nextGenerationProbe: StoredGenerationProbe | null = test.generation
      ? {
          ...test.generation,
          ...(test.generationFallback ? { fallback: test.generationFallback } : {}),
        }
      : (existing?.lastGenerationTest ?? null);
    await store.save({
      encryptedApiKey: existing?.encryptedApiKey ?? null,
      keyHint: existing?.keyHint ?? null,
      keyUpdatedAt: existing?.keyUpdatedAt ?? null,
      generationModel: existing?.generationModel ?? DEFAULT_GENERATION_MODEL,
      transcriptionModel: existing?.transcriptionModel ?? DEFAULT_TRANSCRIPTION_MODEL,
      lastTestStatus: test.overallStatus,
      lastTestAt: test.testedAt,
      lastTestMessage: test.message.slice(0, 480),
      lastGenerationTest: nextGenerationProbe,
      lastTranscriptionTest: test.transcription ?? existing?.lastTranscriptionTest ?? null,
      ...(existing?.openaiMeta ? { openaiMeta: existing.openaiMeta } : {}),
      updatedBy: adminUserId,
      updatedAt: test.testedAt,
    });
  } catch {
    // Non-fatal if saving diagnostic metadata fails
  }
}
