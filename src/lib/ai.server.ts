// Server-only direct Google Gemini API adapter using the official @google/genai SDK.
// Prefers the Gemini Interactions API for structured responses, real-time incremental streaming,
// text generation, and audio transcription (v1beta), and uses models.generateContent for
// schema-less JSON-object mode (where Interactions API does not support response_mime_type).
// Never exposes GEMINI_API_KEY to browser code and never returns fake/mock responses when unconfigured.
import { ApiError, GoogleGenAI } from "@google/genai";
import {
  DEFAULT_GENERATION_MODEL,
  DEFAULT_TRANSCRIPTION_MODEL,
  normalizeConfiguredApiKey,
  resolveGenerationFallbackModel,
} from "./ai-provider-settings";
import { resolveRuntimeAiConfig } from "./ai-provider-settings.server";

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type Msg = { role: "system" | "user" | "assistant"; content: string | Part[] };

export type AiErrorCode =
  | "rate_limited"
  | "credits"
  | "timeout"
  | "cancelled"
  | "unconfigured"
  | "unavailable";

export const DEFAULT_GEMINI_MODEL = DEFAULT_GENERATION_MODEL;
export const DEFAULT_GEMINI_TRANSCRIBE_MODEL = DEFAULT_TRANSCRIPTION_MODEL;
const MAX_503_RETRIES = 2;
const DEFAULT_503_BACKOFF_BASE_MS = 150;
const PRIMARY_GENERATION_ATTEMPT_TIMEOUT_MS = 4_500;
const DEFAULT_GENERATION_ATTEMPT_TIMEOUT_MS = 20_000;
const PRIMARY_RETRY_BUDGET_MS = 4_800;
const UNHEALTHY_PRIMARY_COOLDOWN_MS = 60_000;

export const GEORGIAN_HEBREW_TRANSLIT_RULES = `STRICT GEORGIAN PHONETIC TRANSLITERATION RULES FOR HEBREW:
Whenever you write Hebrew pronunciation or transliteration for a Georgian learner, use ONLY the Georgian alphabet (მხედრული) and NEVER Latin letters.
Follow these exact consonant mappings without exception:
- פ and פּ = ფ (e.g. פתח -> ფათახ, ספר -> სეფერ)
- ט = ტ (e.g. טוֹבָה -> ტოვა)
- ק = კ (e.g. קַיִץ -> კაიც)
- ח = ხ (e.g. חַם -> ხამ)
- ע = ყ (or silent vowel / ყ as appropriate, e.g. עִבְרִית -> ივრით / ყივრით)
- כ = ხ
- כּ = ქ
- ת = თ
- ה = ჰ
- ב = ვ
- בּ = ბ
Reference examples: "שְׁאֵלָה טוֹבָה — შეელა ტოვა", "קַיִץ — კაიც", "חַם — ხამ", "עִבְרִית — ივრით / ყივრით".`;

