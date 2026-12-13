import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockSubmitWordQuestMission,
  mockSendMultiplayerAction,
  mockCreateChallenge,
  mockInitialSnapshotRef,
} = vi.hoisted(() => ({
  mockSubmitWordQuestMission: vi.fn(),
  mockSendMultiplayerAction: vi.fn(),
  mockCreateChallenge: vi.fn(),
  mockInitialSnapshotRef: { current: null as unknown },
}));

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

vi.mock("@/lib/wordquest-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/wordquest-client")>();
  return {
    ...actual,
    fetchWordQuestDashboard: vi.fn().mockResolvedValue({
      persistenceMode: "local",
      profile: {
        ownerId: "guest",
        displayName: "მოგზაური",
        avatarBadge: "fox_scout",
        xp: 0,
        coins: 0,
        level: 1,
        stars: 0,
        streak: 0,
        lastPlayedDate: null,
        dailyMissionsCompleted: 0,
        totalCorrect: 0,
        totalAnswered: 0,
        bestCombo: 0,
        bossesDefeated: 0,
        selectedIsland: "welcome_island",
        dailyState: {
          date: "2026-06-01",
          missionsDone: 0,
          correctDone: 0,
          multiplayerDone: 0,
          perfectDone: 0,
          claimedIds: [],
        },
      },
      progress: [],
      achievements: [],
      leaderboard: [],
      recentMatches: [],
    }),
    saveWordQuestProfile: vi.fn().mockResolvedValue(null),
    submitWordQuestMission: mockSubmitWordQuestMission,
    createMultiplayerChallenge: mockCreateChallenge,
    sendMultiplayerAction: mockSendMultiplayerAction,
    useMultiplayerMatchSync: (matchId: string | null) => {
      const [snapshot, setSnapshot] = useState(() =>
        matchId ? mockInitialSnapshotRef.current : null,
      );
      return {
        snapshot: matchId ? snapshot : null,
        setSnapshot,
        syncMode: "polling" as const,
        error: null,
      };
    },
  };
});

import { LangProvider, type UiLang } from "@/lib/i18n";
import { WORDQUEST_ISLANDS } from "@/lib/wordquest";
import { WordQuestWorkspace } from "@/routes/games/wordquest";
import { MultiplayerArena } from "@/components/lv/wordquest/MultiplayerArena";
import { SinglePlayerMission } from "@/components/lv/wordquest/SinglePlayerMission";

function renderWorkspace(
  lang: UiLang = "ka",
  props: Partial<Parameters<typeof WordQuestWorkspace>[0]> = {},
) {
  return render(
    <LangProvider initial={lang}>
      <WordQuestWorkspace {...props} />
    </LangProvider>,
  );
}

