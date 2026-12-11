// Verified Language Passport owner workspace:
// compiles evidence across all LinguaVision activities, syncs immutable snapshots,
// supports exact recipient preview, appeals, print/JSON export, and scoped expiring share links.
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Cloud,
  Copy,
  Download,
  Eye,
  FileCheck2,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Printer,
  Share2,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PassportPortfolioView } from "@/components/lv/passport/PassportPortfolioView";
import { QrCodeSvg } from "@/components/lv/passport/QrCodeSvg";
import { Dropdown } from "@/components/lv/Dropdown";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { translate, useT, useUiLang } from "@/lib/i18n";
import { useIntelligencePrefs, useLearningEvents } from "@/lib/intelligence";
import { useLifeLessons } from "@/lib/life-lesson";
import { useMissionAttempts } from "@/lib/missions";
import {
  APPEAL_REASON_LABEL_KEY,
  buildLanguagePassport,
  buildShareablePassportSnapshot,
  DEFAULT_SHARE_SCOPE,
  getPassportSnapshots,
  removePassportAppeal,
  replacePassportState,
  savePassportAppeal,
  updatePassportSettings,
  upsertPassportSnapshots,
  usePassportAppeals,
  usePassportSettings,
  type AppealReason,
  type PassportEvidenceItem,
  type PassportShareScope,
  type PeerFeedbackInput,
} from "@/lib/passport";
import {
  createPassportShareLink,
  deletePassportAppealCloud,
  loadCloudPassport,
  revokePassportShareLink,
  saveCloudPassportProfile,
  submitPassportAppeal,
  syncPassportSnapshots,
  type ShareAccessLogSummary,
  type ShareLinkSummary,
} from "@/lib/passport.functions";
import { useActiveProfile } from "@/lib/profiles";
import { useProgress } from "@/lib/progress";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";
import { useMyVocab } from "@/lib/vocab";

export const Route = createFileRoute("/passport/")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "ენის პასპორტი — LinguaVision") },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "referrer", content: "no-referrer" },
      {
        name: "description",
        content:
          "Verified Language Passport: evidence-backed learning portfolio with privacy-first sharing and transparent confidence levels.",
      },
      {
        property: "og:title",
        content: translate(match.context.uiLang, "ენის პასპორტი — LinguaVision"),
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PassportPage,
});

function PassportPage() {
  return (
    <ClientOnly
      fallback={
        <main className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
          <div className="h-64 animate-pulse rounded-3xl luxury-card opacity-60" aria-busy="true" />
        </main>
      }
    >
      <PassportWorkspace />
    </ClientOnly>
  );
}

const EXPIRY_OPTIONS = [
  { hours: 24, label: "24 საათი" },
  { hours: 24 * 7, label: "7 დღე" },
  { hours: 24 * 30, label: "30 დღე" },
  { hours: 24 * 90, label: "90 დღე" },
] as const;

