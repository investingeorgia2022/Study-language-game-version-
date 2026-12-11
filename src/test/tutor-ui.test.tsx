import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const summarizeMock = vi.fn();

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      to,
      children,
      activeOptions: _ao,
      ...rest
    }: {
      to: string;
      children: ReactNode;
      activeOptions?: unknown;
      [k: string]: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: (fn: unknown) => {
      if (fn === tutorSummarizeSession) return summarizeMock;
      return vi.fn().mockResolvedValue({ ok: true, memories: [], sessions: [] });
    },
  };
});

import { LangProvider, type UiLang } from "@/lib/i18n";
import { clearAllIntelligence, getLearningEvents } from "@/lib/intelligence";
import { setSettings } from "@/lib/settings";
import { clearAllTutorData, getTutorMemories, getTutorSessions } from "@/lib/tutor";
import { tutorSummarizeSession } from "@/lib/tutor.functions";
import type { TutorTurnOutput } from "@/lib/tutor.server";
import { replaceVocab } from "@/lib/vocab";
import { TeacherWorkspace } from "@/routes/teacher";

function sseResponseFromTurn(
  data: TutorTurnOutput,
  opts?: { chunkSplit?: number; safetyNotice?: boolean },
): Response {
  const encoder = new TextEncoder();
  const splitAt = opts?.chunkSplit ?? Math.max(1, Math.floor(data.reply.length / 2));
  const part1 = data.reply.slice(0, splitAt);
  const part2 = data.reply.slice(splitAt);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode('event: start\ndata: {"ok":true}\n\n'));
      if (part1) controller.enqueue(encoder.encode(`event: delta\ndata: ${JSON.stringify({ delta: part1 })}\n\n`));
      if (part2) controller.enqueue(encoder.encode(`event: delta\ndata: ${JSON.stringify({ delta: part2 })}\n\n`));
      controller.enqueue(
        encoder.encode(
          `event: done\ndata: ${JSON.stringify({ ok: true, safetyNotice: Boolean(opts?.safetyNotice), data })}\n\n`,
        ),
      );
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

function renderTutor(lang: UiLang = "en") {
  return render(
    <LangProvider initial={lang}>
      <TeacherWorkspace />
    </LangProvider>,
  );
}

