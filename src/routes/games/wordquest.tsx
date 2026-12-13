// WordQuest — 3D Fantasy Adventure Language Learning Game (12 integrated screens, Single Player + Multiplayer).
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  Headphones,
  Lock,
  Map as MapIcon,
  Medal,
  Mic,
  Play,
  Puzzle,
  RotateCcw,
  Sparkles,
  Star,
  Swords,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { z } from "zod";
import { Dropdown } from "@/components/lv/Dropdown";
import { LexiFox } from "@/components/lv/wordquest/LexiFox";
import { MultiplayerArena } from "@/components/lv/wordquest/MultiplayerArena";
import { SinglePlayerMission } from "@/components/lv/wordquest/SinglePlayerMission";
import { WordQuest3DAdventure } from "@/components/lv/wordquest/WordQuest3DAdventure";
import { WorldMap } from "@/components/lv/wordquest/WorldMap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  COURSE_LANG_META,
  fallbackExplanationFor,
  getActiveCourse,
  useCourseState,
} from "@/lib/courses";
import { translate, useT } from "@/lib/i18n";
import { useActiveProfile } from "@/lib/profiles";
import { earn } from "@/lib/progress";
import { buildRouteSeoHead } from "@/lib/seo";
import { useSettings } from "@/lib/settings";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";
import {
  ACHIEVEMENTS,
  computeWordQuestLevel,
  DAILY_MISSIONS,
  getIsland,
  isIslandUnlocked,
  resolveCourseLangPair,
  WORDQUEST_ISLANDS,
  xpForLevel,
  type GameModeId,
  type IslandDefinition,
  type IslandId,
  type MissionDefinition,
} from "@/lib/wordquest";
import {
  fetchWordQuestDashboard,
  saveWordQuestProfile,
  submitWordQuestMission,
  type MissionCompletionResponse,
  type SubmitMissionClientPayload,
  type WordQuestDashboardData,
} from "@/lib/wordquest-client";
import {
  CINEMA_AVATAR_PORTRAITS,
  CINEMA_CHARACTERS,
  FOX_HERO_ROSTER,
  getCinemaIslandConfig,
  loadSelectedFoxHero,
  saveSelectedFoxHero,
  type FoxHeroId,
} from "@/lib/wordquest3d/cinemaAssets";

export type WordQuestScreen =
  | "home"
  | "explore"
  | "map"
  | "island"
  | "mission_select"
  | "playing"
  | "results"
  | "profile"
  | "achievements"
  | "leaderboard"
  | "multiplayer";

const VALID_SCREENS = new Set<WordQuestScreen>([
  "home",
  "explore",
  "map",
  "island",
  "mission_select",
  "playing",
  "results",
  "profile",
  "achievements",
  "leaderboard",
  "multiplayer",
]);

export const Route = createFileRoute("/games/wordquest")({
  validateSearch: zodValidator(
    z.object({
      screen: fallback(z.string(), "home").default("home"),
      matchId: z.string().optional(),
      invite: z.string().optional(),
    }),
  ),
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "WordQuest — 3D სათავგადასავლო ენის თამაში"),
      description:
        "Interactive 3D fantasy adventure language learning game with Lexi the Fox, 7 floating islands, 6 mini-games, and real-time multiplayer across Georgian, English, and Hebrew.",
      path: "/games/wordquest",
      siteOrigin: match.context.siteOrigin,
    }),
  component: WordQuestRoutePage,
});

const MODE_LABEL_KEY: Record<GameModeId, string> = {
  word_hunt: "სიტყვების ნადირობა",
  listening: "მოსმენის ქვესტი",
  sentence_builder: "წინადადების მშენებელი",
  memory: "3D მეხსიერების ბარათები",
  speaking: "საუბრის ქვესტი",
  boss: "ბოსთან ბრძოლა",
};

const AVATAR_OPTIONS = [
  { id: "fox_scout", emoji: "🦊", labelKey: "მკვლევარი მელა" },
  { id: "owl_sage", emoji: "🦉", labelKey: "ბრძენი ბუ" },
  { id: "dragon_rider", emoji: "🐉", labelKey: "დრაკონის რაინდი" },
  { id: "star_knight", emoji: "🛡️", labelKey: "ვარსკვლავის მცველი" },
] as const;

function modeIcon(mode: GameModeId) {
  switch (mode) {
    case "listening":
      return Headphones;
    case "sentence_builder":
      return Puzzle;
    case "memory":
      return Sparkles;
    case "speaking":
      return Mic;
    case "boss":
      return Swords;
    default:
      return Compass;
  }
}

function WordQuestRoutePage() {
  const { screen, matchId, invite } = Route.useSearch();
  const initialScreen: WordQuestScreen = VALID_SCREENS.has(screen as WordQuestScreen)
    ? (screen as WordQuestScreen)
    : "home";
  return (
    <ClientOnly fallback={<div aria-busy="true" className="mx-auto my-8 h-96 max-w-5xl rounded-3xl luxury-card" />}>
      <WordQuestWorkspace
        initialScreen={initialScreen}
        initialMatchId={matchId ?? null}
        initialInviteCode={invite ?? null}
      />
    </ClientOnly>
  );
}

type WordQuest3DBoundaryProps = {
  children: ReactNode;
  title: string;
  description: string;
  retryLabel: string;
  exitLabel: string;
  onExit: () => void;
};

class WordQuest3DBoundary extends Component<
  WordQuest3DBoundaryProps,
  { hasError: boolean; retryNonce: number }
