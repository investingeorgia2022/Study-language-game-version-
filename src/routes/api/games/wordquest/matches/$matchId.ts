import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  handleWordQuestMatchActionPost,
  handleWordQuestMatchDetailGet,
  type WordQuestServerDeps,
} from "@/lib/wordquest.server";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ready"), isReady: z.boolean() }),
  z.object({ action: z.literal("start") }),
  z.object({
    action: z.literal("answer"),
    questionIndex: z.number().int().min(0).max(29),
    selectedChoice: z.string().min(1).max(240),
    responseMs: z.number().min(0).max(600_000),
  }),
  z.object({ action: z.literal("rematch") }),
]);

export async function handleMatchDetailGet(
  request: Request,
  matchId: string,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const res = await handleWordQuestMatchDetailGet(request, matchId, deps);
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export async function handleMatchDetailPost(
  request: Request,
  matchId: string,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }
  const parsed = actionSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400, headers: NO_STORE });
  }
  const res = await handleWordQuestMatchActionPost(request, matchId, parsed.data, deps);
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export const Route = createFileRoute("/api/games/wordquest/matches/$matchId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => handleMatchDetailGet(request, params.matchId),
      POST: async ({ request, params }) => handleMatchDetailPost(request, params.matchId),
    },
  },
});