class GeminiAdapterError extends Error {
  readonly code: AiErrorCode;
  readonly httpStatus: number | undefined;
  constructor(code: AiErrorCode, message: string, httpStatus?: number) {
    super(message);
    this.name = "GeminiAdapterError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export type GeminiClientLike = Pick<GoogleGenAI, "interactions" | "models">;

let cachedStandardClient: { key: string; client: GoogleGenAI } | null = null;
let cachedAudioClient: { key: string; client: GoogleGenAI } | null = null;
let testClientOverride: ((kind: "standard" | "audio") => GeminiClientLike) | null = null;
let openAiFetchOverride: typeof fetch | null = null;
const unhealthyPrimaryUntil = new Map<string, number>();
let lastAuthWarnAt = 0;

export function setGeminiClientOverrideForTests(
  factory: ((kind: "standard" | "audio") => GeminiClientLike) | null,
) {
  testClientOverride = factory;
  unhealthyPrimaryUntil.clear();
  lastAuthWarnAt = 0;
}

export function setOpenAiFetchOverrideForTests(fetcher: typeof fetch | null) {
  openAiFetchOverride = fetcher;
}

export function resetUnhealthyPrimaryCooldownForTests() {
  unhealthyPrimaryUntil.clear();
  lastAuthWarnAt = 0;
}

function logAiDiagnostic(
  level: "info" | "warn" | "error",
  event: string,
  details: Record<string, string | number | boolean | null | undefined>,
) {
  const payload = Object.fromEntries(
    Object.entries(details).filter(([, value]) => value !== undefined),
  );
  if (level === "error") {
    console.error(`[AI] ${event}`, payload);
  } else if (level === "warn") {
    console.warn(`[AI] ${event}`, payload);
  } else {
    console.info(`[AI] ${event}`, payload);
  }
}

export function getGeminiApiKey(): string {
  return normalizeConfiguredApiKey(process.env["GEMINI_API_KEY"]);
}

export function getGeminiModel(): string {
  return process.env["GEMINI_MODEL"]?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getGeminiFallbackModel(primaryModel = getGeminiModel()): string {
  return resolveGenerationFallbackModel(primaryModel, process.env["GEMINI_FALLBACK_MODEL"]);
}

export function getGeminiTranscribeModel(): string {
  return process.env["GEMINI_TRANSCRIBE_MODEL"]?.trim() || DEFAULT_GEMINI_TRANSCRIBE_MODEL;
}

export function isGeminiConfigured(): boolean {
  return Boolean(getGeminiApiKey());
}

/** Backwards-compatible alias for server callers checking AI readiness. */
export function isAiGatewayConfigured(): boolean {
  return Boolean(getGeminiApiKey() || normalizeConfiguredApiKey(process.env["OPENAI_API_KEY"]));
}

function getClient(
  kind: "standard" | "audio" = "standard",
  override?: GeminiClientLike,
  resolvedApiKey?: string,
): GeminiClientLike {
  if (override) return override;
  if (testClientOverride) return testClientOverride(kind);

  const apiKey = (resolvedApiKey ?? getGeminiApiKey()).trim();
  if (!apiKey) {
    throw new GeminiAdapterError("unconfigured", "GEMINI_API_KEY is not configured");
  }

  if (kind === "audio") {
    if (cachedAudioClient?.key === apiKey) return cachedAudioClient.client;
    // Audio transcription (gemini-3.5-transcribe) requires v1beta on @google/genai >= 3.0.0.
    const client = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedAudioClient = { key: apiKey, client };
    return client;
  }

  if (cachedStandardClient?.key === apiKey) return cachedStandardClient.client;
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
  cachedStandardClient = { key: apiKey, client };
  return client;
}

type ResolvedRuntimeConfig = Extract<
  Awaited<ReturnType<typeof resolveRuntimeAiConfig>>,
  { ok: true }
>;

async function resolveRuntimeConfigOrThrow(): Promise<ResolvedRuntimeConfig> {
  const runtime = await resolveRuntimeAiConfig();
  if (!runtime.ok) {
    throw new GeminiAdapterError("unconfigured", runtime.message);
  }
  return runtime;
}

export function classifyAiError(e: unknown): AiErrorCode {
  if (e instanceof GeminiAdapterError) {
    return e.code;
  }

  if (e instanceof Error) {
    if (e.name === "AbortError" || e.message === "cancelled") {
      return "cancelled";
    }
    if (
      e.name === "TimeoutError" ||
      e.name === "RequestTimeoutError" ||
      e.message === "timeout"
    ) {
      return "timeout";
    }
  }

  const obj = e && typeof e === "object" ? (e as Record<string, unknown>) : null;
  const status =
    e instanceof ApiError
      ? e.status
      : typeof obj?.["status"] === "number"
        ? obj["status"]
        : typeof obj?.["statusCode"] === "number"
          ? obj["statusCode"]
          : typeof obj?.["httpStatus"] === "number"
            ? obj["httpStatus"]
            : undefined;
  const code = typeof obj?.["code"] === "string" ? obj["code"] : "";
  const message =
    e instanceof Error
      ? e.message
      : typeof obj?.["message"] === "string"
        ? obj["message"]
        : "";
  const bodyStr =
    typeof obj?.["body"] === "string"
      ? obj["body"]
      : obj?.["error"] && typeof obj["error"] === "object"
        ? JSON.stringify(obj["error"])
        : "";
  const combined = `${message}\n${bodyStr}`;

  if (
    code === "unconfigured" ||
    code === "missing_credentials" ||
    code === "UNAUTHENTICATED" ||
    code === "PERMISSION_DENIED" ||
    code === "API_KEY_INVALID" ||
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED/i.test(combined)
  ) {
    const now = Date.now();
    if (now - lastAuthWarnAt >= UNHEALTHY_PRIMARY_COOLDOWN_MS) {
      lastAuthWarnAt = now;
      console.warn("Gemini authentication/configuration failure", status ?? code);
    }
    return "unconfigured";
  }

  if (
    status === 429 ||
    code === "rate_limited" ||
    code === "RESOURCE_EXHAUSTED" ||
    /RESOURCE_EXHAUSTED|rate.?limit/i.test(combined)
  ) {
    console.error("Gemini rate limit/quota reached", status ?? code);
    return "rate_limited";
  }

  if (status === 402 || code === "payment_required") {
    return "credits";
  }

  if (
    status === 408 ||
    status === 504 ||
    code === "DEADLINE_EXCEEDED" ||
    /DEADLINE_EXCEEDED|timed?\s*out/i.test(combined)
  ) {
    return "timeout";
  }

  if (status === 499 || /aborted|cancelled/i.test(code)) {
    return "cancelled";
  }

  console.error("Gemini API error", status ?? code ?? (e instanceof Error ? e.name : "unknown"));
  return "unavailable";
}

function extractHttpStatus(e: unknown): number | undefined {
  if (e instanceof GeminiAdapterError && e.httpStatus !== undefined) return e.httpStatus;
  if (e instanceof ApiError) return e.status;
  const obj = e && typeof e === "object" ? (e as Record<string, unknown>) : null;
  if (typeof obj?.["status"] === "number") return obj["status"];
  if (typeof obj?.["statusCode"] === "number") return obj["statusCode"];
  if (typeof obj?.["httpStatus"] === "number") return obj["httpStatus"];
  return undefined;
}

function is503ServiceUnavailable(e: unknown, depth = 0): boolean {
  const status = extractHttpStatus(e);
  if (status === 503) return true;
  if (status !== undefined && status >= 400 && status < 500) return false;
  const obj = e && typeof e === "object" ? (e as Record<string, unknown>) : null;
  const code = typeof obj?.["code"] === "string" ? obj["code"] : "";
  const message =
    e instanceof Error ? e.message : typeof obj?.["message"] === "string" ? obj["message"] : "";
  if (code === "UNAVAILABLE" || /\b503\b|UNAVAILABLE|high demand/i.test(message)) {
    return true;
  }
  if (depth < 2 && obj?.["cause"] !== undefined) {
    return is503ServiceUnavailable(obj["cause"], depth + 1);
  }
  return false;
}

function isFallbackEligibleError(code: AiErrorCode, e: unknown): boolean {
  if (code === "unconfigured" || code === "credits" || code === "cancelled") {
    return false;
  }
  if (code !== "unavailable" && code !== "timeout" && code !== "rate_limited") {
    return false;
  }
  const status = extractHttpStatus(e);
  if (status === 401 || status === 402 || status === 403 || status === 499) {
    return false;
  }
  return true;
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new GeminiAdapterError("cancelled", "cancelled");
  }
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new GeminiAdapterError("cancelled", "cancelled"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function runWithAttemptTimeout<T>(
  timeoutMs: number,
  callerSignal: AbortSignal | undefined,
  fn: (attemptSignal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (callerSignal?.aborted) {
    throw new GeminiAdapterError("cancelled", "cancelled");
  }
  const ctrl = new AbortController();
  const onCallerAbort = () => ctrl.abort();
  callerSignal?.addEventListener("abort", onCallerAbort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      fn(ctrl.signal),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          ctrl.abort();
          reject(new GeminiAdapterError("timeout", "timeout"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    callerSignal?.removeEventListener("abort", onCallerAbort);
  }
}

type GenerationExecutionOpts = {
  signal?: AbortSignal;
  timeoutMs?: number;
  client?: GeminiClientLike;
  retryBaseDelayMs?: number;
  operation?: string;
};

async function runModelWith503Retries<T>(
  model: string,
  fn: (model: string, attemptSignal: AbortSignal, attemptTimeoutMs: number) => Promise<T>,
  opts?: GenerationExecutionOpts,
  budgetMs?: number,
  defaultTimeoutMs = DEFAULT_GENERATION_ATTEMPT_TIMEOUT_MS,
): Promise<{ ok: true; value: T } | { ok: false; error: unknown; code: AiErrorCode }> {
  const baseDelayMs = opts?.retryBaseDelayMs ?? DEFAULT_503_BACKOFF_BASE_MS;
  const attemptTimeoutMs = opts?.timeoutMs ?? defaultTimeoutMs;
  const startedAt = Date.now();

  for (let retry = 0; retry <= MAX_503_RETRIES; retry++) {
    try {
      const value = await runWithAttemptTimeout(attemptTimeoutMs, opts?.signal, (attemptSignal) =>
        fn(model, attemptSignal, attemptTimeoutMs),
      );
      return { ok: true, value };
    } catch (e) {
      const code = classifyAiError(e);
      const elapsedMs = Date.now() - startedAt;
      const withinBudget = budgetMs === undefined || elapsedMs < budgetMs;
      if (
        retry < MAX_503_RETRIES &&
        withinBudget &&
        code === "unavailable" &&
        is503ServiceUnavailable(e) &&
        !opts?.signal?.aborted
      ) {
        logAiDiagnostic("warn", "503_retry", {
          op: opts?.operation ?? "generation",
          model,
          retry: retry + 1,
          elapsedMs,
        });
        try {
          await sleepWithAbort(baseDelayMs * Math.pow(2, retry), opts?.signal);
          continue;
        } catch (abortErr) {
          return { ok: false, error: abortErr, code: classifyAiError(abortErr) };
        }
      }
      return { ok: false, error: e, code };
    }
  }
  return { ok: false, error: new Error("unavailable"), code: "unavailable" };
}

async function executeGenerationWithRetryAndFallback<T>(
  primaryModel: string,
  fallbackModel: string,
  fn: (model: string, attemptSignal: AbortSignal, attemptTimeoutMs: number) => Promise<T>,
  opts?: GenerationExecutionOpts,
): Promise<{ ok: true; value: T; modelUsed: string; usedFallback: boolean } | { ok: false; code: AiErrorCode }> {
  const isTestClient = Boolean(opts?.client || testClientOverride);
  const hasDistinctFallback = Boolean(fallbackModel && fallbackModel !== primaryModel);
  const cooldownUntil = !isTestClient ? unhealthyPrimaryUntil.get(primaryModel) ?? 0 : 0;
  const skipPrimaryOnCooldown = Boolean(hasDistinctFallback && cooldownUntil > Date.now());

  if (skipPrimaryOnCooldown) {
    logAiDiagnostic("info", "primary_cooldown_fallback", {
      op: opts?.operation ?? "generation",
      primaryModel,
      fallbackModel,
    });
    const cooldownStartedAt = Date.now();
    const cooldownFallback = await runModelWith503Retries(
      fallbackModel,
      fn,
      opts,
      undefined,
      DEFAULT_GENERATION_ATTEMPT_TIMEOUT_MS,
    );
    if (cooldownFallback.ok) {
      logAiDiagnostic("info", "fallback_succeeded", {
        op: opts?.operation ?? "generation",
        primaryModel,
        fallbackModel,
        viaCooldown: true,
        fallbackMs: Date.now() - cooldownStartedAt,
      });
      return { ok: true, value: cooldownFallback.value, modelUsed: fallbackModel, usedFallback: true };
    }
    unhealthyPrimaryUntil.delete(primaryModel);
  }

  const primaryStartedAt = Date.now();
  const primaryRes = await runModelWith503Retries(
    primaryModel,
    fn,
    opts,
    hasDistinctFallback ? PRIMARY_RETRY_BUDGET_MS : undefined,
    hasDistinctFallback ? PRIMARY_GENERATION_ATTEMPT_TIMEOUT_MS : DEFAULT_GENERATION_ATTEMPT_TIMEOUT_MS,
  );
  if (primaryRes.ok) {
    unhealthyPrimaryUntil.delete(primaryModel);
    return { ok: true, value: primaryRes.value, modelUsed: primaryModel, usedFallback: false };
  }

  if (
    hasDistinctFallback &&
    isFallbackEligibleError(primaryRes.code, primaryRes.error) &&
    !opts?.signal?.aborted
  ) {
    console.warn("Primary Gemini generation model unavailable; switching to fallback model", {
      primaryModel,
      fallbackModel,
      reason: primaryRes.code,
      op: opts?.operation ?? "generation",
      primaryStatus: extractHttpStatus(primaryRes.error) ?? null,
      primaryMs: Date.now() - primaryStartedAt,
    });
    const fallbackStartedAt = Date.now();
    const fallbackRes = await runModelWith503Retries(
      fallbackModel,
      fn,
      opts,
      undefined,
      DEFAULT_GENERATION_ATTEMPT_TIMEOUT_MS,
    );
    if (fallbackRes.ok) {
      if (!isTestClient) {
        unhealthyPrimaryUntil.set(primaryModel, Date.now() + UNHEALTHY_PRIMARY_COOLDOWN_MS);
      }
      logAiDiagnostic("info", "fallback_succeeded", {
        op: opts?.operation ?? "generation",
        primaryModel,
        fallbackModel,
        viaCooldown: false,
        fallbackMs: Date.now() - fallbackStartedAt,
      });
      return { ok: true, value: fallbackRes.value, modelUsed: fallbackModel, usedFallback: true };
    }
    logAiDiagnostic("error", "fallback_failed", {
      op: opts?.operation ?? "generation",
      primaryModel,
      fallbackModel,
      primaryCode: primaryRes.code,
      fallbackCode: fallbackRes.code,
      fallbackStatus: extractHttpStatus(fallbackRes.error) ?? null,
      fallbackMs: Date.now() - fallbackStartedAt,
    });
    return { ok: false, code: fallbackRes.code };
  }

  if (primaryRes.code !== "unconfigured" && primaryRes.code !== "cancelled") {
    logAiDiagnostic("error", "primary_failed_no_fallback", {
      op: opts?.operation ?? "generation",
      primaryModel,
      code: primaryRes.code,
      status: extractHttpStatus(primaryRes.error) ?? null,
    });
  }
  return { ok: false, code: primaryRes.code };
}

function parseDataImageUrl(
  url: string,
): { data: string; mimeType: string } | null {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(url.trim());
  if (!m) return null;
  return { mimeType: m[1]!, data: m[2]!.replace(/\s+/g, "") };
}

function extractTextFromInteraction(interaction: {
  output_text?: string | undefined;
  steps?:
    | Array<{
        type?: string | undefined;
        content?: Array<{ type?: string | undefined; text?: string | undefined }> | undefined;
      }>
    | undefined;
}): string {
  if (Array.isArray(interaction.steps) && interaction.steps.length > 0) {
    let combined = "";
    for (const step of interaction.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === "text" && typeof item.text === "string") {
            combined += item.text;
          }
        }
      }
    }
    if (combined) return combined;
  }
  return typeof interaction.output_text === "string" ? interaction.output_text : "";
}

function buildRequestOptions(opts?: { signal?: AbortSignal; timeoutMs?: number }) {
  const reqOpts: Record<string, unknown> = {};
  if (opts?.signal) reqOpts["signal"] = opts.signal;
  if (opts?.timeoutMs) reqOpts["timeout_ms"] = opts.timeoutMs;
  return Object.keys(reqOpts).length > 0 ? reqOpts : undefined;
}

function buildGenerationRequestOptions(opts?: { signal?: AbortSignal; timeoutMs?: number }) {
  const reqOpts: Record<string, unknown> = { maxRetries: 0 };
  if (opts?.signal) reqOpts["signal"] = opts.signal;
  if (opts?.timeoutMs) reqOpts["timeout_ms"] = opts.timeoutMs;
  return reqOpts;
}

function partsToInteractionContent(content: string | Part[]) {
  if (typeof content === "string") {
    return [{ type: "text" as const, text: content }];
  }
  const out: Array<
    | { type: "text"; text: string }
    | { type: "image"; data: string; mime_type: string }
  > = [];
  for (const part of content) {
    if (part.type === "text") {
      out.push({ type: "text", text: part.text });
    } else if (part.type === "image_url") {
      const parsed = parseDataImageUrl(part.image_url.url);
      if (parsed) {
        out.push({ type: "image", data: parsed.data, mime_type: parsed.mimeType });
      }
    }
  }
  return out;
}

function partsToModelContentParts(content: string | Part[]) {
  if (typeof content === "string") {
    return [{ text: content }];
  }
  const out: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];
  for (const part of content) {
    if (part.type === "text") {
      out.push({ text: part.text });
    } else if (part.type === "image_url") {
      const parsed = parseDataImageUrl(part.image_url.url);
      if (parsed) {
        out.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
      }
    }
  }
  return out;
}

async function generateContentJsonWithMimeFallback(
  client: GeminiClientLike,
  activeModel: string,
  contents: Array<{ role: "model" | "user"; parts: ReturnType<typeof partsToModelContentParts> }>,
  systemInstruction: string | undefined,
  attemptSignal: AbortSignal,
): Promise<string> {
  try {
    const response = await client.models.generateContent({
      model: activeModel,
      contents,
      config: {
        ...(systemInstruction ? { systemInstruction } : {}),
        responseMimeType: "application/json",
        abortSignal: attemptSignal,
      },
    });
    const text = (response.text ?? "").trim();
    if (text) return text;
    logAiDiagnostic("warn", "json_mime_empty_retrying_plain", { model: activeModel });
  } catch (err) {
    if (attemptSignal.aborted) {
      throw err;
    }
    const status = extractHttpStatus(err);
    const msg = err instanceof Error ? err.message : "";
    const isMimeOrConfig400 =
      status === 400 &&
      !/API_KEY_INVALID|API key not valid/i.test(msg);
    if (!isMimeOrConfig400) {
      throw err;
    }
    logAiDiagnostic("warn", "json_mime_400_retrying_plain", { model: activeModel });
  }

  if (attemptSignal.aborted) {
    throw new GeminiAdapterError("timeout", "timeout");
  }

  // Retry once without responseMimeType if a model returned empty text or rejected JSON mime config
  const plainResponse = await client.models.generateContent({
    model: activeModel,
    contents,
    config: {
      ...(systemInstruction ? { systemInstruction } : {}),
      abortSignal: attemptSignal,
    },
  });
  const fallbackText = (plainResponse.text ?? "").trim();
  if (!fallbackText) {
    throw new GeminiAdapterError("unavailable", "Empty generation response");
  }
  return fallbackText;
}

async function generateTextWithInteractionsOrModelsFallback(
  client: GeminiClientLike,
  activeModel: string,
  interactionInput:
    | ReturnType<typeof partsToInteractionContent>
    | string
    | Array<{ type: "model_output" | "user_input"; content: ReturnType<typeof partsToInteractionContent> }>,
  modelContents: Array<{ role: "model" | "user"; parts: ReturnType<typeof partsToModelContentParts> }>,
  systemInstruction: string | undefined,
  attemptSignal: AbortSignal,
  attemptTimeoutMs: number,
  opts?: GenerationExecutionOpts,
): Promise<string> {
  try {
    const interaction = await client.interactions.create(
      {
        model: activeModel,
        ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        input: interactionInput,
        store: false,
      },
      buildGenerationRequestOptions({
        signal: attemptSignal,
        timeoutMs: opts?.timeoutMs ?? attemptTimeoutMs,
      }) as never,
    );
    const extracted = extractTextFromInteraction(interaction).trim();
    if (extracted) {
      return extracted;
    }
    if (typeof client.models?.generateContent !== "function") {
      return "";
    }
  } catch (err) {
    if (attemptSignal.aborted) {
      throw err;
    }
    const code = classifyAiError(err);
    const status = extractHttpStatus(err);
    const canFallbackToGenerateContent =
      typeof client.models?.generateContent === "function" &&
      code !== "unconfigured" &&
      code !== "rate_limited" &&
      code !== "credits" &&
      code !== "cancelled" &&
      !(code === "unavailable" && is503ServiceUnavailable(err)) &&
      status !== 401 &&
      status !== 403 &&
      status !== 429;
    if (!canFallbackToGenerateContent) {
      throw err;
    }
    logAiDiagnostic("warn", "interactions_fallback_to_models", {
      op: opts?.operation ?? "text",
      model: activeModel,
      code,
      status: status ?? null,
    });
  }

  if (attemptSignal.aborted) {
    throw new GeminiAdapterError("timeout", "timeout");
  }

  const response = await client.models.generateContent({
    model: activeModel,
    contents: modelContents,
    config: {
      ...(systemInstruction ? { systemInstruction } : {}),
      abortSignal: attemptSignal,
    },
  });
  const text = (response.text ?? "").trim();
  if (!text) {
    throw new GeminiAdapterError("unavailable", "Empty generation response");
  }
  return text;
}

// ---- OpenAI Runtime Execution & Streaming ----

function mapOpenAiHttpError(status: number, code: string, message: string): GeminiAdapterError {
  if (status === 401 || status === 403 || code === "invalid_api_key") {
    return new GeminiAdapterError("unconfigured", message || "OpenAI authentication error", status);
  }
  if (status === 429 || code === "rate_limit_exceeded" || code === "insufficient_quota") {
    return new GeminiAdapterError("rate_limited", message || "OpenAI rate limit reached", status);
  }
  if (status === 402) {
    return new GeminiAdapterError("credits", message || "OpenAI credits exhausted", status);
  }
  if (status === 408 || status === 504) {
    return new GeminiAdapterError("timeout", message || "OpenAI request timed out", status);
  }
  return new GeminiAdapterError("unavailable", message || `OpenAI HTTP ${status}`, status);
}

function toOpenAiMessages(messages: Msg[]) {
  return messages.map((m) => ({
    role: m.role,
    content: typeof m.content === "string"
      ? m.content
      : m.content.map((p) =>
          p.type === "text"
            ? { type: "text" as const, text: p.text }
            : { type: "image_url" as const, image_url: { url: p.image_url.url } },
        ),
  }));
}

async function runOpenAiChat(
  apiKey: string,
  model: string,
  messages: Msg[],
  responseFormat: "text" | "json_object" | { name: string; schema: Record<string, unknown> },
  opts?: GenerationExecutionOpts,
): Promise<{ text: string; error: AiErrorCode | null }> {
  const fetcher = openAiFetchOverride ?? fetch;
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_GENERATION_ATTEMPT_TIMEOUT_MS;
  const openAiMsgs = toOpenAiMessages(messages);

  const buildBody = (fmt: typeof responseFormat) => ({
    model,
    messages: openAiMsgs,
    ...(fmt === "json_object"
      ? { response_format: { type: "json_object" } }
      : typeof fmt === "object"
        ? {
            response_format: {
              type: "json_schema",
              json_schema: { name: fmt.name || "response", schema: fmt.schema, strict: false },
            },
          }
        : {}),
  });

  try {
    const runAttempt = async (fmt: typeof responseFormat) =>
      runWithAttemptTimeout(timeoutMs, opts?.signal, async (attemptSignal) => {
        const res = await fetcher("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(buildBody(fmt)),
          signal: attemptSignal,
        });
        const payload = (await res.json().catch(() => ({}))) as {
          choices?: Array<{ message?: { content?: string | null } }>;
          error?: { code?: string; message?: string };
        };
        if (!res.ok) {
          throw mapOpenAiHttpError(
            res.status,
            payload.error?.code ?? "",
            payload.error?.message || `HTTP ${res.status}`,
          );
        }
        const text = (payload.choices?.[0]?.message?.content ?? "").trim();
        if (!text) {
          throw new GeminiAdapterError("unavailable", "Empty OpenAI response");
        }
        return text;
      });

    try {
      const text = await runAttempt(responseFormat);
      return { text, error: null };
    } catch (err) {
      if (
        responseFormat !== "text" &&
        err instanceof GeminiAdapterError &&
        err.httpStatus === 400 &&
        !opts?.signal?.aborted
      ) {
        const fallbackFmt = typeof responseFormat === "object" ? "json_object" : "text";
        const text = await runAttempt(fallbackFmt);
        return { text, error: null };
      }
      throw err;
    }
  } catch (e) {
    return { text: "", error: classifyAiError(e) };
  }
}

async function* streamOpenAiStructuredDeltas(
  apiKey: string,
  model: string,
  name: string,
  schema: Record<string, unknown>,
  instructions: string,
  input: string,
  opts?: GenerationExecutionOpts,
): AsyncGenerator<string, void, void> {
  const fetcher = openAiFetchOverride ?? fetch;
  const ctrl = new AbortController();
  const onCallerAbort = () => ctrl.abort();
  opts?.signal?.addEventListener("abort", onCallerAbort, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (opts?.timeoutMs) {
    timer = setTimeout(() => ctrl.abort(), opts.timeoutMs);
  }

  try {
    const res = await fetcher("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: input },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: name || "response", schema, strict: false },
        },
      }),
      signal: ctrl.signal,
    });

    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as {
        error?: { code?: string; message?: string };
      };
      throw mapOpenAiHttpError(
        res.status,
        payload.error?.code ?? "",
        payload.error?.message || `HTTP ${res.status}`,
      );
    }

    if (!res.body) {
      throw new GeminiAdapterError("unavailable", "OpenAI stream response has no body");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      if (opts?.signal?.aborted) {
        throw new GeminiAdapterError("cancelled", "cancelled");
      }
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") continue;
        try {
          const chunk = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string | null } }>;
          };
          const delta = chunk.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            yield delta;
          }
        } catch {
          // Ignore malformed SSE chunk line
        }
      }
    }
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    opts?.signal?.removeEventListener("abort", onCallerAbort);
  }
}