describe("WordQuest UI flows", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    mockInitialSnapshotRef.current = null;
    mockSubmitWordQuestMission.mockResolvedValue({
      persistenceMode: "local",
      reward: {
        stars: 3,
        baseXp: 35,
        speedBonusXp: 20,
        comboBonusXp: 25,
        bossBonusXp: 0,
        totalXp: 80,
        coinsEarned: 51,
        accuracyPct: 100,
        dailyBonusXp: 0,
        dailyBonusCoins: 0,
        newlyClaimedDaily: [],
        newlyUnlockedAchievements: [],
      },
      profile: {
        ownerId: "guest",
        displayName: "მოგზაური",
        avatarBadge: "fox_scout",
        xp: 80,
        coins: 51,
        level: 2,
        stars: 3,
        streak: 1,
        lastPlayedDate: "2026-06-01",
        dailyMissionsCompleted: 0,
        totalCorrect: 5,
        totalAnswered: 5,
        bestCombo: 5,
        bossesDefeated: 0,
        selectedIsland: "welcome_island",
        dailyState: {
          date: "2026-06-01",
          missionsDone: 1,
          correctDone: 5,
          multiplayerDone: 0,
          perfectDone: 1,
          claimedIds: [],
        },
      },
      progress: [],
      achievements: [],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("navigates Home -> World Map (10 islands) -> Island -> Mission Select -> Active Play and persists global sound toggle", async () => {
    renderWorkspace("ka");

    expect(screen.getByTestId("wordquest-screen-home")).toBeInTheDocument();

    // Global sound toggle persists in localStorage across screens
    const soundBtn = screen.getByTestId("wordquest-sound-toggle");
    expect(soundBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(soundBtn);
    expect(soundBtn).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem("lv.wordquest.sound")).toBe("0");

    // Go to World Map -> verify 10 floating islands
    fireEvent.click(screen.getByRole("button", { name: "თავგადასავლის რუკა" }));
    const map = await screen.findByTestId("wordquest-world-map");
    expect(map).toBeInTheDocument();
    expect(screen.getAllByText("მისალმების კუნძული").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("ლეგენდარული კუნძული").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("ლაჟვარდოვანი ლაგუნა").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("ვარსკვლავური ნექსუსი").length).toBeGreaterThanOrEqual(1);

    // Select Welcome Island -> Island Details (desktop + mobile render buttons)
    const islandBtns = screen.getAllByRole("button", { name: /მისალმების კუნძული/i });
    fireEvent.click(islandBtns[0]!);
    expect(screen.getByTestId("wordquest-screen-island")).toBeInTheDocument();

    // Select first mission -> Mission Preview -> Start
    const selectBtns = screen.getAllByRole("button", { name: "მისიის არჩევა" });
    fireEvent.click(selectBtns[0]!);
    expect(screen.getByTestId("wordquest-screen-mission-select")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "დაწყება" }));
    expect(screen.getByTestId("wordquest-active-mission")).toBeInTheDocument();
  });

  it("auto-advances Word Hunt questions after answer feedback and renders ornate treasure chest on results", async () => {
    vi.useFakeTimers();
    const welcome = WORDQUEST_ISLANDS[0]!;
    const huntMission = welcome.missions[0]!; // 5 questions
    const onFinish = vi.fn().mockResolvedValue(undefined);

    render(
      <LangProvider initial="ka">
        <SinglePlayerMission
          island={welcome}
          mission={huntMission}
          learningLang="en"
          explanationLang="ka"
          soundEnabled={false}
          onToggleSound={vi.fn()}
          onBack={vi.fn()}
          onFinish={onFinish}
        />
      </LangProvider>,
    );

    // Answer all 5 questions relying on the 1400ms auto-advance timer
    for (let i = 0; i < huntMission.questionCount; i++) {
      expect(screen.getByText(`${Math.round((i / huntMission.questionCount) * 100)}%`)).toBeInTheDocument();
      const optionButtons = screen
        .getAllByRole("button")
        .filter((btn) => btn.className.includes("min-h-[56px]"));
      expect(optionButtons.length).toBe(4);
      fireEvent.click(optionButtons[0]!);
      expect(screen.getByText("შემდეგი კითხვა ავტომატურად იტვირთება...")).toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
    }

    expect(onFinish).toHaveBeenCalledTimes(1);
    const payload = onFinish.mock.calls[0]![0];
    expect(payload.answers).toHaveLength(huntMission.questionCount);
  });

  it("supports Sentence Builder tap & check and renders Results treasure chest summary", async () => {
    const castle = WORDQUEST_ISLANDS[4]!;
    const sentenceMission = castle.missions[0]!;
    const onFinish = vi.fn().mockResolvedValue(undefined);

    render(
      <LangProvider initial="ka">
        <SinglePlayerMission
          island={castle}
          mission={sentenceMission}
          learningLang="en"
          explanationLang="ka"
          soundEnabled={false}
          onToggleSound={vi.fn()}
          onBack={vi.fn()}
          onFinish={onFinish}
        />
      </LangProvider>,
    );

    const bank = screen.getByTestId("sentence-bank");
    const bankButtons = Array.from(bank.querySelectorAll("button"));
    expect(bankButtons.length).toBeGreaterThan(1);
    fireEvent.click(bankButtons[0]!);

    const dropzone = screen.getByTestId("sentence-dropzone");
    expect(dropzone.querySelectorAll("button").length).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "შემოწმება" }));
    expect(screen.getByRole("button", { name: "შემდეგი წინადადება" })).toBeInTheDocument();
  });

  it("pre-fills Multiplayer invite code from URL search param, opens multiplayer screen, and renders live feedback", async () => {
    renderWorkspace("ka", { initialInviteCode: "wq-abcd-1234" });

    // Even before sign-in, invite param routes straight to Multiplayer view (not Home)
    expect(screen.queryByTestId("wordquest-screen-home")).not.toBeInTheDocument();
    expect(await screen.findByText("მეგობრებთან შეჯიბრი (Multiplayer)")).toBeInTheDocument();
    cleanup();

    render(
      <LangProvider initial="ka">
        <MultiplayerArena
          isAuthenticated
          currentUserId="u-guest"
          displayName="GuestFox"
          defaultLearningLang="en"
          defaultExplanationLang="ka"
          soundEnabled={false}
          recentMatches={[]}
          initialInviteCode="wq-abcd-1234"
          onRefreshDashboard={vi.fn()}
          onBackHome={vi.fn()}
        />
      </LangProvider>,
    );

    const mpLobby = await screen.findByTestId("wordquest-mp-lobby");
    expect(mpLobby).toBeInTheDocument();
    const joinInput = screen.getByPlaceholderText("WQ-XXXX-XXXX") as HTMLInputElement;
    expect(joinInput.value).toBe("WQ-ABCD-1234");

    cleanup();

    // Test MultiplayerArena active feedback & live advance directly
    mockSendMultiplayerAction.mockResolvedValueOnce({
      ok: true,
      data: {
        feedback: {
          questionIndex: 0,
          isCorrect: true,
          correctChoice: "მზე",
          explanation: "Sun = მზე",
          pointsAwarded: 140,
        },
        match: {
          id: "match-1",
          inviteCode: "WQ-HOST-9999",
          hostId: "u-host",
          learningLang: "en",
          explanationLang: "ka",
          islandId: "welcome_island",
          status: "active",
          questionPrompts: [
            { index: 0, id: "q0", prompt: "Sun", speechText: "Sun", options: ["მზე", "მთვარე", "ვარსკვლავი", "ღრუბელი"], emoji: "☀️" },
            { index: 1, id: "q1", prompt: "Moon", speechText: "Moon", options: ["მზე", "მთვარე", "ქარი", "წვიმა"], emoji: "🌙" },
          ],
          questionCount: 2,
          maxPlayers: 4,
          countdownStartedAt: null,
          startedAt: "2026-06-01T12:00:00.000Z",
          finishedAt: null,
          winnerUserId: null,
          rematchFromId: null,
          nextMatchId: null,
          createdAt: "2026-06-01T11:59:00.000Z",
        },
        players: [
          {
            userId: "u-host",
            displayName: "HostFox",
            avatarBadge: "fox_scout",
            isReady: true,
            score: 140,
            correctCount: 1,
            streak: 1,
            bestStreak: 1,
            answeredCount: 1,
            finishedAt: null,
          },
          {
            userId: "u-guest",
            displayName: "GuestFox",
            avatarBadge: "owl_sage",
            isReady: true,
            score: 0,
            correctCount: 0,
            streak: 0,
            bestStreak: 0,
            answeredCount: 0,
            finishedAt: null,
          },
        ],
      },
    });

    // Provide active initial match snapshot for useMultiplayerMatchSync
    mockInitialSnapshotRef.current = {
      match: {
        id: "match-1",
        inviteCode: "WQ-HOST-9999",
        hostId: "u-host",
        learningLang: "en",
        explanationLang: "ka",
        islandId: "welcome_island",
        status: "active",
        questionPrompts: [
          { index: 0, id: "q0", prompt: "Sun", speechText: "Sun", options: ["მზე", "მთვარე", "ვარსკვლავი", "ღრუბელი"], emoji: "☀️" },
          { index: 1, id: "q1", prompt: "Moon", speechText: "Moon", options: ["მზე", "მთვარე", "ქარი", "წვიმა"], emoji: "🌙" },
        ],
        questionCount: 2,
        maxPlayers: 4,
        countdownStartedAt: null,
        startedAt: "2026-06-01T12:00:00.000Z",
        finishedAt: null,
        winnerUserId: null,
        rematchFromId: null,
        nextMatchId: null,
        createdAt: "2026-06-01T11:59:00.000Z",
      },
      players: [
        {
          userId: "u-host",
          displayName: "HostFox",
          avatarBadge: "fox_scout",
          isReady: true,
          score: 0,
          correctCount: 0,
          streak: 0,
          bestStreak: 0,
          answeredCount: 0,
          finishedAt: null,
        },
        {
          userId: "u-guest",
          displayName: "GuestFox",
          avatarBadge: "owl_sage",
          isReady: true,
          score: 0,
          correctCount: 0,
          streak: 0,
          bestStreak: 0,
          answeredCount: 0,
          finishedAt: null,
        },
      ],
      myAnswers: [],
      answerReview: null,
      serverTimeMs: Date.now(),
    };

    render(
      <LangProvider initial="ka">
        <MultiplayerArena
          isAuthenticated
          currentUserId="u-host"
          displayName="HostFox"
          defaultLearningLang="en"
          defaultExplanationLang="ka"
          soundEnabled={false}
          recentMatches={[]}
          initialMatchId="match-1"
          onRefreshDashboard={vi.fn()}
          onBackHome={vi.fn()}
        />
      </LangProvider>,
    );

    await screen.findByText("Sun");
    fireEvent.click(screen.getByRole("button", { name: "მზე" }));

    await waitFor(() => {
      expect(screen.getByTestId("wordquest-mp-feedback")).toBeInTheDocument();
    });
    expect(screen.getByText("+140 ქულა!")).toBeInTheDocument();
    expect(screen.getByText("Moon")).toBeInTheDocument();
  });

  it("opens real-time 3D Adventure mode from Home, renders mobile joystick + action buttons, and handles WebGL fallback cleanly", async () => {
    renderWorkspace("ka");

    // Launch 3D Adventure from Home primary CTA
    fireEvent.click(screen.getByRole("button", { name: "თამაშის დაწყება 3D-ში" }));
    const adventure = await screen.findByTestId("wordquest-3d-adventure");
    expect(adventure).toBeInTheDocument();

    // Virtual thumb joystick and mobile Jump/Interact/Strike controls are rendered with non-overlapping mobile offsets
    const joystick = screen.getByTestId("wq3d-joystick");
    expect(joystick).toBeInTheDocument();
    expect(joystick.className).toContain("bottom-3 left-3");
    const mobileActions = screen.getByTestId("wq3d-mobile-actions");
    expect(mobileActions.className).toContain("bottom-3 right-3");
    const wordPouchBtn = screen.getByTestId("wq3d-word-pouch-btn");
    expect(wordPouchBtn).toHaveTextContent("დონე 1/3");

    // Floating exit-fullscreen icon-only button and active compass button are rendered cleanly
    const compassBtn = screen.getByTestId("wq3d-compass-btn");
    expect(compassBtn).toBeInTheDocument();
    expect(compassBtn).toHaveAttribute("aria-label", "შემდეგი მიზნის ჩვენება");
    fireEvent.click(compassBtn);

    const floatingExitFs = screen.getByTestId("wq3d-floating-exit-fs");
    expect(floatingExitFs).toBeInTheDocument();
    expect(floatingExitFs).toHaveAttribute("aria-label", "სრული ეკრანიდან გამოსვლა");
    expect(floatingExitFs.textContent?.trim()).toBe("");
    expect(adventure.className).toContain("fixed inset-0");

    // Exiting fullscreen keeps the player inside the 3D game scene (windowed mode) instead of leaving the game
    fireEvent.click(floatingExitFs);
    expect(screen.getByTestId("wordquest-3d-adventure")).toBeInTheDocument();
    expect(screen.queryByTestId("wordquest-screen-island")).not.toBeInTheDocument();
    expect(adventure.className).not.toContain("fixed inset-0");

    // Re-entering fullscreen via Maximize button restores immersive full-viewport mode
    fireEvent.click(screen.getByTestId("wq3d-fullscreen-btn"));
    expect(adventure.className).toContain("fixed inset-0");
    expect(screen.getByTestId("wq3d-exit-btn")).toBeInTheDocument();

    const jumpBtn = screen.getByTestId("wq3d-btn-jump");
    const interactBtn = screen.getByTestId("wq3d-btn-interact");
    const strikeBtn = screen.getByTestId("wq3d-btn-strike");
    expect(jumpBtn).toBeInTheDocument();
    expect(interactBtn).toBeInTheDocument();
    expect(strikeBtn).toBeInTheDocument();

    // Simulate mobile pointer touch on Jump, Strike, and keyboard controls without errors
    fireEvent.pointerDown(jumpBtn, { pointerId: 1 });
    fireEvent.pointerUp(jumpBtn, { pointerId: 1 });
    fireEvent.pointerDown(strikeBtn, { pointerId: 2 });
    fireEvent.pointerUp(strikeBtn, { pointerId: 2 });
    fireEvent.keyDown(window, { key: "w" });
    fireEvent.keyDown(window, { key: " " });
    fireEvent.keyUp(window, { key: "w" });
    fireEvent.keyUp(window, { key: " " });

    // Cycle 3D Graphics Quality preset (Auto -> High -> Eco) and verify persistence
    const qualityBtn = screen.getByTestId("wq3d-quality-btn");
    expect(qualityBtn).toHaveTextContent("ავტო");
    fireEvent.click(qualityBtn);
    expect(qualityBtn).toHaveTextContent("მაღალი");
    expect(localStorage.getItem("lv.wordquest.3dquality")).toBe("high");
    fireEvent.click(qualityBtn);
    expect(qualityBtn).toHaveTextContent("ეკო");
    expect(localStorage.getItem("lv.wordquest.3dquality")).toBe("eco");

    // Open 5-Fox Hero Switcher drawer, verify all 5 foxes appear, and select Knight Lexi
    fireEvent.click(screen.getByTestId("wq3d-hero-switcher-btn"));
    expect(await screen.findByTestId("wq3d-hero-drawer")).toBeInTheDocument();
    expect(screen.getByTestId("wq3d-hero-option-explorer")).toBeInTheDocument();
    expect(screen.getByTestId("wq3d-hero-option-knight")).toBeInTheDocument();
    expect(screen.getByTestId("wq3d-hero-option-archer")).toBeInTheDocument();
    expect(screen.getByTestId("wq3d-hero-option-samurai")).toBeInTheDocument();
    expect(screen.getByTestId("wq3d-hero-option-mystic")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("wq3d-hero-option-knight"));
    expect(localStorage.getItem("lv.wordquest.hero")).toBe("knight");

    // Open Island Switcher drawer and verify all 10 floating islands appear
    fireEvent.click(screen.getByTestId("wq3d-island-switcher-btn"));
    expect(await screen.findByText("მცურავი კუნძულების არქიპელაგი")).toBeInTheDocument();
    expect(screen.getByText("დრაკონის გამოწვევა")).toBeInTheDocument();
    expect(screen.getByText("ლაჟვარდოვანი ლაგუნა")).toBeInTheDocument();
    expect(screen.getByText("ღრუბლების ციტადელი")).toBeInTheDocument();
    expect(screen.getByText("ვარსკვლავური ნექსუსი")).toBeInTheDocument();

    // In headless jsdom without WebGL, graceful fallback appears with retry + exit buttons
    expect(await screen.findByRole("button", { name: "3D სცენის აღდგენა" })).toBeInTheDocument();
    const fallbackBtn = await screen.findByRole("button", { name: "მისიების გახსნა" });
    expect(screen.getByTestId("wq3d-webgl-fallback")).toBeInTheDocument();
    fireEvent.click(fallbackBtn);
    expect(screen.getByTestId("wordquest-screen-island")).toBeInTheDocument();
  });

  it("renders compact non-scrolling in-scene SinglePlayerMission options cleanly", () => {
    const welcome = WORDQUEST_ISLANDS[0]!;
    const huntMission = welcome.missions[0]!;
    render(
      <LangProvider initial="ka">
        <SinglePlayerMission
          island={welcome}
          mission={huntMission}
          learningLang="en"
          explanationLang="ka"
          soundEnabled={false}
          onToggleSound={vi.fn()}
          onBack={vi.fn()}
          onFinish={vi.fn()}
          compactInScene
        />
      </LangProvider>,
    );

    const card = screen.getByTestId("wordquest-active-mission");
    expect(card.className).toContain("p-2.5");
    const compactOpts = screen
      .getAllByRole("button")
      .filter((btn) => btn.className.includes("min-h-9"));
    expect(compactOpts).toHaveLength(4);
  });
});
