// One-time owner administrator bootstrap endpoint (/api/ai-provider-settings/bootstrap-admin).
// Locked permanently as soon as any administrator exists in app_admins or server env allowlists.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  bootstrapOwnerAdminAccount,
  type AiSettingsServerDeps,
} from "@/lib/ai-provider-settings.server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

const bootstrapBodySchema = z.object({
  secret: z.string().trim().min(16).max(256),
});

function jsonNoStore(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function handleAiProviderBootstrapAdminPost(
  request: Request,
  deps?: AiSettingsServerDeps,
): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore(
      { ok: false, error: "invalid_request", message: "Invalid JSON request body." },
      400,
    );
  }

  const parsed = bootstrapBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        ok: false,
        error: "invalid_request",
        message: "Bootstrap secret must be at least 16 characters.",
      },
      400,
    );
  }

  const result = await bootstrapOwnerAdminAccount(
    request,
    parsed.data.secret,
    deps,
  );
  if (!result.ok) {
    return jsonNoStore(
      {
        ok: false,
        error: result.error,
        message: result.message,
        ...(result.error === "forbidden"
          ? { bootstrapAvailable: Boolean(result.bootstrapAvailable) }
          : {}),
      },
      result.status,
    );
  }

  return jsonNoStore({ ok: true, role: "admin" }, 200);
}

export const Route = createFileRoute("/api/ai-provider-settings/bootstrap-admin")({
  server: {
    handlers: {
      POST: async ({ request }) => handleAiProviderBootstrapAdminPost(request),
    },
  },
});
