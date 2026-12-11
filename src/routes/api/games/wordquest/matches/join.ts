import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  handleWordQuestJoinMatchPost,
  type WordQuestServerDeps,
} from "@/lib/wordquest.server";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

const joinSchema = z.object({
  inviteCode: z.string().trim().min(6).max(24),
  displayName: z.string().trim().min(1).max(32).optional(),
});

export async function handleMatchJoinPost(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }
  const parsed = joinSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400, headers: NO_STORE });
  }
  const res = await handleWordQuestJoinMatchPost(
    request,
    {
      inviteCode: parsed.data.inviteCode,
      ...(parsed.data.displayName ? { displayName: parsed.data.displayName } : {}),
    },
    deps,
  );
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export const Route = createFileRoute("/api/games/wordquest/matches/join")({
  server: {
    handlers: {
      POST: async ({ request }) => handleMatchJoinPost(request),
    },
  },
});
