import { parseJson, runGemini, runStructured } from "./ai.server";
import type { ObjectiveObservations, PostSessionReportPayload } from "./exchange-loop";
import type { XLang } from "./exchange";

const NAMES: Record<XLang, string> = { ka: "Georgian", en: "English", he: "Hebrew" };

export async function exchangeTopicAi(a: XLang, b: XLang, interests: string[]) {
  const r = await runGemini([
    { role: "system", content: `You suggest one friendly conversation starter for two language-exchange partners (they may be children, keep it safe and age-appropriate). Base it on their shared interests: ${interests.join(", ") || "everyday life"}. Write one short open question. Respond ONLY with JSON {"a":"<the question in ${NAMES[a]}>","b":"<the same question in ${NAMES[b]}>"}.` },
    { role: "user", content: "Give us a topic." },
  ], true);
  const j = r.error ? null : parseJson<{ a?: string; b?: string }>(r.text);
  if (!j?.a || !j?.b) return { a: "", b: "", error: r.error ?? "unavailable" };
  return { a: j.a, b: j.b, error: null as string | null };
}

/** Whole-sentence translation for a chat message; labelled as AI in the UI. */
export async function translateMessageAi(text: string, target: XLang, signal?: AbortSignal) {
  const r = await runGemini([
    { role: "system", content: `Translate the user's chat message into ${NAMES[target]}. Keep meaning and tone. If you cannot translate it, return an empty string. Respond ONLY with JSON {"t":"<translation>"}.` },
    { role: "user", content: text },
  ], true, signal ? { signal } : undefined);
  const j = r.error ? null : parseJson<{ t?: string }>(r.text);
  return j?.t ? { text: j.t, error: null as string | null } : { text: "", error: r.error ?? "unavailable" };
}

const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };

export type Polish = { polished: string; note: string; changed: boolean; error: string | null };
/** How a native speaker would phrase the learner's draft, before it is sent. */
export async function polishMessageAi(text: string, native: XLang): Promise<Polish> {
  const r = await runStructured<{ polished: string; note: string; changed: boolean }>(
    "polish",
    obj({ polished: str, note: str, changed: { type: "boolean" } }),
    `A language learner wrote a chat message to a language-exchange partner. Keep the language the message is written in and its meaning and tone.
"polished": how a friendly native speaker would naturally write the same message. "changed": false when the draft is already natural and correct (then "polished" equals the draft). "note": one short sentence in ${NAMES[native]} explaining the most important change, or "" when nothing changed.
Do not add new content. The learner may be a child: keep it age-appropriate.`,
    text,
  );
  if (!r.data) return { polished: "", note: "", changed: false, error: r.error ?? "unavailable" };
  return { polished: r.data.polished.trim(), note: r.data.note.trim(), changed: r.data.changed && r.data.polished.trim() !== text.trim(), error: null };
}

/** First sentence of a story the two partners continue in turns. */
export async function storyOpeningAi(a: XLang, b: XLang, interests: string[]) {
  const r = await runStructured<{ a: string; b: string }>(
    "story_opening",
    obj({ a: str, b: str }),
    `Two language-exchange partners (they may be children, keep it safe and age-appropriate) will write a story together, one sentence each in turn. Write one intriguing opening sentence, simple enough for a learner, inspired by: ${interests.join(", ") || "everyday life"}.
"a": the sentence in ${NAMES[a]}. "b": the same sentence in ${NAMES[b]}.`,
    "Start our story.",
  );
  return r.data?.a && r.data.b ? { a: r.data.a, b: r.data.b, error: null as string | null } : { a: "", b: "", error: r.error ?? "unavailable" };
}

