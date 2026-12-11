import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const mockServerFn = vi.fn();
const mockNavigate = vi.fn();

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => mockServerFn,
  };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, activeOptions: _ao, ...rest }: { to: string; children: ReactNode; activeOptions?: unknown; [k: string]: unknown }) => (
      <a href={to} {...rest}>{children}</a>
    ),
    useNavigate: () => mockNavigate,
  };
});

import { ReaderText } from "@/components/lv/reader/ReaderText";
import { FullTextTranslation } from "@/components/lv/reader/FullTextTranslation";
import { StoryGenerator } from "@/components/lv/StoryGenerator";
import { SiteHeader } from "@/components/lv/SiteHeader";
import { BottomNav } from "@/components/lv/BottomNav";
import { GEORGIAN_HEBREW_TRANSLIT_RULES } from "@/lib/ai.server";
import { LangProvider } from "@/lib/i18n";
import { setSettings } from "@/lib/settings";
import { toParagraphs } from "@/lib/text";
import { request } from "@/lib/translation-service";
import { getVocab, replaceVocab, type VocabEntry } from "@/lib/vocab";
import { takePendingText } from "@/lib/handoff";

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

afterEach(() => {
  cleanup();
  mockServerFn.mockReset();
  mockNavigate.mockReset();
  replaceVocab([]);
  setSettings({ aiConsent: false, translationMode: "all" });
});

describe("reader context menu vs choiceMode", () => {
  it("opens word context menu with 1-click vocab save and AI grammar when choiceMode is false", async () => {
    setSettings({ aiConsent: true });
    mockServerFn.mockResolvedValue({ text: "არსებითი სახელი, მხოლობითი რიცხვი.", error: null });
    const text = "שלום עולם";
    const paras = toParagraphs(text);
    request([{ text: "שלום", src: "he" }, { text: "עולם", src: "he" }], () => "ka", text, false);

    const { container } = render(
      <LangProvider initial="ka">
        <ReaderText
          paras={paras}
          active={0}
          fontSize={24}
          preferred="ka"
          translationMode="all"
          onSelect={() => {}}
          text={text}
          profileId="parent"
          aiAllowed={true}
          choiceMode={false}
        />
      </LangProvider>,
    );

    const firstBtn = container.querySelector('[data-word="0"] button') as HTMLButtonElement;
    expect(firstBtn).toBeTruthy();
    fireEvent.click(firstBtn);

    // Should open WordContextMenu, NOT TranslationChoices
    expect(await screen.findByText("ლექსიკონში შენახვა")).toBeTruthy();
    expect(screen.queryByText("აირჩიე სწორი თარგმანი")).toBeNull();

    // 1-click save to vocabulary with sentence context
    fireEvent.click(screen.getByText("ლექსიკონში შენახვა"));
    expect(getVocab()).toHaveLength(1);
    expect(getVocab()[0]?.word).toBe("שלום");
    expect(getVocab()[0]?.example).toBe("שלום עולם");

    // Trigger AI grammar
    fireEvent.click(screen.getByText("AI გრამატიკა"));
    await waitFor(() => expect(screen.getByTestId("grammar-explanation").textContent).toContain("არსებითი სახელი"));
  });

  it("opens TranslationChoices popover only when choiceMode is true", async () => {
    const text = "שלום עולם";
    const paras = toParagraphs(text);
    request([{ text: "שלום", src: "he" }], () => "ka", text, false);

    const { container } = render(
      <LangProvider initial="ka">
        <ReaderText
          paras={paras}
          active={0}
          fontSize={24}
          preferred="ka"
          translationMode="all"
          onSelect={() => {}}
          text={text}
          profileId="parent"
          aiAllowed={false}
          choiceMode={true}
        />
      </LangProvider>,
    );

    const firstBtn = container.querySelector('[data-word="0"] button') as HTMLButtonElement;
    fireEvent.click(firstBtn);

    expect(await screen.findByText("აირჩიე სწორი თარგმანი")).toBeTruthy();
    expect(screen.queryByText("AI გრამატიკა")).toBeNull();
  });
});

describe("full text translation replacement", () => {
  it("preserves paragraphs when translating full text", async () => {
    mockServerFn.mockResolvedValue({ text: "პირველი აბზაცი.\n\nმეორე აბზაცი.", error: null });

    render(
      <LangProvider initial="ka">
        <FullTextTranslation text={"פסקה ראשונה.\n\nפסקה שנייה."} target="ka" fontSize={22} aiAllowed={true} />
      </LangProvider>,
    );

    await waitFor(() => expect(screen.getByText("პირველი აბზაცი.")).toBeTruthy());
    expect(screen.getByText("მეორე აბზაცი.")).toBeTruthy();
  });
});

describe("Georgian phonetic transliteration rules", () => {
  it("enforces Georgian-only script and all required letter mappings", () => {
    expect(GEORGIAN_HEBREW_TRANSLIT_RULES).toContain("NEVER Latin letters");
    for (const pair of ["פ and פּ = ფ", "ט = ტ", "ק = კ", "ח = ხ", "ע = ყ", "כ = ხ", "כּ = ქ", "ת = თ", "ה = ჰ", "ב = ვ", "בּ = ბ"]) {
      expect(GEORGIAN_HEBREW_TRANSLIT_RULES).toContain(pair);
    }
    expect(GEORGIAN_HEBREW_TRANSLIT_RULES).toContain("შეელა ტოვა");
    expect(GEORGIAN_HEBREW_TRANSLIT_RULES).toContain("კაიც");
    expect(GEORGIAN_HEBREW_TRANSLIT_RULES).toContain("ხამ");
  });
});

describe("StoryGenerator and Reading Circles navigation", () => {
  it("lets the learner pick saved words, generate a story, and hand it to /read", async () => {
    setSettings({ aiConsent: true });
    mockServerFn.mockResolvedValue({ text: "סיפור קצר\nשלום עולם!", error: null });
    const vocab: VocabEntry[] = [
      { id: "he>ka|שלום", word: "שלום", meaning: "მშვიდობა", src: "he", target: "ka", source: "dictionary", status: "new", ef: 2.5, interval: 0, reps: 0, due: 0, created: 1 },
      { id: "he>ka|ספר", word: "ספר", meaning: "წიგნი", src: "he", target: "ka", source: "dictionary", status: "new", ef: 2.5, interval: 0, reps: 0, due: 0, created: 2 },
    ];

    render(
      <LangProvider initial="ka">
        <StoryGenerator vocab={vocab} />
      </LangProvider>,
    );

    fireEvent.click(screen.getByText("שלום"));
    fireEvent.click(screen.getByRole("button", { name: /მოთხრობის შექმნა/ }));

    await waitFor(() => expect(screen.getByText(/סיפור קצר/)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /მკითხველში გახსნა/ }));
    expect(takePendingText()).toContain("סיפור קצר");
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/read" });
  });

  it("includes Reading Circles (/circles) in SiteHeader and BottomNav", () => {
    const { container } = render(
      <LangProvider initial="ka">
        <SiteHeader />
        <BottomNav />
      </LangProvider>,
    );
    const links = Array.from(container.querySelectorAll('a[href="/circles"]'));
    expect(links.length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("კლუბები").length).toBeGreaterThanOrEqual(2);
  });
});
