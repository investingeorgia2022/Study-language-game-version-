import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rootUniverseAi, walkSentencesAi } from "./studio.server";

const lang = z.enum(["ka", "en", "he"]);
export const rootUniverse = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ root: z.string().regex(/^[\u05D0-\u05EA]{3}$/), target: lang }).parse(d))
  .handler(async ({ data }) => rootUniverseAi(data.root, data.target));

export const walkSentences = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      words: z.array(z.object({ word: z.string().min(1).max(40), meaning: z.string().min(1).max(80) })).min(1).max(8),
      lang,
      targetLang: lang.optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => walkSentencesAi(data.words, data.lang, data.targetLang ?? "he"));
