// Real Server-Verified Multiplayer Arena for WordQuest (Lobby, Waiting Room, Live Match, Final Results + Rematch).
// Always uses Supabase Auth + verified API endpoints + Supabase Realtime with 2s polling fallback.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  LogIn,
  Play,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
  Volume2,
  Wifi,
  XCircle,
} from "lucide-react";
import { Dropdown } from "@/components/lv/Dropdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COURSE_LANG_META } from "@/lib/courses";
import { useT } from "@/lib/i18n";
import type { Lang } from "@/lib/text";
import { sayWord } from "@/lib/voice";
import {
  playWordQuestTone,
  resolveCourseLangPair,
  WORDQUEST_ISLANDS,
  type IslandId,
  type MultiplayerAnswerFeedback,
} from "@/lib/wordquest";
import {
  createMultiplayerChallenge,
  joinMultiplayerChallenge,
  sendMultiplayerAction,
  useMultiplayerMatchSync,
  type WordQuestDashboardData,
} from "@/lib/wordquest-client";
import { cn } from "@/lib/utils";
import { LexiFox } from "./LexiFox";

type MultiplayerArenaProps = {
  isAuthenticated: boolean;
  currentUserId: string | null;
  displayName: string;
  defaultLearningLang: Lang;
  defaultExplanationLang: Lang;
  soundEnabled: boolean;
  recentMatches: WordQuestDashboardData["recentMatches"];
  initialMatchId?: string | null;
  initialInviteCode?: string | null;
  onMatchIdChange?: (matchId: string | null) => void;
  onRefreshDashboard: () => Promise<void> | void;
  onBackHome: () => void;
};

const AVATAR_EMOJI: Record<string, string> = {
  fox_scout: "🦊",
  owl_sage: "🦉",
  dragon_rider: "🐉",
  star_knight: "🛡️",
};

function localeForLang(lang: Lang): string {
  if (lang === "he") return "he-IL";
  if (lang === "en") return "en-US";
  return "ka-GE";
}

