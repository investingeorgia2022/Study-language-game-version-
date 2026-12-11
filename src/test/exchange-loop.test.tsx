import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  navigateMock,
  serverFnMock,
  serverFnCalls,
  fetchNotesMock,
  fetchReportMock,
  fetchHighlightsMock,
  saveConsentMock,
  upsertSessionMock,
  toastErrorMock,
  supabaseFromMock,
} = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  serverFnMock: vi.fn(),
  serverFnCalls: [] as { fn: unknown; args: unknown[] }[],
  fetchNotesMock: vi.fn(),
  fetchReportMock: vi.fn(),
  fetchHighlightsMock: vi.fn(),
  saveConsentMock: vi.fn(),
  upsertSessionMock: vi.fn(),
  toastErrorMock: vi.fn(),
  supabaseFromMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: supabaseFromMock,
  },
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastErrorMock,
    success: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: (fn: unknown) => (...args: unknown[]) => {
      serverFnCalls.push({ fn, args });
      return serverFnMock(...args);
    },
  };
});

vi.mock("@/lib/exchange", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/exchange")>();
  return {
    ...actual,
    fetchMySessionNotes: fetchNotesMock,
    fetchMyFeedbackReport: fetchReportMock,
    fetchSharedHighlights: fetchHighlightsMock,
    saveSessionConsent: saveConsentMock,
    upsertSessionPlan: upsertSessionMock,
  };
});

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  ConsentControlBar,
  PostSessionReflectionAndReport,
  SessionPrepCard,
} from "@/components/lv/exchange/SessionLoopPanels";
import { StoryMode } from "@/components/lv/exchange/Wingman";
import type { XMatch, XMessage, XProfile, XSession, XSessionConsent } from "@/lib/exchange";
import {
  buildSelfReflectionReport,
  checkClientMessageRate,
  computeExchangeSkillProgress,
  computeObjectiveObservations,
  evaluateSessionAiConsent,
  moderateExchangeText,
  suggestTopicsForPair,
  type PostSessionReportPayload,
} from "@/lib/exchange-loop";
import {
  exchangeSendMessage,
  exchangeStoryOpening,
  executeExchangeSendMessage,
  runConsentedAiExecution,
  verifySessionAiConsent,
} from "@/lib/exchange.functions";
import { takeScene, takeSceneTargetLang } from "@/lib/handoff";
import { LangProvider, type UiLang } from "@/lib/i18n";
import { clearAllIntelligence, getLearningEvents, type LearningEvent } from "@/lib/intelligence";
import { hasWord, replaceVocab } from "@/lib/vocab";

const ME: XProfile = {
  id: "prof-1",
  user_id: "user-1",
  display_name: "Nino",
  avatar_url: null,
  native_language: "ka",
  target_language: "he",
  level: "A2",
  bio: "Learning everyday Hebrew",
  interests: ["cooking", "books"],
  is_minor: false,
  is_online: true,
  last_active_at: "2026-04-01T10:00:00Z",
  timezone: "Asia/Tbilisi",
  availability_note: "Evenings 19:00-21:00",
  accepts_unsolicited: true,
  created_at: "2026-01-01T00:00:00Z",
};

const PARTNER: XProfile = {
  id: "prof-2",
  user_id: "user-2",
  display_name: "Noam",
  avatar_url: null,
  native_language: "he",
  target_language: "ka",
  level: "A2",
  bio: "Learning Georgian",
  interests: ["cooking", "travel"],
  is_minor: false,
  is_online: false,
  last_active_at: "2026-04-01T09:45:00Z",
  timezone: "Asia/Jerusalem",
  availability_note: "Weekdays 18:00-20:00",
  accepts_unsolicited: true,
  created_at: "2026-01-01T00:00:00Z",
};

const MATCH: XMatch = {
  id: "match-1",
  user_1_id: "user-1",
  user_2_id: "user-2",
  status: "active",
  session_started_at: "2026-04-01T10:00:00Z",
  last_interaction_at: "2026-04-01T10:15:00Z",
  created_at: "2026-04-01T09:50:00Z",
};