/**
 * Plain-text or multimodal generation using the active AI provider (Gemini by default, or OpenAI when configured).
 */
export async function runGemini(
  messages: Msg[],
  json = false,
  opts?: GenerationExecutionOpts,
): Promise<{ text: string; error: string | null }> {
  try {
    const runtime = opts?.client
      ? null
      : testClientOverride
        ? await resolveRuntimeAiConfig()
            .then((r) => (r.ok ? r : null))
            .catch(() => null)
        : await resolveRuntimeConfigOrThrow();

    if (runtime && runtime.activeProvider === "openai" && runtime.openai.apiKey) {
      const openAiRes = await runOpenAiChat(
        runtime.openai.apiKey,
        runtime.openai.model,
        messages,
        json ? "json_object" : "text",
        opts,
      );
      if (!openAiRes.error) {
        logAiDiagnostic("info", "generation_completed", {
          op: opts?.operation ?? (json ? "runGemini:json" : "runGemini:text"),
          provider: "openai",
          modelUsed: runtime.openai.model,
          responseLength: openAiRes.text.length,
        });
        return { text: openAiRes.text, error: null };
      }
      const canFallbackToGemini =
        runtime.openai.fallbackToGemini &&
        Boolean(runtime.gemini.apiKey) &&
        openAiRes.error !== "unconfigured" &&
        openAiRes.error !== "credits" &&
        openAiRes.error !== "cancelled";
      if (!canFallbackToGemini) {
        return { text: "", error: openAiRes.error };
      }
      logAiDiagnostic("warn", "openai_fallback_to_gemini", {
        op: opts?.operation ?? "runGemini",
        reason: openAiRes.error,
        openaiModel: runtime.openai.model,
        geminiModel: runtime.gemini.generationModel,
      });
    }

    const client = getClient("standard", opts?.client, runtime?.gemini.apiKey);
    const primaryModel = runtime?.gemini.generationModel || getGeminiModel();
    const fallbackModel = runtime?.gemini.generationFallbackModel || getGeminiFallbackModel(primaryModel);

    if (runtime) {
      logAiDiagnostic("info", "runtime_config_resolved", {
        op: opts?.operation ?? (json ? "runGemini:json" : "runGemini:text"),
        source: runtime.gemini.source,
        primaryModel,
        fallbackModel,
      });
    }

    const systemParts: string[] = [];
    const turns: Exclude<Msg, { role: "system" }>[] = [];
    for (const msg of messages) {
      if (msg.role === "system") {
        if (typeof msg.content === "string" && msg.content.trim()) {
          systemParts.push(msg.content.trim());
        }
      } else {
        turns.push(msg as Exclude<Msg, { role: "system" }>);
      }
    }
    const systemInstruction = systemParts.join("\n\n") || undefined;
    const contents = turns.map((m) => ({
      role: m.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: partsToModelContentParts(m.content),
    }));

    if (json) {
      const res = await executeGenerationWithRetryAndFallback(
        primaryModel,
        fallbackModel,
        (activeModel, attemptSignal) =>
          generateContentJsonWithMimeFallback(
            client,
            activeModel,
            contents,
            systemInstruction,
            attemptSignal,
          ),
        { ...opts, operation: opts?.operation ?? "runGemini:json" },
      );
      if (res.ok) {
        logAiDiagnostic("info", "generation_completed", {
          op: opts?.operation ?? "runGemini:json",
          modelUsed: res.modelUsed,
          usedFallback: res.usedFallback,
          responseLength: res.value.length,
        });
      }
      return res.ok ? { text: res.value, error: null } : { text: "", error: res.code };
    }

    const input =
      turns.length === 1 && turns[0]!.role === "user"
        ? typeof turns[0]!.content === "string"
          ? turns[0]!.content
          : partsToInteractionContent(turns[0]!.content)
        : turns.map((m) => ({
            type: m.role === "assistant" ? ("model_output" as const) : ("user_input" as const),
            content: partsToInteractionContent(m.content),
          }));

    const res = await executeGenerationWithRetryAndFallback(
      primaryModel,
      fallbackModel,
      (activeModel, attemptSignal, attemptTimeoutMs) =>
        generateTextWithInteractionsOrModelsFallback(
          client,
          activeModel,
          input,
          contents,
          systemInstruction,
          attemptSignal,
          attemptTimeoutMs,
          opts,
        ),
      { ...opts, operation: opts?.operation ?? "runGemini:text" },
    );
    if (res.ok) {
      logAiDiagnostic("info", "generation_completed", {
        op: opts?.operation ?? "runGemini:text",
        modelUsed: res.modelUsed,
        usedFallback: res.usedFallback,
        responseLength: res.value.length,
      });
    }

    return res.ok ? { text: res.value, error: null } : { text: "", error: res.code };
  } catch (e) {
    return { text: "", error: classifyAiError(e) };
  }
}