export type StoryReview = { feedback: string; phrases: { phrase: string; meaning: string }[]; error: string | null };
/** Kind feedback on the finished story plus a few phrases worth keeping. */
export async function storyReviewAi(lines: string[], native: XLang, signal?: AbortSignal): Promise<StoryReview> {
  const r = await runStructured<{ feedback: string; phrases: { phrase: string; meaning: string }[] }>(
    "story_review",
    obj({ feedback: str, phrases: { type: "array", items: obj({ phrase: str, meaning: str }) } }),
    `Two language-exchange partners wrote a short story together, one line each. Reply for a reader whose native language is ${NAMES[native]}.
"feedback": two or three warm sentences in ${NAMES[native]} about the story and one thing to improve in the language.
"phrases": 3 to 5 useful words or short phrases taken from the story that are NOT in ${NAMES[native]}, each with its "meaning" in ${NAMES[native]}. If there are none, return an empty list. Never invent phrases that are not in the story.`,
    lines.join("\n"),
    signal ? { signal } : undefined,
  );
  if (!r.data) return { feedback: "", phrases: [], error: r.error ?? "unavailable" };
  return { feedback: r.data.feedback.trim(), phrases: r.data.phrases.filter((x) => x.phrase.trim() && x.meaning.trim()).slice(0, 5), error: null };
}

export type PrepRoleplayResult = {
  partnerLine: string;
  translationHint: string;
  usefulPhrases: { phrase: string; meaning: string }[];
  coachingNote: string;
  error: string | null;
};

/** Private before-session AI role-play coach for a single learner preparing for a partner exchange. */
export async function prepRoleplayAi(params: {
  topicTitle: string;
  goal: string;
  nativeLang: XLang;
  targetLang: XLang;
  level: string;
  userDraft: string;
}): Promise<PrepRoleplayResult> {
  const r = await runStructured<{
    partnerLine: string;
    translationHint: string;
    usefulPhrases: { phrase: string; meaning: string }[];
    coachingNote: string;
  }>(
    "exchange_prep_roleplay",
    obj({
      partnerLine: str,
      translationHint: str,
      usefulPhrases: { type: "array", items: obj({ phrase: str, meaning: str }) },
      coachingNote: str,
    }),
    `You are helping a CEFR ${params.level} learner practice privately BEFORE meeting a language exchange partner.
Topic: ${params.topicTitle || "Everyday conversation"}. Goal: ${params.goal || "Natural dialogue"}.
Reply as a friendly partner in ${NAMES[params.targetLang]} ("partnerLine"), give a short translation/meaning hint in ${NAMES[params.nativeLang]} ("translationHint"), up to 3 useful ${NAMES[targetLangName(params.targetLang)]} phrases with ${NAMES[params.nativeLang]} meanings ("usefulPhrases"), and one concise tip in ${NAMES[params.nativeLang]} ("coachingNote").
Never fabricate prior partner history. Keep content safe and age-appropriate.`,
    params.userDraft || `Start a short role-play warm-up on: ${params.topicTitle}`,
  );
  if (!r.data) {
    return {
      partnerLine: "",
      translationHint: "",
      usefulPhrases: [],
      coachingNote: "",
      error: r.error ?? "unavailable",
    };
  }
  return {
    partnerLine: r.data.partnerLine.trim(),
    translationHint: r.data.translationHint.trim(),
    usefulPhrases: r.data.usefulPhrases.filter((x) => x.phrase.trim() && x.meaning.trim()).slice(0, 3),
    coachingNote: r.data.coachingNote.trim(),
    error: null,
  };
}

function targetLangName(l: XLang): XLang {
  return l;
}

type FeedbackAiRaw = {
  topicsSummary: string;
  vocabularyAttempted: { word: string; meaning: string; contextSnippet: string; sourceLang: XLang }[];
  corrections: { original: string; corrected: string; explanation: string; skill: "grammar" | "vocabulary" | "pragmatic" }[];
  improvedPhrasing: { before: string; after: string; why: string }[];
  followUpPractice: {
    title: string;
    skill: "vocabulary" | "grammar" | "pragmatic" | "speaking";
    targetRoute: "/vocabulary" | "/practice" | "/teacher";
    tab?: "cloze" | "scramble";
    scenePrompt?: string;
  }[];
  uncertaintyNotices: string[];
};

