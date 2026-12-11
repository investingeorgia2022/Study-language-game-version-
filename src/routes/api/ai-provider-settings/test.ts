// Admin-only endpoint for live Google Gemini diagnostics (/api/ai-provider-settings/test).
// Separately verifies API key authentication, generation model execution, and transcription model execution.
import { createFileRoute } from "@tanstack/react-router";
import { testAiProviderSchema } from "@/lib/ai-provider-settings";
import {
  requireAiAdmin,
  runAdminGeminiConnectionTest,
  runAdminOpenAiConnectionTest,
  type AiSettingsServerDeps,
} from "@/lib/ai-provider-settings.server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

function jsonNoStore(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function handleAiProviderTestPost(
  request: Request,
  deps?: AiSettingsServerDeps,
): Promise<Response> {
  const auth = await requireAiAdmin(request, deps);
  if (!auth.ok) {
    return jsonNoStore({ ok: false, error: auth.error, message: auth.message }, auth.status);
  }

  let rawBody: unknown = {};
  const text = await request.text();
  if (text.trim()) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return jsonNoStore({ ok: false, error: "invalid_request", message: "Invalid JSON request body." }, 400);
    }
  }

  const parsed = testAiProviderSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        ok: false,
        error: "invalid_request",
        message: parsed.error.issues[0]?.message || "Invalid test request payload.",
      },
      400,
    );
  }

  const { test, settings } =
    parsed.data.provider === "openai"
      ? await runAdminOpenAiConnectionTest(parsed.data, auth.user.id, deps)
      : await runAdminGeminiConnectionTest(parsed.data, auth.user.id, deps);
  return jsonNoStore({ ok: test.ok, test, settings }, 200);
}

export const Route = createFileRoute("/api/ai-provider-settings/test")({
  server: {
    handlers: {
      POST: async ({ request }) => handleAiProviderTestPost(request),
    },
  },
});