> {
  constructor(props: WordQuest3DBoundaryProps) {
    super(props);
    this.state = { hasError: false, retryNonce: 0 };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override componentDidCatch(error: unknown) {
    console.error("[WordQuest3D] Caught scene boundary error:", error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <section className="fixed inset-0 z-50 grid place-items-center bg-slate-950 p-6 text-center text-slate-100">
          <div className="max-w-md space-y-4 rounded-3xl border border-amber-400/45 bg-slate-900 p-6 shadow-2xl">
            <Compass className="mx-auto h-11 w-11 text-amber-400" />
            <h2 className="font-display text-xl font-bold">{this.props.title}</h2>
            <p className="text-sm text-slate-300">{this.props.description}</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  this.setState((s) => ({ hasError: false, retryNonce: s.retryNonce + 1 }))
                }
                className="min-h-10 rounded-xl border-amber-400/50 bg-slate-950 text-amber-200"
              >
                <RotateCcw className="mr-1.5 h-4 w-4" />
                {this.props.retryLabel}
              </Button>
              <Button
                type="button"
                onClick={this.props.onExit}
                className="min-h-10 rounded-xl bg-gold text-primary-foreground"
              >
                {this.props.exitLabel}
              </Button>
            </div>
          </div>
        </section>
      );
    }
    return <div key={this.state.retryNonce}>{this.props.children}</div>;
  }
}

const SOUND_STORAGE_KEY = "lv.wordquest.sound";
const SESSION_SCREEN_KEY = "lv.wordquest.sessionScreen";
const SESSION_ISLAND_KEY = "lv.wordquest.sessionIsland";

