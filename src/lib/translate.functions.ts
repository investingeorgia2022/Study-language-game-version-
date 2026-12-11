import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { translateWordsAi } from "./translate.server";

export const translateWords = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        words: z.array(z.string().min(1).max(64)).min(1).max(30),
        context: z.string().max(2000),
        target: z.enum(["he", "ka", "en"]),
        alternatives: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => translateWordsAi(data.words, data.context, data.target, data.alternatives));
