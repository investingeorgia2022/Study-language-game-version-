import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { translateTextWithGoogle, translateWordsWithGoogle } from "./translate.server";

export const googleTranslateText = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        text: z.string().min(1).max(8000),
        target: z.enum(["he", "ka", "en"]),
        source: z.enum(["he", "ka", "en", "auto"]).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) =>
    translateTextWithGoogle(data.text, data.target, data.source ?? "auto"),
  );

export const googleTranslateWords = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        words: z.array(z.string().min(1).max(64)).min(1).max(30),
        target: z.enum(["he", "ka", "en"]),
        source: z.enum(["he", "ka", "en", "auto"]).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) =>
    translateWordsWithGoogle(data.words, data.target, data.source ?? "auto"),
  );
