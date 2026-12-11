import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  getWordQuestDashboardState,
  updateWordQuestProfileSettings,
  type WordQuestServerDeps,
} from "@/lib/wordquest.server";
import type { IslandId } from "@/lib/wordquest";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

const updateSchema = z.object({
  displayName: z.string().trim().min(2).max(32).optional(),
  avatarBadge: z.string().trim().min(1).max(32).optional(),
  selectedIsland: z
    .enum([
      "welcome_island",
      "forest_of_words",
      "crystal_mountain",
      "ocean_of_listening",
      "sentence_castle",
      "dragons_challenge",
      "legendary_island",
    ])
    .optional(),
});

export async function handleWordQuestProfileGet(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  const res = await getWordQuestDashboardState(request, deps);
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export async function handleWordQuestProfilePost(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }
  const parsed = updateSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400, headers: NO_STORE });
  }
  const res = await updateWordQuestProfileSettings(
    request,
    {
      ...(parsed.data.displayName ? { displayName: parsed.data.displayName } : {}),
      ...(parsed.data.avatarBadge ? { avatarBadge: parsed.data.avatarBadge } : {}),
      ...(parsed.data.selectedIsland ? { selectedIsland: parsed.data.selectedIsland as IslandId } : {}),
    },
    deps,
  );
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export const Route = createFileRoute("/api/games/wordquest/profile")({
  server: {
    handlers: {
      GET: async ({ request }) => handleWordQuestProfileGet(request),
      POST: async ({ request }) => handleWordQuestProfilePost(request),
    },
  },
});