/** Direct plain-text response helper via active provider (Gemini Interactions API or OpenAI). */
export async function runText(
  instructions: string,
  input: string,
  opts?: GenerationExecutionOpts,
): Promise<{ text: string; error: AiErrorCode | null }> {
  try {
    const runtime = opts?.client
      ? null
      : testClientOverride
        ? await resolveRuntimeAiConfig()
            .then((r) => (r.ok ? r : null))
            .catch(() => null)
        : await resolveRuntimeConfigOrThrow();

    if (runtime && runtime.activeProvider === "openai" && runtime.openai.apiKey) {
      const openAiRes = await runOpenAiChat(
        runtime.openai.apiKey,
        runtime.openai.model,
        [
          { role: "system", content: instructions },
          { role: "user", content: input },
        ],
        "text",
        opts,
      );
      if (!openAiRes.error) {
        return openAiRes;
      }
      const canFallbackToGemini =
        runtime.openai.fallbackToGemini &&
        Boolean(runtime.gemini.apiKey) &&
        openAiRes.error !== "unconfigured" &&
        openAiRes.error !== "credits" &&
        openAiRes.error !== "cancelled";
      if (!canFallbackToGemini) {
        return openAiRes;
      }
      logAiDiagnostic("warn", "openai_fallback_to_gemini", {
        op: opts?.operation ?? "runText",
        reason: openAiRes.error,
        openaiModel: runtime.openai.model,
        geminiModel: runtime.gemini.generationModel,
      });
    }

    const client = getClient("standard", opts?.client, runtime?.gemini.apiKey);
    const primaryModel = runtime?.gemini.generationModel || getGeminiModel();
    const fallbackModel = runtime?.gemini.generationFallbackModel || getGeminiFallbackModel(primaryModel);
    const contents = [{ role: "user" as const, parts: [{ text: input }] }];

    const res = await executeGenerationWithRetryAndFallback(
      primaryModel,
      fallbackModel,
      (activeModel, attemptSignal, attemptTimeoutMs) =>
        generateTextWithInteractionsOrModelsFallback(
          client,
          activeModel,
          input,
          contents,
          instructions,
          attemptSignal,
          attemptTimeoutMs,
          opts,
        ),
      { ...opts, operation: opts?.operation ?? "runText" },
    );

    if (res.ok) {
      logAiDiagnostic("info", "generation_completed", {
        op: opts?.operation ?? "runText",
        modelUsed: res.modelUsed,
        usedFallback: res.usedFallback,
        responseLength: res.value.length,
      });
    }
    return res.ok ? { text: res.value, error: null } : { text: "", error: res.code };
  } catch (e) {
    return { text: "", error: classifyAiError(e) };
  }
}

