import { ApiError } from "@google/genai";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { mockServerHandlers, directTranslateWordsRef } = vi.hoisted(() => ({
  mockServerHandlers: new Map<unknown, (arg: { data: unknown }) => Promise<unknown>>(),
  directTranslateWordsRef: { current: null as ((arg: { data: unknown }) => Promise<unknown>) | null },
}));

vi.mock("@/lib/translate.functions", () => {
  const translateWordsFn = async (arg: { data: unknown }) => {
    if (directTranslateWordsRef.current) {
      return directTranslateWordsRef.current(arg);
    }
    throw new Error("translateWords handler not configured in test");
  };
  return { translateWords: translateWordsFn };
});

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: (fn: unknown) => {
      return async (arg: { data: unknown }) => {
        const registered = mockServerHandlers.get(fn);
        if (registered) return registered(arg);
        if (typeof fn === "function") {
          return (fn as (input: { data: unknown }) => Promise<unknown>)(arg);
        }
        throw new Error("Unregistered server function in test");
      };
    },
  };
});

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

import { FullTextTranslation } from "@/components/lv/reader/FullTextTranslation";
import { ReaderText } from "@/components/lv/reader/ReaderText";
import { WordDetail } from "@/components/lv/reader/WordDetail";
import {
  invalidateRuntimeGeminiConfigCache,
  resolveRuntimeAiConfig,
  setAiProviderStoreOverrideForTests,
} from "@/lib/ai-provider-settings.server";
import {
  getGeminiApiKey,
  isGeminiConfigured,
  runGemini,
  setGeminiClientOverrideForTests,
  type GeminiClientLike,
} from "@/lib/ai.server";
import { translateText } from "@/lib/ai.functions";
import { LangProvider } from "@/lib/i18n";
import { grammarAi } from "@/lib/learning.server";
import { setSettings } from "@/lib/settings";
import { toParagraphs } from "@/lib/text";
import { translateWords } from "@/lib/translate.functions";
import { translateWordsAi } from "@/lib/translate.server";
import {
  getResult,
  resetTranslationCacheForTests,
  retry,
  whenReady,
} from "@/lib/translation-service";