export function PassportWorkspace() {
  const t = useT();
  const { lang } = useUiLang();
  const auth = useAuth();
  const profile = useActiveProfile();
  const events = useLearningEvents(profile.id);
  const intelPrefs = useIntelligencePrefs(profile.id, profile.dailyGoalMin);
  const vocab = useMyVocab(profile.id);
  const lessons = useLifeLessons(profile.id);
  const missions = useMissionAttempts(profile.id);
  const progress = useProgress(profile.id);
  const passportSettings = usePassportSettings(profile.id, profile.name);
  const appeals = usePassportAppeals(profile.id);

  const runLoadCloud = useServerFn(loadCloudPassport);
  const runSaveProfile = useServerFn(saveCloudPassportProfile);
  const runSyncSnapshots = useServerFn(syncPassportSnapshots);
  const runSubmitAppeal = useServerFn(submitPassportAppeal);
  const runDeleteAppeal = useServerFn(deletePassportAppealCloud);
  const runCreateShare = useServerFn(createPassportShareLink);
  const runRevokeShare = useServerFn(revokePassportShareLink);

  const [peerFeedback, setPeerFeedback] = useState<PeerFeedbackInput[]>([]);
  const [shareLinks, setShareLinks] = useState<ShareLinkSummary[]>([]);
  const [accessLogs, setAccessLogs] = useState<ShareAccessLogSummary[]>([]);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [recipientPreviewMode, setRecipientPreviewMode] = useState(false);
  const [showProfilePanel, setShowProfilePanel] = useState(false);
  const [showSharePanel, setShowSharePanel] = useState(false);

  // Profile editor draft state
  const [draftName, setDraftName] = useState(passportSettings.displayName);
  const [draftHeadline, setDraftHeadline] = useState(passportSettings.headline);
  const [draftAvatarUrl, setDraftAvatarUrl] = useState(passportSettings.avatarUrl ?? "");
  const [draftLangs, setDraftLangs] = useState<Lang[]>(passportSettings.targetLanguages);
  const [draftGoalInput, setDraftGoalInput] = useState("");
  const [draftGoals, setDraftGoals] = useState<string[]>(passportSettings.nextGoals);

  // Share configuration draft state
  const [shareScope, setShareScope] = useState<PassportShareScope>(
    passportSettings.visibilityDefaults ?? DEFAULT_SHARE_SCOPE,
  );
  const [shareLabel, setShareLabel] = useState("");
  const [shareExpiryHours, setShareExpiryHours] = useState<number>(24 * 7);
  const [sharePasscode, setSharePasscode] = useState("");
  const [creatingShare, setCreatingShare] = useState(false);
  const [latestShareUrl, setLatestShareUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Appeal modal state
  const [appealTarget, setAppealTarget] = useState<PassportEvidenceItem | null>(null);
  const [appealReason, setAppealReason] = useState<AppealReason>("inaccurate_score");
  const [appealExplanation, setAppealExplanation] = useState("");
  const [appealExclude, setAppealExclude] = useState(true);

  const pulledRef = useRef<string | null>(null);

  useEffect(() => {
    setDraftName(passportSettings.displayName);
    setDraftHeadline(passportSettings.headline);
    setDraftAvatarUrl(passportSettings.avatarUrl ?? "");
    setDraftLangs(passportSettings.targetLanguages);
    setDraftGoals(passportSettings.nextGoals);
    setShareScope(passportSettings.visibilityDefaults);
  }, [profile.id, passportSettings.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load cloud passport state & exchange peer feedback when authenticated
  useEffect(() => {
    if (!auth.user) {
      pulledRef.current = null;
      setCloudLoaded(false);
      return;
    }
    const loadKey = `${auth.user.id}:${profile.id}`;
    if (pulledRef.current === loadKey) return;
    pulledRef.current = loadKey;
    void (async () => {
      try {
        const res = await runLoadCloud({ data: { profileId: profile.id } });
        replacePassportState(profile.id, {
          ...(res.settings ? { settings: res.settings } : {}),
          ...(res.snapshots.length > 0 ? { snapshots: res.snapshots } : {}),
          ...(res.appeals.length > 0 ? { appeals: res.appeals } : {}),
        });
        setShareLinks(res.shareLinks);
        setAccessLogs(res.accessLogs);
        setPeerFeedback(res.peerFeedback);
        setCloudLoaded(true);
      } catch {
        /* local-first state remains available */
      }
    })();
  }, [auth.user, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const historicalSnapshots = useMemo(
    () => getPassportSnapshots(profile.id),
    [profile.id, events.length, lessons.length, missions.length, cloudLoaded], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const passport = useMemo(
    () =>
      buildLanguagePassport({
        profile,
        settings: passportSettings,
        intelPrefs,
        events,
        vocab,
        lessons,
        missions,
        progress,
        peerFeedback,
        historicalSnapshots,
        appeals,
      }),
    [
      profile,
      passportSettings,
      intelPrefs,
      events,
      vocab,
      lessons,
      missions,
      progress,
      peerFeedback,
      historicalSnapshots,
      appeals,
    ],
  );

  // Full owner view snapshot (shows everything the owner compiled)
  const ownerViewSnapshot = useMemo(
    () =>
      buildShareablePassportSnapshot(
        passport,
        {
          targetLanguages: passport.targetLanguages,
          includeSummary: true,
          includeTimeline: true,
          includeSamples: true,
          includePeerFeedback: true,
          includeSelfReport: true,
          includeAppealsNote: true,
        },
        passportSettings.selectedSampleIds,
      ),
    [passport, passportSettings.selectedSampleIds],
  );

  // Exact filtered snapshot matching current share configuration (shown in Recipient Preview & sent to share link)
  const scopedRecipientSnapshot = useMemo(
    () => buildShareablePassportSnapshot(passport, shareScope, passportSettings.selectedSampleIds),
    [passport, shareScope, passportSettings.selectedSampleIds],
  );

  const appealsBySourceKey = useMemo(
    () => new Map(appeals.map((a) => [a.evidenceSourceKey, a])),
    [appeals],
  );
  const selectedSampleIds = useMemo(
    () => new Set(passportSettings.selectedSampleIds),
    [passportSettings.selectedSampleIds],
  );

  // Keep local immutable snapshot ledger updated as new evidence is compiled
  useEffect(() => {
    if (passport.evidenceTimeline.length > 0) {
      upsertPassportSnapshots(profile.id, passport.evidenceTimeline);
    }
  }, [profile.id, passport.evidenceTimeline]);

  const handleSaveProfile = async () => {
    const cleanLangs: Lang[] = draftLangs.length > 0 ? draftLangs : ["he"];
    const updated = updatePassportSettings(
      profile.id,
      {
        displayName: draftName.trim() || profile.name,
        headline: draftHeadline.trim().slice(0, 180),
        avatarUrl: draftAvatarUrl.trim() || null,
        targetLanguages: cleanLangs,
        nextGoals: draftGoals,
        visibilityDefaults: shareScope,
      },
      profile.name,
    );
    setShowProfilePanel(false);
    if (auth.user) {
      try {
        await runSaveProfile({ data: updated });
      } catch {
        /* local save already persisted */
      }
    }
    toast.success(t("პასპორტის პროფილი შენახულია"));
  };

  const handleToggleSample = async (sourceKey: string) => {
    const exists = passportSettings.selectedSampleIds.includes(sourceKey);
    const nextIds = exists
      ? passportSettings.selectedSampleIds.filter((id) => id !== sourceKey)
      : [...passportSettings.selectedSampleIds, sourceKey].slice(0, 50);
    const updated = updatePassportSettings(profile.id, { selectedSampleIds: nextIds }, profile.name);
    if (auth.user) {
      void runSaveProfile({ data: updated }).catch(() => {});
    }
    toast.success(exists ? t("ნიმუში ამოიშალა") : t("ნიმუში ჩაირთო გაზიარებისთვის"));
  };

  const handleSyncCloud = async () => {
    if (!auth.user) return;
    setSyncing(true);
    try {
      await runSaveProfile({ data: passportSettings });
      if (passport.evidenceTimeline.length > 0) {
        await runSyncSnapshots({
          data: {
            profileId: profile.id,
            items: passport.evidenceTimeline.slice(0, 150),
          },
        });
      }
      const cloud = await runLoadCloud({ data: { profileId: profile.id } });
      setShareLinks(cloud.shareLinks);
      setAccessLogs(cloud.accessLogs);
      toast.success(t("პასპორტი და ასლები სინქრონიზებულია"));
    } catch {
      toast.error(t("სინქრონიზაცია ვერ მოხერხდა"));
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmitAppeal = async () => {
    if (!appealTarget) return;
    if (appealExplanation.trim().length < 5) {
      toast.error(t("გთხოვ დაწერო მინიმუმ 5 სიმბოლო განმარტებისთვის"));
      return;
    }
    savePassportAppeal(profile.id, {
      evidenceSourceKey: appealTarget.sourceKey,
      reason: appealReason,
      explanation: appealExplanation,
      excludeFromSummary: appealExclude,
    });
    if (auth.user) {
      try {
        await runSubmitAppeal({
          data: {
            profileId: profile.id,
            evidenceSourceKey: appealTarget.sourceKey,
            reason: appealReason,
            explanation: appealExplanation,
            excludeFromSummary: appealExclude,
          },
        });
      } catch {
        /* local appeal saved */
      }
    }
    setAppealTarget(null);
    setAppealExplanation("");
    toast.success(t("აპელაცია დაფიქსირდა"));
  };

  const handleCancelAppeal = async (evidenceSourceKey: string) => {
    removePassportAppeal(profile.id, evidenceSourceKey);
    if (auth.user) {
      void runDeleteAppeal({ data: { profileId: profile.id, evidenceSourceKey } }).catch(() => {});
    }
    toast.success(t("აპელაცია გაუქმდა"));
  };

  const handleCreateShareLink = async () => {
    if (!auth.user) {
      toast.error(t("ონლაინ გაზიარების ბმულის შესაქმნელად შედი ანგარიშში"));
      return;
    }
    if (sharePasscode.trim().length > 0 && sharePasscode.trim().length < 4) {
      toast.error(t("პაროლი უნდა შეიცავდეს მინიმუმ 4 სიმბოლოს"));
      return;
    }
    setCreatingShare(true);
    try {
      const updatedSettings = updatePassportSettings(
        profile.id,
        { visibilityDefaults: shareScope },
        profile.name,
      );
      void runSaveProfile({ data: updatedSettings }).catch(() => {});
      const res = await runCreateShare({
        data: {
          profileId: profile.id,
          label: shareLabel.trim(),
          scope: shareScope,
          expiresInHours: shareExpiryHours,
          passcode: sharePasscode.trim() || undefined,
          snapshot: scopedRecipientSnapshot as unknown as Record<string, unknown>,
        },
      });
      const fullUrl = `${window.location.origin}/passport/${res.shareToken}`;
      setLatestShareUrl(fullUrl);
      setShareLinks((prev) => [res.link, ...prev]);
      setSharePasscode("");
      setShareLabel("");
      toast.success(t("გაზიარების ბმული შეიქმნა"));
    } catch {
      toast.error(t("გაზიარების ბმულის შექმნა ვერ მოხერხდა"));
    } finally {
      setCreatingShare(false);
    }
  };

  const handleRevokeShareLink = async (linkId: string) => {
    try {
      const res = await runRevokeShare({ data: { linkId } });
      setShareLinks((prev) =>
        prev.map((l) => (l.id === linkId ? { ...l, revokedAt: res.revokedAt } : l)),
      );
      toast.success(t("გაზიარების ბმული გაუქმდა"));
    } catch {
      toast.error(t("ბმულის გაუქმება ვერ მოხერხდა"));
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      passport,
      recipientSnapshotPreview: scopedRecipientSnapshot,
      immutableSnapshots: historicalSnapshots,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `linguavision-passport-${profile.id}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("პასპორტის JSON ექსპორტი ჩამოიტვირთა"));
  };

  const copyShareUrl = async () => {
    if (!latestShareUrl) return;
    try {
      await navigator.clipboard.writeText(latestShareUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
      toast.success(t("ბმული დაკოპირდა"));
    } catch {
      toast.error(t("კოპირება ვერ მოხერხდა"));
    }
  };

  return (
    <main
      dir={lang === "he" ? "rtl" : "ltr"}
      className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0 print:pb-0"
    >
      {/* Top Action Header (hidden when printing) */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-5 print:hidden">
        <div className="min-w-0 space-y-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
            <span>{t("პორტატული სწავლის პორტფოლიო")}</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            {t("დამოწმებული ენის პასპორტი")}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t("მტკიცებულებაზე დაფუძნებული პორტფოლიო — ნაგულისხმევად პირადია. გააზიარე მხოლოდ შენ მიერ შერჩეული სექციები და ვადა.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={recipientPreviewMode ? "default" : "outline"}
            onClick={() => setRecipientPreviewMode((v) => !v)}
            className="min-h-10 rounded-xl"
          >
            <Eye className="h-4 w-4" />
            <span>
              {recipientPreviewMode ? t("მფლობელის ხედზე დაბრუნება") : t("მიმღების წინასწარი ხედი")}
            </span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowProfilePanel((v) => !v)}
            className="min-h-10 rounded-xl"
          >
            <Pencil className="h-4 w-4" />
            <span>{t("პროფილი და ნიმუშები")}</span>
          </Button>
          <Button
            size="sm"
            onClick={() => setShowSharePanel((v) => !v)}
            className="min-h-10 rounded-xl bg-gold text-primary-foreground shadow-glow"
          >
            <Share2 className="h-4 w-4" />
            <span>{t("გაზიარება და კონტროლი")}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.print()}
            className="min-h-10 rounded-xl"
          >
            <Printer className="h-4 w-4" />
            <span>{t("ბეჭდვა / PDF")}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleExportJson}
            className="min-h-10 rounded-xl"
          >
            <Download className="h-4 w-4" />
            <span>{t("ექსპორტი")}</span>
          </Button>
          {auth.user && (
            <Button
              size="sm"
              variant="ghost"
              disabled={syncing}
              onClick={() => void handleSyncCloud()}
              className="min-h-10 rounded-xl"
            >
              <Cloud className={cn("h-4 w-4 text-primary", syncing && "animate-pulse")} />
              <span>{t("სინქრონიზაცია")}</span>
            </Button>
          )}
        </div>
      </header>

      {/* Collapsible Identity, Goals & Work Sample Opt-In Panel */}
      {showProfilePanel && (
        <section
          aria-label={t("პასპორტის პროფილის რედაქტირება")}
          className="space-y-5 rounded-3xl luxury-card border-primary/35 p-5 sm:p-6 print:hidden"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">{t("პასპორტის იდენტობა და მიზნები")}</h2>
            <Button size="icon" variant="ghost" onClick={() => setShowProfilePanel(false)} aria-label={t("დახურვა")}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-foreground">{t("სახელი პორტფოლიოში")}</span>
              <Input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder={profile.name}
                maxLength={100}
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-foreground">{t("მოკლე აღწერა / მიმართულება")}</span>
              <Input
                value={draftHeadline}
                onChange={(e) => setDraftHeadline(e.target.value)}
                placeholder={t("მაგ.: ყოველდღიური ებრაული და სამუშაო კომუნიკაცია")}
                maxLength={180}
              />
            </label>
            <label className="space-y-1.5 text-xs sm:col-span-2">
              <span className="font-medium text-foreground">{t("არჩევითი ფოტოს ბმული (https://)")}</span>
              <Input
                value={draftAvatarUrl}
                onChange={(e) => setDraftAvatarUrl(e.target.value)}
                placeholder="https://..."
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">{t("პასპორტში ასახული ენები")}</p>
            <div className="flex flex-wrap gap-2">
              {(["he", "en"] as Lang[]).map((l) => {
                const checked = draftLangs.includes(l);
                return (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={checked}
                    onClick={() =>
                      setDraftLangs((prev) =>
                        prev.includes(l)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== l)
                            : prev
                          : [...prev, l],
                      )
                    }
                    className={cn(
                      "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                      checked
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-secondary/50 text-muted-foreground",
                    )}
                  >
                    {l === "he" ? "עברית (Hebrew)" : "English"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">{t("განვითარების მიზნები")}</p>
            <div className="flex gap-2">
              <Input
                value={draftGoalInput}
                onChange={(e) => setDraftGoalInput(e.target.value)}
                placeholder={t("მაგ.: 3-წუთიანი დიალოგი მინიშნებების გარეშე")}
                maxLength={140}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!draftGoalInput.trim() || draftGoals.length >= 8}
                onClick={() => {
                  setDraftGoals((prev) => [...prev, draftGoalInput.trim()]);
                  setDraftGoalInput("");
                }}
              >
                <Plus className="h-4 w-4" />
                <span>{t("დამატება")}</span>
              </Button>
            </div>
            {draftGoals.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {draftGoals.map((g, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-2.5 py-1 text-xs"
                  >
                    <span>{g}</span>
                    <button
                      type="button"
                      aria-label={t("წაშლა")}
                      onClick={() => setDraftGoals((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-border/60 pt-4">
            <p className="text-xs font-semibold text-foreground">{t("ნამუშევრების ნიმუშების თანხმობა")}</p>
            <p className="text-xs text-muted-foreground">
              {t("მხოლოდ აქ მონიშნული ნიმუშები გამოჩნდება გაზიარებისას. პირადი ჩატები, ხმოვანი ჩანაწერები და წყარო-დოკუმენტები არასოდეს იზიარება.")}
            </p>
            {passport.workSamples.length === 0 ? (
              <p className="text-xs italic text-subtle">{t("წერითი ან მისიის ნიმუშები ჯერ არ არის.")}</p>
            ) : (
              <ul className="space-y-2">
                {passport.workSamples.slice(0, 12).map((ws) => {
                  const chosen = selectedSampleIds.has(ws.sourceKey);
                  return (
                    <li
                      key={ws.sourceKey}
                      className="flex items-start justify-between gap-3 rounded-xl border border-border bg-secondary/40 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p dir="auto" className="font-medium text-foreground">
                          {ws.taskContext}
                        </p>
                        {ws.sampleExcerpt && (
                          <p dir="auto" className="mt-1 line-clamp-2 text-muted-foreground">
                            {ws.sampleExcerpt}
                          </p>
                        )}
                      </div>
                      <Switch
                        checked={chosen}
                        onCheckedChange={() => void handleToggleSample(ws.sourceKey)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowProfilePanel(false)}>
              {t("გაუქმება")}
            </Button>
            <Button size="sm" className="bg-gold text-primary-foreground" onClick={() => void handleSaveProfile()}>
              {t("შენახვა")}
            </Button>
          </div>
        </section>
      )}

      {/* Privacy-First Share Control Panel */}
      {showSharePanel && (
        <section
          aria-label={t("კონფიდენციალური გაზიარების პარამეტრები")}
          className="space-y-5 rounded-3xl luxury-card border-primary/35 p-5 sm:p-6 print:hidden"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold">{t("გაზიარების ფარგლები, ვადა და გაუქმება")}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("ბმული იძლევა წვდომას მხოლოდ შერჩეულ სნეფშოტზე (noindex), არა შენს მთელ ანგარიშზე. შეგიძლია ნებისმიერ დროს გააუქმო.")}
              </p>
            </div>
            <Button size="icon" variant="ghost" onClick={() => setShowSharePanel(false)} aria-label={t("დახურვა")}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2.5 rounded-2xl luxury-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {t("რა გამოჩნდეს გაზიარებულ ბმულში")}
              </p>
              <label className="flex items-center justify-between gap-2 text-xs">
                <span>{t("უნარებისა და ენების შეჯამება")}</span>
                <Switch
                  checked={shareScope.includeSummary}
                  onCheckedChange={(v) => setShareScope((s) => ({ ...s, includeSummary: v }))}
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-xs">
                <span>{t("მტკიცებულებების ქრონოლოგია")}</span>
                <Switch
                  checked={shareScope.includeTimeline}
                  onCheckedChange={(v) => setShareScope((s) => ({ ...s, includeTimeline: v }))}
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-xs">
                <span>{t("ჩემ მიერ დამტკიცებული ნიმუშები")} ({passportSettings.selectedSampleIds.length})</span>
                <Switch
                  checked={shareScope.includeSamples}
                  onCheckedChange={(v) => setShareScope((s) => ({ ...s, includeSamples: v }))}
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-xs">
                <span>{t("პარტნიორების უკუკავშირი")}</span>
                <Switch
                  checked={shareScope.includePeerFeedback}
                  onCheckedChange={(v) => setShareScope((s) => ({ ...s, includePeerFeedback: v }))}
                />
              </label>
              <label className="flex items-center justify-between gap-2 text-xs">
                <span>{t("თვითშეფასებული დონე")}</span>
                <Switch
                  checked={shareScope.includeSelfReport}
                  onCheckedChange={(v) => setShareScope((s) => ({ ...s, includeSelfReport: v }))}
                />
              </label>
            </div>

            <div className="space-y-3 rounded-2xl luxury-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {t("ვადა და დაცვა")}
              </p>
              <label className="block space-y-1 text-xs">
                <span>{t("ბმულის ეტიკეტი (მხოლოდ შენთვის)")}</span>
                <Input
                  value={shareLabel}
                  onChange={(e) => setShareLabel(e.target.value)}
                  placeholder={t("მაგ.: მასწავლებლისთვის ან გასაუბრებისთვის")}
                  maxLength={120}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1 text-xs">
                  <span className="block">{t("მოქმედების ვადა")}</span>
                  <Dropdown
                    label={t("მოქმედების ვადა")}
                    value={String(shareExpiryHours)}
                    onChange={(v) => setShareExpiryHours(Number(v))}
                    className="h-9 w-full justify-between rounded-xl border-border bg-background px-3 text-xs"
                    options={EXPIRY_OPTIONS.map((opt) => ({
                      value: String(opt.hours),
                      label: t(opt.label),
                    }))}
                  />
                </div>
                <label className="space-y-1 text-xs">
                  <span>{t("პაროლი (არასავალდებულო, ≥4)")}</span>
                  <Input
                    type="password"
                    value={sharePasscode}
                    onChange={(e) => setSharePasscode(e.target.value)}
                    placeholder="••••"
                    maxLength={64}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRecipientPreviewMode(true)}
                  className="rounded-xl"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t("მიმღების ზუსტი ხედის შემოწმება")}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={creatingShare || !auth.user}
                  onClick={() => void handleCreateShareLink()}
                  className="rounded-xl bg-gold text-primary-foreground shadow-glow"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{t("დროებითი ბმულის შექმნა")}</span>
                </Button>
              </div>

              {!auth.user && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-foreground">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="space-y-1">
                    <p>{t("ონლაინ გაზიარების და QR ბმულის შესაქმნელად საჭიროა ანგარიშში შესვლა. ბეჭდვა/PDF და JSON ექსპორტი მუშაობს ავტორიზაციის გარეშეც.")}</p>
                    <Link to="/auth" className="inline-block font-semibold text-primary hover:underline">
                      {t("ანგარიშში შესვლა")} →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Newly created share link + genuine scannable QR code */}
          {latestShareUrl && (
            <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-verified/40 bg-verified/10 p-4">
              <QrCodeSvg value={latestShareUrl} size={136} className="shrink-0 rounded-xl border border-border bg-white p-1" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-semibold text-verified">
                  {t("ახალი გაზიარების ბმული მზადაა (სრული ტოკენი მხოლოდ ახლა ჩანს)")}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="min-w-0 flex-1 break-all rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground">
                    {latestShareUrl}
                  </code>
                  <Button size="sm" variant="outline" onClick={() => void copyShareUrl()} className="rounded-xl">
                    {copiedUrl ? <Check className="h-3.5 w-3.5 text-verified" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{t("კოპირება")}</span>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Active & Historical Share Links */}
          {shareLinks.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-subtle">
                {t("გაზიარებული ბმულები")} ({shareLinks.length})
              </p>
              <ul className="space-y-2">
                {shareLinks.map((lnk) => {
                  const expired = Date.parse(lnk.expiresAt) <= Date.now();
                  const revoked = Boolean(lnk.revokedAt);
                  return (
                    <li
                      key={lnk.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-medium text-foreground">
                          {lnk.label || lnk.tokenPrefix}{" "}
                          <span className="font-mono text-[11px] text-subtle">({lnk.tokenPrefix}…)</span>
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {revoked
                            ? t("გაუქმებულია")
                            : expired
                              ? t("ვადაგასულია")
                              : t("აქტიურია")}{" "}
                          · {t("ნახვები:")} {lnk.accessCount}
                          {lnk.hasPasscode ? ` · ${t("პაროლით დაცული")}` : ""}
                        </p>
                      </div>
                      {!revoked && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleRevokeShareLink(lnk.id)}
                          className="h-8 rounded-lg text-xs text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t("გაუქმება")}</span>
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Share Access Audit Trail */}
          {accessLogs.length > 0 && (
            <div className="space-y-2 border-t border-border/60 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-subtle">
                {t("წვდომის აუდიტის ჩანაწერები")}
              </p>
              <ul className="space-y-1 text-[11px] text-muted-foreground">
                {accessLogs.slice(0, 8).map((log) => (
                  <li key={log.id} className="flex items-center justify-between gap-2 tabular-nums">
                    <span>
                      {log.outcome} {log.viewerHint ? `· ${log.viewerHint}` : ""}
                    </span>
                    <span>{new Date(log.accessedAt).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Main Portfolio Presentation (Switches seamlessly between Owner View and Exact Recipient Preview) */}
      <PassportPortfolioView
        snapshot={recipientPreviewMode ? scopedRecipientSnapshot : ownerViewSnapshot}
        isOwner={!recipientPreviewMode}
        isRecipientPreview={recipientPreviewMode}
        appealsBySourceKey={appealsBySourceKey}
        selectedSampleIds={selectedSampleIds}
        onOpenAppeal={(item) => {
          setAppealTarget(item);
          setAppealReason("inaccurate_score");
          setAppealExplanation("");
          setAppealExclude(true);
        }}
        onCancelAppeal={(key) => void handleCancelAppeal(key)}
        onToggleSample={(key) => void handleToggleSample(key)}
      />

      {/* Appeal / Correction Dialog */}
      <Dialog open={Boolean(appealTarget)} onOpenChange={(o) => !o && setAppealTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">
              {t("მტკიცებულების გასაჩივრება ან კორექტირება")}
            </DialogTitle>
          </DialogHeader>
          {appealTarget && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-border bg-secondary/40 p-3">
                <p dir="auto" className="font-semibold text-foreground">
                  {appealTarget.taskContext}
                </p>
                <p className="mt-1 text-muted-foreground">{appealTarget.resultSummary}</p>
              </div>

              <div className="space-y-1">
                <span className="block font-medium text-foreground">{t("გასაჩივრების მიზეზი")}</span>
                <Dropdown
                  label={t("გასაჩივრების მიზეზი")}
                  value={appealReason}
                  onChange={(v) => setAppealReason(v)}
                  className="h-9 w-full justify-between rounded-xl border-border bg-background px-3 text-xs"
                  options={(Object.keys(APPEAL_REASON_LABEL_KEY) as AppealReason[]).map((reason) => ({
                    value: reason,
                    label: t(APPEAL_REASON_LABEL_KEY[reason]),
                  }))}
                />
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-foreground">{t("განმარტება")}</span>
                <Textarea
                  value={appealExplanation}
                  onChange={(e) => setAppealExplanation(e.target.value)}
                  placeholder={t("აღწერე რატომ არის შედეგი უზუსტო ან ტექნიკურად ხარვეზიანი...")}
                  rows={3}
                  maxLength={1000}
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/30 p-3">
                <span>{t("გამორიცხე უნარების შეჯამებიდან განხილვამდე")}</span>
                <Switch checked={appealExclude} onCheckedChange={setAppealExclude} />
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setAppealTarget(null)}>
              {t("გაუქმება")}
            </Button>
            <Button size="sm" className="bg-gold text-primary-foreground" onClick={() => void handleSubmitAppeal()}>
              <Lock className="h-3.5 w-3.5" />
              <span>{t("აპელაციის გაგზავნა")}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