/**
 * Structured JSON answer via active provider (Gemini Interactions API or OpenAI structured completions).
 */
export async function runStructured<T>(
  name: string,
  schema: Record<string, unknown>,
  instructions: string,
  input: string,
  opts?: GenerationExecutionOpts,
): Promise<{ data: T | null; error: AiErrorCode | null }> {
  try {
    const runtime = opts?.client
      ? null
      : testClientOverride
        ? await resolveRuntimeAiConfig()
            .then((r) => (r.ok ? r : null))
            .catch(() => null)
        : await resolveRuntimeConfigOrThrow();

    if (runtime && runtime.activeProvider === "openai" && runtime.openai.apiKey) {
      const openAiRes = await runOpenAiChat(
        runtime.openai.apiKey,
        runtime.openai.model,
        [
          { role: "system", content: instructions },
          { role: "user", content: input },
        ],
        { name, schema },
        opts,
      );
      if (!openAiRes.error) {
        const parsed = parseJson<T>(openAiRes.text);
        if (parsed) return { data: parsed, error: null };
      }
      const errCode = openAiRes.error ?? "unavailable";
      const canFallbackToGemini =
        runtime.openai.fallbackToGemini &&
        Boolean(runtime.gemini.apiKey) &&
        errCode !== "unconfigured" &&
        errCode !== "credits" &&
        errCode !== "cancelled";
      if (!canFallbackToGemini) {
        return { data: null, error: errCode };
      }
      logAiDiagnostic("warn", "openai_fallback_to_gemini", {
        op: opts?.operation ?? "runStructured",
        reason: errCode,
      });
    }

    const client = getClient("standard", opts?.client, runtime?.gemini.apiKey);
    const primaryModel = runtime?.gemini.generationModel || getGeminiModel();
    const fallbackModel = runtime?.gemini.generationFallbackModel || getGeminiFallbackModel(primaryModel);

    const res = await executeGenerationWithRetryAndFallback(
      primaryModel,
      fallbackModel,
      async (activeModel, attemptSignal, attemptTimeoutMs) => {
        const interaction = await client.interactions.create(
          {
            model: activeModel,
            system_instruction: instructions,
            input,
            response_format: schema,
            store: false,
          },
          buildGenerationRequestOptions({
            signal: attemptSignal,
            timeoutMs: opts?.timeoutMs ?? attemptTimeoutMs,
          }) as never,
        );
        return extractTextFromInteraction(interaction);
      },
      { ...opts, operation: opts?.operation ?? "runStructured" },
    );

    if (!res.ok) {
      return { data: null, error: res.code };
    }
    const data = parseJson<T>(res.value);
    return data ? { data, error: null } : { data: null, error: "unavailable" };
  } catch (e) {
    return { data: null, error: classifyAiError(e) };
  }
}

