// Client- and server-safe Zod schemas for AI Tutor API routes and server functions.
import { z } from "zod";

export const langSchema = z.enum(["he", "en", "ka"]);
export const levelSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
export const modeSchema = z.enum([
  "free_conversation",
  "guided",
  "roleplay",
  "vocabulary",
  "grammar",
  "exam_prep",
]);
export const scenarioSchema = z.enum([
  "cafe",
  "market",
  "directions",
  "doctor",
  "travel",
  "work",
  "interview",
  "study",
]);
export const correctionPrefSchema = z.enum(["immediate", "after_response", "on_request"]);
export const memoryCategorySchema = z.enum([
  "goal",
  "topic",
  "vocab_pattern",
  "grammar_pattern",
  "session_note",
]);
export const memoryOriginSchema = z.enum(["user_profile", "explicit_saved", "inferred_observation"]);

export const tutorTurnInputSchema = z.object({
  profileId: z.string().trim().min(1).max(64).default("parent"),
  idempotencyKey: z.string().trim().min(4).max(160).optional(),
  learning: langSchema,
  native: langSchema,
  level: levelSchema,
  mode: modeSchema,
  scenario: scenarioSchema.optional(),
  photoScene: z.string().max(1500).optional(),
  topic: z.string().max(200).optional(),
  goal: z.string().max(200).optional(),
  correctionPref: correctionPrefSchema.default("after_response"),
  hintsEnabled: z.boolean().default(true),
  nativeExplanations: z.boolean().default(true),
  childSafe: z.boolean().default(false),
  demonstratedLevelNote: z.string().max(160).optional(),
  memories: z
    .array(
      z.object({
        category: memoryCategorySchema,
        origin: memoryOriginSchema,
        content: z.string().min(1).max(240),
      }),
    )
    .max(8)
    .default([]),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2500),
      }),
    )
    .max(25),
});

export type TutorTurnInput = z.infer<typeof tutorTurnInputSchema>;