describe("AI Tutor With Learning Memory UI (Streaming + Acoustic Pronunciation)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    clearAllTutorData();
    clearAllIntelligence();
    replaceVocab([]);
    setSettings({ aiConsent: true });
    summarizeMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("renders all 6 supported modes in English and RTL Hebrew", () => {
    renderTutor("en");
    expect(screen.getByRole("tab", { name: "Free conversation" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Guided conversation" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Role-play" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Vocabulary practice" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Grammar coaching" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Exam / Interview prep" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pronunciation studio" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Exam / Interview prep" }));
    expect(screen.getByTestId("exam-prep-disclaimer")).toHaveTextContent(
      "Practice only — this is not an official exam or certification result.",
    );

    cleanup();
    renderTutor("he");
    expect(screen.getByRole("main")).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("tab", { name: "שיחה חופשית" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "זיכרון למידה" })).toBeInTheDocument();
  });

  it("streams progressive deltas BEFORE completion, saves completed response once, supports 1-click vocab save, mode switching, and grounded summary", async () => {
    const encoder = new TextEncoder();
    let emitDone!: () => void;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain("/api/tutor-stream");
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode('event: start\ndata: {"ok":true}\n\n'));
          controller.enqueue(encoder.encode('event: delta\ndata: {"delta":"שלום! איזה "}\n\n'));
          emitDone = () => {
            controller.enqueue(encoder.encode('event: delta\ndata: {"delta":"קפה אתה אוהב?"}\n\n'));
            controller.enqueue(
              encoder.encode(
                `event: done\ndata: ${JSON.stringify({
                  ok: true,
                  safetyNotice: false,
                  data: {
                    reply: "שלום! איזה קפה אתה אוהב?",
                    nativeGloss: "Hello! Which coffee do you like?",
                    corrections: [
                      {
                        original: "אני רוצה קפה",
                        suggested: "אני רוצה קפה, בבקשה",
                        reason: "Polite phrasing in a café",
                        naturalAlternative: "אפשר קפה, בבקשה?",
                        category: "register",
                      },
                    ],
                    selfCorrectionPrompt: "Try adding a polite closing word.",
                    tip: "Use בבקשה for polite requests.",
                    vocabSuggestions: [
                      { word: "בבקשה", meaning: "please", note: "polite", example: "קפה, בבקשה" },
                    ],
                  },
                })}\n\n`,
              ),
            );
            controller.close();
          };
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    summarizeMock.mockResolvedValueOnce({
      ok: true,
      cached: false,
      summary: {
        idempotencyKey: "k1",
        overview: "Practiced polite café requests in Hebrew.",
        keyCorrections: [],
        usefulVocab: [{ word: "קפה", meaning: "coffee" }],
        practiceTasks: [
          { id: "pt1", title: "Order tea", prompt: "Ask politely for tea.", skill: "pragmatic" },
        ],
        nextAction: "Review saved words in Vocabulary.",
        observedPatterns: [
          {
            category: "vocab_pattern",
            content: "Uses polite café expressions",
            reason: "Practiced in this session",
          },
        ],
        generatedAt: Date.now(),
      },
    });

    renderTutor("en");
    const textarea = screen.getByPlaceholderText("Write an answer or question…");
    fireEvent.change(textarea, { target: { value: "אני רוצה קפה" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    // Partial delta MUST appear progressively in the streaming bubble BEFORE completion
    await waitFor(() => {
      expect(screen.getByTestId("streaming-tutor-bubble")).toHaveTextContent("שלום! איזה");
    });
    expect(screen.getByTestId("streaming-cursor")).toBeInTheDocument();
    expect(screen.queryByTestId("correction")).not.toBeInTheDocument();

    // Now finish stream
    emitDone();

    await waitFor(() => {
      expect(screen.getByText("שלום! איזה קפה אתה אוהב?")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("streaming-cursor")).not.toBeInTheDocument();
    expect(screen.getByTestId("correction")).toHaveTextContent("אני רוצה קפה, בבקשה");

    // Saved exactly once (1 user + 1 assistant) and recorded exactly 1 learning event
    const sess = getTutorSessions("parent")[0];
    expect(sess?.messages).toHaveLength(2);
    expect(getLearningEvents("parent").filter((e) => e.source === "teacher")).toHaveLength(1);

    // 1-click vocabulary save & deduplication
    const vocabBtn = screen.getByRole("button", { name: /בבקשה/i });
    fireEvent.click(vocabBtn);
    expect(vocabBtn).toBeDisabled();

    // Switching mode preserves conversation context
    fireEvent.click(screen.getByRole("tab", { name: "Grammar coaching" }));
    expect(screen.getByText("שלום! איזה קפה אתה אוהב?")).toBeInTheDocument();

    // End & Summarize session
    fireEvent.click(screen.getByRole("button", { name: "End & summarize session" }));
    await waitFor(() => {
      expect(screen.getByTestId("session-summary")).toBeInTheDocument();
    });
    expect(screen.getByText("Practiced polite café requests in Hebrew.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save selected to memory" }));
    expect(screen.getAllByText("Uses polite café expressions").length).toBeGreaterThanOrEqual(2);
  });

  it("allows stopping live generation mid-stream and preserves partial response without recording false mastery", async () => {
    const encoder = new TextEncoder();
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode('event: start\ndata: {"ok":true}\n\n'));
          controller.enqueue(encoder.encode('event: delta\ndata: {"delta":"בטח, הנה התחלה"}\n\n'));
          init?.signal?.addEventListener("abort", () => {
            try {
              controller.close();
            } catch {
              /* ignore */
            }
          });
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderTutor("en");
    fireEvent.change(screen.getByPlaceholderText("Write an answer or question…"), {
      target: { value: "עזור לי" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByTestId("streaming-tutor-bubble")).toHaveTextContent("בטח, הנה התחלה");
    });

    fireEvent.click(screen.getByRole("button", { name: "Stop generating" }));

    await waitFor(() => {
      expect(screen.getByText("Stopped response")).toBeInTheDocument();
    });
    expect(screen.getByText("בטח, הנה התחלה")).toBeInTheDocument();
    expect(getLearningEvents("parent")).toHaveLength(0);
  });

  it("recovers cleanly from provider timeouts or interrupted streams via idempotent retry without duplicating messages", async () => {
    const encoder = new TextEncoder();
    let attempt = 0;
    const fetchMock = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode('event: start\ndata: {"ok":true}\n\n'));
            controller.enqueue(encoder.encode('event: error\ndata: {"ok":false,"error":"timeout"}\n\n'));
            controller.close();
          },
        });
        return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
      }
      return sseResponseFromTurn({
        reply: "שלום! בוא נמשיך.",
        nativeGloss: "",
        corrections: [],
        selfCorrectionPrompt: "",
        tip: "",
        vocabSuggestions: [],
      });
    });
    globalThis.fetch = fetchMock as typeof fetch;

    renderTutor("en");
    fireEvent.change(screen.getByPlaceholderText("Write an answer or question…"), {
      target: { value: "שלום" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("The response took too long.");
    });
    expect(screen.getByText("שלום")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(screen.getByText("שלום! בוא נמשיך.")).toBeInTheDocument();
    });
    expect(getTutorSessions("parent")[0]?.messages).toHaveLength(2);
  });

  it("runs Acoustic Pronunciation Studio workflow with strict metric separation, honest unconfigured error, and opt-in Learning Memory saving", async () => {
    // Mock browser MediaRecorder, getUserMedia, URL.createObjectURL, and AudioContext
    const stopTrackMock = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrackMock }],
        }),
      },
    });
    class MockMediaRecorder {
      static isTypeSupported() {
        return true;
      }
      ondataavailable: ((ev: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      state: "inactive" | "recording" = "inactive";
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob([new Uint8Array(512)], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", MockMediaRecorder);
    vi.stubGlobal(
      "AudioContext",
      class {
        async decodeAudioData() {
          return {
            numberOfChannels: 1,
            sampleRate: 16_000,
            getChannelData: () => new Float32Array(320),
          };
        }
        async close() {}
      },
    );
    URL.createObjectURL = vi.fn(() => "blob:mock-audio");
    URL.revokeObjectURL = vi.fn();

    let callNum = 0;
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toContain("/api/pronunciation-assess");
      callNum += 1;
      if (callNum === 1) {
        return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
      }
      return Response.json({
        ok: true,
        data: {
          language: "he",
          locale: "he-IL",
          provider: "azure_speech",
          assessedAt: 1_700_000_000_123,
          targetText: "שלום עולם",
          recognizedText: "שלום עולם",
          asrConfidence: 92,
          overallAccuracy: 84,
          pronScore: 83,
          fluencyScore: 79,
          completenessScore: 100,
          prosodyScore: null,
          words: [
            { word: "שלום", accuracyScore: 91, errorType: "None", phonemes: [] },
            { word: "עולם", accuracyScore: 68, errorType: "Mispronunciation", phonemes: [] },
          ],
          suggestions: [{ code: "focus_weak_words", words: ["עולם"] }],
          supportTier: "partial",
        },
      });
    }) as typeof fetch;

    renderTutor("en");
    fireEvent.click(screen.getByRole("button", { name: "Pronunciation studio" }));
    fireEvent.change(screen.getByLabelText("Target phrase or word"), {
      target: { value: "שלום עולם" },
    });

    // 1) Unconfigured backend shows honest error without fake scores
    fireEvent.click(screen.getByRole("button", { name: "Start recording" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Stop recording" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Stop recording" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Submit for assessment" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit for assessment" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Acoustic pronunciation service is not configured in this environment yet.",
      );
    });
    expect(screen.queryByTestId("acoustic-results")).not.toBeInTheDocument();
    expect(getLearningEvents("parent")).toHaveLength(0);

    // 2) Successful acoustic assessment renders strictly separated metrics and saves observation & intelligence event
    fireEvent.click(screen.getByRole("button", { name: "Submit for assessment" }));
    await waitFor(() => {
      expect(screen.getByTestId("acoustic-results")).toBeInTheDocument();
    });

    expect(screen.getByTestId("metric-accuracy")).toHaveTextContent("84%");
    expect(screen.getByTestId("metric-asr-confidence")).toHaveTextContent("92%");
    expect(screen.getByTestId("metric-fluency")).toHaveTextContent("79%");
    expect(screen.getByTestId("metric-completeness")).toHaveTextContent("100%");
    expect(screen.getByTestId("metric-prosody")).toHaveTextContent("Not supported");
    expect(screen.getByText(/Pay closer attention to words:.*עולם/)).toBeInTheDocument();

    // Real acoustic learning event recorded with transcriptOnly: false
    const pronEvents = getLearningEvents("parent").filter((e) => e.skill === "pronunciation");
    expect(pronEvents).toHaveLength(1);
    expect(pronEvents[0]?.conditions.transcriptOnly).toBe(false);
    expect(pronEvents[0]?.score).toBe(84);

    // Explicit opt-in save to Learning Memory
    fireEvent.click(screen.getByRole("button", { name: "Save observation to memory" }));
    expect(getTutorMemories("parent").some((m) => m.content.includes("עולם"))).toBe(true);
  });

  it("preserves conversation context when continuing after summary, populates & focuses composer from Try now, and promotes inferred memory on edit", async () => {
    let turnCount = 0;
    globalThis.fetch = vi.fn(async () => {
      turnCount += 1;
      if (turnCount === 1) {
        return sseResponseFromTurn({
          reply: "שלום! מה תרצה להזמין?",
          nativeGloss: "",
          corrections: [],
          selfCorrectionPrompt: "",
          tip: "",
          vocabSuggestions: [],
        });
      }
      return sseResponseFromTurn({
        reply: "כוס תה עם נענע בדרך אליך!",
        nativeGloss: "",
        corrections: [],
        selfCorrectionPrompt: "",
        tip: "",
        vocabSuggestions: [],
      });
    }) as typeof fetch;

    summarizeMock.mockResolvedValueOnce({
      ok: true,
      cached: false,
      summary: {
        idempotencyKey: "k-cont",
        overview: "Ordered coffee politely.",
        keyCorrections: [],
        usefulVocab: [],
        practiceTasks: [
          { id: "pt-tea", title: "Order tea", prompt: "אפשר תה עם נענע, בבקשה?", skill: "pragmatic" },
        ],
        nextAction: "Practice asking for tea.",
        observedPatterns: [
          {
            category: "grammar_pattern",
            content: "Uses polite requests well",
            reason: "Observed in café dialogue",
          },
        ],
        generatedAt: Date.now(),
      },
    });

    renderTutor("en");
    const textarea = screen.getByPlaceholderText("Write an answer or question…") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "אפשר קפה, בבקשה?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByText("שלום! מה תרצה להזמין?")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "End & summarize session" }));
    await waitFor(() => {
      expect(screen.getByTestId("session-summary")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Save selected to memory" }));
    expect(screen.getByText("Observed in session")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Preferred topic" }));
    fireEvent.change(screen.getByLabelText("Memory text"), {
      target: { value: "Likes café ordering dialogues" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Likes café ordering dialogues")).toBeInTheDocument();
    expect(screen.getByText("Saved by you")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try now" }));
    expect(textarea.value).toBe("אפשר תה עם נענע, בבקשה?");
    expect(document.activeElement).toBe(textarea);

    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(screen.getByText("כוס תה עם נענע בדרך אליך!")).toBeInTheDocument();
    });
    expect(screen.getByText("אפשר קפה, בבקשה?")).toBeInTheDocument();
    expect(screen.getByText("שלום! מה תרצה להזמין?")).toBeInTheDocument();
  });
});
