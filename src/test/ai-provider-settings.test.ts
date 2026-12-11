import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ApiError } from "@google/genai";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_GENERATION_MODEL,
  DEFAULT_TRANSCRIPTION_MODEL,
} from "@/lib/ai-provider-settings";
import {
  classifyGeminiDiagnosticsError,
  decryptApiKey,
  encryptApiKey,
  invalidateRuntimeGeminiConfigCache,
  maskApiKey,
  redactSensitiveText,
  resolveRuntimeGeminiConfig,
  setAiProviderStoreOverrideForTests,
  type AiProviderStoreAdapter,
  type AiSettingsServerDeps,
  type GeminiProbeClient,
  type StoredAiProviderRecord,
} from "@/lib/ai-provider-settings.server";
import {
  runText,
  setGeminiClientOverrideForTests,
  streamStructuredDeltas,
  transcribeAudioAi,
  type GeminiClientLike,
} from "@/lib/ai.server";
import { handleAiProviderBootstrapAdminPost } from "@/routes/api/ai-provider-settings/bootstrap-admin";
import { handleAiProviderModelsPost } from "@/routes/api/ai-provider-settings/models";
import {
  handleAiProviderSettingsDelete,
  handleAiProviderSettingsGet,
  handleAiProviderSettingsSave,
} from "@/routes/api/ai-provider-settings/index";
import { handleAiProviderTestPost } from "@/routes/api/ai-provider-settings/test";
import { handleTutorStreamPost } from "@/routes/api/tutor-stream";
import { resetTutorQuotaForTests } from "@/lib/tutor.server";

const TEST_ENC_SECRET = "test-encryption-secret-at-least-32-chars!!";
const ADMIN_TOKEN = "header.eyJzdWIiOiJhZG1pbi0xIn0.sig";
const USER_TOKEN = "header.eyJzdWIiOiJ1c2VyLTIifQ.sig";

function createInMemoryEncryptedStore(initial: StoredAiProviderRecord | null = null): {
  adapter: AiProviderStoreAdapter;
  getRawRecord: () => StoredAiProviderRecord | null;
} {
  let row = initial;
  return {
    adapter: {
      mode: "encrypted_store",
      missingConfig: () => [],
      load: async () => (row ? structuredClone(row) : null),
      save: async (record) => {
        row = structuredClone(record);
      },
    },
    getRawRecord: () => row,
  };
}

function makeVerifier(role: "admin" | "non_admin" | "invalid"): NonNullable<AiSettingsServerDeps["verifyUser"]> {
  return async (token) => {
    if (role === "invalid" || (token !== ADMIN_TOKEN && token !== USER_TOKEN)) {
      return { ok: false, status: 401, error: "unauthorized", message: "Invalid session." };
    }
    if (token === ADMIN_TOKEN && role === "admin") {
      return {
        ok: true,
        user: {
          id: "admin-1",
          email: "admin@linguavision.app",
          emailConfirmed: true,
          appMetadata: { role: "admin" },
        },
      };
    }
    return {
      ok: true,
      user: {
        id: "user-2",
        email: "learner@linguavision.app",
        emailConfirmed: true,
        // Even if someone attempted to put role in user_metadata, appMetadata stays non-admin
        appMetadata: { role: "learner" },
      },
    };
  };
}

