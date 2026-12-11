import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AiProviderSettingsCard } from "@/components/lv/AiProviderSettingsCard";
import { LangProvider } from "@/lib/i18n";

const authState = {
  ready: true,
  user: { id: "admin-1", email: "admin@linguavision.app" } as { id: string; email: string } | null,
};

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    Link: ({ to, children, ...props }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
  };
});

vi.mock("@/lib/auth", () => ({
  useAuth: () => authState,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({
        data: { session: authState.user ? { access_token: "test.jwt.token" } : null },
      }),
    },
  },
}));

describe("AiProviderSettingsCard UI (English & RTL Hebrew)", () => {
  beforeEach(() => {
    authState.ready = true;
    authState.user = { id: "admin-1", email: "admin@linguavision.app" };
    vi.restoreAllMocks();
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
  });

  it("renders non-admin forbidden state cleanly without leaking credentials", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { ok: false, error: "forbidden", message: "Administrator privileges are required." },
          { status: 403 },
        ),
      ),
    );

    render(
      <LangProvider initial="en">
        <AiProviderSettingsCard />
      </LangProvider>,
    );

    expect(await screen.findByText("Permission denied")).toBeInTheDocument();
    expect(screen.queryByTestId("masked-api-key")).toBeNull();
  });

  it("renders masked key, never shows fake green Connected badge before a real test, and supports live model refresh & probes in RTL Hebrew", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/ai-provider-settings" && (!init?.method || init.method === "GET")) {
        return Response.json({
          ok: true,
          settings: {
            provider: "google_gemini",
            scope: "global",
            hasStoredKey: true,
            hasEnvKey: false,
            credentialSource: "encrypted_store",
            maskedKey: "AIza••••9876",
            keyUpdatedAt: "2026-12-08T00:00:00.000Z",
            generationModel: "gemini-4-hydrogen",
            transcriptionModel: "gemini-3.5-transcribe",
            persistence: { available: true, mode: "encrypted_store", missingConfig: [] },
            lastTest: {
              status: null,
              testedAt: null,
              message: null,
              generation: null,
              transcription: null,
            },
          },
        });
      }
      if (url === "/api/ai-provider-settings/models") {
        return Response.json({
          ok: true,
          status: "connected",
          testedAt: "2026-12-08T00:05:00.000Z",
          models: [
            {
              id: "gemini-4-hydrogen",
              displayName: "Gemini 4 Hydrogen",
              description: "",
              supportedActions: ["generateContent"],
              apiVersions: ["v1", "v1beta"],
              supportsGeneration: true,
              supportsTranscription: true,
            },
            {
              id: "gemini-3.5-transcribe",
              displayName: "Gemini 3.5 Transcribe",
              description: "",
              supportedActions: ["generateContent"],
              apiVersions: ["v1beta"],
              supportsGeneration: false,
              supportsTranscription: true,
            },
          ],
        });
      }
      if (url === "/api/ai-provider-settings/test") {
        return Response.json({
          ok: true,
          test: {
            ok: true,
            overallStatus: "connected",
            testedAt: "2026-12-08T00:06:00.000Z",
            message: "Connected: API key, generation (gemini-4-hydrogen), and transcription (gemini-3.5-transcribe) verified.",
            auth: {
              status: "connected",
              testedAt: "2026-12-08T00:06:00.000Z",
              message: "API key authenticated with Google Gemini.",
            },
            generation: {
              status: "connected",
              model: "gemini-4-hydrogen",
              testedAt: "2026-12-08T00:06:00.000Z",
              message: 'Generation model "gemini-4-hydrogen" responded to a live request.',
            },
            transcription: {
              status: "connected",
              model: "gemini-3.5-transcribe",
              testedAt: "2026-12-08T00:06:00.000Z",
              message: 'Transcription model "gemini-3.5-transcribe" accepted a live v1beta audio probe.',
            },
          },
          settings: {
            provider: "google_gemini",
            scope: "global",
            hasStoredKey: true,
            hasEnvKey: false,
            credentialSource: "encrypted_store",
            maskedKey: "AIza••••9876",
            keyUpdatedAt: "2026-12-08T00:00:00.000Z",
            generationModel: "gemini-4-hydrogen",
            transcriptionModel: "gemini-3.5-transcribe",
            persistence: { available: true, mode: "encrypted_store", missingConfig: [] },
            lastTest: {
              status: "connected",
              testedAt: "2026-12-08T00:06:00.000Z",
              message: "Connected: API key, generation (gemini-4-hydrogen), and transcription (gemini-3.5-transcribe) verified.",
              generation: null,
              transcription: null,
            },
          },
        });
      }
      return Response.json({ ok: false }, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(
      <div dir="rtl">
        <LangProvider initial="he">
          <AiProviderSettingsCard />
        </LangProvider>
      </div>,
    );

    expect(await screen.findByTestId("masked-api-key")).toHaveTextContent("AIza••••9876");
    // Before running a test, status must be "לא נבדק" (Not tested), NOT "מחובר" (Connected)
    expect(screen.getByText("לא נבדק")).toBeInTheDocument();
    expect(screen.queryByText("מחובר")).toBeNull();

    // Password-masked input with Show/Hide toggle
    const keyInput = screen.getByLabelText("מפתח Gemini API חדש (להחלפה)") as HTMLInputElement;
    expect(keyInput.type).toBe("password");
    fireEvent.click(screen.getByLabelText("הצג מפתח"));
    expect(keyInput.type).toBe("text");

    // Confirmation dialog before replacing an existing stored key
    fireEvent.change(keyInput, { target: { value: "AIzaNewReplacementKey_123456" } });
    fireEvent.click(screen.getByRole("button", { name: "שמור תצורה" }));
    expect(await screen.findByText("להחליף את מפתח ה-API השמור?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ביטול" }));

    // Refresh accessible models
    fireEvent.click(screen.getByRole("button", { name: "רענן מודלים" }));
    await waitFor(() => {
      expect(screen.getAllByText("מאומת ברשימת המודלים הנגישים למפתח זה.").length).toBe(2);
    });

    // Run real connection test
    fireEvent.click(screen.getByRole("button", { name: "בדוק חיבור" }));
    await waitFor(() => {
      expect(screen.getAllByText("מחובר").length).toBeGreaterThanOrEqual(3);
    });
  });

  it("shows server session verification error (not unauthenticated sign-in prompt) when user is logged in but API returns 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { ok: false, error: "unauthorized", message: "Invalid or expired session token." },
          { status: 401 },
        ),
      ),
    );

    render(
      <LangProvider initial="en">
        <AiProviderSettingsCard />
      </LangProvider>,
    );

    expect(await screen.findByText("Server session verification failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry check" })).toBeInTheDocument();
    expect(screen.queryByText("Administrator sign-in is required.")).toBeNull();
  });

  it("renders signed-in user ID and supports one-time owner admin bootstrap when enabled by server", async () => {
    let claimed = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/ai-provider-settings" && (!init?.method || init.method === "GET")) {
        if (!claimed) {
          return Response.json(
            {
              ok: false,
              error: "forbidden",
              message: "Administrator privileges are required.",
              bootstrapAvailable: true,
            },
            { status: 403 },
          );
        }
        return Response.json({
          ok: true,
          settings: {
            provider: "google_gemini",
            scope: "global",
            hasStoredKey: false,
            hasEnvKey: false,
            credentialSource: "none",
            maskedKey: null,
            keyUpdatedAt: null,
            generationModel: "gemini-4-hydrogen",
            transcriptionModel: "gemini-3.5-transcribe",
            persistence: { available: true, mode: "encrypted_store", missingConfig: [] },
            lastTest: {
              status: null,
              testedAt: null,
              message: null,
              generation: null,
              transcription: null,
            },
          },
        });
      }
      if (url === "/api/ai-provider-settings/bootstrap-admin" && init?.method === "POST") {
        claimed = true;
        return Response.json({ ok: true, role: "admin" }, { status: 200 });
      }
      return Response.json({ ok: false }, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(
      <LangProvider initial="en">
        <AiProviderSettingsCard />
      </LangProvider>,
    );

    expect(await screen.findByText("Permission denied")).toBeInTheDocument();
    expect(screen.getByText("admin-1")).toBeInTheDocument();
    expect(screen.getByText("One-time project owner activation")).toBeInTheDocument();

    const secretInput = screen.getByLabelText("Activation secret code") as HTMLInputElement;
    fireEvent.change(secretInput, { target: { value: "owner-bootstrap-secret-32-chars!" } });
    fireEvent.click(screen.getByRole("button", { name: "Activate administrator access" }));

    expect(await screen.findByText("Credentials")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/ai-provider-settings/bootstrap-admin",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("displays separate Primary and Fallback diagnostics with operational badge and allows switching directly to gemini-3.5-flash-lite", async () => {
    let savedGenerationModel = "gemini-4-hydrogen";
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/ai-provider-settings" && (!init?.method || init.method === "GET")) {
        return Response.json({
          ok: true,
          settings: {
            provider: "google_gemini",
            scope: "global",
            hasStoredKey: true,
            hasEnvKey: false,
            credentialSource: "encrypted_store",
            maskedKey: "AIza••••9876",
            keyUpdatedAt: "2026-12-10T00:00:00.000Z",
            generationModel: savedGenerationModel,
            generationFallbackModel: "gemini-3.5-flash-lite",
            transcriptionModel: "gemini-3.5-transcribe",
            persistence: { available: true, mode: "encrypted_store", missingConfig: [] },
            lastTest: {
              status: "connected",
              testedAt: "2026-12-10T00:01:00.000Z",
              message: "Operational via fallback.",
              usedFallback: true,
              generation: {
                status: "provider_unavailable",
                model: "gemini-4-hydrogen",
                testedAt: "2026-12-10T00:01:00.000Z",
                message: "503 UNAVAILABLE (high demand)",
              },
              generationFallback: {
                status: "connected",
                model: "gemini-3.5-flash-lite",
                testedAt: "2026-12-10T00:01:00.000Z",
                message: 'Generation model "gemini-3.5-flash-lite" responded to a live request.',
              },
              transcription: {
                status: "connected",
                model: "gemini-3.5-transcribe",
                testedAt: "2026-12-10T00:01:00.000Z",
                message: 'Transcription model "gemini-3.5-transcribe" accepted a live v1beta audio probe.',
              },
            },
          },
        });
      }
      if (url === "/api/ai-provider-settings" && init?.method === "PUT") {
        const parsed = JSON.parse(String(init.body ?? "{}")) as { generationModel: string };
        savedGenerationModel = parsed.generationModel;
        return Response.json({
          ok: true,
          settings: {
            provider: "google_gemini",
            scope: "global",
            hasStoredKey: true,
            hasEnvKey: false,
            credentialSource: "encrypted_store",
            maskedKey: "AIza••••9876",
            keyUpdatedAt: "2026-12-10T00:00:00.000Z",
            generationModel: savedGenerationModel,
            generationFallbackModel: "gemini-4-hydrogen",
            transcriptionModel: "gemini-3.5-transcribe",
            persistence: { available: true, mode: "encrypted_store", missingConfig: [] },
            lastTest: {
              status: null,
              testedAt: null,
              message: null,
              usedFallback: false,
              generation: null,
              generationFallback: null,
              transcription: null,
            },
          },
        });
      }
      return Response.json({ ok: false }, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(
      <LangProvider initial="en">
        <AiProviderSettingsCard />
      </LangProvider>,
    );

    expect(await screen.findByText("Primary generation model")).toBeInTheDocument();
    expect(screen.getByText("Fallback generation model")).toBeInTheDocument();
    expect(screen.getByText("Fallback active")).toBeInTheDocument();
    expect(screen.getByText("Provider unavailable")).toBeInTheDocument();
    expect(screen.getAllByText("Connected").length).toBeGreaterThanOrEqual(2);

    // Select gemini-3.5-flash-lite from the pre-populated recommended options and save
    const selects = screen.getAllByRole("combobox");
    fireEvent.click(selects[0]!);
    const liteOption = await screen.findByRole("option", { name: /gemini-3\.5-flash-lite/i });
    fireEvent.click(liteOption);

    const saveBtn = await screen.findByRole("button", { name: /save configuration/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/ai-provider-settings",
        expect.objectContaining({
          method: "PUT",
          body: expect.stringContaining('"generationModel":"gemini-3.5-flash-lite"'),
        }),
      );
    });
  });
});
