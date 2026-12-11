// Server API endpoint for dedicated acoustic pronunciation assessment (/api/pronunciation-assess).
// Enforces server-side authentication, per-user rate/daily quotas, audio bounds, and zero fake fallback scores.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { assessAcousticPronunciation, type PronunciationDeps } from "@/lib/pronunciation.server";
import { checkTutorQuotaAsync, resolveServerAuthAndBucket } from "@/lib/tutor.server";
import { langSchema } from "@/lib/tutor-schemas";

const assessInputSchema = z.object({
  profileId: z.string().trim().min(1).max(64).default("parent"),
  language: langSchema,
  targetText: z.string().trim().min(1).max(400),
  audioBase64: z.string().min(64).max(4_000_000).regex(/^[A-Za-z0-9+/=]+$/),
  mime: z.enum(["audio/wav", "audio/ogg;codecs=opus"]),
});

export async function handlePronunciationAssessPost(
  request: Request,
  deps?: PronunciationDeps,
): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400 });
  }

  const parsed = assessInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400 });
  }

  const data = parsed.data;
  const authBucket = await resolveServerAuthAndBucket(request, data.profileId);
  if (!authBucket.ok) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const quota = await checkTutorQuotaAsync(authBucket.bucketKey, "pronunciation");
  if (!quota.ok) {
    return Response.json({ ok: false, error: quota.error }, { status: 429 });
  }

  const result = await assessAcousticPronunciation(
    {
      audioBase64: data.audioBase64,
      mime: data.mime,
      language: data.language,
      targetText: data.targetText,
    },
    deps,
  );

  if (result.ok) {
    return Response.json(result, { status: 200 });
  }

  const status =
    result.error === "not_configured"
      ? 503
      : result.error === "rate_limited" || result.error === "quota_exceeded"
        ? 429
        : result.error === "timeout"
          ? 504
          : result.error === "no_speech" ||
              result.error === "unsupported_language" ||
              result.error === "invalid_request"
            ? 422
            : 502;

  return Response.json(result, { status });
}

export const Route = createFileRoute("/api/pronunciation-assess")({
  server: {
    handlers: {
      POST: async ({ request }) => handlePronunciationAssessPost(request),
    },
  },
});
