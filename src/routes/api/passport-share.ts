// Public verification endpoint for scoped, expiring, revocable Language Passport share links.
// Uses POST so optional passcodes never appear in URLs; enforces rate limiting, noindex headers,
// and never exposes private account data.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  buildViewerHint,
  resolvePublicPassportShare,
  type PassportShareStoreAdapter,
} from "@/lib/passport.server";

const requestSchema = z.object({
  token: z.string().trim().min(10).max(128),
  passcode: z.string().trim().max(64).optional(),
});

const NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

export async function handlePassportSharePost(
  request: Request,
  deps?: { store?: PassportShareStoreAdapter },
): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "invalid_request" },
      { status: 400, headers: NOINDEX_HEADERS },
    );
  }

  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { ok: false, error: "invalid_request" },
      { status: 400, headers: NOINDEX_HEADERS },
    );
  }

  const fwd =
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "direct";
  const result = await resolvePublicPassportShare({
    token: parsed.data.token,
    passcode: parsed.data.passcode,
    clientKey: `ip:${fwd}`,
    viewerHint: buildViewerHint(request),
    ...(deps?.store ? { store: deps.store } : {}),
  });

  if (result.ok) {
    return Response.json(result, { status: 200, headers: NOINDEX_HEADERS });
  }

  const status =
    result.error === "invalid_request"
      ? 400
      : result.error === "passcode_required" || result.error === "invalid_passcode"
        ? 401
        : result.error === "not_found"
          ? 404
          : result.error === "expired" || result.error === "revoked"
            ? 410
            : result.error === "rate_limited"
              ? 429
              : 503;

  return Response.json(result, { status, headers: NOINDEX_HEADERS });
}

export const Route = createFileRoute("/api/passport-share")({
  server: {
    handlers: {
      POST: async ({ request }) => handlePassportSharePost(request),
    },
  },
});