/** Grounded post-session feedback synthesized strictly after verifying multi-participant consent. */
export async function sessionFeedbackAi(params: {
  learnerNative: XLang;
  learnerTarget: XLang;
  learnerLevel: string;
  topicTitle: string;
  goal: string;
  learnerId: string;
  messages: { sender_id: string; content: string; audio_url: string | null }[];
  objectiveObservations: ObjectiveObservations;
  signal?: AbortSignal;
}): Promise<{ payload: PostSessionReportPayload | null; error: string | null }> {
  const transcriptLines = params.messages
    .filter((m) => m.content.trim().length > 0)
    .slice(-50)
    .map((m) => `${m.sender_id === params.learnerId ? "Learner" : "Partner"}: ${m.content.trim()}`);

  if (transcriptLines.length === 0) {
    return { payload: null, error: "no_text_messages" };
  }

  const r = await runStructured<FeedbackAiRaw>(
    "exchange_session_feedback",
    obj({
      topicsSummary: str,
      vocabularyAttempted: {
        type: "array",
        items: obj({
          word: str,
          meaning: str,
          contextSnippet: str,
          sourceLang: { type: "string", enum: ["ka", "en", "he"] },
        }),
      },
      corrections: {
        type: "array",
        items: obj({
          original: str,
          corrected: str,
          explanation: str,
          skill: { type: "string", enum: ["grammar", "vocabulary", "pragmatic"] },
        }),
      },
      improvedPhrasing: {
        type: "array",
        items: obj({ before: str, after: str, why: str }),
      },
      followUpPractice: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: str,
            skill: { type: "string", enum: ["vocabulary", "grammar", "pragmatic", "speaking"] },
            targetRoute: { type: "string", enum: ["/vocabulary", "/practice", "/teacher"] },
            tab: { type: "string", enum: ["cloze", "scramble"] },
            scenePrompt: str,
          },
          required: ["title", "skill", "targetRoute"],
          additionalProperties: false,
        },
      },
      uncertaintyNotices: { type: "array", items: str },
    }),
    `Analyze this consented language exchange transcript ONLY from the actual lines provided. Reply explanations in ${NAMES[params.learnerNative]}. Learner is studying ${NAMES[params.learnerTarget]} at CEFR ${params.learnerLevel}.
Session topic: ${params.topicTitle || "Free chat"}. Goal: ${params.goal || "Conversation"}.
CRITICAL GROUNDING RULES:
- Never invent sentences, words, or mistakes that are not present in the transcript.
- Focus corrections strictly on Learner lines (max 4 high-value corrections). Never penalize regional dialect, accent, or informal partner banter.
- Separate uncertainty clearly in "uncertaintyNotices": if sample size is small (<4 learner lines) or voice notes exist (${params.objectiveObservations.voiceNoteCount} voice notes without acoustic grading) or code-switching/Georgian/Hebrew nuances are ambiguous, state uncertainty honestly.
- Suggest 1 to 3 concrete followUpPractice items linking to "/vocabulary", "/practice" (tab "cloze" or "scramble"), or "/teacher" (with scenePrompt).`,
    transcriptLines.join("\n"),
    params.signal ? { signal: params.signal } : undefined,
  );

  if (!r.data) {
    return { payload: null, error: r.error ?? "unavailable" };
  }

  const baseUncertainty = [...r.data.uncertaintyNotices.filter((x) => x.trim())];
  if (params.objectiveObservations.voiceNoteCount > 0) {
    baseUncertainty.unshift(
      `${params.objectiveObservations.voiceNoteCount} voice note(s) were exchanged without acoustic pronunciation scoring.`,
    );
  }
  if (transcriptLines.length < 4) {
    baseUncertainty.push("Limited text sample size — observations reflect only the available messages.");
  }

  return {
    payload: {
      mode: "ai_assisted",
      generatedAt: new Date().toISOString(),
      providerLabel: "Google Gemini",
      objectiveObservations: params.objectiveObservations,
      aiInterpretation: {
        topicsSummary: r.data.topicsSummary.trim(),
        vocabularyAttempted: r.data.vocabularyAttempted.filter((v) => v.word.trim()).slice(0, 6),
        corrections: r.data.corrections.filter((c) => c.original.trim() && c.corrected.trim()).slice(0, 4),
        improvedPhrasing: r.data.improvedPhrasing.filter((p) => p.before.trim() && p.after.trim()).slice(0, 3),
        followUpPractice: r.data.followUpPractice.slice(0, 3),
        uncertaintyNotices: [...new Set(baseUncertainty)].slice(0, 4),
      },
      reflectionPrompts: [
        "Which phrase from this conversation feels most useful to reuse next time?",
        "Was any correction surprising or specific to context?",
      ],
    },
    error: null,
  };
}