/**
 * Genuine incremental structured stream from the active provider (Gemini Interactions API or OpenAI Chat SSE).
 */
export async function* streamStructuredDeltas(
  name: string,
  schema: Record<string, unknown>,
  instructions: string,
  input: string,
  opts?: GenerationExecutionOpts,
): AsyncGenerator<string, void, void> {
  const runtime = opts?.client
    ? null
    : testClientOverride
      ? await resolveRuntimeAiConfig()
          .then((r) => (r.ok ? r : null))
          .catch(() => null)
      : await resolveRuntimeConfigOrThrow();

  if (runtime && runtime.activeProvider === "openai" && runtime.openai.apiKey) {
    let yieldedOpenAiText = false;
    try {
      for await (const delta of streamOpenAiStructuredDeltas(
        runtime.openai.apiKey,
        runtime.openai.model,
        name,
        schema,
        instructions,
        input,
        opts,
      )) {
        yieldedOpenAiText = true;
        yield delta;
      }
      return;
    } catch (e) {
      const code = classifyAiError(e);
      const canFallbackToGemini =
        !yieldedOpenAiText &&
        !opts?.signal?.aborted &&
        runtime.openai.fallbackToGemini &&
        Boolean(runtime.gemini.apiKey) &&
        code !== "unconfigured" &&
        code !== "credits" &&
        code !== "cancelled";
      if (!canFallbackToGemini) {
        throw e;
      }
      logAiDiagnostic("warn", "openai_stream_fallback_to_gemini", {
        op: opts?.operation ?? "streamStructuredDeltas",
        reason: code,
      });
    }
  }

  const client = getClient("standard", opts?.client, runtime?.gemini.apiKey);
  const primaryModel = runtime?.gemini.generationModel || getGeminiModel();
  const fallbackModel = runtime?.gemini.generationFallbackModel || getGeminiFallbackModel(primaryModel);
  const candidateModels =
    fallbackModel && fallbackModel !== primaryModel ? [primaryModel, fallbackModel] : [primaryModel];
  const baseDelayMs = opts?.retryBaseDelayMs ?? DEFAULT_503_BACKOFF_BASE_MS;

  let lastError: unknown = null;

  for (let modelIdx = 0; modelIdx < candidateModels.length; modelIdx++) {
    const activeModel = candidateModels[modelIdx]!;
    let shouldTryFallback = false;

    for (let retry = 0; retry <= MAX_503_RETRIES; retry++) {
      let yieldedAnyText = false;
      try {
        const stream = await client.interactions.create(
          {
            model: activeModel,
            system_instruction: instructions,
            input,
            response_format: schema,
            store: false,
            stream: true,
          },
          buildGenerationRequestOptions({
            ...(opts?.signal ? { signal: opts.signal } : {}),
            ...(opts?.timeoutMs ? { timeoutMs: opts.timeoutMs } : {}),
          }) as never,
        );

        for await (const event of stream) {
          if (opts?.signal?.aborted) {
            throw new GeminiAdapterError("cancelled", "cancelled");
          }
          if (event.event_type === "step.delta") {
            const delta = event.delta as { type?: string; text?: string };
            if (delta?.type === "text" && typeof delta.text === "string" && delta.text.length > 0) {
              yieldedAnyText = true;
              yield delta.text;
            }
          } else if (event.event_type === "error") {
            const errObj = (event as { error?: { code?: string; message?: string } }).error;
            const msg = errObj?.message || errObj?.code || "Gemini stream error";
            const streamStatus = errObj?.code === "UNAVAILABLE" ? 503 : undefined;
            const mapped = classifyAiError({
              code: errObj?.code,
              message: msg,
              ...(streamStatus ? { status: streamStatus } : {}),
            });
            throw new GeminiAdapterError(mapped, msg, streamStatus);
          } else if (event.event_type === "interaction.completed" && !yieldedAnyText) {
            const interaction = (
              event as { interaction?: Parameters<typeof extractTextFromInteraction>[0] }
            ).interaction;
            if (interaction) {
              const fallbackText = extractTextFromInteraction(interaction);
              if (fallbackText) {
                yieldedAnyText = true;
                yield fallbackText;
              }
            }
          }
        }
        return;
      } catch (e) {
        lastError = e;
        if (yieldedAnyText || opts?.signal?.aborted) {
          throw e;
        }
        const code = classifyAiError(e);
        if (retry < MAX_503_RETRIES && code === "unavailable" && is503ServiceUnavailable(e)) {
          await sleepWithAbort(baseDelayMs * Math.pow(2, retry), opts?.signal);
          continue;
        }
        if (
          modelIdx + 1 < candidateModels.length &&
          isFallbackEligibleError(code, e)
        ) {
          console.warn("Primary Gemini streaming model unavailable; switching to fallback model", {
            primaryModel: activeModel,
            fallbackModel: candidateModels[modelIdx + 1],
            reason: code,
          });
          shouldTryFallback = true;
          break;
        }
        throw e;
      }
    }

    if (!shouldTryFallback) {
      break;
    }
  }

  throw lastError ?? new GeminiAdapterError("unavailable", "Gemini stream unavailable");
}

