// Admin-only endpoint to discover models actually accessible to the configured or supplied Gemini API key (/api/ai-provider-settings/models).
import { createFileRoute } from "@tanstack/react-router";
import { listModelsInputSchema } from "@/lib/ai-provider-settings";
import {
  listAccessibleGeminiModels,
  listAccessibleOpenAiModels,
  requireAiAdmin,
  resolveAdminCandidateApiKey,
  type AiSettingsServerDeps,
} from "@/lib/ai-provider-settings.server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

function jsonNoStore(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function handleAiProviderModelsPost(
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

  const parsed = listModelsInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        ok: false,
        error: "invalid_request",
        message: parsed.error.issues[0]?.message || "Invalid request payload.",
      },
      400,
    );
  }

  const provider = parsed.data.provider;
  const candidate = await resolveAdminCandidateApiKey(parsed.data.apiKey, deps, provider);
  if (!candidate.ok) {
    return jsonNoStore(
      {
        ok: false,
        error: candidate.error,
        status: "provider_unavailable",
        message: candidate.message,
        models: [],
      },
      503,
    );
  }
  const listed =
    provider === "openai"
      ? await listAccessibleOpenAiModels(candidate.apiKey, deps)
      : await listAccessibleGeminiModels(candidate.apiKey, deps);
  if (!listed.ok) {
    const httpStatus =
      listed.status === "missing_credentials"
        ? 400
        : listed.status === "invalid_credentials"
          ? 401
          : listed.status === "permission_denied"
            ? 403
            : listed.status === "rate_limited"
              ? 429
              : listed.status === "timeout"
                ? 504
                : 502;
    return jsonNoStore(
      {
        ok: false,
        provider,
        status: listed.status,
        testedAt: listed.testedAt,
        message: listed.message,
        models: [],
      },
      httpStatus,
    );
  }

  return jsonNoStore(
    {
      ok: true,
      provider,
      status: "connected",
      testedAt: listed.testedAt,
      models: listed.models,
    },
    200,
  );
}

export const Route = createFileRoute("/api/ai-provider-settings/models")({
  server: {
    handlers: {
      POST: async ({ request }) => handleAiProviderModelsPost(request),
    },
  },
});