const SESSION: XSession = {
  id: "sess-1",
  match_id: "match-1",
  status: "active",
  topic_key: "everyday_cafe",
  topic_title: "ყოველდღიური დიალოგი და კულტურული გემოები",
  goal: "შეკვეთა, გემოვნების აღწერა და ზრდილობიანი თხოვნა",
  agenda: [],
  challenge_prompt: "გამოიყენე მინიმუმ 3 ზრდილობიანი ფორმა",
  starter_questions: [],
  vocab_preview: [{ word: "תפריט", meaning: "მენიუ", lang: "he", note: "tafrit" }],
  scheduled_for: "2026-04-02T16:00:00Z",
  creator_timezone: "Asia/Tbilisi",
  partner_timezone: "Asia/Jerusalem",
  ai_provider_label: "Google Gemini",
  retention_policy: "Private",
  created_by: "user-1",
  started_at: "2026-04-01T10:00:00Z",
  ended_at: null,
  created_at: "2026-04-01T09:55:00Z",
  updated_at: "2026-04-01T10:00:00Z",
};

const MESSAGES: XMessage[] = [
  {
    id: "m1",
    match_id: "match-1",
    sender_id: "user-1",
    content: "שלום נועם! אפשר תפריט בבקשה?",
    audio_url: null,
    correction: null,
    created_at: "2026-04-01T10:01:00Z",
  },
  {
    id: "m2",
    match_id: "match-1",
    sender_id: "user-2",
    content: "בטח! הנה התפריט.",
    audio_url: "user-2/note.webm",
    correction: {
      original: "אני רוצה קפה",
      corrected: "אני רוצה קפה, בבקשה",
      explanation: "Add polite closing",
      by: "user-2",
    },
    created_at: "2026-04-01T10:03:00Z",
  },
];

function wrap(ui: React.ReactNode, lang: UiLang = "en") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <LangProvider initial={lang}>
        <div dir={lang === "he" ? "rtl" : "ltr"}>{ui}</div>
      </LangProvider>
    </QueryClientProvider>,
  );
}

