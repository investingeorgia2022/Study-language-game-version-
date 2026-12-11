import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import type { IslandId } from "@/lib/wordquest";
import {
  handleWordQuestCreateMatchPost,
  handleWordQuestMatchesGet,
  type WordQuestServerDeps,
} from "@/lib/wordquest.server";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

const createMatchSchema = z.object({
  learningLang: z.enum(["ka", "en", "he"]),
  explanationLang: z.enum(["ka", "en", "he"]),
  islandId: z
    .enum([
      "welcome_island",
      "forest_of_words",
      "crystal_mountain",
      "ocean_of_listening",
      "sentence_castle",
      "dragons_challenge",
      "legendary_island",
    ])
    .default("welcome_island"),
  questionCount: z.number().int().min(4).max(10).optional(),
  maxPlayers: z.number().int().min(2).max(4).optional(),
  displayName: z.string().trim().min(1).max(32).optional(),
});

export async function handleMatchesGet(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const res = await handleWordQuestMatchesGet(request, deps);
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export async function handleMatchesPost(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }
  const parsed = createMatchSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400, headers: NO_STORE });
  }
  const res = await handleWordQuestCreateMatchPost(
    request,
    {
      learningLang: parsed.data.learningLang,
      explanationLang: parsed.data.explanationLang,
      islandId: parsed.data.islandId as IslandId,
      ...(parsed.data.questionCount !== undefined ? { questionCount: parsed.data.questionCount } : {}),
      ...(parsed.data.maxPlayers !== undefined ? { maxPlayers: parsed.data.maxPlayers } : {}),
      ...(parsed.data.displayName ? { displayName: parsed.data.displayName } : {}),
    },
    deps,
  );
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export const Route = createFileRoute("/api/games/wordquest/matches/")({
  server: {
    handlers: {
      GET: async ({ request }) => handleMatchesGet(request),
      POST: async ({ request }) => handleMatchesPost(request),
    },
  },
});
