import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  computeObjectiveObservations,
  evaluateSessionAiConsent,
  moderateExchangeText,
  type PostSessionReportPayload,
} from "./exchange-loop";
import {
  exchangeTopicAi,
  polishMessageAi,
  prepRoleplayAi,
  sessionFeedbackAi,
  storyOpeningAi,
  storyReviewAi,
  translateMessageAi,
} from "./exchange.server";

const lang = z.enum(["ka", "en", "he"]);
const CONSENT_WATCH_MS = 750;

export async function verifySessionAiConsent(
  supabase: SupabaseClient<Database>,
  userId: string,
  matchId: string,
  sessionId?: string,
) {
  const { data: match, error: matchErr } = await supabase
    .from("exchange_matches")
    .select("id,user_1_id,user_2_id,status")
    .eq("id", matchId)
    .maybeSingle();
  if (matchErr || !match || match.status === "declined") {
    return { allowed: false as const, reason: "match_unavailable" as const };
  }
  if (match.user_1_id !== userId && match.user_2_id !== userId) {
    return { allowed: false as const, reason: "forbidden" as const };
  }

  const { data: blocks } = await supabase
    .from("exchange_blocks")
    .select("blocker_id,blocked_id")
    .or(
      `and(blocker_id.eq.${match.user_1_id},blocked_id.eq.${match.user_2_id}),and(blocker_id.eq.${match.user_2_id},blocked_id.eq.${match.user_1_id})`,
    )
    .limit(1);
  if (blocks && blocks.length > 0) {
    return { allowed: false as const, reason: "blocked" as const };
  }

  let targetSessionId = sessionId;
  if (targetSessionId) {
    const { data: boundSession } = await supabase
      .from("exchange_sessions")
      .select("id")
      .eq("id", targetSessionId)
      .eq("match_id", matchId)
      .maybeSingle();
    if (!boundSession) {
      return { allowed: false as const, reason: "session_not_found" as const };
    }
  } else {
    const { data: latest } = await supabase
      .from("exchange_sessions")
      .select("id")
      .eq("match_id", matchId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    targetSessionId = latest?.id;
  }

  if (!targetSessionId) {
    return { allowed: false as const, reason: "consent_required" as const };
  }

  const { data: consents } = await supabase
    .from("exchange_session_consents")
    .select("session_id,user_id,consent_status,process_text,process_voice")
    .eq("session_id", targetSessionId);

  const evalResult = evaluateSessionAiConsent({
    participantIds: [match.user_1_id, match.user_2_id],
    consents: (consents ?? []).map((c) => ({
      session_id: c.session_id,
      user_id: c.user_id,
      consent_status: c.consent_status as "pending" | "granted" | "declined" | "revoked",
      process_text: c.process_text,
      process_voice: c.process_voice,
    })),
    requireText: true,
    requireVoice: false,
  });

  if (!evalResult.allowed) {
    return { allowed: false as const, reason: evalResult.reason };
  }
  return { allowed: true as const, match, sessionId: targetSessionId };
}

/**
 * Guards every Gemini partner-conversation call with:
 * 1. Immediate pre-Gemini consent revalidation (after any DB transcript reads).
 * 2. Live in-flight AbortController watch that cancels waiting/retries if consent is revoked.
 * 3. Immediate post-Gemini revalidation before persisting or returning any AI output.
 *
 * Network boundary limit: once an HTTPS payload reaches Google's Gemini endpoint, those
 * transmitted bytes cannot be recalled over the wire, but AbortController cancels response
 * processing/retries and the post-check discards output without persisting or returning it.
 */
export async function runConsentedAiExecution<T>(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  matchId: string;
  sessionId?: string | undefined;
  watchIntervalMs?: number;
  execute: (signal: AbortSignal) => Promise<T>;
}): Promise<{ ok: true; value: T } | { ok: false; reason: string }> {
  const preGate = await verifySessionAiConsent(params.supabase, params.userId, params.matchId, params.sessionId);
  if (!preGate.allowed) {
    return { ok: false, reason: preGate.reason };
  }

  const controller = new AbortController();
  let revokedInFlightReason: string | null = null;
  let polling = false;
  const watchMs = params.watchIntervalMs ?? CONSENT_WATCH_MS;

  const timer = setInterval(() => {
    if (polling || controller.signal.aborted) return;
    polling = true;
    void verifySessionAiConsent(params.supabase, params.userId, params.matchId, preGate.sessionId)
      .then((liveGate) => {
        if (!liveGate.allowed) {
          revokedInFlightReason = liveGate.reason;
          controller.abort("consent_revoked");
        }
      })
      .catch(() => {
        // Keep current flight checked cleanly by postGate
      })
      .finally(() => {
        polling = false;
      });
  }, watchMs);

  let value: T;
  try {
    value = await params.execute(controller.signal);
  } catch (err) {
    clearInterval(timer);
    if (revokedInFlightReason) {
      return { ok: false, reason: revokedInFlightReason };
    }
    throw err;
  }
  clearInterval(timer);

  if (revokedInFlightReason) {
    return { ok: false, reason: revokedInFlightReason };
  }

  const postGate = await verifySessionAiConsent(
    params.supabase,
    params.userId,
    params.matchId,
    preGate.sessionId,
  );
  if (!postGate.allowed) {
    return { ok: false, reason: postGate.reason };
  }

  return { ok: true, value };
}