describe("Human + AI Learning Loop domain logic", () => {
  it("enforces unanimous informed AI consent before allowing partner conversation processing", () => {
    const u1 = "user-1";
    const u2 = "user-2";

    expect(
      evaluateSessionAiConsent({
        participantIds: [u1, u2],
        consents: [
          { session_id: "s1", user_id: u1, consent_status: "granted", process_text: true, process_voice: false },
        ],
      }),
    ).toMatchObject({ allowed: false, reason: "awaiting_partner", missingUserIds: [u2] });

    expect(
      evaluateSessionAiConsent({
        participantIds: [u1, u2],
        consents: [
          { session_id: "s1", user_id: u1, consent_status: "granted", process_text: true, process_voice: false },
          { session_id: "s1", user_id: u2, consent_status: "declined", process_text: false, process_voice: false },
        ],
      }),
    ).toMatchObject({ allowed: false, reason: "declined_or_revoked", declinedUserIds: [u2] });

    expect(
      evaluateSessionAiConsent({
        participantIds: [u1, u2],
        consents: [
          { session_id: "s1", user_id: u1, consent_status: "granted", process_text: true, process_voice: false },
          { session_id: "s1", user_id: u2, consent_status: "revoked", process_text: false, process_voice: false },
        ],
      }),
    ).toMatchObject({ allowed: false, reason: "declined_or_revoked" });

    expect(
      evaluateSessionAiConsent({
        participantIds: [u1, u2],
        consents: [
          { session_id: "s1", user_id: u1, consent_status: "granted", process_text: true, process_voice: false },
          { session_id: "s1", user_id: u2, consent_status: "granted", process_text: true, process_voice: false },
        ],
        requireText: true,
        requireVoice: true,
      }),
    ).toMatchObject({ allowed: false, reason: "voice_not_consented" });

    expect(
      evaluateSessionAiConsent({
        participantIds: [u1, u2],
        consents: [
          { session_id: "s1", user_id: u1, consent_status: "granted", process_text: true, process_voice: false },
          { session_id: "s1", user_id: u2, consent_status: "granted", process_text: true, process_voice: true },
        ],
        requireText: true,
      }),
    ).toMatchObject({ allowed: true, reason: "all_consented" });
  });

  it("blocks malicious URIs, phishing shorteners, scams, flooding, and harassment while allowing normal multilingual text", () => {
    expect(moderateExchangeText("   ")).toEqual({ ok: false, reason: "empty" });
    expect(moderateExchangeText("Click javascript:alert(1)")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText("data:text/html,<script>alert(1)</script>")).toEqual({
      ok: false,
      reason: "unsafe_link",
    });
    expect(moderateExchangeText("open https://bit.ly/free-prize")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText("Please send money or crypto wallet seed phrase")).toEqual({
      ok: false,
      reason: "scam_or_pii",
    });
    expect(moderateExchangeText("aaaaaaaaaaaaaaaaaaaaa")).toEqual({ ok: false, reason: "spam_flood" });
    expect(moderateExchangeText("idiot")).toEqual({ ok: false, reason: "harassment" });

    // Obfuscated, percent-encoded, entity-encoded, and zero-width URIs
    expect(moderateExchangeText("java\tscript:alert(1)")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText("java%73cript:alert(1)")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText("%6a%61%76%61%73%63%72%69%70%74:alert(1)")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText("&#106;avascript:alert(1)")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText("java\u200Bscript:alert(1)")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText("data:image/svg+xml,<svg onload=alert(1)>")).toEqual({ ok: false, reason: "unsafe_link" });
    expect(moderateExchangeText(null as unknown as string)).toEqual({ ok: false, reason: "empty" });
    expect(moderateExchangeText("გამარჯობა\u0000!")).toEqual({ ok: true, cleanText: "გამარჯობა!" });

    expect(moderateExchangeText("გამარჯობა! שלום, let's practice café vocabulary today.")).toEqual({
      ok: true,
      cleanText: "გამარჯობა! שלום, let's practice café vocabulary today.",
    });

    const now = 100_000;
    const recent = Array.from({ length: 12 }, (_, i) => now - i * 1000);
    expect(checkClientMessageRate(recent, now, 12, 60_000)).toBe(false);
    expect(checkClientMessageRate([now - 70_000], now, 12, 60_000)).toBe(true);
  });

  it("ranks shared-interest topics first and separates objective counts from AI interpretation in self-reflection", () => {
    const topics = suggestTopicsForPair({
      myNative: "ka",
      myTarget: "he",
      myInterests: ["cooking", "books"],
      partnerInterests: ["cooking", "travel"],
      level: "A2",
    });
    expect(topics[0]?.key).toBe("everyday_cafe");
    expect(topics[0]?.vocab.every((v) => v.lang === "he" || v.lang === "ka")).toBe(true);

    const obj = computeObjectiveObservations({
      messages: MESSAGES,
      learnerId: "user-1",
      sessionStartIso: "2026-04-01T10:00:00Z",
      sessionEndIso: "2026-04-01T10:15:00Z",
      includeExcerpts: true,
    });
    expect(obj.learnerMessageCount).toBe(1);
    expect(obj.partnerMessageCount).toBe(1);
    expect(obj.voiceNoteCount).toBe(1);
    expect(obj.peerCorrectionCount).toBe(1);
    expect(obj.durationMinutes).toBe(15);

    const selfReport = buildSelfReflectionReport({
      messages: MESSAGES,
      learnerId: "user-1",
      sessionStartIso: "2026-04-01T10:00:00Z",
    });
    expect(selfReport.mode).toBe("self_reflection");
    expect(selfReport.aiInterpretation).toBeNull();
  });

  it("evaluates real skill improvement across subsequent novel contexts without fabricating progress", () => {
    const base: Omit<LearningEvent, "id" | "timestamp" | "score" | "conditions"> = {
      profileId: "p1",
      targetLang: "he",
      skill: "pragmatic",
      eventKind: "transfer",
      source: "exchange",
      passed: true,
      itemId: "item-1",
      summary: "Cafe",
    };

    expect(computeExchangeSkillProgress([], "p1", "pragmatic").status).toBe("insufficient");

    const improved = computeExchangeSkillProgress(
      [
        { ...base, id: "e1", timestamp: 1000, score: 65, conditions: { mode: "conversation", novelContext: true } },
        { ...base, id: "e2", timestamp: 2000, score: 85, conditions: { mode: "conversation", novelContext: true } },
      ],
      "p1",
      "pragmatic",
    );
    expect(improved).toMatchObject({ status: "improved", priorScore: 65, latestScore: 85, delta: 20 });

    const steady = computeExchangeSkillProgress(
      [
        { ...base, id: "e1", timestamp: 1000, score: 80, conditions: { mode: "conversation", novelContext: true } },
        { ...base, id: "e2", timestamp: 2000, score: 82, conditions: { mode: "conversation", novelContext: true } },
      ],
      "p1",
      "pragmatic",
    );
    expect(steady.status).toBe("steady");
  });
});

