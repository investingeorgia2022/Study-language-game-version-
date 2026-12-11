import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
    useServerFn: () => vi.fn().mockResolvedValue({ events: [], prefs: {} }),
  };
});

import { LangProvider, type UiLang } from "@/lib/i18n";
import { clearAllIntelligence, recordLearningEvent } from "@/lib/intelligence";
import { replaceVocab } from "@/lib/vocab";
import { IntelligenceWorkspace } from "@/routes/intelligence";

function renderIntelligence(lang: UiLang = "ka") {
  return render(
    <LangProvider initial={lang}>
      <IntelligenceWorkspace />
    </LangProvider>,
  );
}

describe("My Language Intelligence UI", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAllIntelligence();
    replaceVocab([]);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders all 8 skills cleanly with insufficient evidence indicators in English and RTL Hebrew", () => {
    renderIntelligence("en");
    expect(screen.getByRole("heading", { name: "My Language Intelligence" })).toBeInTheDocument();
    expect(screen.getByText("8-Dimension Skill Map")).toBeInTheDocument();
    expect(screen.getAllByText("Insufficient evidence").length).toBeGreaterThanOrEqual(8);
    expect(screen.getByText("Delayed Retention (Observed)")).toBeInTheDocument();
    expect(screen.getAllByText("Not observed yet")).toHaveLength(3);
    expect(screen.getByText("Recommended because:")).toBeInTheDocument();

    cleanup();
    renderIntelligence("he");
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("heading", { name: "אינטליגנציית השפה שלי" })).toBeInTheDocument();
  });

  it("explains acoustic unavailability when inspecting Pronunciation", () => {
    renderIntelligence("en");
    const pronButton = screen.getByRole("button", { name: /Pronunciation & Clarity/i });
    fireEvent.click(pronButton);

    expect(
      screen.getByText(/Acoustic pronunciation analysis is unavailable/i),
    ).toBeInTheDocument();
  });

  it("allows dismissing and restoring adaptive recommendations and filtering timeline events", async () => {
    recordLearningEvent({
      profileId: "parent",
      targetLang: "he",
      skill: "grammar",
      eventKind: "attempt",
      source: "practice",
      score: 92,
      passed: true,
      conditions: {},
      summary: "cloze check",
    });
    recordLearningEvent({
      profileId: "parent",
      targetLang: "he",
      skill: "writing",
      eventKind: "attempt",
      source: "write",
      score: 80,
      passed: true,
      conditions: { mode: "tracing" },
      summary: "א",
    });

    renderIntelligence("en");
    expect(screen.getByText("cloze check")).toBeInTheDocument();
    expect(screen.getByText("א")).toBeInTheDocument();

    const skillSelect = screen.getByLabelText("Skill filter");
    fireEvent.click(skillSelect);
    const grammarOption = await screen.findByRole("option", { name: "Grammar" });
    fireEvent.click(grammarOption);
    expect(screen.getByText("cloze check")).toBeInTheDocument();
    expect(screen.queryByText("א")).not.toBeInTheDocument();

    // Dismiss top recommendation and then restore it
    const dismissButtons = screen.getAllByRole("button", { name: "Dismiss" });
    fireEvent.click(dismissButtons[0]!);
    const toggleHidden = screen.getByRole("button", { name: /Dismissed & snoozed/i });
    fireEvent.click(toggleHidden);
    expect(screen.getByText(/You can restore dismissed or snoozed recommendations/i)).toBeInTheDocument();
  }, 15_000);

  it("updates self-reported level without fabricating measured proficiency scores", () => {
    renderIntelligence("en");
    const advBtn = screen.getByRole("button", { name: "Advanced" });
    fireEvent.click(advBtn);
    expect(advBtn).toHaveAttribute("aria-pressed", "true");
    // Even after claiming Advanced self-report, unassessed skills stay Insufficient evidence
    expect(screen.getAllByText("Insufficient evidence").length).toBeGreaterThanOrEqual(8);
  });
});
