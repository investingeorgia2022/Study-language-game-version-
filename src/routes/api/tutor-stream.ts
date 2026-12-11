// Real-time Server-Sent Events (SSE) endpoint for AI Tutor streaming turns.
// Preserves server-side Bearer authentication, per-user rate limits & quotas,
// idempotent retries, safety checks, and upstream abort on client cancellation.
import { createFileRoute } from "@tanstack/react-router";
import { tutorTurnInputSchema } from "@/lib/tutor-schemas";
import {
  resolveServerAuthAndBucket,
  streamTutorTurn,
  type TutorTurnBuildParams,
} from "@/lib/tutor.server";

export type TutorStreamDeps = {
  deltaSource?: Parameters<typeof streamTutorTurn>[2]["deltaSource"];
};

function sseFrame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function handleTutorStreamPost(
  request: Request,
  deps?: TutorStreamDeps,
): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400 });
  }

  const parsed = tutorTurnInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400 });
  }

  const data = parsed.data;
  const authBucket = await resolveServerAuthAndBucket(request, data.profileId);
  if (!authBucket.ok) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const turnParams: TutorTurnBuildParams = {
    learning: data.learning,
    native: data.native,
    level: data.level,
    mode: data.mode,
    ...(data.scenario ? { scenario: data.scenario } : {}),
    ...(data.photoScene ? { photoScene: data.photoScene } : {}),
    ...(data.topic ? { topic: data.topic } : {}),
    ...(data.goal ? { goal: data.goal } : {}),
    correctionPref: data.correctionPref,
    hintsEnabled: data.hintsEnabled,
    nativeExplanations: data.nativeExplanations,
    childSafe: data.childSafe,
    ...(data.demonstratedLevelNote ? { demonstratedLevelNote: data.demonstratedLevelNote } : {}),
    memories: data.memories,
    messages: data.messages,
  };

  const encoder = new TextEncoder();
  const abortCtrl = new AbortController();
  let closed = false;
  let keepAliveTimer: ReturnType<typeof setInterval> | undefined;

  const onRequestAbort = () => {
    abortCtrl.abort();
  };
  if (request.signal.aborted) {
    abortCtrl.abort();
  } else {
    request.signal.addEventListener("abort", onRequestAbort, { once: true });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
          abortCtrl.abort();
        }
      };

      safeEnqueue(sseFrame("start", { ok: true }));

      keepAliveTimer = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 12_000);

      try {
        const result = await streamTutorTurn(turnParams, authBucket.bucketKey, {
          signal: abortCtrl.signal,
          ...(data.idempotencyKey ? { idempotencyKey: data.idempotencyKey } : {}),
          ...(deps?.deltaSource ? { deltaSource: deps.deltaSource } : {}),
          onDelta: (delta) => {
            if (delta.length > 0) {
              safeEnqueue(sseFrame("delta", { delta }));
            }
          },
        });

        if (!closed && !abortCtrl.signal.aborted) {
          if (result.ok) {
            safeEnqueue(sseFrame("done", result));
          } else {
            safeEnqueue(sseFrame("error", { ok: false, error: result.error }));
          }
        }
      } catch {
        if (!closed && !abortCtrl.signal.aborted) {
          safeEnqueue(sseFrame("error", { ok: false, error: "unavailable" }));
        }
      } finally {
        if (keepAliveTimer !== undefined) clearInterval(keepAliveTimer);
        request.signal.removeEventListener("abort", onRequestAbort);
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            /* stream already closed */
          }
        }
      }
    },
    cancel() {
      closed = true;
      if (keepAliveTimer !== undefined) clearInterval(keepAliveTimer);
      request.signal.removeEventListener("abort", onRequestAbort);
      abortCtrl.abort();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export const Route = createFileRoute("/api/tutor-stream")({
  server: {
    handlers: {
      POST: async ({ request }) => handleTutorStreamPost(request),
    },
  },
});