function normalizeAudioMime(mime: string): string {
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? "audio/webm";
  if (base === "audio/mp4" || base === "audio/x-m4a") return "audio/m4a";
  if (base === "audio/wave" || base === "audio/x-wav") return "audio/wav";
  return base;
}

/**
 * Direct Gemini audio transcription using the Interactions API on v1beta (`gemini-3.5-transcribe`).
 * Never generates or fabricates transcripts when speech is absent or credentials are missing.
 */
export async function transcribeAudioAi(
  base64: string,
  mime: string,
  language?: string,
  opts?: { signal?: AbortSignal; timeoutMs?: number; client?: GeminiClientLike },
): Promise<{ transcript: string; error: AiErrorCode | null }> {
  try {
    const runtime = opts?.client ? null : await resolveRuntimeConfigOrThrow();
    const audioClient = getClient("audio", opts?.client, runtime?.gemini.apiKey);
    const langHint =
      language === "he"
        ? "Hebrew"
        : language === "ka"
          ? "Georgian"
          : language === "en"
            ? "English"
            : "";
    const prompt = langHint
      ? `Transcribe this ${langHint} audio verbatim. Return ONLY the spoken words in ${langHint} without timestamps, labels, or commentary. If there is no intelligible speech, return an empty string.`
      : "Transcribe this audio verbatim. Return ONLY the spoken words without timestamps, labels, or commentary. If there is no intelligible speech, return an empty string.";

    const interaction = await audioClient.interactions.create(
      {
        model: runtime?.gemini.transcriptionModel || getGeminiTranscribeModel(),
        store: false,
        input: [
          {
            type: "audio",
            data: base64,
            mime_type: normalizeAudioMime(mime),
          },
          {
            type: "text",
            text: prompt,
          },
        ],
      },
      buildRequestOptions(opts) as never,
    );

    const transcript = extractTextFromInteraction(interaction).trim();
    return { transcript, error: null };
  } catch (e) {
    return { transcript: "", error: classifyAiError(e) };
  }
}