export const exchangeTopic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ a: lang, b: lang, interests: z.array(z.string().max(30)).max(24) }).parse(d))
  .handler(async ({ data }) => exchangeTopicAi(data.a, data.b, data.interests));

export const exchangeTranslate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      text: z.string().min(1).max(2000),
      target: lang,
      matchId: z.string().uuid(),
      sessionId: z.string().uuid().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const res = await runConsentedAiExecution({
      supabase: context.supabase,
      userId: context.userId,
      matchId: data.matchId,
      sessionId: data.sessionId,
      execute: (signal) => translateMessageAi(data.text, data.target, signal),
    });
    if (!res.ok) {
      return { text: "", error: res.reason };
    }
    return res.value;
  });

export const exchangePolish = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().min(2).max(2000), native: lang }).parse(d))
  .handler(async ({ data }) => polishMessageAi(data.text, data.native));

export const exchangeStoryOpening = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ a: lang, b: lang, interests: z.array(z.string().max(30)).max(24) }).parse(d))
  .handler(async ({ data }) => storyOpeningAi(data.a, data.b, data.interests));

export const exchangeStoryReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      lines: z.array(z.string().min(1).max(600)).min(2).max(40),
      native: lang,
      matchId: z.string().uuid(),
      sessionId: z.string().uuid().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const res = await runConsentedAiExecution({
      supabase: context.supabase,
      userId: context.userId,
      matchId: data.matchId,
      sessionId: data.sessionId,
      execute: (signal) => storyReviewAi(data.lines, data.native, signal),
    });
    if (!res.ok) {
      return { feedback: "", phrases: [], error: res.reason };
    }
    return res.value;
  });

export const exchangePrepRoleplay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      topicTitle: z.string().max(160),
      goal: z.string().max(240),
      nativeLang: lang,
      targetLang: lang,
      level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
      userDraft: z.string().max(600),
    }).parse(d),
  )
  .handler(async ({ data }) => prepRoleplayAi(data));

export async function executeExchangeSendMessage(
  supabase: SupabaseClient<Database>,
  userId: string,
  data: {
    matchId: string;
    content: string;
    audioUrl?: string | undefined;
  },
) {
  let cleanContent = data.content.trim();
  if (!data.audioUrl || cleanContent.length > 0) {
    const mod = moderateExchangeText(data.content);
    if (!mod.ok) {
      return { ok: false as const, error: mod.reason };
    }
    cleanContent = mod.cleanText;
  }

  if (data.audioUrl) {
    if (
      !data.audioUrl.startsWith(`${data.matchId}/`) ||
      data.audioUrl.includes("..") ||
      !/^[a-f0-9-]+\/[A-Za-z0-9._-]+$/i.test(data.audioUrl)
    ) {
      return { ok: false as const, error: "invalid_audio_path" as const };
    }
  }

  const { error } = await supabase.from("exchange_messages").insert({
    match_id: data.matchId,
    sender_id: userId,
    content: cleanContent,
    ...(data.audioUrl ? { audio_url: data.audioUrl } : {}),
  });
  if (error) {
    if (error.message.includes("rate_limit_exceeded")) return { ok: false as const, error: "rate_limit" as const };
    if (error.message.includes("unsafe_link_blocked")) return { ok: false as const, error: "unsafe_link" as const };
    return { ok: false as const, error: "send_failed" as const };
  }
  return { ok: true as const, error: null };
}