const TEST_API_KEY = "AIzaTestSecretKeyDoNotLeak1234567890";

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  if (typeof window !== "undefined" && !window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe("Real translation pipeline fallback on primary 503", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env["GEMINI_API_KEY"] = TEST_API_KEY;
    process.env["GEMINI_MODEL"] = "gemini-4-hydrogen";
    process.env["GEMINI_FALLBACK_MODEL"] = "gemini-3.5-flash-lite";
    setAiProviderStoreOverrideForTests(null);
    invalidateRuntimeGeminiConfigCache();
    resetTranslationCacheForTests();
    mockServerHandlers.clear();
    directTranslateWordsRef.current = null;
    setSettings({ aiConsent: true, translationMode: "all", target: "ka" });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    setGeminiClientOverrideForTests(null);
    setAiProviderStoreOverrideForTests(null);
    invalidateRuntimeGeminiConfigCache();
    resetTranslationCacheForTests();
    mockServerHandlers.clear();
    directTranslateWordsRef.current = null;
    process.env = { ...prevEnv };
  });

  it("switches from primary 503 to gemini-3.5-flash-lite for English words, alternatives, full-text translation, and grammar UI", async () => {
    const calls: { api: string; model: string; maxRetries?: unknown; timeoutMs?: unknown }[] = [];
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const client: GeminiClientLike = {
      interactions: {
        create: (async (
          params: { model?: string; input?: unknown; system_instruction?: string },
          reqOpts?: { maxRetries?: unknown; timeout_ms?: unknown },
        ) => {
          const model = String(params.model ?? "");
          calls.push({
            api: "interactions",
            model,
            maxRetries: reqOpts?.maxRetries,
            timeoutMs: reqOpts?.timeout_ms,
          });
          if (model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "503 UNAVAILABLE", status: 503 });
          }
          if (String(params.system_instruction ?? "").includes("Translate the user's text")) {
            return { output_text: "გამარჯობა, როგორ ხარ? ყველაფერი კარგადაა?" };
          }
          return { output_text: "grammar: hello/how/everything მოკლე გრამატიკული განმარტება." };
        }) as unknown as GeminiClientLike["interactions"]["create"],
      } as GeminiClientLike["interactions"],
      models: {
        generateContent: (async (params: { model?: string; contents?: Array<{ parts?: Array<{ text?: string }> }> }) => {
          const model = String(params.model ?? "");
          calls.push({ api: "models.generateContent", model });
          if (model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "503 UNAVAILABLE", status: 503 });
          }
          const promptText = params.contents?.[0]?.parts?.[0]?.text ?? "";
          if (promptText.includes('"hello"')) {
            // Single-object shape to also verify flexible response parsing on fallback
            return {
              text: JSON.stringify({
                w: "hello",
                t: "გამარჯობა",
                alternatives: ["გამარჯობა", "სალამი", "მოგესალმები"],
                accepted: ["გამარჯობა", "სალამი"],
              }),
            };
          }
          return {
            text: JSON.stringify({
              items: [
                { w: "how", t: "როგორ", pos: "adverb" },
                { w: "everything", t: "ყველაფერი", pos: "pronoun" },
                { w: "okay", t: "კარგი", pos: "adjective" },
              ],
            }),
          };
        }) as unknown as GeminiClientLike["models"]["generateContent"],
      } as GeminiClientLike["models"],
    };

    setGeminiClientOverrideForTests(() => client);

    // Wire server functions to real server implementations (with Zod input validation enforced)
    const wordsHandler = async ({ data }: { data: unknown }) => {
      const d = data as { words: string[]; context: string; target: "he" | "ka" | "en"; alternatives?: boolean };
      if (d.context.length > 2000) {
        throw new Error("Context exceeded 2000 chars");
      }
      return translateWordsAi(d.words, d.context, d.target, Boolean(d.alternatives), {
        retryBaseDelayMs: 0,
      });
    };
    directTranslateWordsRef.current = wordsHandler;
    mockServerHandlers.set(translateWords, wordsHandler);
    mockServerHandlers.set(translateText, async ({ data }) => {
      const d = data as { text: string; target: "ka" | "en" | "he" };
      const r = await runGemini(
        [
          {
            role: "system",
            content: `Translate the user's text into Georgian. Keep paragraph breaks.`,
          },
          { role: "user", content: d.text },
        ],
        false,
        { retryBaseDelayMs: 0, operation: "translateText" },
      );
      return { text: r.text.trim(), error: r.error };
    });

    // 1) Long paragraph (> 2500 chars) with "hello how you everything okay" in ReaderText + WordDetail
    const longContext = `hello how you everything okay. ${"padding sentence ".repeat(180)}`;
    expect(longContext.length).toBeGreaterThan(2500);
    const shortSample = "hello how you everything okay";
    const paras = toParagraphs(shortSample);

    await whenReady(
      [
        { text: "hello", src: "en" },
        { text: "how", src: "en" },
        { text: "you", src: "en" },
        { text: "everything", src: "en" },
        { text: "okay", src: "en" },
      ],
      () => "ka",
      longContext,
      true,
      5_000,
    );

    expect(getResult("hello", "en", "ka")).toMatchObject({ status: "ok", source: "dictionary" });
    expect(getResult("you", "en", "ka")).toMatchObject({ status: "ok", source: "dictionary" });
    expect(getResult("how", "en", "ka")).toMatchObject({ status: "ok", t: "როგორ", source: "ai" });
    expect(getResult("everything", "en", "ka")).toMatchObject({ status: "ok", t: "ყველაფერი", source: "ai" });
    expect(getResult("okay", "en", "ka")).toMatchObject({ status: "ok", t: "კარგი", source: "ai" });

    // Render ReaderText bubbles + WordDetail for "everything"
    const readerView = render(
      <LangProvider initial="ka">
        <ReaderText
          paras={paras}
          active={3}
          fontSize={22}
          preferred="ka"
          translationMode="all"
          onSelect={() => {}}
          text={shortSample}
          profileId="p1"
          aiAllowed={true}
        />
        <WordDetail word="everything" lang="en" preferred="ka" context={shortSample} aiAllowed={true} />
      </LangProvider>,
    );

    expect(screen.queryByText(/თარგმანი მიუწვდომელია/)).toBeNull();
    expect(screen.getByText("როგორ")).toBeTruthy();
    expect(screen.getAllByText("ყველაფერი").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("კარგი")).toBeTruthy();
    readerView.unmount();

    // 2) Choice mode ("სწორი თარგმანის ტესტი") on "hello" works through fallback even though dictionary only has 1 meaning
    const choicesView = render(
      <LangProvider initial="ka">
        <ReaderText
          paras={paras}
          active={0}
          fontSize={22}
          preferred="ka"
          translationMode="all"
          onSelect={() => {}}
          text={shortSample}
          profileId="p1"
          aiAllowed={true}
          choiceMode={true}
        />
      </LangProvider>,
    );
    const firstWordBtn = choicesView.container.querySelector('[data-word="0"] button') as HTMLButtonElement;
    fireEvent.click(firstWordBtn);
    await waitFor(() => expect(screen.getByText("სალამი")).toBeTruthy());
    expect(screen.queryByText(/თარგმანი მიუწვდომელია/)).toBeNull();
    choicesView.unmount();

    // 3) Full-text translation mode works through fallback and disables duplicate SDK retries
    const fullView = render(
      <LangProvider initial="ka">
        <FullTextTranslation text="Hello, how are you? Is everything okay?" target="ka" fontSize={20} aiAllowed={true} />
      </LangProvider>,
    );
    await waitFor(() => expect(screen.getByText("გამარჯობა, როგორ ხარ? ყველაფერი კარგადაა?")).toBeTruthy());
    expect(screen.queryByText(/თარგმანი მიუწვდომელია/)).toBeNull();
    fullView.unmount();

    const interactionFallbackCall = calls.find(
      (c) => c.api === "interactions" && c.model === "gemini-3.5-flash-lite",
    );
    expect(interactionFallbackCall?.maxRetries).toBe(0);
    expect(Number(interactionFallbackCall?.timeoutMs)).toBeGreaterThanOrEqual(15_000);

    // 4) AI grammar works through fallback
    const grammarRes = await grammarAi("Is everything okay?", "everything", "ka");
    expect(grammarRes.error).toBeNull();
    expect(grammarRes.text).toContain("გრამატიკული განმარტება");

    // 5) Safe diagnostics never leak API keys or secrets
    const allLogs = [...infoSpy.mock.calls, ...warnSpy.mock.calls, ...errorSpy.mock.calls]
      .flat()
      .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
      .join("\n");
    expect(allLogs).not.toContain(TEST_API_KEY);
    expect(allLogs).toContain("gemini-3.5-flash-lite");
  });

  it("allows fallback model more than the old 4.5s timeout to complete slow real word translations", async () => {
    vi.useFakeTimers();

    const slowFallbackClient: GeminiClientLike = {
      interactions: {} as GeminiClientLike["interactions"],
      models: {
        generateContent: (async (params: { model?: string; config?: { abortSignal?: AbortSignal } }) => {
          const model = String(params.model ?? "");
          if (model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "503 UNAVAILABLE", status: 503 });
          }
          // Simulate 6,000ms latency on gemini-3.5-flash-lite (would have timed out at 4,500ms before)
          await new Promise<void>((resolve, reject) => {
            const sig = params.config?.abortSignal;
            if (sig?.aborted) {
              reject(new DOMException("Aborted", "AbortError"));
              return;
            }
            const timer = setTimeout(resolve, 6_000);
            sig?.addEventListener(
              "abort",
              () => {
                clearTimeout(timer);
                reject(new DOMException("Aborted", "AbortError"));
              },
              { once: true },
            );
          });
          return {
            text: JSON.stringify({
              items: [
                { w: "how", t: "როგორ" },
                { w: "everything", t: "ყველაფერი" },
                { w: "okay", t: "კარგი" },
              ],
            }),
          };
        }) as unknown as GeminiClientLike["models"]["generateContent"],
      } as GeminiClientLike["models"],
    };

    setGeminiClientOverrideForTests(() => slowFallbackClient);

    const pending = translateWordsAi(["how", "everything", "okay"], "how is everything okay", "ka", false, {
      retryBaseDelayMs: 0,
    });
    await vi.advanceTimersByTimeAsync(7_000);
    const res = await pending;

    expect(res.error).toBeNull();
    expect(res.items).toEqual([
      { w: "how", t: "როგორ" },
      { w: "everything", t: "ყველაფერი" },
      { w: "okay", t: "კარგი" },
    ]);
  });

  it("recovers cleanly from transient word errors instead of permanently caching unavailable", async () => {
    let failFirstBatch = true;
    const flakyWordsHandler = async ({ data }: { data: unknown }) => {
      const d = data as { words: string[]; target: "he" | "ka" | "en" };
      if (failFirstBatch) {
        failFirstBatch = false;
        return { items: [], error: "unavailable" };
      }
      return {
        items: d.words.map((w) => ({ w, t: w === "okay" ? "კარგი" : "ყველაფერი" })),
        error: null,
      };
    };
    directTranslateWordsRef.current = flakyWordsHandler;
    mockServerHandlers.set(translateWords, flakyWordsHandler);

    await whenReady([{ text: "okay", src: "en" }], () => "ka", "is it okay?", true, 2_000);
    expect(getResult("okay", "en", "ka")).toEqual({ status: "unavailable", reason: "error" });

    retry("okay", "en", "ka", "is it okay?", true);
    await waitFor(() => expect(getResult("okay", "en", "ka")?.status).toBe("ok"));
    expect(getResult("okay", "en", "ka")).toMatchObject({ status: "ok", t: "კარგი" });

    // Also verifies automatic retry after transient cooldown via request()
    failFirstBatch = true;
    await whenReady([{ text: "everything", src: "en" }], () => "ka", "everything is fine", true, 2_000);
    expect(getResult("everything", "en", "ka")).toEqual({ status: "unavailable", reason: "error" });

    const origNow = Date.now;
    Date.now = () => origNow() + 10_000;
    try {
      await whenReady([{ text: "everything", src: "en" }], () => "ka", "everything is fine", true, 2_000);
      expect(getResult("everything", "en", "ka")).toMatchObject({ status: "ok", t: "ყველაფერი" });
    } finally {
      Date.now = origNow;
    }
  });

  it("falls back to models.generateContent on gemini-3.5-flash-lite if interactions.create returns 404", async () => {
    const client: GeminiClientLike = {
      interactions: {
        create: (async (params: { model?: string }) => {
          if (params.model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "503 UNAVAILABLE", status: 503 });
          }
          throw new ApiError({ message: "Not found on interactions", status: 404 });
        }) as unknown as GeminiClientLike["interactions"]["create"],
      } as GeminiClientLike["interactions"],
      models: {
        generateContent: (async (params: { model?: string }) => {
          if (params.model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "503 UNAVAILABLE", status: 503 });
          }
          return { text: "გამარჯობა, ყველაფერი რიგზეა." };
        }) as unknown as GeminiClientLike["models"]["generateContent"],
      } as GeminiClientLike["models"],
    };

    setGeminiClientOverrideForTests(() => client);
    const res = await runGemini(
      [
        { role: "system", content: "Translate into Georgian." },
        { role: "user", content: "Hello, everything is okay." },
      ],
      false,
      { retryBaseDelayMs: 0, operation: "translateText" },
    );

    expect(res).toEqual({ text: "გამარჯობა, ყველაფერი რიგზეა.", error: null });
  });

  it("automatically falls back to gemini-3.5-flash-lite on primary 429 RESOURCE_EXHAUSTED across all translation modes", async () => {
    const modelsTried: string[] = [];

    const rateLimitedPrimaryClient: GeminiClientLike = {
      interactions: {
        create: (async (params: { model?: string; system_instruction?: string }) => {
          const model = String(params.model ?? "");
          modelsTried.push(model);
          if (model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "429 RESOURCE_EXHAUSTED", status: 429 });
          }
          if (String(params.system_instruction ?? "").includes("Translate the user's text")) {
            return { output_text: "მთლიანი ტექსტის თარგმანი მზად არის." };
          }
          return { output_text: "გრამატიკის ახსნა სარეზერვო მოდელიდან." };
        }) as unknown as GeminiClientLike["interactions"]["create"],
      } as GeminiClientLike["interactions"],
      models: {
        generateContent: (async (params: { model?: string }) => {
          const model = String(params.model ?? "");
          modelsTried.push(model);
          if (model === "gemini-4-hydrogen") {
            throw new ApiError({ message: "429 RESOURCE_EXHAUSTED", status: 429 });
          }
          return {
            text: JSON.stringify({
              items: [
                {
                  w: "how",
                  t: "როგორ",
                  alternatives: ["როგორ", "რა გზით", "რამდენად"],
                  accepted: ["როგორ", "რა გზით"],
                },
                { w: "okay", t: "კარგი" },
              ],
            }),
          };
        }) as unknown as GeminiClientLike["models"]["generateContent"],
      } as GeminiClientLike["models"],
    };

    setGeminiClientOverrideForTests(() => rateLimitedPrimaryClient);

    // 1) Word translation: tries primary once (no 429 retry storm), then immediately falls back
    const wordsRes = await translateWordsAi(["how", "okay"], "how is it okay?", "ka", false, {
      retryBaseDelayMs: 0,
    });
    expect(wordsRes.error).toBeNull();
    expect(wordsRes.items.map((i) => ({ w: i.w, t: i.t }))).toEqual([
      { w: "how", t: "როგორ" },
      { w: "okay", t: "კარგი" },
    ]);
    expect(modelsTried).toEqual(["gemini-4-hydrogen", "gemini-3.5-flash-lite"]);

    // 2) Full-text translation via runGemini falls back on 429
    modelsTried.length = 0;
    const fullRes = await runGemini(
      [
        { role: "system", content: "Translate the user's text into Georgian." },
        { role: "user", content: "How is everything?" },
      ],
      false,
      { retryBaseDelayMs: 0, operation: "translateText" },
    );
    expect(fullRes).toEqual({ text: "მთლიანი ტექსტის თარგმანი მზად არის.", error: null });
    expect(modelsTried).toEqual(["gemini-4-hydrogen", "gemini-3.5-flash-lite"]);

    // 3) AI grammar falls back on 429
    modelsTried.length = 0;
    const gRes = await grammarAi("How is everything?", "how", "ka");
    expect(gRes).toEqual({ text: "გრამატიკის ახსნა სარეზერვო მოდელიდან.", error: null });
    expect(modelsTried).toEqual(["gemini-4-hydrogen", "gemini-3.5-flash-lite"]);
  });

  it("paces multi-batch requests sequentially with deduplication and surfaces rate_limited cleanly with retry", async () => {
    let activeRequests = 0;
    let maxConcurrentSeen = 0;
    const seenWordsBatches: string[][] = [];
    let forceBoth429 = false;

    const handler = async ({ data }: { data: unknown }) => {
      const d = data as { words: string[]; target: "he" | "ka" | "en"; alternatives?: boolean };
      activeRequests += 1;
      maxConcurrentSeen = Math.max(maxConcurrentSeen, activeRequests);
      seenWordsBatches.push([...d.words]);
      await new Promise((resolve) => setTimeout(resolve, 20));
      activeRequests -= 1;

      if (forceBoth429) {
        return { items: [], error: "rate_limited" };
      }
      return {
        items: d.words.map((w) => ({
          w,
          t: `ka:${w}`,
          ...(d.alternatives ? { alternatives: [`ka:${w}`, `alt:${w}`, `opt:${w}`], accepted: [`ka:${w}`] } : {}),
        })),
        error: null,
      };
    };
    directTranslateWordsRef.current = handler;
    mockServerHandlers.set(translateWords, handler);

    // 30 unique words + duplicate case ("Word0" vs "word0") -> 2 batches, strictly sequential
    const words = Array.from({ length: 30 }, (_, i) => ({ text: `unusualword${i}`, src: "en" as const }));
    words.push({ text: "Unusualword0", src: "en" });

    await whenReady(words, () => "ka", "sample context", true, 5_000);
    expect(maxConcurrentSeen).toBe(1);
    expect(seenWordsBatches.length).toBe(2);
    expect(seenWordsBatches.flat().length).toBe(30);

    // When both primary & fallback return 429, UI displays rate-limit reason and recovers on retry
    forceBoth429 = true;
    await whenReady([{ text: "rareword", src: "en" }], () => "ka", "rareword test", true, 2_000);
    expect(getResult("rareword", "en", "ka")).toEqual({ status: "unavailable", reason: "rate_limited" });

    const wd = render(
      <LangProvider initial="ka">
        <WordDetail word="rareword" lang="en" preferred="ka" context="rareword test" aiAllowed={true} />
      </LangProvider>,
    );
    expect(screen.getByText(/ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში/)).toBeTruthy();

    forceBoth429 = false;
    fireEvent.click(screen.getByRole("button", { name: /ხელახლა/ }));
    await waitFor(() => expect(screen.getByText("ka:rareword")).toBeTruthy());
    wd.unmount();

    // FullTextTranslation & TranslationChoices also surface rate_limited cleanly and recover on retry
    let failFull429 = true;
    mockServerHandlers.set(translateText, async () =>
      failFull429
        ? { text: "", error: "rate_limited" }
        : { text: "სრული თარგმანი აღდგა.", error: null },
    );
    const fullView = render(
      <LangProvider initial="ka">
        <FullTextTranslation text="Another sample sentence for full rate limit recovery." target="ka" fontSize={20} aiAllowed={true} />
      </LangProvider>,
    );
    await waitFor(() =>
      expect(screen.getByText(/ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში/)).toBeTruthy(),
    );
    failFull429 = false;
    fireEvent.click(screen.getByRole("button", { name: /ხელახლა ცდა/ }));
    await waitFor(() => expect(screen.getByText("სრული თარგმანი აღდგა.")).toBeTruthy());
    fullView.unmount();

    forceBoth429 = true;
    const paras = toParagraphs("rarequiz");
    const quizView = render(
      <LangProvider initial="ka">
        <ReaderText
          paras={paras}
          active={0}
          fontSize={22}
          preferred="ka"
          translationMode="all"
          onSelect={() => {}}
          text="rarequiz"
          profileId="p1"
          aiAllowed={true}
          choiceMode={true}
        />
      </LangProvider>,
    );
    fireEvent.click(quizView.container.querySelector('[data-word="0"] button') as HTMLButtonElement);
    await waitFor(() =>
      expect(screen.getByText(/ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში/)).toBeTruthy(),
    );
    forceBoth429 = false;
    fireEvent.click(screen.getByRole("button", { name: /თავიდან ცდა/ }));
    await waitFor(() => expect(screen.getByText("alt:rarequiz")).toBeTruthy());
    quizView.unmount();
  });

  it("treats placeholder API keys as unconfigured without error log floods or 8s retry loops", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    process.env["GEMINI_API_KEY"] = "MY_GEMINI_API_KEY";
    delete process.env["OPENAI_API_KEY"];
    delete process.env["SUPABASE_URL"];
    delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
    invalidateRuntimeGeminiConfigCache();

    expect(getGeminiApiKey()).toBe("");
    expect(isGeminiConfigured()).toBe(false);
    const runtime = await resolveRuntimeAiConfig();
    expect(runtime.ok).toBe(true);
    if (runtime.ok) {
      expect(runtime.gemini.apiKey).toBe("");
      expect(runtime.gemini.source).toBe("none");
    }

    const res = await translateWordsAi(["everything"], "everything is fine", "ka", false, {
      retryBaseDelayMs: 0,
    });
    expect(res).toEqual({ items: [], error: "unconfigured" });

    let serverCalls = 0;
    const wordsHandler = async ({ data }: { data: unknown }) => {
      serverCalls += 1;
      const d = data as { words: string[]; context: string; target: "he" | "ka" | "en"; alternatives?: boolean };
      return translateWordsAi(d.words, d.context, d.target, Boolean(d.alternatives), {
        retryBaseDelayMs: 0,
      });
    };
    directTranslateWordsRef.current = wordsHandler;
    mockServerHandlers.set(translateWords, wordsHandler);
    mockServerHandlers.set(translateText, async () => ({ text: "", error: "unconfigured" }));

    // Batch 1 reports unconfigured; Batch 2 is drained locally without hammering the server
    await whenReady(
      [
        { text: "unusualalpha", src: "en" },
        { text: "unusualbeta", src: "en" },
      ],
      () => "ka",
      "unusualalpha and unusualbeta",
      true,
      2_000,
    );
    expect(serverCalls).toBe(1);
    expect(getResult("unusualalpha", "en", "ka")).toEqual({ status: "unavailable", reason: "unconfigured" });
    expect(getResult("unusualbeta", "en", "ka")).toEqual({ status: "unavailable", reason: "unconfigured" });

    // Even 10s later (past the 8s transient error window), automatic request() stays paused under 60s cooldown
    const origNow = Date.now;
    Date.now = () => origNow() + 10_000;
    try {
      await whenReady([{ text: "unusualgamma", src: "en" }], () => "ka", "unusualgamma test", true, 2_000);
      expect(serverCalls).toBe(1);
      expect(getResult("unusualgamma", "en", "ka")).toEqual({ status: "unavailable", reason: "unconfigured" });
    } finally {
      Date.now = origNow;
    }

    const wd = render(
      <LangProvider initial="ka">
        <WordDetail word="unusualalpha" lang="en" preferred="ka" context="unusualalpha" aiAllowed={true} />
      </LangProvider>,
    );
    expect(screen.getByText(/AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული/)).toBeTruthy();
    wd.unmount();

    const fullView = render(
      <LangProvider initial="ka">
        <FullTextTranslation text="Unconfigured test text." target="ka" fontSize={20} aiAllowed={true} />
      </LangProvider>,
    );
    await waitFor(() =>
      expect(screen.getByText(/AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული/)).toBeTruthy(),
    );
    fullView.unmount();

    const allWarnAndErrorLogs = [...warnSpy.mock.calls, ...errorSpy.mock.calls]
      .flat()
      .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
      .join("\n");
    expect(allWarnAndErrorLogs).not.toContain("primary_failed_no_fallback");
    expect(allWarnAndErrorLogs).not.toContain("translateWordsAi provider error");
    expect(allWarnAndErrorLogs).not.toContain("word translation unavailable");
  });
});