/**
 * Safely extracts and decodes a top-level string property from a streaming partial JSON object.
 * Never leaks JSON syntax, keys, or incomplete escape / surrogate sequences.
 */
export function extractStreamingJsonStringField(
  rawJsonPrefix: string,
  fieldName: string,
): { value: string; closed: boolean } {
  const len = rawJsonPrefix.length;
  let i = 0;
  let depth = 0;

  const decodeStringAt = (startAfterQuote: number): { value: string; endIndex: number; closed: boolean } => {
    let out = "";
    let k = startAfterQuote;
    while (k < len) {
      const ch = rawJsonPrefix[k]!;
      if (ch === '"') {
        return { value: out, endIndex: k + 1, closed: true };
      }
      if (ch === "\\") {
        if (k + 1 >= len) {
          return { value: out, endIndex: len, closed: false };
        }
        const esc = rawJsonPrefix[k + 1]!;
        switch (esc) {
          case '"':
            out += '"';
            k += 2;
            break;
          case "\\":
            out += "\\";
            k += 2;
            break;
          case "/":
            out += "/";
            k += 2;
            break;
          case "b":
            out += "\b";
            k += 2;
            break;
          case "f":
            out += "\f";
            k += 2;
            break;
          case "n":
            out += "\n";
            k += 2;
            break;
          case "r":
            out += "\r";
            k += 2;
            break;
          case "t":
            out += "\t";
            k += 2;
            break;
          case "u": {
            if (k + 5 >= len) {
              return { value: out, endIndex: len, closed: false };
            }
            const hex = rawJsonPrefix.slice(k + 2, k + 6);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
              k += 2;
              break;
            }
            const code = parseInt(hex, 16);
            // Hold unpaired high surrogate until low surrogate arrives in subsequent chunk
            if (code >= 0xd800 && code <= 0xdbff) {
              if (k + 11 < len && rawJsonPrefix[k + 6] === "\\" && rawJsonPrefix[k + 7] === "u") {
                const lowHex = rawJsonPrefix.slice(k + 8, k + 12);
                if (/^[0-9a-fA-F]{4}$/.test(lowHex)) {
                  const lowCode = parseInt(lowHex, 16);
                  out += String.fromCharCode(code, lowCode);
                  k += 12;
                  break;
                }
              }
              return { value: out, endIndex: len, closed: false };
            }
            out += String.fromCharCode(code);
            k += 6;
            break;
          }
          default:
            out += esc;
            k += 2;
            break;
        }
        continue;
      }
      out += ch;
      k += 1;
    }
    return { value: out, endIndex: len, closed: false };
  };

  while (i < len) {
    const ch = rawJsonPrefix[i]!;
    if (ch === "{" || ch === "[") {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === "}" || ch === "]") {
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }
    if (ch === '"') {
      const token = decodeStringAt(i + 1);
      if (!token.closed) {
        return { value: "", closed: false };
      }
      let j = token.endIndex;
      while (j < len && /\s/.test(rawJsonPrefix[j]!)) j += 1;
      if (depth === 1 && token.value === fieldName && rawJsonPrefix[j] === ":") {
        j += 1;
        while (j < len && /\s/.test(rawJsonPrefix[j]!)) j += 1;
        if (j >= len) return { value: "", closed: false };
        if (rawJsonPrefix[j] === '"') {
          const val = decodeStringAt(j + 1);
          return { value: val.value, closed: val.closed };
        }
        return { value: "", closed: true };
      }
      i = token.endIndex;
      continue;
    }
    i += 1;
  }

  return { value: "", closed: false };
}

export function parseJson<T>(t: string): T | null {
  const cleaned = t
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!cleaned) return null;

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Extract first balanced JSON object or array if the model wrapped output in prose/fences
    const startObj = cleaned.indexOf("{");
    const startArr = cleaned.indexOf("[");
    const start =
      startObj === -1 ? startArr : startArr === -1 ? startObj : Math.min(startObj, startArr);
    if (start === -1) return null;

    const openCh = cleaned[start]!;
    const closeCh = openCh === "{" ? "}" : "]";
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < cleaned.length; i++) {
      const ch = cleaned[i]!;
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === openCh) {
        depth += 1;
      } else if (ch === closeCh) {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(cleaned.slice(start, i + 1)) as T;
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }
}