export const exchangeSendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      matchId: z.string().uuid(),
      content: z.string().max(2000),
      audioUrl: z.string().max(300).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) =>
    executeExchangeSendMessage(context.supabase, context.userId, data),
  );

export const exchangeGenerateSessionFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      matchId: z.string().uuid(),
      sessionId: z.string().uuid(),
    }).parse(d),
  )
  .handler(async ({ data, context }): Promise<{ report: PostSessionReportPayload | null; error: string | null }> => {
    // Gate 1: Reject unauthorized callers / unconsented sessions before reading transcript
    const gate = await verifySessionAiConsent(context.supabase, context.userId, data.matchId, data.sessionId);
    if (!gate.allowed) {
      return { report: null, error: gate.reason };
    }

    const { data: sessionRow } = await context.supabase
      .from("exchange_sessions")
      .select("*")
      .eq("id", data.sessionId)
      .eq("match_id", data.matchId)
      .maybeSingle();
    if (!sessionRow) return { report: null, error: "session_not_found" };

    const [{ data: profiles }, { data: messages }] = await Promise.all([
      context.supabase
        .from("exchange_profiles")
        .select("user_id,native_language,target_language,level")
        .in("user_id", [gate.match.user_1_id, gate.match.user_2_id]),
      context.supabase
        .from("exchange_messages")
        .select("sender_id,content,audio_url,correction,created_at")
        .eq("match_id", data.matchId)
        .order("created_at", { ascending: true })
        .limit(200),
    ]);

    const me = profiles?.find((p) => p.user_id === context.userId);
    if (!me) return { report: null, error: "profile_missing" };

    const msgList = messages ?? [];
    const objectiveObservations = computeObjectiveObservations({
      messages: msgList,
      learnerId: context.userId,
      sessionStartIso: sessionRow.started_at,
      sessionEndIso: sessionRow.ended_at,
      includeExcerpts: true,
    });

    if (objectiveObservations.totalMessages === 0) {
      return { report: null, error: "no_source_data" };
    }

    const relevantMsgs = msgList.filter((m) => {
      if (!sessionRow.started_at) return true;
      const t = new Date(m.created_at).getTime();
      const s = new Date(sessionRow.started_at).getTime() - 60_000;
      const e = sessionRow.ended_at ? new Date(sessionRow.ended_at).getTime() + 60_000 : Number.POSITIVE_INFINITY;
      return t >= s && t <= e;
    });

    // Gate 2 + In-flight watch + Gate 3 before persist/return
    const runResult = await runConsentedAiExecution({
      supabase: context.supabase,
      userId: context.userId,
      matchId: data.matchId,
      sessionId: data.sessionId,
      execute: (signal) =>
        sessionFeedbackAi({
          learnerNative: me.native_language as "ka" | "en" | "he",
          learnerTarget: me.target_language as "ka" | "en" | "he",
          learnerLevel: me.level,
          topicTitle: sessionRow.topic_title,
          goal: sessionRow.goal,
          learnerId: context.userId,
          messages: relevantMsgs,
          objectiveObservations,
          signal,
        }),
    });

    if (!runResult.ok) {
      return { report: null, error: runResult.reason };
    }

    const ai = runResult.value;
    if (!ai.payload) {
      return { report: null, error: ai.error ?? "unavailable" };
    }

    await context.supabase.from("exchange_feedback_reports").upsert(
      {
        session_id: data.sessionId,
        match_id: data.matchId,
        owner_id: context.userId,
        mode: "ai_assisted",
        report_payload: ai.payload as unknown as Json,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "session_id,owner_id" },
    );

    return { report: ai.payload, error: null };
  });
