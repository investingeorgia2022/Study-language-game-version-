// Client-safe types, defaults, and Zod validation schemas for AI Provider Settings.
// Contains zero server secrets, zero @google/genai imports, and zero hardcoded model availability claims.
import { z } from "zod";

export type AiProviderId = "google_gemini" | "openai";

const PLACEHOLDER_API_KEY_RE =
  /^(?:(?:my|your|sample|example|demo|placeholder|dummy|fake|insert|replace|enter)[_-]?(?:google[_-]?)?(?:gemini|openai)?[_-]?(?:api)?[_-]?key(?:[_-]?here)?|(?:gemini|openai)[_-]api[_-]key(?:[_-]?here)?|replace[_-]?me|change[_-]?me|todo|unset|none|null|undefined)$/i;

export function normalizeConfiguredApiKey(raw: string | undefined | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || PLACEHOLDER_API_KEY_RE.test(trimmed)) {
    return "";
  }
  return trimmed;
}

export const DEFAULT_GENERATION_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GENERATION_FALLBACK_MODEL = "gemini-4-hydrogen";
export const DEFAULT_TRANSCRIPTION_MODEL = "gemini-3.5-transcribe";
export const RECOMMENDED_GENERATION_MODELS = [
  DEFAULT_GENERATION_MODEL,
  DEFAULT_GENERATION_FALLBACK_MODEL,
] as const;

export const DEFAULT_OPENAI_GENERATION_MODEL = "gpt-4o-mini";
export const RECOMMENDED_OPENAI_MODELS = [
  "gpt-4o-mini",
  "gpt-4o",
  "gpt-4.1-mini",
  "gpt-4.1",
] as const;

export function resolveGenerationFallbackModel(
  primaryModel: string,
  configuredFallback?: string | null,
): string {
  const cleanPrimary = primaryModel.replace(/^models\//, "").trim();
  const explicit = configuredFallback?.replace(/^models\//, "").trim();
  if (explicit && explicit !== cleanPrimary) {
    return explicit;
  }
  if (cleanPrimary !== DEFAULT_GENERATION_MODEL) {
    return DEFAULT_GENERATION_MODEL;
  }
  return DEFAULT_GENERATION_FALLBACK_MODEL;
}

export const AI_DIAGNOSTIC_STATUSES = [
  "connected",
  "missing_credentials",
  "invalid_credentials",
  "permission_denied",
  "model_not_found",
  "rate_limited",
  "timeout",
  "provider_unavailable",
] as const;

export type AiDiagnosticStatus = (typeof AI_DIAGNOSTIC_STATUSES)[number];

export type AiCredentialSource = "encrypted_store" | "environment_secret" | "none";

export type AiModelProbeResult = {
  status: AiDiagnosticStatus;
  model: string;
  testedAt: string;
  message: string;
};

export type AiAuthProbeResult = {
  status: AiDiagnosticStatus;
  testedAt: string;
  message: string;
};

export type AiConnectionTestResult = {
  ok: boolean;
  provider?: AiProviderId;
  overallStatus: AiDiagnosticStatus;
  testedAt: string;
  message: string;
  auth: AiAuthProbeResult;
  generation?: AiModelProbeResult;
  generationFallback?: AiModelProbeResult;
  usedFallback?: boolean;
  transcription?: AiModelProbeResult;
};

export type AccessibleGeminiModel = {
  id: string;
  displayName: string;
  description: string;
  supportedActions: string[];
  apiVersions: ("v1" | "v1beta")[];
  supportsGeneration: boolean;
  supportsTranscription: boolean;
};

export type AccessibleOpenAiModel = {
  id: string;
  ownedBy: string;
  created?: number;
};

export type AiPersistenceStatus = {
  available: boolean;
  mode: "encrypted_store" | "unconfigured";
  missingConfig: string[];
};

export type OpenAiProviderSettingsView = {
  hasStoredKey: boolean;
  hasEnvKey: boolean;
  credentialSource: AiCredentialSource;
  maskedKey: string | null;
  keyUpdatedAt: string | null;
  model: string;
  fallbackToGemini: boolean;
  lastTest: {
    status: AiDiagnosticStatus | null;
    testedAt: string | null;
    message: string | null;
    generation: AiModelProbeResult | null;
  };
};

export type AiProviderSettingsView = {
  provider: "google_gemini";
  activeProvider?: AiProviderId;
  scope: "global";
  hasStoredKey: boolean;
  hasEnvKey: boolean;
  credentialSource: AiCredentialSource;
  maskedKey: string | null;
  keyUpdatedAt: string | null;
  generationModel: string;
  generationFallbackModel?: string;
  transcriptionModel: string;
  persistence: AiPersistenceStatus;
  lastTest: {
    status: AiDiagnosticStatus | null;
    testedAt: string | null;
    message: string | null;
    generation: AiModelProbeResult | null;
    generationFallback?: AiModelProbeResult | null;
    usedFallback?: boolean;
    transcription: AiModelProbeResult | null;
  };
  openai?: OpenAiProviderSettingsView;
};

export const modelIdSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-zA-Z0-9._:/-]+$/, "Invalid model identifier");

export const optionalApiKeyInputSchema = z
  .string()
  .trim()
  .min(12)
  .max(256)
  .regex(/^[\x21-\x7E]+$/, "Invalid API key format")
  .optional();

export const saveAiProviderSettingsSchema = z
  .object({
    provider: z.enum(["google_gemini", "openai"]).optional(),
    activeProvider: z.enum(["google_gemini", "openai"]).optional(),
    apiKey: optionalApiKeyInputSchema,
    generationModel: modelIdSchema.optional(),
    transcriptionModel: modelIdSchema.optional(),
    verifyModelsAgainstProvider: z.boolean().optional(),
    openaiApiKey: optionalApiKeyInputSchema,
    openaiModel: modelIdSchema.optional(),
    openaiFallbackToGemini: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.provider !== "openai") {
      if (!val.generationModel) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["generationModel"],
          message: "generationModel is required",
        });
      }
      if (!val.transcriptionModel) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["transcriptionModel"],
          message: "transcriptionModel is required",
        });
      }
    } else if (!val.openaiModel && !val.openaiApiKey && !val.activeProvider && val.openaiFallbackToGemini === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["openaiModel"],
        message: "openaiModel or OpenAI setting is required",
      });
    }
  });

export const testAiProviderSchema = z.object({
  provider: z.enum(["google_gemini", "openai"]).default("google_gemini"),
  scope: z.enum(["all", "auth", "generation", "transcription"]).default("all"),
  apiKey: optionalApiKeyInputSchema,
  generationModel: modelIdSchema.optional(),
  transcriptionModel: modelIdSchema.optional(),
  model: modelIdSchema.optional(),
});

export const listModelsInputSchema = z.object({
  provider: z.enum(["google_gemini", "openai"]).default("google_gemini"),
  apiKey: optionalApiKeyInputSchema,
});