describe("Human + AI Learning Loop UI components (EN + RTL Hebrew)", () => {
  beforeEach(() => {
    localStorage.clear();
    replaceVocab([]);
    clearAllIntelligence();
    navigateMock.mockReset();
    serverFnMock.mockReset();
    serverFnCalls.length = 0;
    toastErrorMock.mockReset();
    supabaseFromMock.mockReset();
    fetchNotesMock.mockReset().mockResolvedValue(null);
    fetchReportMock.mockReset().mockResolvedValue(null);
    fetchHighlightsMock.mockReset().mockResolvedValue([]);
    saveConsentMock.mockReset().mockResolvedValue({});
    upsertSessionMock.mockReset().mockResolvedValue(SESSION);
  });

  afterEach(() => {
    cleanup();
  });

  it("blocks AI consent bar until all participants consent and offers non-recording reflection on decline", async () => {
    const onOpenSelfReflection = vi.fn();
    const partialConsents: XSessionConsent[] = [
      {
        session_id: "sess-1",
        user_id: "user-1",
        consent_status: "granted",
        process_text: true,
        process_voice: false,
        disclosed_provider: "Google Gemini",
        retention_disclosure: "Private",
        responded_at: "2026-04-01T10:00:00Z",
        updated_at: "2026-04-01T10:00:00Z",
      },
    ];
    const evalPending = evaluateSessionAiConsent({
      participantIds: ["user-1", "user-2"],
      consents: partialConsents.map((c) => ({
        session_id: c.session_id,
        user_id: c.user_id,
        consent_status: c.consent_status as "granted",
        process_text: c.process_text,
        process_voice: c.process_voice,
      })),
    });

    wrap(
      <ConsentControlBar
        match={MATCH}
        me={ME}
        partner={PARTNER}
        session={SESSION}
        consents={partialConsents}
        consentEval={evalPending}
        onOpenSelfReflection={onOpenSelfReflection}
      />,
      "en",
    );

    expect(
      screen.getByText("AI analysis stays off until both partners consent"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /What is processed\?/i }));
    expect(screen.getAllByText(/Google Gemini/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: "Decline — non-recording reflection" }));
    expect(onOpenSelfReflection).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(saveConsentMock).toHaveBeenCalledWith(
        expect.objectContaining({ sessionId: "sess-1", userId: "user-1", consentStatus: "declined" }),
      );
    });
  });

  it("renders before-session shared plan, strictly private prep toggle, timezones, and 1-click vocab preview save (RTL HE)", async () => {
    wrap(<SessionPrepCard match={MATCH} me={ME} partner={PARTNER} session={{ ...SESSION, status: "planned" }} />, "he");

    expect(screen.getByText(/תוכנית משותפת/)).toBeInTheDocument();
    expect(screen.getByText(/Asia\/Tbilisi/)).toBeInTheDocument();
    expect(screen.getByText(/Asia\/Jerusalem/)).toBeInTheDocument();

    const saveWordBtn = screen.getByRole("button", { name: "שמור במילון" });
    fireEvent.click(saveWordBtn);
    await waitFor(() => {
      expect(hasWord("he>ka|תפריט")).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: /הכנה אישית עם AI/ }));
    expect(screen.getByText(/הכנה אישית · מוסתרת מהשותף/)).toBeInTheDocument();
  });

  it("keeps AI report locked without consent, separates facts vs AI when unlocked, confirms vocab save, and avoids silent sharing", async () => {
    const lockedEval = evaluateSessionAiConsent({
      participantIds: ["user-1", "user-2"],
      consents: [],
    });

    wrap(
      <PostSessionReflectionAndReport
        match={MATCH}
        me={ME}
        partner={PARTNER}
        session={SESSION}
        messages={MESSAGES}
        consentEval={lockedEval}
        profileId="parent"
        forceReflectionOpen={false}
      />,
      "en",
    );

    fireEvent.click(screen.getByRole("tab", { name: "AI Report" }));
    expect(screen.getByText("AI report is locked without mutual consent.")).toBeInTheDocument();
    cleanup();

    const storedPayload: PostSessionReportPayload = {
      mode: "ai_assisted",
      generatedAt: "2026-04-01T10:20:00Z",
      providerLabel: "Google Gemini",
      objectiveObservations: {
        totalMessages: 2,
        learnerMessageCount: 1,
        partnerMessageCount: 1,
        voiceNoteCount: 1,
        peerCorrectionCount: 1,
        durationMinutes: 15,
        learnerExcerptsUsed: ["שלום נועם! אפשר תפריט בבקשה?"],
      },
      aiInterpretation: {
        topicsSummary: "Ordered from a café menu politely.",
        vocabularyAttempted: [
          { word: "חשבון", meaning: "bill", contextSnippet: "אפשר חשבון", sourceLang: "he" },
        ],
        corrections: [
          {
            original: "אני רוצה קפה",
            corrected: "אפשר קפה, בבקשה?",
            explanation: "More polite restaurant phrasing",
            skill: "pragmatic",
          },
        ],
        improvedPhrasing: [],
        followUpPractice: [],
        uncertaintyNotices: ["Short conversation sample — treat suggestions tentatively."],
      },
      reflectionPrompts: [],
    };

    fetchReportMock.mockResolvedValue({
      id: "rep-1",
      session_id: "sess-1",
      match_id: "match-1",
      owner_id: "user-1",
      mode: "ai_assisted",
      report_payload: storedPayload,
      created_at: "2026-04-01T10:20:00Z",
      updated_at: "2026-04-01T10:20:00Z",
    });

    const unlockedEval = evaluateSessionAiConsent({
      participantIds: ["user-1", "user-2"],
      consents: [
        { session_id: "sess-1", user_id: "user-1", consent_status: "granted", process_text: true, process_voice: false },
        { session_id: "sess-1", user_id: "user-2", consent_status: "granted", process_text: true, process_voice: false },
      ],
    });

    wrap(
      <PostSessionReflectionAndReport
        match={MATCH}
        me={ME}
        partner={PARTNER}
        session={SESSION}
        messages={MESSAGES}
        consentEval={unlockedEval}
        profileId="parent"
        forceReflectionOpen={false}
      />,
      "en",
    );

    fireEvent.click(screen.getByRole("tab", { name: "AI Report" }));

    await waitFor(() => {
      expect(screen.getByText("Objective Observations (data-backed)")).toBeInTheDocument();
      expect(screen.getByText(/AI Interpretation/)).toBeInTheDocument();
      expect(screen.getByText("Private · not shared")).toBeInTheDocument();
    });

    // Confirm vocabulary save explicitly adds word + learning event without duplicating on re-click
    const wordCheckbox = screen.getByRole("checkbox");
    expect(hasWord("he>ka|חשבון")).toBe(false);
    fireEvent.click(wordCheckbox);
    fireEvent.click(screen.getByRole("button", { name: /Save selected words/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save selected words/i }));
    expect(hasWord("he>ka|חשבון")).toBe(true);
    expect(getLearningEvents("parent").filter((e) => e.source === "exchange" && e.skill === "vocabulary")).toHaveLength(1);
    expect(getLearningEvents("parent").filter((e) => e.source === "vocab_sm2" && e.skill === "vocabulary")).toHaveLength(1);

    // Self-reflection transfer event also deduplicates even if confidence changes before re-clicking
    fireEvent.click(screen.getByRole("tab", { name: /Self-reflection/i }));
    fireEvent.click(screen.getByRole("button", { name: /Record to Language Intelligence/i }));
    fireEvent.click(screen.getByRole("button", { name: "5" }));
    fireEvent.click(screen.getByRole("button", { name: /Record to Language Intelligence/i }));
    expect(getLearningEvents("parent").filter((e) => e.source === "exchange" && e.skill === "pragmatic")).toHaveLength(1);

    // Handoff preserves target language and navigates to /teacher and /practice?tab=cloze
    fireEvent.click(screen.getByRole("button", { name: /Practice errors with AI Teacher/i }));
    expect(takeScene()).toContain("Practice follow-up");
    expect(takeSceneTargetLang()).toBe("he");
    expect(navigateMock).toHaveBeenCalledWith({ to: "/teacher" });

    fireEvent.click(screen.getByRole("button", { name: /Contextual practice/i }));
    expect(navigateMock).toHaveBeenCalledWith({ to: "/practice", search: { tab: "cloze" } });
  });
});