export function WordQuestWorkspace({
  initialScreen = "home",
  initialMatchId = null,
  initialInviteCode = null,
}: {
  initialScreen?: WordQuestScreen;
  initialMatchId?: string | null;
  initialInviteCode?: string | null;
}) {
  const t = useT();
  const activeProfile = useActiveProfile();
  const settings = useSettings();
  useCourseState();

  const activeCourse = getActiveCourse(activeProfile.id);
  const defaultLearningLang: Lang = activeCourse?.learningLang ?? "en";
  const defaultExplanationLang: Lang =
    activeCourse?.explanationLang ??
    fallbackExplanationFor(defaultLearningLang, settings.target);

  const [courseLang, setCourseLang] = useState<Lang>(defaultLearningLang);
  const [explanationLang, setExplanationLang] = useState<Lang>(defaultExplanationLang);

  // Sync if user changes active course from header
  useEffect(() => {
    const pair = resolveCourseLangPair(defaultLearningLang, defaultExplanationLang);
    setCourseLang(pair.learning);
    setExplanationLang(pair.explanation);
  }, [defaultLearningLang, defaultExplanationLang]);

  const [screen, setScreenState] = useState<WordQuestScreen>(() => {
    if (initialMatchId || initialInviteCode) return "multiplayer";
    if (initialScreen !== "home") return initialScreen;
    if (typeof window !== "undefined") {
      try {
        const saved = window.sessionStorage.getItem(SESSION_SCREEN_KEY) as WordQuestScreen | null;
        if (saved && VALID_SCREENS.has(saved) && saved !== "playing") {
          return saved;
        }
      } catch {
        // Ignore storage errors
      }
    }
    return initialScreen;
  });
  const setScreen = useCallback((next: WordQuestScreen) => {
    setScreenState(next);
    if (typeof window !== "undefined") {
      try {
        if (next === "playing" || next === "results") {
          window.sessionStorage.removeItem(SESSION_SCREEN_KEY);
        } else {
          window.sessionStorage.setItem(SESSION_SCREEN_KEY, next);
        }
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const [selectedIslandId, setSelectedIslandIdState] = useState<IslandId>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = window.sessionStorage.getItem(SESSION_ISLAND_KEY) as IslandId | null;
        if (saved && WORDQUEST_ISLANDS.some((isl) => isl.id === saved)) {
          return saved;
        }
      } catch {
        // Ignore storage errors
      }
    }
    return "welcome_island";
  });
  const setSelectedIslandId = useCallback((next: IslandId) => {
    setSelectedIslandIdState(next);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(SESSION_ISLAND_KEY, next);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const [selectedMissionId, setSelectedMissionId] = useState<string>("welcome_hunt");
  const [selectedHeroId, setSelectedHeroId] = useState<FoxHeroId>(loadSelectedFoxHero);
  const handleSelectHeroId = useCallback((nextId: FoxHeroId) => {
    setSelectedHeroId(nextId);
    saveSelectedFoxHero(nextId);
  }, []);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(SOUND_STORAGE_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return next;
    });
  }, []);
  const [dashboard, setDashboard] = useState<WordQuestDashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [lastCompletion, setLastCompletion] = useState<MissionCompletionResponse | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const hasHydratedIslandRef = useRef<boolean>(
    typeof window !== "undefined" && Boolean(window.sessionStorage.getItem(SESSION_ISLAND_KEY)),
  );

  // Profile edit controls
  const [editName, setEditName] = useState("");
  const [editBadge, setEditBadge] = useState("fox_scout");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const [{ data: sessionData }, dash] = await Promise.all([
        supabase.auth.getSession().catch(() => ({ data: { session: null } })),
        fetchWordQuestDashboard(courseLang),
      ]);
      setAuthUserId(sessionData.session?.user?.id ?? null);
      setDashboard(dash);
      setEditName(dash.profile.displayName);
      setEditBadge(dash.profile.avatarBadge);
      if (dash.profile.selectedIsland && !hasHydratedIslandRef.current) {
        hasHydratedIslandRef.current = true;
        setSelectedIslandId(dash.profile.selectedIsland);
      }
    } finally {
      setLoadingDash(false);
    }
  }, [courseLang, setSelectedIslandId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const player = dashboard?.profile;
  const progress = dashboard?.progress ?? [];
  const achievements = dashboard?.achievements ?? [];
  const leaderboard = dashboard?.leaderboard ?? [];
  const totalStars = player?.stars ?? 0;

  const selectedIsland = getIsland(selectedIslandId);
  const selectedMission =
    selectedIsland.missions.find((m) => m.id === selectedMissionId) ?? selectedIsland.missions[0]!;

  const handleSelectIsland = (island: IslandDefinition) => {
    setSelectedIslandId(island.id);
    setSelectedMissionId(island.missions[0]!.id);
    void saveWordQuestProfile({ selectedIsland: island.id });
    setScreen("island");
  };

  const handleOpenMissionPreview = (mission: MissionDefinition) => {
    setSelectedMissionId(mission.id);
    setScreen("mission_select");
  };

  const handleFinishMission = async (payload: SubmitMissionClientPayload) => {
    const res = await submitWordQuestMission(payload);
    // Sync XP cleanly with LinguaVision daily XP ring & intelligence tracker
    if (res.reward.totalXp > 0) {
      earn(activeProfile.id, "wordquest", res.reward.totalXp);
    }
    setLastCompletion(res);
    setDashboard((prev) =>
      prev
        ? {
            ...prev,
            profile: res.profile,
            progress: res.progress,
            achievements: res.achievements,
            persistenceMode: res.persistenceMode,
          }
        : prev,
    );
    setScreen("results");
    void loadDashboard();
  };

  const handleComplete3DMission = useCallback(
    async (payload: SubmitMissionClientPayload) => {
      const res = await submitWordQuestMission(payload);
      if (res.reward.totalXp > 0) {
        earn(activeProfile.id, "wordquest", res.reward.totalXp);
      }
      setLastCompletion(res);
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              profile: res.profile,
              progress: res.progress,
              achievements: res.achievements,
              persistenceMode: res.persistenceMode,
            }
          : prev,
      );
      void loadDashboard();
      return {
        stars: res.reward.stars,
        totalXp: res.reward.totalXp + res.reward.dailyBonusXp,
        coinsEarned: res.reward.coinsEarned + res.reward.dailyBonusCoins,
      };
    },
    [activeProfile.id, loadDashboard],
  );

  const handleSaveProfile = async () => {
    if (savingProfile || editName.trim().length < 2) return;
    setSavingProfile(true);
    const updated = await saveWordQuestProfile({
      displayName: editName.trim(),
      avatarBadge: editBadge,
    });
    setSavingProfile(false);
    if (updated) {
      setDashboard((prev) => (prev ? { ...prev, profile: updated } : prev));
      setProfileSavedToast(true);
      window.setTimeout(() => setProfileSavedToast(false), 2000);
    }
  };

  const level = player ? computeWordQuestLevel(player.xp) : 1;
  const curLvXp = xpForLevel(level);
  const nextLvXp = xpForLevel(level + 1);
  const levelProgressPct =
    nextLvXp > curLvXp
      ? Math.min(100, Math.round((((player?.xp ?? 0) - curLvXp) / (nextLvXp - curLvXp)) * 100))
      : 0;

  const accuracyPct =
    player && player.totalAnswered > 0
      ? Math.round((player.totalCorrect / player.totalAnswered) * 100)
      : 100;

  const isAuth = Boolean(authUserId);

  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 py-3 sm:space-y-5 sm:px-4 sm:py-5 lg:px-8">
      {/* Compact Symmetrical WordQuest Header */}
      <div className="rounded-2xl border border-border bg-card/90 px-3 py-2.5 shadow-md backdrop-blur-xl sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 shrink-0 gap-2 rounded-full pl-1 pr-3 text-[11px] font-semibold sm:h-9 sm:pl-1.5 sm:pr-3.5 sm:text-xs"
            >
              <Link to="/" className="whitespace-nowrap">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold text-primary-foreground shadow-sm">
                  <ArrowLeft className="h-3.5 w-3.5 stroke-[2.5]" />
                </span>
                <span>{t("LinguaVision მთავარი")}</span>
              </Link>
            </Button>

            <button
              type="button"
              onClick={() => setScreen("home")}
              className="flex min-w-0 items-center gap-2 text-start"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gold text-primary-foreground shadow-sm sm:h-8 sm:w-8">
                <Gamepad2 className="h-4 w-4" />
              </span>
              <span className="truncate font-display text-base font-extrabold leading-none sm:text-lg">
                WordQuest
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Compact Desktop Inline Stats */}
            <div className="hidden items-center gap-3 text-xs font-semibold tabular-nums md:flex">
              <span className="inline-flex items-center gap-1 text-amber-400">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {player?.stars ?? 0}
              </span>
              <span className="text-border/70" aria-hidden="true">/</span>
              <span className="inline-flex items-center gap-1 text-yellow-400">
                <Coins className="h-3.5 w-3.5" />
                {player?.coins ?? 0}
              </span>
              <span className="text-border/70" aria-hidden="true">/</span>
              <span className="inline-flex items-center gap-1 text-orange-400">
                <Flame className="h-3.5 w-3.5" />
                {player?.streak ?? 0}
              </span>
              <span className="text-border/70" aria-hidden="true">·</span>
              <span className="text-primary">
                Lv.{level} · {player?.xp ?? 0} XP
              </span>
            </div>

            <button
              type="button"
              data-testid="wordquest-sound-toggle"
              onClick={toggleSound}
              aria-label={t("ხმოვანი ეფექტები")}
              aria-pressed={soundEnabled}
              title={soundEnabled ? t("ხმის გამორთვა") : t("ხმის ჩართვა")}
              className={cn(
                "press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors sm:h-9 sm:w-9",
                soundEnabled
                  ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                  : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
              )}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Compact Symmetrical Mobile Stats Strip */}
        <div className="mt-2 grid grid-cols-4 items-center divide-x divide-border/60 border-t border-border/60 pt-2 text-center text-[11px] font-bold tabular-nums md:hidden">
          <span className="inline-flex items-center justify-center gap-1 text-amber-400">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            {player?.stars ?? 0}
          </span>
          <span className="inline-flex items-center justify-center gap-1 text-yellow-400">
            <Coins className="h-3 w-3" />
            {player?.coins ?? 0}
          </span>
          <span className="inline-flex items-center justify-center gap-1 text-orange-400">
            <Flame className="h-3 w-3" />
            {player?.streak ?? 0}
          </span>
          <span className="truncate px-1 text-primary">
            Lv.{level} · {player?.xp ?? 0}
          </span>
        </div>
      </div>

      {/* Symmetrical Segmented Navigation Grid (2 + 2 + 3 on mobile, 7 equal columns on md+) */}
      {screen !== "playing" ? (
        <nav
          aria-label={t("თამაშის სექციები")}
          className="grid grid-cols-6 gap-1.5 rounded-2xl border border-border/80 bg-card/75 p-1.5 backdrop-blur-sm md:grid-cols-7"
        >
          {(
            [
              { id: "home", label: "მთავარი", icon: Gamepad2, span: "col-span-3 md:col-span-1" },
              { id: "explore", label: "3D თავგადასავალი", icon: Compass, span: "col-span-3 md:col-span-1" },
              { id: "map", label: "სამყაროს რუკა", icon: MapIcon, span: "col-span-3 md:col-span-1" },
              { id: "multiplayer", label: "Multiplayer", icon: Users, span: "col-span-3 md:col-span-1" },
              { id: "profile", label: "პროფილი", icon: User, span: "col-span-2 md:col-span-1" },
              { id: "achievements", label: "მიღწევები", icon: Award, span: "col-span-2 md:col-span-1" },
              { id: "leaderboard", label: "ლიდერბორდი", icon: Trophy, span: "col-span-2 md:col-span-1" },
            ] as const
          ).map(({ id, label, icon: Icon, span }) => (
            <button
              key={id}
              type="button"
              onClick={() => setScreen(id)}
              className={cn(
                "press inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-[11px] font-bold transition-all sm:px-2.5 sm:text-xs",
                span,
                screen === id
                  ? "bg-gold text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t(label)}</span>
            </button>
          ))}
        </nav>
      ) : null}

      {/* SCREEN 1: GAME HOME */}
      {screen === "home" ? (
        <div data-testid="wordquest-screen-home" className="space-y-4 sm:space-y-5">
          <section className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-slate-950 p-5 text-slate-100 shadow-2xl md:p-6">
            {/* Cinema 3D Animated Panorama Backdrop */}
            <img
              src={CINEMA_CHARACTERS.showcaseBanner}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="wq-cinema-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/82 to-slate-950/65"
            />

            <div className="relative z-10 grid grid-cols-1 items-center gap-5 lg:grid-cols-[1.22fr_0.78fr]">
              <div className="space-y-3.5">
                <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>WordQuest · Cinema 3D Adventure</span>
                </div>

                <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl md:text-4xl">
                  {t("ისწავლე ენები")} <span className="text-gold">{t("თავგადასავლით")}</span>
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-slate-200">
                  {t("იმოგზაურე 10 მცურავ კუნძულზე მელა ლექსისთან ერთად, გაიარე 6 სახის მინი-თამაში, დაამარცხე ბოსები და შეეჯიბრე მეგობრებს რეალურ დროში.")}
                </p>

                {/* Separate Learning Language & Explanation Language Pickers (Preserves Interface Lang) */}
                <div className="grid max-w-md grid-cols-2 gap-2.5 pt-0.5">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-semibold text-slate-300">
                      {t("სასწავლო ენა")}
                    </span>
                    <Dropdown
                      value={courseLang}
                      onChange={(v) => {
                        const nextLearn = v as Lang;
                        const pair = resolveCourseLangPair(nextLearn, explanationLang);
                        setCourseLang(pair.learning);
                        setExplanationLang(pair.explanation);
                      }}
                      label={t("სასწავლო ენა")}
                      className="w-full justify-between"
                      options={(["en", "he", "ka"] as const).map((l) => ({
                        value: l,
                        label: `${COURSE_LANG_META[l].flag} ${COURSE_LANG_META[l].nativeLabel}`,
                      }))}
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[11px] font-semibold text-slate-300">
                      {t("განმარტების ენა")}
                    </span>
                    <Dropdown
                      value={explanationLang}
                      onChange={(v) => {
                        const nextExpl = v as Lang;
                        if (nextExpl !== courseLang) setExplanationLang(nextExpl);
                      }}
                      label={t("განმარტების ენა")}
                      className="w-full justify-between"
                      options={(["ka", "en", "he"] as const)
                        .filter((l) => l !== courseLang)
                        .map((l) => ({
                          value: l,
                          label: `${COURSE_LANG_META[l].flag} ${COURSE_LANG_META[l].nativeLabel}`,
                        }))}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => setScreen("explore")}
                    className="h-11 gap-2 whitespace-nowrap rounded-xl bg-gold px-5 text-sm font-bold text-primary-foreground shadow-glow"
                  >
                    <Compass className="h-4 w-4 shrink-0" />
                    <span>{t("თამაშის დაწყება 3D-ში")}</span>
                  </Button>

                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={() => setScreen("map")}
                    className="h-11 gap-2 whitespace-nowrap rounded-xl border-amber-400/50 bg-slate-950/80 px-4 text-sm font-bold text-amber-200 hover:bg-slate-900"
                  >
                    <MapIcon className="h-4 w-4 shrink-0" />
                    <span>{t("თავგადასავლის რუკა")}</span>
                  </Button>

                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={() => setScreen("multiplayer")}
                    className="h-11 gap-2 whitespace-nowrap rounded-xl border-amber-400/50 bg-slate-950/80 px-4 text-sm font-bold text-amber-200 hover:bg-slate-900"
                  >
                    <Users className="h-4 w-4 shrink-0" />
                    <span>{t("მეგობრებთან შეჯიბრი")}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center rounded-3xl border border-amber-300/25 bg-slate-950/75 p-5 shadow-xl backdrop-blur-md">
                <LexiFox
                  mood="victory"
                  size="lg"
                  speech={t("გამარჯობა! მე ლექსი ვარ — ავფრინდეთ პირველ მცურავ კუნძულზე!")}
                />
                <div className="mt-4 w-full space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-slate-200 tabular-nums">
                    <span>
                      {t("დონე")} {level}
                    </span>
                    <span>{levelProgressPct}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div style={{ width: `${levelProgressPct}%` }} className="h-full rounded-full bg-gold" />
                  </div>
                </div>

                {/* 5 Playable 3D Fox Hero Selector */}
                <div className="mt-4 w-full border-t border-white/10 pt-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-amber-200">
                    <span>{t("აირჩიე 3D მელა გმირი")}</span>
                    <span className="text-slate-300">
                      {t(FOX_HERO_ROSTER.find((h) => h.id === selectedHeroId)?.nameKey ?? "მკვლევარი ლექსი")}
                    </span>
                  </div>
                  <div data-testid="wordquest-home-hero-picker" className="grid grid-cols-5 gap-1.5">
                    {FOX_HERO_ROSTER.map((hero) => {
                      const active = hero.id === selectedHeroId;
                      return (
                        <button
                          key={hero.id}
                          type="button"
                          onClick={() => handleSelectHeroId(hero.id)}
                          title={t(hero.nameKey)}
                          aria-label={t(hero.nameKey)}
                          aria-pressed={active}
                          className={cn(
                            "press group overflow-hidden rounded-xl border-2 transition-all",
                            active
                              ? "border-amber-400 ring-2 ring-amber-400/40 scale-105"
                              : "border-white/15 opacity-80 hover:opacity-100 hover:border-amber-300/60",
                          )}
                        >
                          <img
                            src={hero.portraitUrl}
                            alt={t(hero.nameKey)}
                            referrerPolicy="no-referrer"
                            className="aspect-square w-full object-cover object-top"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 10 Cinema 3D Worlds Quick-Launch Gallery */}
          <section className="rounded-3xl luxury-card space-y-3 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold sm:text-xl">{t("Cinema 3D სამყაროები")}</h2>
              <span className="text-xs font-medium text-muted-foreground">
                {t("აირჩიე სცენა და შედი პირდაპირ 3D თავგადასავალში")}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {WORDQUEST_ISLANDS.map((isl) => {
                const unlocked = isIslandUnlocked(isl, totalStars);
                const cinema = getCinemaIslandConfig(isl.id);
                return (
                  <button
                    key={isl.id}
                    type="button"
                    onClick={() => {
                      setSelectedIslandId(isl.id);
                      setSelectedMissionId(isl.missions[0]!.id);
                      setScreen(unlocked ? "explore" : "island");
                    }}
                    className={cn(
                      "press group relative h-24 overflow-hidden rounded-2xl border text-start transition-all sm:h-26",
                      selectedIslandId === isl.id
                        ? "border-amber-400 ring-2 ring-amber-400/35"
                        : "border-border hover:border-amber-400/50",
                    )}
                  >
                    <img
                      src={cinema.backdropUrl}
                      alt={t(isl.nameKey)}
                      referrerPolicy="no-referrer"
                      className={cn(
                        "h-full w-full object-cover transition-transform duration-700 group-hover:scale-110",
                        !unlocked && "opacity-75 grayscale",
                      )}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/35 to-transparent"
                    />
                    {!unlocked ? (
                      <span className="absolute top-2 right-2 grid h-6 w-6 place-items-center rounded-full bg-slate-950/85 text-amber-300">
                        <Lock className="h-3 w-3" />
                      </span>
                    ) : null}
                    <div className="absolute inset-x-2 bottom-2 truncate text-[11px] leading-tight font-bold text-slate-100">
                      {t(isl.nameKey)}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Daily Missions Strip */}
          <section className="rounded-3xl luxury-card space-y-3 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold sm:text-xl">{t("დღის მისიები")}</h2>
              {loadingDash ? (
                <span className="text-xs text-muted-foreground">{t("იტვირთება...")}</span>
              ) : (
                <span className="text-xs font-medium text-muted-foreground">
                  {dashboard?.persistenceMode === "supabase"
                    ? t("Cloud სინქრონიზაცია ჩართულია")
                    : t("სტუმრის რეჟიმი (Single Player შენახვა)")}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {DAILY_MISSIONS.map((dm) => {
                const currentVal =
                  dm.metric === "missions"
                    ? player?.dailyState.missionsDone ?? 0
                    : dm.metric === "correct"
                      ? player?.dailyState.correctDone ?? 0
                      : player?.dailyState.perfectDone ?? 0;
                const done =
                  Boolean(player?.dailyState.claimedIds.includes(dm.id)) ||
                  currentVal >= dm.target;
                const progressRatio = Math.min(100, Math.round((currentVal / dm.target) * 100));

                return (
                  <div
                    key={dm.id}
                    className={cn(
                      "flex h-full flex-col justify-between rounded-2xl border p-4",
                      done ? "border-emerald-500/40 bg-emerald-500/10" : "border-border bg-secondary/40",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold">{t(dm.titleKey)}</span>
                      {done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : null}
                    </div>
                    <div className="mt-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div style={{ width: `${progressRatio}%` }} className="h-full rounded-full bg-gold" />
                      </div>
                      <div className="mt-2 flex justify-between text-xs text-muted-foreground tabular-nums">
                        <span>
                          {Math.min(currentVal, dm.target)} / {dm.target}
                        </span>
                        <span className="font-semibold text-amber-400">
                          +{dm.rewardXp} XP · +{dm.rewardCoins} 🪙
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}

      {/* SCREEN 1B: REAL-TIME 3D ADVENTURE WORLD */}
      {screen === "explore" ? (
        <WordQuest3DBoundary
          title={t(selectedIsland.nameKey)}
          description={t("ამ მოწყობილობაზე 3D WebGL კონტექსტი დროებით მიუწვდომელია — შეგიძლია გააგრძელო მისიების და კუნძულების რეჟიმით.")}
          retryLabel={t("3D სცენის აღდგენა")}
          exitLabel={t("მისიების გახსნა")}
          onExit={() => setScreen("island")}
        >
          <WordQuest3DAdventure
            islandId={selectedIslandId}
            learningLang={courseLang}
            explanationLang={explanationLang}
            totalStars={totalStars}
            playerLevel={level}
            playerXp={player?.xp ?? 0}
            soundEnabled={soundEnabled}
            onToggleSound={toggleSound}
            heroId={selectedHeroId}
            onSelectHeroId={handleSelectHeroId}
            onSelectIslandId={(nextId) => {
              hasHydratedIslandRef.current = true;
              setSelectedIslandId(nextId);
              const isl = getIsland(nextId);
              setSelectedMissionId(isl.missions[0]!.id);
              void saveWordQuestProfile({ selectedIsland: nextId });
            }}
            onCompleteMission={handleComplete3DMission}
            onOpenMissionHub={() => setScreen("island")}
          />
        </WordQuest3DBoundary>
      ) : null}

      {/* SCREEN 2: WORLD MAP */}
      {screen === "map" ? (
        <WorldMap
          totalStars={totalStars}
          selectedIslandId={selectedIslandId}
          progress={progress}
          onSelectIsland={handleSelectIsland}
        />
      ) : null}

      {/* SCREEN 3: ISLAND DETAILS */}
      {screen === "island" ? (
        <div data-testid="wordquest-screen-island" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="ghost" onClick={() => setScreen("map")} className="min-h-11 gap-1.5 rounded-xl">
              <ArrowLeft className="h-4 w-4" />
              <span>{t("სამყაროს რუკაზე დაბრუნება")}</span>
            </Button>
            {isIslandUnlocked(selectedIsland, totalStars) ? (
              <Button
                type="button"
                onClick={() => setScreen("explore")}
                className="min-h-11 gap-2 rounded-xl bg-gold px-4 text-primary-foreground shadow-glow"
              >
                <Compass className="h-4 w-4" />
                <span>{t("კუნძულის 3D შესწავლა")}</span>
              </Button>
            ) : null}
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <img
              src={getCinemaIslandConfig(selectedIsland.id).backdropUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="wq-cinema-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/78 to-slate-950/55"
            />

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-18 w-24 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-300/60 bg-slate-900 shadow-xl">
                  <img
                    src={getCinemaIslandConfig(selectedIsland.id).backdropUrl}
                    alt={t(selectedIsland.nameKey)}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    {t(selectedIsland.difficultyLabelKey)}
                  </span>
                  <h2 className="font-display text-2xl font-extrabold md:text-3xl">
                    {t(selectedIsland.nameKey)}
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-slate-200">
                    {t(selectedIsland.loreKey)}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-400/40 bg-slate-950/80 px-4 py-2.5 text-sm font-bold text-amber-300 tabular-nums backdrop-blur-md">
                {isIslandUnlocked(selectedIsland, totalStars) ? (
                  <span>🎁 +{selectedIsland.rewardCoins} 🪙</span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-4 w-4" />
                    {t("გასახსნელად საჭიროა")} {selectedIsland.starsRequired} ⭐
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {selectedIsland.missions.map((m) => {
              const Icon = modeIcon(m.mode);
              const rec = progress.find((p) => p.islandId === selectedIsland.id && p.missionId === m.id);
              const stars = rec?.stars ?? 0;
              const unlocked = isIslandUnlocked(selectedIsland, totalStars);

              return (
                <div key={m.id} className="rounded-3xl luxury-card flex flex-col justify-between p-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary/15 text-primary">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={cn(
                              "h-4 w-4",
                              s <= stars ? "fill-amber-400 text-amber-400" : "text-muted-foreground/35",
                            )}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        {t(MODE_LABEL_KEY[m.mode])}
                      </span>
                      <h3 className="mt-0.5 font-display text-lg font-bold">{t(m.titleKey)}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{t(m.subtitleKey)}</p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-3">
                    <div className="flex justify-between text-xs font-semibold text-muted-foreground tabular-nums">
                      <span>+{m.xpBase} XP</span>
                      <span>+{m.coinsBase} 🪙</span>
                    </div>
                    <Button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => handleOpenMissionPreview(m)}
                      className="min-h-11 w-full gap-2 rounded-xl bg-gold text-primary-foreground shadow-glow"
                    >
                      {unlocked ? (
                        <>
                          <Play className="h-4 w-4" />
                          <span>{t("მისიის არჩევა")}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-4 w-4" />
                          <span>{t("კუნძული ჩაკეტილია")}</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* SCREEN 4: MISSION SELECTION */}
      {screen === "mission_select" ? (
        <div data-testid="wordquest-screen-mission-select" className="mx-auto max-w-2xl space-y-5">
          <Button type="button" variant="ghost" onClick={() => setScreen("island")} className="min-h-11 gap-1.5 rounded-xl">
            <ArrowLeft className="h-4 w-4" />
            <span>{t("კუნძულის მისიები")}</span>
          </Button>

          <div className="rounded-3xl luxury-card space-y-5 p-6 md:p-8">
            <LexiFox
              mood="walking"
              size="md"
              speech={`${t("მზად ვართ მისიისთვის:")} ${t(selectedMission.titleKey)}!`}
            />

            <div className="space-y-2">
              <span className="inline-block rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                {t(MODE_LABEL_KEY[selectedMission.mode])} · {selectedMission.questionCount} {t("ეტაპი")}
              </span>
              <h2 className="font-display text-3xl font-bold">{t(selectedMission.titleKey)}</h2>
              <p className="text-sm text-muted-foreground">{t(selectedMission.subtitleKey)}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm font-bold tabular-nums">
              <div className="rounded-2xl border border-border bg-secondary/50 p-3.5">
                <span className="block text-xs text-muted-foreground">{t("საბაზისო ჯილდო")}</span>
                <span className="text-lg text-primary">+{selectedMission.xpBase} XP</span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/50 p-3.5">
                <span className="block text-xs text-muted-foreground">{t("ოქროს მონეტები")}</span>
                <span className="text-lg text-amber-400">+{selectedMission.coinsBase} 🪙</span>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              onClick={() => setScreen("playing")}
              className="min-h-12 w-full gap-2 rounded-2xl bg-gold text-base font-bold text-primary-foreground shadow-glow"
            >
              <Play className="h-5 w-5" />
              <span>{t("დაწყება")}</span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* SCREEN 5: ACTIVE GAME */}
      {screen === "playing" ? (
        <SinglePlayerMission
          island={selectedIsland}
          mission={selectedMission}
          learningLang={courseLang}
          explanationLang={explanationLang}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          onBack={() => setScreen("island")}
          onFinish={handleFinishMission}
        />
      ) : null}

      {/* SCREEN 6: MISSION RESULTS (Treasure Chest + Stars + Confetti) */}
      {screen === "results" && lastCompletion ? (
        <div data-testid="wordquest-screen-results" className="relative mx-auto max-w-2xl overflow-hidden rounded-3xl luxury-card p-6 text-center md:p-8">
          {/* Confetti overlay for 2+ stars */}
          {lastCompletion.reward.stars >= 2 ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-44 overflow-hidden">
              {Array.from({ length: 18 }).map((_, i) => {
                const colors = ["bg-amber-400", "bg-sky-400", "bg-emerald-400", "bg-rose-400"];
                return (
                  <span
                    key={i}
                    style={{ left: `${(i * 6 + 3) % 96}%`, animationDelay: `${(i % 6) * 0.12}s` }}
                    className={cn(
                      "animate-confetti absolute top-0 h-2.5 w-2.5 rounded-xs",
                      colors[i % colors.length],
                    )}
                  />
                );
              })}
            </div>
          ) : null}

          <div className="flex justify-center">
            <LexiFox
              mood={lastCompletion.reward.stars >= 2 ? "celebration" : "victory"}
              size="lg"
              speech={
                lastCompletion.reward.stars === 3
                  ? t("სრულყოფილი შედეგი! 3 ვარსკვლავი და საგანძური შენია!")
                  : t("მისია დასრულდა! გააგრძელე ახალი კუნძულების გახსნა!")
              }
            />
          </div>

          {/* 3D Stars Row */}
          <div className="mt-4 flex justify-center gap-3">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={cn(
                  "h-10 w-10 transition-transform",
                  s <= lastCompletion.reward.stars
                    ? "animate-pop fill-amber-400 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]"
                    : "text-muted-foreground/30",
                )}
              />
            ))}
          </div>

          <h2 className="mt-3 font-display text-3xl font-extrabold">
            {lastCompletion.reward.accuracyPct}% {t("სიზუსტე")}
          </h2>

          {/* Cinema 3D Fantasy Treasure Reward Summary */}
          <div className="relative mt-5 overflow-hidden rounded-2xl border border-amber-400/40 bg-slate-950 p-4 text-slate-100 shadow-[0_14px_34px_-18px_rgba(245,158,11,0.5)]">
            <img
              src={getCinemaIslandConfig(selectedIsland.id).backdropUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="wq-cinema-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/70 to-slate-950/90"
            />
            <div className="relative z-10 mb-3 flex flex-col items-center justify-center gap-2 text-base font-bold text-amber-300">
              <div className="animate-pop relative h-20 w-20 overflow-hidden rounded-full border-2 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.45)]">
                <img
                  src={CINEMA_CHARACTERS.lexiHeroCutout}
                  alt="Lexi Treasure"
                  referrerPolicy="no-referrer"
                  className="h-full w-full bg-gradient-to-b from-amber-100 to-amber-300 object-cover object-[50%_18%]"
                />
              </div>
              <span>{t("საგანძურის სკივრი გაიხსნა!")}</span>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-2 text-xs font-semibold tabular-nums sm:grid-cols-4">
              <div className="rounded-xl bg-slate-900/80 p-2.5">
                <span className="block text-slate-300">{t("საბაზისო XP")}</span>
                <span className="text-sm font-bold text-amber-300">+{lastCompletion.reward.baseXp}</span>
              </div>
              <div className="rounded-xl bg-slate-900/80 p-2.5">
                <span className="block text-slate-300">{t("სისწრაფე + კომბო")}</span>
                <span className="text-sm font-bold text-emerald-400">
                  +{lastCompletion.reward.speedBonusXp + lastCompletion.reward.comboBonusXp}
                </span>
              </div>
              <div className="rounded-xl bg-slate-900/80 p-2.5">
                <span className="block text-slate-300">{t("ჯამური XP")}</span>
                <span className="text-sm font-bold text-white">
                  +{lastCompletion.reward.totalXp + lastCompletion.reward.dailyBonusXp}
                </span>
              </div>
              <div className="rounded-xl bg-slate-900/80 p-2.5">
                <span className="block text-slate-300">{t("მონეტები")}</span>
                <span className="text-sm font-bold text-amber-400">
                  +{lastCompletion.reward.coinsEarned + lastCompletion.reward.dailyBonusCoins} 🪙
                </span>
              </div>
            </div>
          </div>

          {lastCompletion.reward.newlyUnlockedAchievements.length > 0 ? (
            <div className="mt-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm">
              <p className="font-bold text-emerald-300">{t("ახალი მიღწევა გაიხსნა!")}</p>
              <div className="mt-1 flex flex-wrap justify-center gap-2">
                {lastCompletion.reward.newlyUnlockedAchievements.map((a) => {
                  const def = ACHIEVEMENTS.find((x) => x.id === a.achievementId);
                  return (
                    <span key={a.achievementId} className="rounded-lg bg-card/80 px-2.5 py-1 text-xs font-semibold">
                      🏅 {def ? t(def.titleKey) : a.achievementId} (+{a.rewardCoins} 🪙)
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button type="button" variant="outline" onClick={() => setScreen("playing")} className="min-h-11 gap-2 rounded-xl">
              <RotateCcw className="h-4 w-4" />
              <span>{t("ხელახლა თამაში")}</span>
            </Button>
            <Button type="button" onClick={() => setScreen("island")} className="min-h-11 gap-2 rounded-xl bg-gold px-5 text-primary-foreground shadow-glow">
              <Compass className="h-4 w-4" />
              <span>{t("კუნძულის მისიები")}</span>
            </Button>
            <Button type="button" variant="outline" onClick={() => setScreen("map")} className="min-h-11 rounded-xl">
              {t("სამყაროს რუკა")}
            </Button>
          </div>
        </div>
      ) : null}

      {/* SCREEN 7: PLAYER PROFILE */}
      {screen === "profile" ? (
        <div data-testid="wordquest-screen-profile" className="mx-auto max-w-3xl space-y-5">
          <div className="rounded-3xl luxury-card space-y-5 p-6">
            <div className="flex flex-wrap items-center gap-4">
              <div className="h-16 w-16 overflow-hidden rounded-2xl border-2 border-amber-300/70 bg-slate-900 shadow-glow">
                <img
                  src={CINEMA_AVATAR_PORTRAITS[editBadge] ?? CINEMA_CHARACTERS.lexiExplorer}
                  alt={player?.displayName ?? t("მოგზაური")}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold">{player?.displayName ?? t("მოგზაური")}</h2>
                <p className="text-xs text-muted-foreground">
                  {t("დონე")} {level} · {player?.xp ?? 0} XP · {accuracyPct}% {t("სიზუსტე")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
              <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
                <span className="block text-xs text-muted-foreground">{t("ვარსკვლავები")}</span>
                <span className="font-display text-2xl font-extrabold text-amber-400 tabular-nums">
                  {player?.stars ?? 0}
                </span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
                <span className="block text-xs text-muted-foreground">{t("მონეტები")}</span>
                <span className="font-display text-2xl font-extrabold text-yellow-400 tabular-nums">
                  {player?.coins ?? 0}
                </span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
                <span className="block text-xs text-muted-foreground">{t("საუკეთესო კომბო")}</span>
                <span className="font-display text-2xl font-extrabold text-orange-400 tabular-nums">
                  {player?.bestCombo ?? 0}x
                </span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/45 p-3.5">
                <span className="block text-xs text-muted-foreground">{t("დამარცხებული ბოსი")}</span>
                <span className="font-display text-2xl font-extrabold text-rose-400 tabular-nums">
                  {player?.bossesDefeated ?? 0}
                </span>
              </div>
            </div>

            <div className="space-y-4 border-t border-border pt-4">
              <div className="space-y-1.5">
                <label htmlFor="wq-profile-name" className="text-xs font-semibold text-muted-foreground">
                  {t("მოთამაშის სახელი")}
                </label>
                <Input
                  id="wq-profile-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={32}
                  className="h-11 rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-muted-foreground">
                  {t("აირჩიე გმირის ემბლემა")}
                </span>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {AVATAR_OPTIONS.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setEditBadge(av.id)}
                      className={cn(
                        "press flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-bold",
                        editBadge === av.id
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/45 text-muted-foreground",
                      )}
                    >
                      <img
                        src={CINEMA_AVATAR_PORTRAITS[av.id] ?? CINEMA_CHARACTERS.lexiExplorer}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 shrink-0 rounded-lg object-cover object-top"
                      />
                      <span className="truncate">{t(av.labelKey)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  disabled={savingProfile || editName.trim().length < 2}
                  onClick={() => void handleSaveProfile()}
                  className="min-h-11 rounded-xl bg-gold px-5 text-primary-foreground shadow-glow"
                >
                  {savingProfile ? t("ინახება...") : t("პროფილის შენახვა")}
                </Button>
                {profileSavedToast ? (
                  <span className="text-xs font-semibold text-emerald-400">{t("შენახულია!")}</span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* SCREEN 8: ACHIEVEMENTS */}
      {screen === "achievements" ? (
        <div data-testid="wordquest-screen-achievements" className="space-y-4">
          <div className="rounded-3xl luxury-card p-5">
            <h2 className="font-display text-xl font-bold sm:text-2xl">{t("მიღწევები და მედლები")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("გახსენი ჯილდოები მისიების, სერიების და Multiplayer გამარჯვებების შედეგად.")}
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ACHIEVEMENTS.map((ach) => {
                const unlockedRec = achievements.find((a) => a.achievementId === ach.id);
                return (
                  <div
                    key={ach.id}
                    className={cn(
                      "flex h-full flex-col justify-between rounded-2xl border p-4 transition-colors",
                      unlockedRec
                        ? "border-amber-400/45 bg-amber-500/10"
                        : "border-border bg-secondary/40 opacity-75",
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Medal
                          className={cn(
                            "h-6 w-6",
                            unlockedRec ? "text-amber-400" : "text-muted-foreground",
                          )}
                        />
                        <span className="text-xs font-bold text-amber-300 tabular-nums">
                          +{ach.rewardCoins} 🪙
                        </span>
                      </div>
                      <h3 className="mt-2.5 font-display text-base font-bold sm:text-lg">{t(ach.titleKey)}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{t(ach.descKey)}</p>
                    </div>
                    <div className="mt-3 text-[11px] font-semibold">
                      {unlockedRec ? (
                        <span className="text-emerald-400">{t("გახსნილია")} ✓</span>
                      ) : (
                        <span className="text-muted-foreground">{t("ჩაკეტილია")}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* SCREEN 9: LEADERBOARD */}
      {screen === "leaderboard" ? (
        <div data-testid="wordquest-screen-leaderboard" className="mx-auto max-w-3xl rounded-3xl luxury-card p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold">{t("სამყაროს ლიდერბორდი")}</h2>
              <p className="text-xs text-muted-foreground">{t("საუკეთესო მკვლევარები დაგროვილი XP-ის მიხედვით")}</p>
            </div>
            <Crown className="h-7 w-7 text-amber-400" />
          </div>

          <div className="space-y-2.5">
            {leaderboard.map((row) => (
              <div
                key={`${row.rank}-${row.displayName}`}
                className={cn(
                  "flex items-center justify-between rounded-2xl border p-3.5",
                  row.isSelf
                    ? "border-primary/50 bg-primary/15"
                    : "border-border bg-secondary/45",
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-card text-sm font-black tabular-nums">
                    #{row.rank}
                  </span>
                  <img
                    src={CINEMA_AVATAR_PORTRAITS[row.avatarBadge] ?? CINEMA_CHARACTERS.lexiExplorer}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-xl border border-amber-400/35 object-cover object-top"
                  />
                  <div>
                    <div className="font-bold">
                      {row.displayName}{" "}
                      {row.isSelf ? (
                        <span className="ms-1 text-xs font-semibold text-primary">({t("შენ")})</span>
                      ) : null}
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums">
                      Lv.{row.level} · ⭐ {row.stars} · 🔥 {row.streak}
                    </div>
                  </div>
                </div>
                <div className="font-display text-lg font-extrabold text-amber-300 tabular-nums">
                  {row.xp} XP
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* SCREENS 10, 11, 12: MULTIPLAYER LOBBY, MATCH, RESULTS */}
      {screen === "multiplayer" ? (
        <MultiplayerArena
          isAuthenticated={isAuth}
          currentUserId={authUserId}
          displayName={player?.displayName ?? t("მოგზაური")}
          defaultLearningLang={courseLang}
          defaultExplanationLang={explanationLang}
          soundEnabled={soundEnabled}
          recentMatches={dashboard?.recentMatches ?? []}
          initialMatchId={initialMatchId}
          initialInviteCode={initialInviteCode}
          onRefreshDashboard={loadDashboard}
          onBackHome={() => setScreen("home")}
        />
      ) : null}
    </main>
  );
}