export function MultiplayerArena({
  isAuthenticated,
  currentUserId,
  displayName,
  defaultLearningLang,
  defaultExplanationLang,
  soundEnabled,
  recentMatches,
  initialMatchId = null,
  initialInviteCode = null,
  onMatchIdChange,
  onRefreshDashboard,
  onBackHome,
}: MultiplayerArenaProps) {
  const t = useT();
  const [activeMatchId, setActiveMatchId] = useState<string | null>(initialMatchId);
  const { snapshot, setSnapshot, syncMode, error: syncError } = useMultiplayerMatchSync(activeMatchId);

  // Create form state
  const [createIsland, setCreateIsland] = useState<IslandId>("welcome_island");
  const [createLang, setCreateLang] = useState<Lang>(defaultLearningLang);
  const [createCount, setCreateCount] = useState<"5" | "6" | "8">("6");
  const [joinCode, setJoinCode] = useState(initialInviteCode ? initialInviteCode.toUpperCase() : "");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [sharedLink, setSharedLink] = useState(false);

  useEffect(() => {
    if (initialInviteCode) {
      setJoinCode(initialInviteCode.toUpperCase());
    }
  }, [initialInviteCode]);

  // Active gameplay state
  const [feedback, setFeedback] = useState<MultiplayerAnswerFeedback | null>(null);
  const [countdownLeft, setCountdownLeft] = useState<number>(3);
  const questionShownAtRef = useRef<number>(Date.now());
  const refreshedOnFinishRef = useRef<string | null>(null);

  const selectMatch = (id: string | null) => {
    setActiveMatchId(id);
    setFeedback(null);
    setActionError(null);
    onMatchIdChange?.(id);
  };

  // Sync countdown display cleanly
  useEffect(() => {
    if (!snapshot || snapshot.match.status !== "countdown" || !snapshot.match.countdownStartedAt) return;
    const tick = () => {
      const elapsed = Date.now() - new Date(snapshot.match.countdownStartedAt!).getTime();
      const left = Math.max(0, Math.ceil((3000 - elapsed) / 1000));
      setCountdownLeft(left);
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [snapshot]);

  // Auto-follow rematch created by host/participant
  useEffect(() => {
    if (snapshot?.match.nextMatchId && snapshot.match.nextMatchId !== activeMatchId) {
      // Wait for user to click or stay if viewing results; show notification button too!
    }
  }, [snapshot?.match.nextMatchId, activeMatchId]);

  // Refresh user dashboard XP/achievements when a match finishes
  useEffect(() => {
    if (snapshot?.match.status === "finished" && refreshedOnFinishRef.current !== snapshot.match.id) {
      refreshedOnFinishRef.current = snapshot.match.id;
      playWordQuestTone("win", soundEnabled);
      void onRefreshDashboard();
    }
  }, [snapshot?.match.status, snapshot?.match.id, soundEnabled, onRefreshDashboard]);

  const currentQuestionIndex = useMemo(() => {
    if (!snapshot) return 0;
    const answered = new Set(snapshot.myAnswers.map((a) => a.questionIndex));
    for (let i = 0; i < snapshot.match.questionPrompts.length; i++) {
      if (!answered.has(i)) return i;
    }
    return snapshot.match.questionPrompts.length;
  }, [snapshot]);

  useEffect(() => {
    questionShownAtRef.current = Date.now();
  }, [currentQuestionIndex, snapshot?.match.status]);

  if (!isAuthenticated) {
    return (
      <div
        data-testid="wordquest-mp-auth-gate"
        className="mx-auto max-w-2xl rounded-3xl luxury-card p-6 text-center md:p-8"
      >
        <div className="mx-auto mb-4 flex justify-center">
          <LexiFox mood="thinking" size="md" />
        </div>
        <h2 className="font-display text-2xl font-bold">{t("მეგობრებთან შეჯიბრი (Multiplayer)")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("რეალური Multiplayer მატჩებისთვის, მოწვევის კოდებისთვის და სერვერზე გადამოწმებული ქულებისთვის გაიარე ავტორიზაცია.")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild className="min-h-11 gap-2 rounded-xl bg-gold px-5 text-primary-foreground shadow-glow">
            <Link to="/auth">
              <LogIn className="h-4 w-4" />
              <span>{t("შესვლა / რეგისტრაცია")}</span>
            </Link>
          </Button>
          <Button type="button" variant="outline" onClick={onBackHome} className="min-h-11 rounded-xl">
            {t("უკან დაბრუნება")}
          </Button>
        </div>
      </div>
    );
  }

  const handleCreateChallenge = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    const pair = resolveCourseLangPair(createLang, defaultExplanationLang);
    const res = await createMultiplayerChallenge({
      learningLang: pair.learning,
      explanationLang: pair.explanation,
      islandId: createIsland,
      questionCount: Number(createCount),
      displayName,
    });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message ?? t("შეჯიბრის შექმნა ვერ მოხერხდა"));
      return;
    }
    selectMatch(res.data.match.id);
  };

  const handleJoinChallenge = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code || busy) return;
    setBusy(true);
    setActionError(null);
    const res = await joinMultiplayerChallenge({ inviteCode: code, displayName });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message ?? t("მოწვევის კოდი ვერ მოიძებნა"));
      return;
    }
    setJoinCode("");
    selectMatch(res.data.match.id);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard denials in sandboxed views
    }
  };

  const handleShareInviteLink = async (code: string) => {
    if (typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/games/wordquest?screen=multiplayer&invite=${encodeURIComponent(code)}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: "WordQuest Multiplayer",
          text: `${t("შემომიერთდი WordQuest არენაში! კოდი:")} ${code}`,
          url: shareUrl,
        });
        setSharedLink(true);
        window.setTimeout(() => setSharedLink(false), 2000);
        return;
      }
    } catch {
      // Fall back to clipboard if share sheet dismissed or unsupported
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSharedLink(true);
      window.setTimeout(() => setSharedLink(false), 2000);
    } catch {
      // Ignore clipboard denials in sandboxed views
    }
  };

  const handleToggleReady = async (nextReady: boolean) => {
    if (!activeMatchId || busy) return;
    setBusy(true);
    setActionError(null);
    const res = await sendMultiplayerAction(activeMatchId, { action: "ready", isReady: nextReady });
    setBusy(false);
    if (!res.ok) setActionError(res.message ?? t("სტატუსის განახლება ვერ მოხერხდა"));
  };

  const handleStartMatch = async () => {
    if (!activeMatchId || busy) return;
    setBusy(true);
    setActionError(null);
    const res = await sendMultiplayerAction(activeMatchId, { action: "start" });
    setBusy(false);
    if (!res.ok) setActionError(res.message ?? t("მატჩის დაწყება ვერ მოხერხდა"));
  };

  const handleAnswer = async (choice: string) => {
    if (!activeMatchId || !snapshot || busy) return;
    const responseMs = Math.max(200, Date.now() - questionShownAtRef.current);
    setBusy(true);
    setActionError(null);
    const res = await sendMultiplayerAction(activeMatchId, {
      action: "answer",
      questionIndex: currentQuestionIndex,
      selectedChoice: choice,
      responseMs,
    });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message ?? t("პასუხის გაგზავნა ვერ მოხერხდა"));
      return;
    }
    if (res.data.feedback) {
      setFeedback(res.data.feedback);
      playWordQuestTone(res.data.feedback.isCorrect ? "hit" : "miss", soundEnabled);
    }
    if (res.data.match && res.data.players) {
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              match: res.data.match!,
              players: res.data.players!,
              myAnswers: [
                ...prev.myAnswers,
                {
                  questionIndex: currentQuestionIndex,
                  selectedChoice: choice,
                  isCorrect: res.data.feedback?.isCorrect ?? false,
                  pointsAwarded: res.data.feedback?.pointsAwarded ?? 0,
                },
              ],
            }
          : prev,
      );
    }
  };

  const handleRematch = async () => {
    if (!activeMatchId || busy) return;
    setBusy(true);
    setActionError(null);
    const res = await sendMultiplayerAction(activeMatchId, { action: "rematch" });
    setBusy(false);
    if (!res.ok) {
      setActionError(res.message ?? t("რევანშის შექმნა ვერ მოხერხდა"));
      return;
    }
    if (res.data.match) {
      selectMatch(res.data.match.id);
    }
  };

  // ---- SCREEN 10: MULTIPLAYER LOBBY (No active match selected OR waiting room) ----
  if (!activeMatchId || !snapshot) {
    return (
      <div data-testid="wordquest-mp-lobby" className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" onClick={onBackHome} className="min-h-11 gap-1.5 rounded-xl">
            <ArrowLeft className="h-4 w-4" />
            <span>{t("თამაშის მთავარი გვერდი")}</span>
          </Button>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            {t("სერვერზე გადამოწმებული არენა")}
          </span>
        </div>

        <div className="rounded-3xl luxury-card p-5 md:p-6">
          <LexiFox
            mood="idle"
            size="sm"
            speech={t("შექმენი გამოწვევა და გაუგზავნე კოდი მეგობრებს, ან შემოუერთდი უკვე შექმნილ ოთახს!")}
          />
        </div>

        {actionError || syncError ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {actionError ?? syncError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Create Challenge Card */}
          <div className="rounded-3xl luxury-card flex h-full flex-col justify-between space-y-4 p-4 md:p-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold text-primary-foreground shadow-glow">
                  <Swords className="h-5 w-5" />
                </span>
              <div>
                <h2 className="font-display text-xl font-bold">{t("გამოწვევის შექმნა")}</h2>
                <p className="text-xs text-muted-foreground">{t("მიიღე უნიკალური მოწვევის კოდი")}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">{t("კუნძული")}</label>
                <Dropdown
                  value={createIsland}
                  onChange={(v) => setCreateIsland(v as IslandId)}
                  label={t("კუნძული")}
                  className="w-full justify-between"
                  options={WORDQUEST_ISLANDS.map((isl) => ({
                    value: isl.id,
                    label: `${isl.emblem} ${t(isl.nameKey)}`,
                  }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">{t("სასწავლო ენა")}</label>
                  <Dropdown
                    value={createLang}
                    onChange={(v) => setCreateLang(v as Lang)}
                    label={t("სასწავლო ენა")}
                    className="w-full justify-between"
                    options={(["ka", "en", "he"] as const).map((lang) => ({
                      value: lang,
                      label: `${COURSE_LANG_META[lang].flag} ${COURSE_LANG_META[lang].nativeLabel}`,
                    }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">{t("კითხვები")}</label>
                  <Dropdown
                    value={createCount}
                    onChange={(v) => setCreateCount(v as "5" | "6" | "8")}
                    label={t("კითხვები")}
                    className="w-full justify-between"
                    options={[
                      { value: "5", label: `5 ${t("კითხვა")}` },
                      { value: "6", label: `6 ${t("კითხვა")}` },
                      { value: "8", label: `8 ${t("კითხვა")}` },
                    ]}
                  />
                </div>
              </div>
            </div>
            </div>

            <Button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateChallenge()}
              className="min-h-11 w-full rounded-xl bg-gold text-base font-semibold text-primary-foreground shadow-glow"
            >
              {busy ? t("იქმნება...") : t("ოთახის შექმნა")}
            </Button>
          </div>

          {/* Join Challenge Card */}
          <div className="rounded-3xl luxury-card flex h-full flex-col justify-between space-y-4 p-4 md:p-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-primary/40 bg-primary/15 text-primary">
                  <Users className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-xl font-bold">{t("კოდით შეერთება")}</h2>
                  <p className="text-xs text-muted-foreground">{t("ჩაწერე მეგობრის გამოგზავნილი WQ კოდი")}</p>
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="wq-invite-input" className="text-xs font-semibold text-muted-foreground">
                  {t("მოწვევის კოდი")}
                </label>
                <Input
                  id="wq-invite-input"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="WQ-XXXX-XXXX"
                  className="h-12 rounded-xl font-mono text-base tracking-wider uppercase"
                />
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              disabled={busy || joinCode.trim().length < 4}
              onClick={() => void handleJoinChallenge()}
              className="min-h-11 w-full rounded-xl border-primary/45 text-base font-semibold hover:bg-primary/15"
            >
              {busy ? t("უერთდება...") : t("არენაში შესვლა")}
            </Button>
          </div>
        </div>

        {/* Recent Matches */}
        {recentMatches.length > 0 ? (
          <div className="rounded-3xl luxury-card space-y-3 p-5">
            <h3 className="font-display text-lg font-bold">{t("ბოლო მატჩები")}</h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {recentMatches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMatch(m.id)}
                  className="press flex min-h-14 items-center justify-between rounded-2xl border border-border bg-secondary/45 px-4 py-3 text-start hover:border-primary/50"
                >
                  <div>
                    <div className="font-mono text-sm font-bold text-primary">{m.inviteCode}</div>
                    <div className="text-xs text-muted-foreground">
                      {m.playerCount} {t("მოთამაშე")} · {m.status}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-foreground">{t("გახსნა")} →</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const { match, players } = snapshot;
  const isHost = currentUserId === match.hostId;
  const me = players.find((p) => p.userId === currentUserId);
  const allReady = players.length >= 2 && players.every((p) => p.isReady);

  // ---- WAITING ROOM ----
  if (match.status === "waiting") {
    return (
      <div data-testid="wordquest-mp-waiting" className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" onClick={() => selectMatch(null)} className="min-h-11 gap-1.5 rounded-xl">
            <ArrowLeft className="h-4 w-4" />
            <span>{t("ლობიში დაბრუნება")}</span>
          </Button>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary/60 px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <Wifi className={cn("h-3.5 w-3.5", syncMode === "realtime" ? "text-emerald-400" : "text-amber-400")} />
            {syncMode === "realtime" ? t("Realtime კავშირი") : t("Live სინქრონიზაცია")}
          </span>
        </div>

        <div className="rounded-3xl luxury-card space-y-5 p-5 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                {t("გაუზიარე მოწვევის კოდი მეგობრებს")}
              </p>
              <div className="mt-1 font-mono text-2xl font-extrabold tracking-widest text-foreground">
                {match.inviteCode}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleCopyCode(match.inviteCode)}
                className="min-h-11 gap-2 rounded-xl border-amber-400/40"
              >
                <Copy className="h-4 w-4" />
                <span>{copiedCode ? t("დაკოპირდა!") : t("კოპირება")}</span>
              </Button>
              <Button
                type="button"
                onClick={() => void handleShareInviteLink(match.inviteCode)}
                className="min-h-11 gap-2 rounded-xl bg-gold text-primary-foreground shadow-glow"
              >
                <Share2 className="h-4 w-4" />
                <span>{sharedLink ? t("ბმული დაკოპირდა!") : t("მეგობრის მოწვევა")}</span>
              </Button>
            </div>
          </div>

          {actionError ? (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {actionError}
            </div>
          ) : null}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>
                {t("მოთამაშეები ოთახში")} ({players.length}/{match.maxPlayers})
              </span>
              <span className="text-xs text-muted-foreground">
                {COURSE_LANG_META[match.learningLang].nativeLabel} → {COURSE_LANG_META[match.explanationLang].nativeLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {players.map((p) => (
                <div
                  key={p.userId}
                  className={cn(
                    "flex items-center justify-between rounded-2xl border p-3.5",
                    p.isReady ? "border-emerald-500/40 bg-emerald-500/10" : "border-border bg-secondary/45",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-card text-xl">
                      {AVATAR_EMOJI[p.avatarBadge] ?? "🦊"}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate text-sm font-bold">
                        <span className="truncate">{p.displayName}</span>
                        {p.userId === match.hostId ? <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" /> : null}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {p.isReady ? t("მზადაა") : t("ელოდება...")}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {me ? (
              <Button
                type="button"
                variant={me.isReady ? "outline" : "default"}
                disabled={busy}
                onClick={() => void handleToggleReady(!me.isReady)}
                className="min-h-11 rounded-xl"
              >
                {me.isReady ? t("მზადყოფნის გაუქმება") : t("მზად ვარ!")}
              </Button>
            ) : null}

            {isHost ? (
              <Button
                type="button"
                disabled={busy || !allReady}
                onClick={() => void handleStartMatch()}
                className="min-h-12 gap-2 rounded-xl bg-gold px-6 text-base font-bold text-primary-foreground shadow-glow"
              >
                <Play className="h-4 w-4" />
                <span>{players.length < 2 ? t("მეორე მოთამაშეს ელოდება...") : t("მატჩის დაწყება")}</span>
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">
                {t("მასპინძელი დაიწყებს მატჩს, როგორც კი ყველა მზად იქნება.")}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---- SCREEN 11: LIVE MULTIPLAYER MATCH (Countdown + Active) ----
  if (match.status === "countdown" || match.status === "active") {
    const prompt = match.questionPrompts[currentQuestionIndex];
    const isFinishedSelf = currentQuestionIndex >= match.questionPrompts.length;

    return (
      <div data-testid="wordquest-mp-match" className="mx-auto max-w-4xl space-y-5">
        {/* Live Scoreboard */}
        <div className="rounded-3xl luxury-card p-4 md:p-5">
          <div className="mb-3 flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>{t("ცოცხალი ქულების დაფა")}</span>
            <span className="tabular-nums">
              {Math.min(currentQuestionIndex + 1, match.questionCount)} / {match.questionCount}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {players.map((p) => {
              const pct = Math.min(100, Math.round((p.answeredCount / Math.max(1, match.questionCount)) * 100));
              return (
                <div
                  key={p.userId}
                  className={cn(
                    "rounded-2xl border p-3",
                    p.userId === currentUserId ? "border-primary/50 bg-primary/10" : "border-border bg-secondary/45",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-bold">
                    <span className="flex items-center gap-2 truncate">
                      <span>{AVATAR_EMOJI[p.avatarBadge] ?? "🦊"}</span>
                      <span className="truncate">{p.displayName}</span>
                    </span>
                    <span className="flex items-center gap-2 tabular-nums text-amber-300">
                      {p.streak >= 2 ? (
                        <span className="inline-flex items-center gap-0.5 text-xs text-orange-400">
                          <Flame className="h-3.5 w-3.5" />
                          {p.streak}x
                        </span>
                      ) : null}
                      {p.score} pts
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-gold transition-all" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Countdown Overlay */}
        {match.status === "countdown" ? (
          <div className="rounded-3xl luxury-card py-14 text-center">
            <LexiFox mood="victory" size="md" className="mx-auto mb-3" />
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-300">
              {t("მოემზადე! არენა იწყება")}
            </p>
            <div className="mt-2 font-display text-7xl font-black text-gold tabular-nums">
              {countdownLeft > 0 ? countdownLeft : "GO!"}
            </div>
          </div>
        ) : isFinishedSelf ? (
          <div className="rounded-3xl luxury-card space-y-4 p-8 text-center">
            {feedback && feedback.questionIndex === currentQuestionIndex - 1 ? (
              <div
                data-testid="wordquest-mp-feedback"
                className={cn(
                  "mx-auto max-w-md rounded-2xl border p-4 text-start",
                  feedback.isCorrect ? "border-emerald-500/40 bg-emerald-500/10" : "border-rose-500/40 bg-rose-500/10",
                )}
              >
                <p className="font-bold">
                  {feedback.isCorrect
                    ? `+${feedback.pointsAwarded} ${t("ქულა!")}`
                    : `${t("სწორი პასუხი:")} ${feedback.correctChoice}`}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{feedback.explanation}</p>
              </div>
            ) : null}
            <LexiFox mood="celebration" size="md" className="mx-auto" />
            <h3 className="font-display text-2xl font-bold">{t("ყველა კითხვა დასრულებულია!")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("ველოდებით მეტოქის დასრულებას, რომ საბოლოო გამარჯვებული გამოვლინდეს...")}
            </p>
          </div>
        ) : prompt ? (
          <div className="rounded-3xl luxury-card space-y-5 p-5 md:p-7">
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-secondary/45 p-6 text-center">
              <span className="text-4xl" aria-hidden="true">
                {prompt.emoji}
              </span>
              <h2 className="font-display text-3xl font-bold md:text-4xl">{prompt.prompt}</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void sayWord(prompt.speechText, localeForLang(match.learningLang))}
                className="min-h-10 gap-1.5 rounded-xl"
              >
                <Volume2 className="h-4 w-4 text-primary" />
                <span>{t("მოსმენა")}</span>
              </Button>
            </div>

            {feedback && feedback.questionIndex === currentQuestionIndex - 1 ? (
              <div
                data-testid="wordquest-mp-feedback"
                className={cn(
                  "animate-rise rounded-2xl border p-4",
                  feedback.isCorrect ? "border-emerald-500/40 bg-emerald-500/10" : "border-rose-500/40 bg-rose-500/10",
                )}
              >
                <p className="font-bold">
                  {feedback.isCorrect
                    ? `+${feedback.pointsAwarded} ${t("ქულა!")}`
                    : `${t("სწორი პასუხი:")} ${feedback.correctChoice}`}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{feedback.explanation}</p>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {prompt.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAnswer(opt)}
                  className="press flex h-full min-h-[54px] items-center rounded-2xl border border-border bg-secondary/50 px-4 py-3 text-start text-base font-semibold transition-all hover:border-primary/60 hover:bg-secondary disabled:opacity-60"
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // ---- SCREEN 12: MULTIPLAYER RESULTS + REMATCH ----
  const winner = players.find((p) => p.userId === match.winnerUserId) ?? players[0];
  const iWon = winner?.userId === currentUserId;

  return (
    <div data-testid="wordquest-mp-results" className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-3xl luxury-card space-y-5 p-6 text-center md:p-8">
        <div className="flex justify-center">
          <LexiFox
            mood={iWon ? "celebration" : "victory"}
            size="lg"
            speech={
              iWon
                ? t("გილოცავ! არენის ჩემპიონი გახდი!")
                : `${t("გამარჯვებული:")} ${winner?.displayName ?? ""}! ${t("სცადე რევანში!")}`
            }
          />
        </div>

        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3.5 py-1 text-xs font-bold text-amber-300">
            <Crown className="h-4 w-4" />
            {iWon ? t("გამარჯვება!") : t("მატჩი დასრულდა")}
          </div>
          <h2 className="mt-2 font-display text-3xl font-bold">
            {winner?.displayName} — {winner?.score} {t("ქულა")}
          </h2>
        </div>

        {/* Final Ranking Table */}
        <div className="space-y-2.5 text-start">
          {players.map((p, idx) => (
            <div
              key={p.userId}
              className={cn(
                "flex items-center justify-between rounded-2xl border p-3.5",
                idx === 0 ? "border-amber-400/50 bg-amber-500/10" : "border-border bg-secondary/45",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-card text-sm font-black tabular-nums">
                  #{idx + 1}
                </span>
                <span className="text-xl">{AVATAR_EMOJI[p.avatarBadge] ?? "🦊"}</span>
                <div>
                  <div className="font-bold">{p.displayName}</div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {p.correctCount}/{match.questionCount} {t("სწორი")} · {t("სერია")} {p.bestStreak}x
                  </div>
                </div>
              </div>
              <div className="font-display text-xl font-extrabold text-amber-300 tabular-nums">
                {p.score}
              </div>
            </div>
          ))}
        </div>

        {/* Rematch & Back actions */}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {match.nextMatchId ? (
            <Button
              type="button"
              onClick={() => selectMatch(match.nextMatchId)}
              className="min-h-12 gap-2 rounded-xl bg-gold px-6 text-primary-foreground shadow-glow"
            >
              <Sparkles className="h-4 w-4" />
              <span>{t("რევანშის ოთახში გადასვლა")}</span>
            </Button>
          ) : (
            <Button
              type="button"
              disabled={busy}
              onClick={() => void handleRematch()}
              className="min-h-12 gap-2 rounded-xl bg-gold px-6 text-primary-foreground shadow-glow"
            >
              <RefreshCw className="h-4 w-4" />
              <span>{busy ? t("იქმნება...") : t("რევანში")}</span>
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => selectMatch(null)} className="min-h-12 rounded-xl">
            {t("ახალი გამოწვევა")}
          </Button>
          <Button type="button" variant="ghost" onClick={onBackHome} className="min-h-12 rounded-xl">
            {t("მთავარი")}
          </Button>
        </div>
      </div>

      {/* Post-Match Answer Review (Unlocked ONLY after match finishes) */}
      {snapshot.answerReview && snapshot.answerReview.length > 0 ? (
        <div className="rounded-3xl luxury-card space-y-3 p-5 md:p-6">
          <h3 className="font-display text-lg font-bold">{t("კითხვების განხილვა")}</h3>
          <div className="space-y-2.5">
            {match.questionPrompts.map((q, idx) => {
              const mine = snapshot.myAnswers.find((a) => a.questionIndex === idx);
              const rev = snapshot.answerReview?.find((r) => r.index === idx);
              return (
                <div key={q.id} className="rounded-2xl border border-border bg-secondary/40 p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span>
                      {q.emoji} {q.prompt}
                    </span>
                    {mine?.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-400" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("სწორი პასუხი:")} <strong>{rev?.correctChoice}</strong> — {rev?.explanation}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
