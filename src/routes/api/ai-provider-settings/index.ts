// Admin-only API endpoint for reading, saving/updating, and clearing AI Provider Settings (/api/ai-provider-settings).
// Enforces server-verified Bearer JWT + administrator authorization on every HTTP method.
import { createFileRoute } from "@tanstack/react-router";
import { saveAiProviderSettingsSchema } from "@/lib/ai-provider-settings";
import {
  clearAdminAiProviderKey,
  getAdminAiProviderSettingsView,
  requireAiAdmin,
  saveAdminAiProviderSettings,
  type AiSettingsServerDeps,
} from "@/lib/ai-provider-settings.server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

function jsonNoStore(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function handleAiProviderSettingsGet(
  request: Request,
  deps?: AiSettingsServerDeps,
): Promise<Response> {
  const auth = await requireAiAdmin(request, deps);
  if (!auth.ok) {
    return jsonNoStore(
      {
        ok: false,
        error: auth.error,
        message: auth.message,
        ...(auth.error === "forbidden"
          ? { bootstrapAvailable: Boolean(auth.bootstrapAvailable) }
          : {}),
      },
      auth.status,
    );
  }
  try {
    const settings = await getAdminAiProviderSettingsView(deps);
    return jsonNoStore({ ok: true, settings }, 200);
  } catch {
    return jsonNoStore(
      {
        ok: false,
        error: "persistence_unavailable",
        message: "AI provider settings database is unavailable. Verify Supabase connectivity and migration 0008_ai_provider_settings.sql.",
      },
      503,
    );
  }
}

export async function handleAiProviderSettingsSave(
  request: Request,
  deps?: AiSettingsServerDeps,
): Promise<Response> {
  const auth = await requireAiAdmin(request, deps);
  if (!auth.ok) {
    return jsonNoStore({ ok: false, error: auth.error, message: auth.message }, auth.status);
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ ok: false, error: "invalid_request", message: "Invalid JSON request body." }, 400);
  }

  const parsed = saveAiProviderSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        ok: false,
        error: "invalid_request",
        message: parsed.error.issues[0]?.message || "Invalid AI provider settings payload.",
      },
      400,
    );
  }

  const result = await saveAdminAiProviderSettings(parsed.data, auth.user.id, deps);
  if (!result.ok) {
    return jsonNoStore(
      {
        ok: false,
        error: result.error,
        ...(result.diagnosticStatus ? { diagnosticStatus: result.diagnosticStatus } : {}),
        message: result.message,
      },
      result.status,
    );
  }

  return jsonNoStore({ ok: true, settings: result.settings }, 200);
}

export async function handleAiProviderSettingsDelete(
  request: Request,
  deps?: AiSettingsServerDeps,
): Promise<Response> {
  const auth = await requireAiAdmin(request, deps);
  if (!auth.ok) {
    return jsonNoStore({ ok: false, error: auth.error, message: auth.message }, auth.status);
  }

  let provider: "google_gemini" | "openai" = "google_gemini";
  try {
    const url = new URL(request.url, "http://localhost");
    if (url.searchParams.get("provider") === "openai") {
      provider = "openai";
    } else {
      const bodyText = await request.text().catch(() => "");
      if (bodyText.trim()) {
        const parsed = JSON.parse(bodyText) as { provider?: unknown };
        if (parsed?.provider === "openai") {
          provider = "openai";
        }
      }
    }
  } catch {
    // Keep default provider when URL/body cannot be parsed
  }

  const result = await clearAdminAiProviderKey(auth.user.id, deps, provider);
  if (!result.ok) {
    return jsonNoStore({ ok: false, error: result.error, message: result.message }, result.status);
  }
  return jsonNoStore({ ok: true, settings: result.settings }, 200);
}

export const Route = createFileRoute("/api/ai-provider-settings/")({
  server: {
    handlers: {
      GET: async ({ request }) => handleAiProviderSettingsGet(request),
      POST: async ({ request }) => handleAiProviderSettingsSave(request),
      PUT: async ({ request }) => handleAiProviderSettingsSave(request),
      DELETE: async ({ request }) => handleAiProviderSettingsDelete(request),
    },
  },
});