describe("AI Provider Settings Security, Storage, Diagnostics & Integration", () => {
  afterEach(() => {
    setAiProviderStoreOverrideForTests(null);
    setGeminiClientOverrideForTests(null);
    invalidateRuntimeGeminiConfigCache();
    resetTutorQuotaForTests();
  });

  it("enforces authenticated administrator-only access on all endpoints (401 & 403)", async () => {
    const { adapter } = createInMemoryEncryptedStore();
    const deps: AiSettingsServerDeps = {
      store: adapter,
      encryptionSecret: TEST_ENC_SECRET,
      verifyUser: makeVerifier("non_admin"),
      checkAdminTable: async () => false,
    };

    // 1) Missing Authorization header -> 401
    for (const res of await Promise.all([
      handleAiProviderSettingsGet(new Request("http://localhost:3000/api/ai-provider-settings"), deps),
      handleAiProviderSettingsSave(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey: "AIzaTestKey1234567890",
            generationModel: DEFAULT_GENERATION_MODEL,
            transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
          }),
        }),
        deps,
      ),
      handleAiProviderSettingsDelete(
        new Request("http://localhost:3000/api/ai-provider-settings", { method: "DELETE" }),
        deps,
      ),
      handleAiProviderModelsPost(
        new Request("http://localhost:3000/api/ai-provider-settings/models", { method: "POST" }),
        deps,
      ),
      handleAiProviderTestPost(
        new Request("http://localhost:3000/api/ai-provider-settings/test", { method: "POST" }),
        deps,
      ),
    ])) {
      expect(res.status).toBe(401);
      expect(res.headers.get("Cache-Control")).toContain("no-store");
    }

    // 2) Authenticated non-admin -> 403 on every endpoint
    const userHeaders = { Authorization: `Bearer ${USER_TOKEN}`, "Content-Type": "application/json" };
    for (const res of await Promise.all([
      handleAiProviderSettingsGet(
        new Request("http://localhost:3000/api/ai-provider-settings", { headers: userHeaders }),
        deps,
      ),
      handleAiProviderSettingsSave(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "PUT",
          headers: userHeaders,
          body: JSON.stringify({
            apiKey: "AIzaTestKey1234567890",
            generationModel: DEFAULT_GENERATION_MODEL,
            transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
          }),
        }),
        deps,
      ),
      handleAiProviderSettingsDelete(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "DELETE",
          headers: userHeaders,
        }),
        deps,
      ),
      handleAiProviderModelsPost(
        new Request("http://localhost:3000/api/ai-provider-settings/models", {
          method: "POST",
          headers: userHeaders,
        }),
        deps,
      ),
      handleAiProviderTestPost(
        new Request("http://localhost:3000/api/ai-provider-settings/test", {
          method: "POST",
          headers: userHeaders,
        }),
        deps,
      ),
    ])) {
      expect(res.status).toBe(403);
      const body = (await res.json()) as { error?: string };
      expect(body.error).toBe("forbidden");
    }
  });

  it("encrypts API keys with AES-256-GCM, refuses plaintext fallback when persistence is unavailable, and never leaks full keys", async () => {
    const rawKey = "AIzaSySecretKey_ABCDEF1234567890";
    const encrypted = encryptApiKey(rawKey, TEST_ENC_SECRET);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(rawKey);
    expect(decryptApiKey(encrypted, TEST_ENC_SECRET)).toBe(rawKey);
    expect(() => decryptApiKey(encrypted, "wrong-encryption-secret-32-chars!!")).toThrow();
    expect(maskApiKey(rawKey)).toBe("AIza••••7890");
    expect(redactSensitiveText(`Failed with key ${rawKey} and Bearer tok_abc`, [rawKey])).not.toContain(rawKey);

    // Refuses to save if encrypted persistence is unavailable (never falls back to plaintext DB)
    const unconfiguredStore: AiProviderStoreAdapter = {
      mode: "unconfigured",
      missingConfig: () => ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "AI_SETTINGS_ENCRYPTION_KEY"],
      load: async () => null,
      save: async () => {
        throw new Error("should not be called");
      },
    };
    const unconfRes = await handleAiProviderSettingsSave(
      new Request("http://localhost:3000/api/ai-provider-settings", {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${ADMIN_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          apiKey: rawKey,
          generationModel: DEFAULT_GENERATION_MODEL,
          transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
        }),
      }),
      {
        store: unconfiguredStore,
        verifyUser: makeVerifier("admin"),
      },
    );
    expect(unconfRes.status).toBe(503);
    const unconfJson = (await unconfRes.json()) as { error?: string; message?: string };
    expect(unconfJson.error).toBe("persistence_unavailable");
    expect(unconfJson.message).toContain("AI_SETTINGS_ENCRYPTION_KEY");
  });

  it("supports saving, replacing, masking, and deleting keys without returning full secrets in API responses or frontend source", async () => {
    const { adapter, getRawRecord } = createInMemoryEncryptedStore();
    const key1 = "AIzaFirstSecretKey_111122223333";
    const key2 = "AIzaSecondSecretKey_999988887777";

    const mockClient: GeminiProbeClient = {
      models: {
        list: async () => ({
          page: [
            { name: "models/gemini-3.5-flash-lite", supportedActions: ["generateContent"] },
            { name: "models/gemini-4-hydrogen", supportedActions: ["generateContent"] },
            { name: "models/gemini-3.5-transcribe", supportedActions: ["generateContent"] },
          ],
        }),
        generateContent: async () => ({ text: "OK" }),
      },
      interactions: {
        create: async () => ({ output_text: "" }),
      },
    };

    const deps: AiSettingsServerDeps = {
      store: adapter,
      encryptionSecret: TEST_ENC_SECRET,
      verifyUser: makeVerifier("admin"),
      createGeminiClient: () => mockClient,
    };

    // Save initial key
    const save1 = await handleAiProviderSettingsSave(
      new Request("http://localhost:3000/api/ai-provider-settings", {
        method: "PUT",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: key1,
          generationModel: DEFAULT_GENERATION_MODEL,
          transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
        }),
      }),
      deps,
    );
    expect(save1.status).toBe(200);
    const save1Text = await save1.text();
    expect(save1Text).not.toContain(key1);
    const save1Body = JSON.parse(save1Text) as { settings: { maskedKey: string; hasStoredKey: boolean } };
    expect(save1Body.settings.hasStoredKey).toBe(true);
    expect(save1Body.settings.maskedKey).toBe("AIza••••3333");
    expect(getRawRecord()?.encryptedApiKey?.startsWith("v1:")).toBe(true);
    expect(getRawRecord()?.encryptedApiKey).not.toContain(key1);

    // Replace key
    const save2 = await handleAiProviderSettingsSave(
      new Request("http://localhost:3000/api/ai-provider-settings", {
        method: "PUT",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: key2,
          generationModel: DEFAULT_GENERATION_MODEL,
          transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
        }),
      }),
      deps,
    );
    expect(save2.status).toBe(200);
    const save2Text = await save2.text();
    expect(save2Text).not.toContain(key2);
    expect(save2Text).not.toContain(key1);
    const save2Body = JSON.parse(save2Text) as { settings: { maskedKey: string } };
    expect(save2Body.settings.maskedKey).toBe("AIza••••7777");

    // GET never exposes full key
    const getRes = await handleAiProviderSettingsGet(
      new Request("http://localhost:3000/api/ai-provider-settings", {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      deps,
    );
    const getText = await getRes.text();
    expect(getText).not.toContain(key2);
    expect(getText).toContain("AIza••••7777");

    // Delete key
    const delRes = await handleAiProviderSettingsDelete(
      new Request("http://localhost:3000/api/ai-provider-settings", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      deps,
    );
    expect(delRes.status).toBe(200);
    const delBody = (await delRes.json()) as { settings: { hasStoredKey: boolean } };
    expect(delBody.settings.hasStoredKey).toBe(false);
    expect(getRawRecord()?.encryptedApiKey).toBeNull();

    // Ensure frontend Settings UI files never reference server secrets or browser key storage
    const cardSrc = readFileSync(resolve(process.cwd(), "src/components/lv/AiProviderSettingsCard.tsx"), "utf8");
    const settingsSrc = readFileSync(resolve(process.cwd(), "src/routes/settings.tsx"), "utf8");
    for (const forbidden of ["@google/genai", "GEMINI_API_KEY", "AI_SETTINGS_ENCRYPTION_KEY", "SUPABASE_SERVICE_ROLE_KEY", "localStorage.setItem", "sessionStorage.setItem"]) {
      expect(cardSrc).not.toContain(forbidden);
    }
    expect(settingsSrc).not.toContain("GEMINI_API_KEY");
  });

  it("tests auth, generation model, and transcription model independently and maps all 8 diagnostic statuses accurately", async () => {
    expect(classifyGeminiDiagnosticsError(new ApiError({ message: "API_KEY_INVALID", status: 400 })).status).toBe("invalid_credentials");
    expect(classifyGeminiDiagnosticsError(new ApiError({ message: "PERMISSION_DENIED", status: 403 })).status).toBe("permission_denied");
    expect(classifyGeminiDiagnosticsError(new ApiError({ message: "Model not found", status: 404 })).status).toBe("model_not_found");
    expect(classifyGeminiDiagnosticsError(new ApiError({ message: "RESOURCE_EXHAUSTED", status: 429 })).status).toBe("rate_limited");
    expect(classifyGeminiDiagnosticsError(new ApiError({ message: "DEADLINE_EXCEEDED", status: 504 })).status).toBe("timeout");
    expect(classifyGeminiDiagnosticsError(new ApiError({ message: "Internal error", status: 503 })).status).toBe("provider_unavailable");

    const { adapter } = createInMemoryEncryptedStore({
      encryptedApiKey: encryptApiKey("AIzaValidAuthOnlyKey_123456789", TEST_ENC_SECRET),
      keyHint: "AIza••••6789",
      keyUpdatedAt: "2026-12-08T00:00:00.000Z",
      generationModel: DEFAULT_GENERATION_MODEL,
      transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
      lastTestStatus: null,
      lastTestAt: null,
      lastTestMessage: null,
      lastGenerationTest: null,
      lastTranscriptionTest: null,
      updatedBy: "admin-1",
      updatedAt: "2026-12-08T00:00:00.000Z",
    });

    // Auth succeeds, generation model succeeds, transcription model returns 404 NOT_FOUND
    const partialModelClient = (_key: string, apiVersion: "v1" | "v1beta"): GeminiProbeClient => ({
      models: {
        list: async () => ({
          page: [
            { name: "models/gemini-3.5-flash-lite", supportedActions: ["generateContent"] },
            { name: "models/gemini-4-hydrogen", supportedActions: ["generateContent"] },
          ],
        }),
        generateContent: async () => ({ text: "OK" }),
      },
      interactions: {
        create: async () => {
          if (apiVersion === "v1beta") {
            throw new ApiError({ message: "models/gemini-3.5-transcribe is not found", status: 404 });
          }
          return { output_text: "" };
        },
      },
    });

    const res = await handleAiProviderTestPost(
      new Request("http://localhost:3000/api/ai-provider-settings/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "all" }),
      }),
      {
        store: adapter,
        encryptionSecret: TEST_ENC_SECRET,
        verifyUser: makeVerifier("admin"),
        createGeminiClient: partialModelClient,
      },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      test: {
        overallStatus: string;
        testedAt: string;
        auth: { status: string };
        generation: { status: string };
        transcription: { status: string };
      };
    };
    expect(body.ok).toBe(false);
    expect(body.test.auth.status).toBe("connected");
    expect(body.test.generation.status).toBe("connected");
    expect(body.test.transcription.status).toBe("model_not_found");
    expect(body.test.overallStatus).toBe("model_not_found");
    expect(body.test.testedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Live model discovery endpoint returns only models actually returned by Gemini
    const modelsRes = await handleAiProviderModelsPost(
      new Request("http://localhost:3000/api/ai-provider-settings/models", {
        method: "POST",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
      {
        store: adapter,
        encryptionSecret: TEST_ENC_SECRET,
        verifyUser: makeVerifier("admin"),
        createGeminiClient: partialModelClient,
      },
    );
    expect(modelsRes.status).toBe(200);
    const modelsJson = (await modelsRes.json()) as { ok: boolean; models: { id: string }[] };
    expect(modelsJson.ok).toBe(true);
    expect(modelsJson.models.map((m) => m.id)).toEqual(["gemini-3.5-flash-lite", "gemini-4-hydrogen"]);
  });

  it("propagates replaced encrypted key and models to Tutor streaming and audio transcription without editing code or env", async () => {
    const newKey = "AIzaReplacedRuntimeKey_ABCDEF1234";
    const { adapter } = createInMemoryEncryptedStore();
    setAiProviderStoreOverrideForTests(adapter);

    const prevEnc = process.env["AI_SETTINGS_ENCRYPTION_KEY"];
    process.env["AI_SETTINGS_ENCRYPTION_KEY"] = TEST_ENC_SECRET;

    try {
      const saveRes = await handleAiProviderSettingsSave(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "PUT",
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey: newKey,
            generationModel: "gemini-4-neon",
            transcriptionModel: "gemini-3.5-transcribe",
          }),
        }),
        {
          store: adapter,
          encryptionSecret: TEST_ENC_SECRET,
          verifyUser: makeVerifier("admin"),
          createGeminiClient: () => ({
            models: {
              list: async () => ({
                page: [
                  { name: "models/gemini-4-neon", supportedActions: ["generateContent"] },
                  { name: "models/gemini-3.5-transcribe", supportedActions: ["generateContent"] },
                ],
              }),
              generateContent: async () => ({ text: "OK" }),
            },
            interactions: { create: async () => ({ output_text: "" }) },
          }),
        },
      );
      expect(saveRes.status).toBe(200);

      const resolved = await resolveRuntimeGeminiConfig();
      expect(resolved.ok).toBe(true);
      if (resolved.ok) {
        expect(resolved.apiKey).toBe(newKey);
        expect(resolved.generationModel).toBe("gemini-4-neon");
        expect(resolved.transcriptionModel).toBe("gemini-3.5-transcribe");
        expect(resolved.source).toBe("encrypted_store");
      }

      // Verify Tutor streaming & transcription callers receive the updated model
      const seenModels: string[] = [];
      const mockStreamClient: GeminiClientLike = {
        interactions: {
          create: (async (params: Record<string, unknown>) => {
            seenModels.push(String(params["model"] ?? ""));
            if (params["stream"]) {
              const payload = JSON.stringify({
                reply: "שלום!",
                nativeGloss: "Hello!",
                corrections: [],
                selfCorrectionPrompt: "",
                tip: "",
                vocabSuggestions: [],
              });
              async function* gen() {
                yield { event_type: "step.delta", delta: { type: "text", text: payload } };
                yield { event_type: "interaction.completed", interaction: { output_text: payload } };
              }
              return gen();
            }
            return { output_text: "שלום" };
          }) as unknown as GeminiClientLike["interactions"]["create"],
        } as GeminiClientLike["interactions"],
        models: {} as GeminiClientLike["models"],
      };
      setGeminiClientOverrideForTests(() => mockStreamClient);

      const streamReq = new Request("http://localhost:3000/api/tutor-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: "parent",
          idempotencyKey: "after_key_replace_1",
          learning: "he",
          native: "en",
          level: "A1",
          mode: "free_conversation",
          messages: [{ role: "user", content: "שלום" }],
        }),
      });
      const streamRes = await handleTutorStreamPost(streamReq);
      const sseText = await streamRes.text();
      expect(sseText).toContain("event: done");

      const transRes = await transcribeAudioAi(
        Buffer.from("RIFFDATA12345678").toString("base64"),
        "audio/wav",
        "he",
      );
      expect(transRes).toEqual({ transcript: "שלום", error: null });
      expect(seenModels).toContain("gemini-4-neon");
      expect(seenModels).toContain("gemini-3.5-transcribe");

      // Verify streamStructuredDeltas uses the runtime model directly
      const chunks: string[] = [];
      for await (const c of streamStructuredDeltas("t", { type: "object" }, "sys", "hi")) {
        chunks.push(c);
      }
      expect(chunks.length).toBeGreaterThan(0);
    } finally {
      if (prevEnc === undefined) delete process.env["AI_SETTINGS_ENCRYPTION_KEY"];
      else process.env["AI_SETTINGS_ENCRYPTION_KEY"] = prevEnc;
    }
  });

  it("enforces fail-closed credential fallback security and invalidates cache on replace/delete", async () => {
    const prevEnvKey = process.env["GEMINI_API_KEY"];
    const prevEnc = process.env["AI_SETTINGS_ENCRYPTION_KEY"];
    const fallbackEnvKey = "AIzaEnvFallbackKey_000011112222";
    const dbKey1 = "AIzaDatabaseKeyOne_333344445555";
    const dbKey2 = "AIzaDatabaseKeyTwo_666677778888";

    process.env["GEMINI_API_KEY"] = fallbackEnvKey;
    process.env["AI_SETTINGS_ENCRYPTION_KEY"] = TEST_ENC_SECRET;

    try {
      const { adapter } = createInMemoryEncryptedStore();
      setAiProviderStoreOverrideForTests(adapter);

      // 1. No DB credential stored -> environment fallback is allowed
      const noDbCred = await resolveRuntimeGeminiConfig();
      expect(noDbCred).toMatchObject({
        ok: true,
        apiKey: fallbackEnvKey,
        source: "environment_secret",
      });

      // 2. Valid encrypted DB credential -> DB credential takes priority over env
      const deps: AiSettingsServerDeps = {
        store: adapter,
        encryptionSecret: TEST_ENC_SECRET,
        verifyUser: makeVerifier("admin"),
        createGeminiClient: () => ({
          models: {
            list: async () => ({
              page: [
                { name: "models/gemini-3.5-flash-lite", supportedActions: ["generateContent"] },
                { name: "models/gemini-4-hydrogen", supportedActions: ["generateContent"] },
                { name: "models/gemini-3.5-transcribe", supportedActions: ["generateContent"] },
              ],
            }),
            generateContent: async () => ({ text: "OK" }),
          },
          interactions: { create: async () => ({ output_text: "" }) },
        }),
      };

      await handleAiProviderSettingsSave(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "PUT",
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey: dbKey1,
            generationModel: DEFAULT_GENERATION_MODEL,
            transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
          }),
        }),
        deps,
      );

      const dbFirst = await resolveRuntimeGeminiConfig();
      expect(dbFirst).toMatchObject({
        ok: true,
        apiKey: dbKey1,
        source: "encrypted_store",
      });

      // 3. Key replacement invalidates runtime cache immediately
      await handleAiProviderSettingsSave(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "PUT",
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey: dbKey2,
            generationModel: DEFAULT_GENERATION_MODEL,
            transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
          }),
        }),
        deps,
      );
      const afterReplace = await resolveRuntimeGeminiConfig();
      expect(afterReplace).toMatchObject({
        ok: true,
        apiKey: dbKey2,
        source: "encrypted_store",
      });

      // 4. Encrypted DB credential exists, but decryption fails -> configuration_error, NO silent env fallback
      process.env["AI_SETTINGS_ENCRYPTION_KEY"] = "wrong-encryption-secret-32-chars!!";
      invalidateRuntimeGeminiConfigCache();
      const decryptFail = await resolveRuntimeGeminiConfig();
      expect(decryptFail.ok).toBe(false);
      if (!decryptFail.ok) {
        expect(decryptFail.error).toBe("configuration_error");
      }
      // Verify runtime AI caller fails closed with "unconfigured" instead of using GEMINI_API_KEY
      const aiFail = await runText("sys", "hello");
      expect(aiFail).toEqual({ text: "", error: "unconfigured" });

      // Restore correct encryption secret, then verify key deletion invalidates cache & allows env fallback again
      process.env["AI_SETTINGS_ENCRYPTION_KEY"] = TEST_ENC_SECRET;
      await resolveRuntimeGeminiConfig(); // warm cache with dbKey2
      await handleAiProviderSettingsDelete(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "DELETE",
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
        }),
        deps,
      );
      const afterDelete = await resolveRuntimeGeminiConfig();
      expect(afterDelete).toMatchObject({
        ok: true,
        apiKey: fallbackEnvKey,
        source: "environment_secret",
      });

      // 5. Database is unavailable -> explicit persistence_unavailable error, NO silent env fallback
      const brokenStore: AiProviderStoreAdapter = {
        mode: "encrypted_store",
        missingConfig: () => [],
        load: async () => {
          throw new Error("connection refused");
        },
        save: async () => {
          throw new Error("connection refused");
        },
      };
      setAiProviderStoreOverrideForTests(brokenStore);
      const dbDown = await resolveRuntimeGeminiConfig();
      expect(dbDown.ok).toBe(false);
      if (!dbDown.ok) {
        expect(dbDown.error).toBe("persistence_unavailable");
      }
      const getWhenDown = await handleAiProviderSettingsGet(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
        }),
        { store: brokenStore, encryptionSecret: TEST_ENC_SECRET, verifyUser: makeVerifier("admin") },
      );
      expect(getWhenDown.status).toBe(503);
      expect(((await getWhenDown.json()) as { error?: string }).error).toBe("persistence_unavailable");
    } finally {
      if (prevEnvKey === undefined) delete process.env["GEMINI_API_KEY"];
      else process.env["GEMINI_API_KEY"] = prevEnvKey;
      if (prevEnc === undefined) delete process.env["AI_SETTINGS_ENCRYPTION_KEY"];
      else process.env["AI_SETTINGS_ENCRYPTION_KEY"] = prevEnc;
    }
  });

  it("enforces strict RLS on ai_provider_settings and read-only self-check on app_admins in migration 0008", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "drizzle/migrations/0008_ai_provider_settings.sql"),
      "utf8",
    );
    expect(sql).toContain("ALTER TABLE public.ai_provider_settings ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.ai_provider_settings FROM PUBLIC, anon, authenticated");
    expect(sql).toContain("GRANT ALL ON public.ai_provider_settings TO service_role");
    expect(sql).toContain("ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("GRANT SELECT ON public.app_admins TO authenticated");
  });

  it("supports secure one-time owner admin bootstrap when no admins exist and permanently locks afterwards", async () => {
    const { adapter } = createInMemoryEncryptedStore();
    const bootstrapSecret = "owner-bootstrap-secret-32-characters!";
    const adminTable = new Set<string>();

    const deps: AiSettingsServerDeps = {
      store: adapter,
      encryptionSecret: TEST_ENC_SECRET,
      bootstrapSecret,
      verifyUser: makeVerifier("non_admin"),
      checkAdminTable: async (userId) => adminTable.has(userId),
      countAdminRows: async () => adminTable.size,
      insertAdminRow: async (userId) => {
        adminTable.add(userId);
        return true;
      },
    };

    const prevAdminEmails = process.env["AI_ADMIN_EMAILS"];
    const prevAdminIds = process.env["AI_ADMIN_USER_IDS"];
    delete process.env["AI_ADMIN_EMAILS"];
    delete process.env["AI_ADMIN_USER_IDS"];

    try {
      // 1) Non-admin sees 403 with bootstrapAvailable=true while app_admins is empty
      const forbiddenBefore = await handleAiProviderSettingsGet(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          headers: { Authorization: `Bearer ${USER_TOKEN}` },
        }),
        deps,
      );
      expect(forbiddenBefore.status).toBe(403);
      const beforeJson = (await forbiddenBefore.json()) as {
        error?: string;
        bootstrapAvailable?: boolean;
      };
      expect(beforeJson.error).toBe("forbidden");
      expect(beforeJson.bootstrapAvailable).toBe(true);

      // 2) Short or wrong secret is rejected (400 / 403)
      const shortRes = await handleAiProviderBootstrapAdminPost(
        new Request("http://localhost:3000/api/ai-provider-settings/bootstrap-admin", {
          method: "POST",
          headers: { Authorization: `Bearer ${USER_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ secret: "too-short" }),
        }),
        deps,
      );
      expect(shortRes.status).toBe(400);

      const wrongRes = await handleAiProviderBootstrapAdminPost(
        new Request("http://localhost:3000/api/ai-provider-settings/bootstrap-admin", {
          method: "POST",
          headers: { Authorization: `Bearer ${USER_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ secret: "wrong-bootstrap-secret-32-chars!!" }),
        }),
        deps,
      );
      expect(wrongRes.status).toBe(403);
      expect(adminTable.size).toBe(0);

      // 3) Unconfirmed email is rejected even with valid secret
      const unconfirmedRes = await handleAiProviderBootstrapAdminPost(
        new Request("http://localhost:3000/api/ai-provider-settings/bootstrap-admin", {
          method: "POST",
          headers: { Authorization: `Bearer ${USER_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ secret: bootstrapSecret }),
        }),
        {
          ...deps,
          verifyUser: async () => ({
            ok: true,
            user: {
              id: "user-2",
              email: "unconfirmed@linguavision.app",
              emailConfirmed: false,
              appMetadata: {},
            },
          }),
        },
      );
      expect(unconfirmedRes.status).toBe(403);
      expect(adminTable.size).toBe(0);

      // 4) Valid confirmed user + exact secret claims owner admin once
      const claimRes = await handleAiProviderBootstrapAdminPost(
        new Request("http://localhost:3000/api/ai-provider-settings/bootstrap-admin", {
          method: "POST",
          headers: { Authorization: `Bearer ${USER_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ secret: bootstrapSecret }),
        }),
        deps,
      );
      expect(claimRes.status).toBe(200);
      expect(adminTable.has("user-2")).toBe(true);

      // 5) Claimed user can now read AI provider settings
      const afterGet = await handleAiProviderSettingsGet(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          headers: { Authorization: `Bearer ${USER_TOKEN}` },
        }),
        deps,
      );
      expect(afterGet.status).toBe(200);

      // 6) Bootstrap permanently locks once an admin row exists
      const secondClaim = await handleAiProviderBootstrapAdminPost(
        new Request("http://localhost:3000/api/ai-provider-settings/bootstrap-admin", {
          method: "POST",
          headers: { Authorization: `Bearer ${USER_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ secret: bootstrapSecret }),
        }),
        deps,
      );
      expect(secondClaim.status).toBe(403);
      const secondJson = (await secondClaim.json()) as { bootstrapAvailable?: boolean };
      expect(secondJson.bootstrapAvailable).toBe(false);
    } finally {
      if (prevAdminEmails === undefined) delete process.env["AI_ADMIN_EMAILS"];
      else process.env["AI_ADMIN_EMAILS"] = prevAdminEmails;
      if (prevAdminIds === undefined) delete process.env["AI_ADMIN_USER_IDS"];
      else process.env["AI_ADMIN_USER_IDS"] = prevAdminIds;
    }
  });

  it("retries 503 UNAVAILABLE up to 2 times, separates Primary vs Fallback diagnostics, persists reload state, and marks service operational when fallback works", async () => {
    const { adapter } = createInMemoryEncryptedStore({
      encryptedApiKey: encryptApiKey("AIzaDiagnosticRetryKey_1234567", TEST_ENC_SECRET),
      keyHint: "AIza••••4567",
      keyUpdatedAt: "2026-12-10T00:00:00.000Z",
      generationModel: "gemini-4-hydrogen",
      transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
      lastTestStatus: null,
      lastTestAt: null,
      lastTestMessage: null,
      lastGenerationTest: null,
      lastTranscriptionTest: null,
      updatedBy: "admin-1",
      updatedAt: "2026-12-10T00:00:00.000Z",
    });

    const probedGenModels: string[] = [];
    const probedTransModels: string[] = [];

    const retryClient = (_key: string, _apiVersion: "v1" | "v1beta"): GeminiProbeClient => ({
      models: {
        list: async () => ({
          page: [
            { name: "models/gemini-3.5-flash-lite", supportedActions: ["generateContent"] },
            { name: "models/gemini-4-hydrogen", supportedActions: ["generateContent"] },
          ],
        }),
        generateContent: async ({ model }) => {
          probedGenModels.push(model);
          if (model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "UNAVAILABLE: high demand", status: 503 });
          }
          return { text: "OK" };
        },
      },
      interactions: {
        create: async (params) => {
          probedTransModels.push(String(params["model"] ?? ""));
          return { output_text: "" };
        },
      },
    });

    const deps: AiSettingsServerDeps = {
      store: adapter,
      encryptionSecret: TEST_ENC_SECRET,
      verifyUser: makeVerifier("admin"),
      createGeminiClient: retryClient,
      fallbackModel: "gemini-3.5-flash-lite",
      retryBaseDelayMs: 0,
    };

    const res = await handleAiProviderTestPost(
      new Request("http://localhost:3000/api/ai-provider-settings/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "all" }),
      }),
      deps,
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      settings: {
        generationModel: string;
        generationFallbackModel?: string;
        transcriptionModel: string;
        lastTest: {
          status: string | null;
          usedFallback?: boolean;
          generation: { status: string; model: string } | null;
          generationFallback?: { status: string; model: string } | null;
          transcription: { status: string; model: string } | null;
        };
      };
      test: {
        ok: boolean;
        overallStatus: string;
        usedFallback?: boolean;
        generation: { status: string; model: string };
        generationFallback?: { status: string; model: string };
        transcription: { status: string; model: string };
      };
    };

    expect(probedGenModels).toEqual([
      "gemini-4-hydrogen",
      "gemini-4-hydrogen",
      "gemini-4-hydrogen",
      "gemini-3.5-flash-lite",
    ]);
    expect(probedTransModels).toEqual(["gemini-3.5-transcribe"]);
    expect(body.ok).toBe(true);
    expect(body.test.ok).toBe(true);
    expect(body.test.overallStatus).toBe("connected");
    expect(body.test.usedFallback).toBe(true);
    expect(body.test.generation.status).toBe("provider_unavailable");
    expect(body.test.generation.model).toBe("gemini-4-hydrogen");
    expect(body.test.generationFallback?.status).toBe("connected");
    expect(body.test.generationFallback?.model).toBe("gemini-3.5-flash-lite");
    expect(body.test.transcription.status).toBe("connected");
    expect(body.test.transcription.model).toBe("gemini-3.5-transcribe");
    expect(body.settings.transcriptionModel).toBe("gemini-3.5-transcribe");
    expect(DEFAULT_GENERATION_MODEL).toBe("gemini-3.5-flash-lite");
    expect(DEFAULT_TRANSCRIPTION_MODEL).toBe("gemini-3.5-transcribe");

    // Reloading settings preserves separated primary & fallback diagnostics
    const reloadRes = await handleAiProviderSettingsGet(
      new Request("http://localhost:3000/api/ai-provider-settings", {
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
      }),
      deps,
    );
    expect(reloadRes.status).toBe(200);
    const reloaded = (await reloadRes.json()) as {
      settings: {
        generationModel: string;
        lastTest: {
          status: string | null;
          usedFallback?: boolean;
          generation: { status: string; model: string } | null;
          generationFallback?: { status: string; model: string } | null;
        };
      };
    };
    expect(reloaded.settings.lastTest.status).toBe("connected");
    expect(reloaded.settings.lastTest.usedFallback).toBe(true);
    expect(reloaded.settings.lastTest.generation?.model).toBe("gemini-4-hydrogen");
    expect(reloaded.settings.lastTest.generation?.status).toBe("provider_unavailable");
    expect(reloaded.settings.lastTest.generationFallback?.model).toBe("gemini-3.5-flash-lite");
    expect(reloaded.settings.lastTest.generationFallback?.status).toBe("connected");
  });

  it("saves admin generationModel switch from gemini-4-hydrogen to gemini-3.5-flash-lite even during transient 503 and persists across reloads", async () => {
    const { adapter, getRawRecord } = createInMemoryEncryptedStore({
      encryptedApiKey: encryptApiKey("AIzaSaveSwitchKey_1234567890", TEST_ENC_SECRET),
      keyHint: "AIza••••7890",
      keyUpdatedAt: "2026-12-10T00:00:00.000Z",
      generationModel: "gemini-4-hydrogen",
      transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
      lastTestStatus: "provider_unavailable",
      lastTestAt: "2026-12-10T00:00:00.000Z",
      lastTestMessage: "503 UNAVAILABLE",
      lastGenerationTest: {
        status: "provider_unavailable",
        model: "gemini-4-hydrogen",
        testedAt: "2026-12-10T00:00:00.000Z",
        message: "503 UNAVAILABLE",
      },
      lastTranscriptionTest: null,
      updatedBy: "admin-1",
      updatedAt: "2026-12-10T00:00:00.000Z",
    });
    setAiProviderStoreOverrideForTests(adapter);

    const prevEnc = process.env["AI_SETTINGS_ENCRYPTION_KEY"];
    process.env["AI_SETTINGS_ENCRYPTION_KEY"] = TEST_ENC_SECRET;

    try {
      const transient503Client = (_key: string, _apiVersion: "v1" | "v1beta"): GeminiProbeClient => ({
        models: {
          list: async () => {
            throw new ApiError({ message: "503 UNAVAILABLE (high demand)", status: 503 });
          },
          generateContent: async () => {
            throw new ApiError({ message: "503 UNAVAILABLE (high demand)", status: 503 });
          },
        },
        interactions: {
          create: async () => ({ output_text: "" }),
        },
      });

      const deps: AiSettingsServerDeps = {
        store: adapter,
        encryptionSecret: TEST_ENC_SECRET,
        verifyUser: makeVerifier("admin"),
        createGeminiClient: transient503Client,
        retryBaseDelayMs: 0,
      };

      const saveRes = await handleAiProviderSettingsSave(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          method: "PUT",
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            generationModel: "gemini-3.5-flash-lite",
            transcriptionModel: "gemini-3.5-transcribe",
          }),
        }),
        deps,
      );
      expect(saveRes.status).toBe(200);
      const saveBody = (await saveRes.json()) as {
        ok: boolean;
        settings: { generationModel: string; lastTest: { status: string | null } };
      };
      expect(saveBody.ok).toBe(true);
      expect(saveBody.settings.generationModel).toBe("gemini-3.5-flash-lite");
      expect(saveBody.settings.lastTest.status).toBeNull();
      expect(getRawRecord()?.generationModel).toBe("gemini-3.5-flash-lite");

      const reloadRes = await handleAiProviderSettingsGet(
        new Request("http://localhost:3000/api/ai-provider-settings", {
          headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
        }),
        deps,
      );
      expect(reloadRes.status).toBe(200);
      const reloadBody = (await reloadRes.json()) as {
        settings: { generationModel: string; transcriptionModel: string };
      };
      expect(reloadBody.settings.generationModel).toBe("gemini-3.5-flash-lite");
      expect(reloadBody.settings.transcriptionModel).toBe("gemini-3.5-transcribe");

      const runtime = await resolveRuntimeGeminiConfig();
      expect(runtime.ok).toBe(true);
      if (runtime.ok) {
        expect(runtime.generationModel).toBe("gemini-3.5-flash-lite");
      }
    } finally {
      if (prevEnc === undefined) delete process.env["AI_SETTINGS_ENCRYPTION_KEY"];
      else process.env["AI_SETTINGS_ENCRYPTION_KEY"] = prevEnc;
    }
  });

  it("reports provider_unavailable honestly when BOTH primary and fallback generation models fail with 503", async () => {
    const { adapter } = createInMemoryEncryptedStore({
      encryptedApiKey: encryptApiKey("AIzaDoubleFailureKey_1234567", TEST_ENC_SECRET),
      keyHint: "AIza••••4567",
      keyUpdatedAt: "2026-12-10T00:00:00.000Z",
      generationModel: "gemini-4-hydrogen",
      transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
      lastTestStatus: null,
      lastTestAt: null,
      lastTestMessage: null,
      lastGenerationTest: null,
      lastTranscriptionTest: null,
      updatedBy: "admin-1",
      updatedAt: "2026-12-10T00:00:00.000Z",
    });

    const failingClient = (_key: string, _apiVersion: "v1" | "v1beta"): GeminiProbeClient => ({
      models: {
        list: async () => ({
          page: [{ name: "models/gemini-4-hydrogen", supportedActions: ["generateContent"] }],
        }),
        generateContent: async () => {
          throw new ApiError({ message: "UNAVAILABLE: high demand", status: 503 });
        },
      },
      interactions: {
        create: async () => ({ output_text: "" }),
      },
    });

    const res = await handleAiProviderTestPost(
      new Request("http://localhost:3000/api/ai-provider-settings/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "all" }),
      }),
      {
        store: adapter,
        encryptionSecret: TEST_ENC_SECRET,
        verifyUser: makeVerifier("admin"),
        createGeminiClient: failingClient,
        fallbackModel: "gemini-3.5-flash-lite",
        retryBaseDelayMs: 0,
      },
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      test: {
        overallStatus: string;
        usedFallback?: boolean;
        generation: { status: string; model: string };
        generationFallback?: { status: string; model: string };
      };
    };
    expect(body.ok).toBe(false);
    expect(body.test.overallStatus).toBe("provider_unavailable");
    expect(body.test.usedFallback).toBeUndefined();
    expect(body.test.generation.status).toBe("provider_unavailable");
    expect(body.test.generationFallback?.status).toBe("provider_unavailable");
  });
});