function mockConsentSupabase(state: {
  blocked?: boolean;
  matchStatus?: string;
  sessionMatchId?: string;
  consents: { session_id: string; user_id: string; consent_status: string; process_text: boolean; process_voice: boolean }[];
}): SupabaseClient<Database> {
  return {
    from: (table: string) => {
      if (table === "exchange_matches") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "match-1",
                  user_1_id: "user-1",
                  user_2_id: "user-2",
                  status: state.matchStatus ?? "active",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "exchange_blocks") {
        return {
          select: () => ({
            or: () => ({
              limit: async () => ({
                data: state.blocked ? [{ blocker_id: "user-1", blocked_id: "user-2" }] : [],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "exchange_sessions") {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              eq: (_c2: string, mVal: string) => ({
                maybeSingle: async () => ({
                  data: (state.sessionMatchId ?? "match-1") === mVal ? { id: val } : null,
                  error: null,
                }),
              }),
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: { id: "sess-1" }, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "exchange_session_consents") {
        return {
          select: () => ({
            eq: async () => ({ data: state.consents, error: null }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
}

describe("Migration 0009 & server consent security invariants", () => {
  it("blocks non-participants, blocked pairs, cross-match sessions, and mid-flight consent revocations", async () => {
    const state = {
      blocked: false,
      matchStatus: "active",
      sessionMatchId: "match-1",
      consents: [
        { session_id: "sess-1", user_id: "user-1", consent_status: "granted", process_text: true, process_voice: false },
        { session_id: "sess-1", user_id: "user-2", consent_status: "granted", process_text: true, process_voice: false },
      ],
    };
    const sb = mockConsentSupabase(state);

    // Non-participant rejected immediately
    await expect(verifySessionAiConsent(sb, "intruder-99", "match-1", "sess-1")).resolves.toMatchObject({
      allowed: false,
      reason: "forbidden",
    });

    // Cross-match session rejected
    state.sessionMatchId = "other-match";
    await expect(verifySessionAiConsent(sb, "user-1", "match-1", "sess-1")).resolves.toMatchObject({
      allowed: false,
      reason: "session_not_found",
    });
    state.sessionMatchId = "match-1";

    // Blocked match rejected
    state.blocked = true;
    await expect(verifySessionAiConsent(sb, "user-1", "match-1", "sess-1")).resolves.toMatchObject({
      allowed: false,
      reason: "blocked",
    });
    state.blocked = false;

    // Concurrent revocation before execute: Gemini call never starts
    state.consents[1]!.consent_status = "revoked";
    const geminiMock = vi.fn(async () => "never");
    await expect(
      runConsentedAiExecution({
        supabase: sb,
        userId: "user-1",
        matchId: "match-1",
        sessionId: "sess-1",
        execute: geminiMock,
      }),
    ).resolves.toEqual({ ok: false, reason: "declined_or_revoked" });
    expect(geminiMock).not.toHaveBeenCalled();

    // Mid-flight revocation while Gemini is running: aborts signal and discards result
    state.consents[1]!.consent_status = "granted";
    let observedAbort = false;
    const midFlight = await runConsentedAiExecution({
      supabase: sb,
      userId: "user-1",
      matchId: "match-1",
      sessionId: "sess-1",
      watchIntervalMs: 10,
      execute: (signal) =>
        new Promise<string>((resolve) => {
          signal.addEventListener("abort", () => {
            observedAbort = true;
            resolve("aborted-output");
          });
          setTimeout(() => {
            state.consents[1]!.consent_status = "revoked";
          }, 15);
          setTimeout(() => resolve("completed-too-late"), 80);
        }),
    });
    expect(observedAbort).toBe(true);
    expect(midFlight).toEqual({ ok: false, reason: "declined_or_revoked" });
  });

  it("enforces hardened owner-only RLS, session immutability, cross-match integrity, and obfuscated URI guards in 0009", () => {
    const sql = readFileSync(resolve("drizzle/migrations/0009_human_ai_learning_loop.sql"), "utf8");

    expect(sql).toContain("ALTER TABLE public.exchange_session_notes ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain('CREATE POLICY "Owner reads own session notes"');
    expect(sql).toContain("user_id = (select auth.uid())");

    expect(sql).toContain("ALTER TABLE public.exchange_feedback_reports ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain('CREATE POLICY "Owner reads own feedback reports"');
    expect(sql).toContain("owner_id = (select auth.uid())");
    expect(sql).toContain("s.id = session_id AND s.match_id = match_id");
    expect(sql).toContain("CREATE TRIGGER exchange_session_guard BEFORE UPDATE ON public.exchange_sessions");

    expect(sql).toContain("ALTER TABLE public.exchange_audit_events ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.exchange_audit_log() FROM public, anon, authenticated;");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.exchange_session_guard() FROM public, anon, authenticated;");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.exchange_message_safety_guard() FROM public, anon, authenticated;");
    expect(sql).toContain("REVOKE EXECUTE ON FUNCTION public.exchange_report_rate_limit() FROM public, anon, authenticated;");
    expect(sql).toContain("data:image/svg");
    expect(sql).toContain("SELECT count(*) FROM public.exchange_messages msg WHERE msg.match_id = m.id\n        ) >= 2");
  });

  it("requires matchId on exchangeTranslate and guards all partner AI calls with verifySessionAiConsent & runConsentedAiExecution", () => {
    const fnSrc = readFileSync(resolve("src/lib/exchange.functions.ts"), "utf8");
    expect(fnSrc).toContain("export async function verifySessionAiConsent");
    expect(fnSrc).toContain("export async function runConsentedAiExecution");
    expect(fnSrc).toContain("evaluateSessionAiConsent");
    expect(fnSrc).toContain("match.user_1_id !== userId && match.user_2_id !== userId");
    // Ensure matchId is mandatory on exchangeTranslate
    expect(fnSrc).not.toMatch(/exchangeTranslate[\s\S]*matchId:\s*z\.string\(\)\.uuid\(\)\.optional\(\)/);
  });

  it("routes StoryMode opening messages through exchangeSendMessage without direct client DB inserts", async () => {
    serverFnMock.mockReset();
    serverFnCalls.length = 0;
    toastErrorMock.mockReset();
    supabaseFromMock.mockReset();

    const wingmanSrc = readFileSync(resolve("src/components/lv/exchange/Wingman.tsx"), "utf8");
    expect(wingmanSrc).toContain("exchangeSendMessage");
    expect(wingmanSrc).not.toContain('.from("exchange_messages")');
    expect(wingmanSrc).not.toContain("@/integrations/supabase/client");

    // 1. Valid story opening routes through exchangeSendMessage
    serverFnMock
      .mockResolvedValueOnce({ a: "ერთხელ ბაზარში", b: "פעם בשוק", error: null })
      .mockResolvedValueOnce({ ok: true, error: null });

    wrap(
      <StoryMode
        matchId="match-1"
        sessionId="sess-1"
        me={ME}
        partner={PARTNER}
        msgs={[]}
        active={true}
        aiConsentAllowed={false}
      />,
      "en",
    );

    fireEvent.click(screen.getByRole("button", { name: /Story together/i }));

    await waitFor(() => {
      expect(serverFnCalls.some((c) => c.fn === exchangeSendMessage)).toBe(true);
    });
    expect(serverFnCalls[0]?.fn).toBe(exchangeStoryOpening);
    expect(serverFnCalls[1]?.fn).toBe(exchangeSendMessage);
    expect(serverFnCalls[1]?.args[0]).toEqual({
      data: {
        matchId: "match-1",
        content: "📖 ერთხელ ბაზარში\nפעם בשוק",
      },
    });
    expect(supabaseFromMock).not.toHaveBeenCalled();

    // 2. Moderation / rate-limit failure from exchangeSendMessage blocks completion and surfaces toast
    serverFnCalls.length = 0;
    serverFnMock
      .mockResolvedValueOnce({ a: "Click https://bit.ly/phish", b: "נסו", error: null })
      .mockResolvedValueOnce({ ok: false, error: "unsafe_link" });

    fireEvent.click(screen.getByRole("button", { name: /Story together/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Suspicious or shortened link blocked for safety.");
    });

    serverFnMock
      .mockResolvedValueOnce({ a: "Once upon a time", b: "היה היה", error: null })
      .mockResolvedValueOnce({ ok: false, error: "rate_limit" });

    fireEvent.click(screen.getByRole("button", { name: /Story together/i }));
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith("Too many messages sent — please slow down briefly.");
    });
    expect(supabaseFromMock).not.toHaveBeenCalled();
    cleanup();
  });

  it("enforces server-side moderation, sender identity, RLS match/block failure, and DB rate limits in executeExchangeSendMessage", async () => {
    const insertedRows: unknown[] = [];
    let nextDbError: { message: string } | null = null;
    const mockSb = {
      from: (table: string) => {
        expect(table).toBe("exchange_messages");
        return {
          insert: async (row: unknown) => {
            insertedRows.push(row);
            return { error: nextDbError };
          },
        };
      },
    } as unknown as SupabaseClient<Database>;

    // StoryMode-style unsafe link or scam never reaches DB insert
    await expect(
      executeExchangeSendMessage(mockSb, "user-1", {
        matchId: "match-1",
        content: "📖 java%73cript:alert(1)\nשלום",
      }),
    ).resolves.toEqual({ ok: false, error: "unsafe_link" });
    await expect(
      executeExchangeSendMessage(mockSb, "user-1", {
        matchId: "match-1",
        content: "📖 send money to crypto wallet\nשלום",
      }),
    ).resolves.toEqual({ ok: false, error: "scam_or_pii" });
    expect(insertedRows).toHaveLength(0);

    // Valid StoryMode payload inserts with server-verified userId (never client-spoofed sender_id)
    await expect(
      executeExchangeSendMessage(mockSb, "auth-user-1", {
        matchId: "match-1",
        content: "📖 ერთხელ კაფეში\u0000\nפעם בבית קפה",
      }),
    ).resolves.toEqual({ ok: true, error: null });
    expect(insertedRows).toEqual([
      {
        match_id: "match-1",
        sender_id: "auth-user-1",
        content: "📖 ერთხელ კაფეში\nפעם בבית קפה",
      },
    ]);

    // DB trigger rate limit, unsafe link, and RLS match/block rejections propagate cleanly
    nextDbError = { message: "rate_limit_exceeded" };
    await expect(
      executeExchangeSendMessage(mockSb, "auth-user-1", {
        matchId: "match-1",
        content: "📖 Hello\nשלום",
      }),
    ).resolves.toEqual({ ok: false, error: "rate_limit" });

    nextDbError = { message: "unsafe_link_blocked" };
    await expect(
      executeExchangeSendMessage(mockSb, "auth-user-1", {
        matchId: "match-1",
        content: "📖 Hello\nשלום",
      }),
    ).resolves.toEqual({ ok: false, error: "unsafe_link" });

    nextDbError = { message: 'new row violates row-level security policy for table "exchange_messages"' };
    await expect(
      executeExchangeSendMessage(mockSb, "auth-user-1", {
        matchId: "blocked-or-nonmember-match",
        content: "📖 Hello\nשלום",
      }),
    ).resolves.toEqual({ ok: false, error: "send_failed" });
  });

  it("uses canonical exchange_session_consents table name consistently across 0009 migration, Supabase types, and Realtime subscription", () => {
    const sql0009 = readFileSync(resolve("drizzle/migrations/0009_human_ai_learning_loop.sql"), "utf8");
    const exchangeSrc = readFileSync(resolve("src/lib/exchange.ts"), "utf8");
    const typesSrc = readFileSync(resolve("src/integrations/supabase/types.ts"), "utf8");

    expect(sql0009).toContain("CREATE TABLE public.exchange_session_consents");
    expect(sql0009).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.exchange_session_consents;");
    expect(exchangeSrc).toContain('table: "exchange_session_consents"');
    expect(typesSrc).toContain("exchange_session_consents:");

    expect(sql0009).not.toContain("exchange_ai_consent");
    expect(exchangeSrc).not.toContain("exchange_ai_consent");
    expect(typesSrc).not.toContain("exchange_ai_consent");
  });
});
