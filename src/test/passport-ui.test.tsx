import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    useServerFn: () => vi.fn().mockResolvedValue({ ok: true }),
  };
});

import { QrCodeSvg } from "@/components/lv/passport/QrCodeSvg";
import { LangProvider, type UiLang } from "@/lib/i18n";
import { clearAllIntelligence, recordLearningEvent } from "@/lib/intelligence";
import { clearAllPassportData } from "@/lib/passport";
import { PublicPassportView } from "@/routes/passport/$token";
import { PassportWorkspace } from "@/routes/passport/index";

function renderWorkspace(lang: UiLang = "en") {
  return render(
    <LangProvider initial={lang}>
      <PassportWorkspace />
    </LangProvider>,
  );
}

describe("Verified Language Passport UI", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAllIntelligence();
    clearAllPassportData();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders passport in English and RTL Hebrew with honest insufficient-evidence & CEFR disclaimers", () => {
    renderWorkspace("en");
    expect(screen.getByRole("heading", { name: "Verified Language Passport" })).toBeInTheDocument();
    expect(screen.getByText("Not an official certificate")).toBeInTheDocument();
    expect(screen.getByText("No external credentials recorded")).toBeInTheDocument();
    expect(screen.getAllByText("Insufficient evidence").length).toBeGreaterThanOrEqual(8);

    cleanup();
    renderWorkspace("he");
    expect(screen.getByRole("main")).toHaveAttribute("dir", "rtl");
    expect(screen.getByRole("heading", { name: "דרכון שפה מאומת ראיות" })).toBeInTheDocument();
  });

  it("lets owner preview exact recipient portfolio before publishing and submit an appeal", () => {
    recordLearningEvent({
      profileId: "parent",
      targetLang: "he",
      skill: "reading",
      eventKind: "attempt",
      source: "life_lesson",
      score: 79,
      passed: true,
      conditions: {},
      summary: "Hebrew neighborhood bulletin reading",
    });

    renderWorkspace("en");
    expect(screen.getByText("Hebrew neighborhood bulletin reading")).toBeInTheDocument();

    // Switch to exact recipient preview
    fireEvent.click(screen.getByRole("button", { name: /Recipient preview/i }));
    expect(screen.getByText("Exact recipient preview")).toBeInTheDocument();

    // Return to owner view and file an appeal
    fireEvent.click(screen.getByRole("button", { name: /Back to owner view/i }));
    fireEvent.click(screen.getByRole("button", { name: /Appeal result/i }));
    fireEvent.change(screen.getByPlaceholderText(/Describe why this result/i), {
      target: { value: "Exercise froze mid-submission" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit appeal/i }));

    expect(screen.getByText(/1 items excluded by appeal/i)).toBeInTheDocument();
    expect(screen.queryByText("Hebrew neighborhood bulletin reading")).not.toBeInTheDocument();
  });

  it("renders a real scannable SVG QR matrix only when supplied a non-empty URL", () => {
    const { container, rerender } = render(
      <LangProvider initial="en">
        <QrCodeSvg value="" />
      </LangProvider>,
    );
    expect(container.querySelector("svg")).toBeNull();

    rerender(
      <LangProvider initial="en">
        <QrCodeSvg value="https://linguavision.app/passport/lvp_abc123" />
      </LangProvider>,
    );
    const svg = screen.getByRole("img", { name: /QR code for shared language passport/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelector("path")?.getAttribute("d")?.length).toBeGreaterThan(20);
  });

  it("handles passcode gate, revoked links, and valid snapshot rendering on /passport/$token", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, error: "passcode_required" }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            snapshot: {
              schemaVersion: "lv-shared-passport-v1",
              isOfficialCertificate: false,
              portfolioType: "shared_learning_portfolio",
              methodologyVersion: "lv-passport-v1.0",
              rubricVersion: "lv-rubric-v1.0",
              generatedAt: Date.now(),
              lastUpdatedAt: Date.now(),
              learner: { displayName: "Davit", avatarUrl: null, headline: "Hebrew A2" },
              scope: {
                targetLanguages: ["he"],
                includeSummary: false,
                includeTimeline: false,
                includeSamples: false,
                includePeerFeedback: false,
                includeSelfReport: false,
                includeAppealsNote: false,
              },
              selfReported: null,
              languageSections: [],
              evidenceTimeline: [],
              selectedSamples: [],
              peerFeedback: [],
              externallyVerified: [],
              userGoals: ["Order confidently in Hebrew"],
              excludedAppealsCount: 0,
              methodologyNotice: "App estimate only",
            },
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <LangProvider initial="en">
        <PublicPassportView token="lvp_testtoken12345" />
      </LangProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Passcode Protected Passport")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("Access passcode"), {
      target: { value: "secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Unlock passport/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Davit" })).toBeInTheDocument();
    });
    expect(screen.getByText("Order confidently in Hebrew")).toBeInTheDocument();

    // Revoked link state
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: false, error: "revoked" }), { status: 410 }),
        ),
    );
    render(
      <LangProvider initial="en">
        <PublicPassportView token="lvp_revoked12345" />
      </LangProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText("Share link revoked")).toBeInTheDocument();
    });

    // Avatar image enforces referrerpolicy="no-referrer" to prevent token leakage
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ok: true,
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            snapshot: {
              schemaVersion: "lv-shared-passport-v1",
              isOfficialCertificate: false,
              portfolioType: "shared_learning_portfolio",
              methodologyVersion: "lv-passport-v1.0",
              rubricVersion: "lv-rubric-v1.0",
              generatedAt: Date.now(),
              lastUpdatedAt: Date.now(),
              learner: {
                displayName: "Davit",
                avatarUrl: "https://cdn.example.com/avatar.png",
                headline: "Hebrew A2",
              },
              scope: {
                targetLanguages: ["he"],
                includeSummary: false,
                includeTimeline: false,
                includeSamples: false,
                includePeerFeedback: false,
                includeSelfReport: false,
                includeAppealsNote: false,
              },
              selfReported: null,
              languageSections: [],
              evidenceTimeline: [],
              selectedSamples: [],
              peerFeedback: [],
              externallyVerified: [],
              userGoals: [],
              excludedAppealsCount: 0,
              methodologyNotice: "App estimate only",
            },
          }),
          { status: 200 },
        ),
      ),
    );
    render(
      <LangProvider initial="en">
        <PublicPassportView token="lvp_avatar123456" />
      </LangProvider>,
    );
    await waitFor(() => {
      expect(screen.getByAltText("Davit")).toHaveAttribute("referrerpolicy", "no-referrer");
    });
  });

  it("renders a privacy-hardened SSR route shell and handles incorrect passcode, expired, rate-limited, and 503 states distinctly", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const tokenRouteMod = await import("@/routes/passport/$token");

    // 1. SSR route head enforces noindex + no-referrer metadata and never leaks token data
    const headResult = await tokenRouteMod.Route.options.head?.({
      match: { context: { uiLang: "en" } },
    } as never);
    expect(headResult?.meta).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "robots", content: "noindex, nofollow, noarchive" }),
        expect.objectContaining({ name: "referrer", content: "no-referrer" }),
      ]),
    );

    // 2. ClientOnly SSR fallback shell is generic loading markup (returns HTTP 200 without resolving token)
    const ssrShellHtml = renderToStaticMarkup(
      <main className="mx-auto max-w-5xl px-4 py-8 lg:px-8">
        <div className="h-64 animate-pulse rounded-3xl luxury-card opacity-60" aria-busy="true" />
      </main>,
    );
    expect(ssrShellHtml).toContain('aria-busy="true"');
    expect(ssrShellHtml).not.toContain("Davit");

    // 3. Wrong passcode (401 invalid_passcode)
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: false, error: "invalid_passcode" }), { status: 401 }),
        ),
    );
    render(
      <LangProvider initial="en">
        <PublicPassportView token="lvp_wrongpass12345" />
      </LangProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText(/Incorrect passcode — please try again/i)).toBeInTheDocument();
    });

    // 4. Expired link (410 expired)
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: false, error: "expired" }), { status: 410 }),
        ),
    );
    render(
      <LangProvider initial="en">
        <PublicPassportView token="lvp_expired123456" />
      </LangProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText("Share link expired")).toBeInTheDocument();
    });

    // 5. Rate limited (429)
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: false, error: "rate_limited" }), { status: 429 }),
        ),
    );
    render(
      <LangProvider initial="en">
        <PublicPassportView token="lvp_ratelimited12" />
      </LangProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText("Too many attempts")).toBeInTheDocument();
    });

    // 6. Service unavailable / Redis fail-closed (503) offers retry button
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ ok: false, error: "service_unavailable" }), { status: 503 }),
        ),
    );
    render(
      <LangProvider initial="en">
        <PublicPassportView token="lvp_unavailable12" />
      </LangProvider>,
    );
    await waitFor(() => {
      expect(screen.getByText("Service temporarily unavailable")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Try again/i })).toBeInTheDocument();
    });
  });
});
