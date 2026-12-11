import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  gradeAndCompleteMission,
  type WordQuestServerDeps,
} from "@/lib/wordquest.server";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

const missionSubmitSchema = z.object({
  missionId: z.string().trim().min(1).max(64),
  courseLang: z.enum(["ka", "en", "he"]),
  explanationLang: z.enum(["ka", "en", "he"]),
  seed: z.string().trim().min(1).max(128),
  answers: z
    .array(
      z.object({
        index: z.number().int().min(0).max(20),
        choice: z.string().max(400),
        responseMs: z.number().min(0).max(600_000),
      }),
    )
    .max(20)
    .optional(),
  memoryResult: z
    .object({
      pairsMatched: z.number().int().min(0).max(20),
      moves: z.number().int().min(0).max(200),
      elapsedMs: z.number().min(0).max(600_000),
    })
    .optional(),
  speakingResult: z
    .object({
      verifiedCount: z.number().int().min(0).max(20),
      totalCount: z.number().int().min(1).max(20),
    })
    .optional(),
});

export async function handleWordQuestMissionPost(
  request: Request,
  deps?: WordQuestServerDeps,
): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }
  const parsed = missionSubmitSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { ok: false, error: "invalid_request", message: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400, headers: NO_STORE },
    );
  }
  const res = await gradeAndCompleteMission(request, parsed.data, deps);
  const body = await res.json();
  return Response.json(body, { status: res.status, headers: NO_STORE });
}

export const Route = createFileRoute("/api/games/wordquest/mission")({
  server: {
    handlers: {
      POST: async ({ request }) => handleWordQuestMissionPost(request),
    },
  },
});
