// Real-World Language Missions route: discovery, briefing, interactive scenario workspace,
// completion summary, cloud sync (when signed in), and preserved weekly photo-scan missions.
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { MissionBriefing } from "@/components/lv/missions/MissionBriefing";
import { MissionCompletion } from "@/components/lv/missions/MissionCompletion";
import {
  MissionDiscovery,
  type MissionCatalogFilter,
} from "@/components/lv/missions/MissionDiscovery";
import { MissionWorkspace } from "@/components/lv/missions/MissionWorkspace";
import { PhotoScanMissions } from "@/components/lv/missions/PhotoScanMissions";
import { lt } from "@/components/lv/missions/helpers";
import { useAuth } from "@/lib/auth";
import { translate, useT, useUiLang } from "@/lib/i18n";
import {
  computeSkillProfile,
  recordLearningEvent,
  useIntelligencePrefs,
  useLearningEvents,
} from "@/lib/intelligence";
import { useLifeLessons } from "@/lib/life-lesson";
import {
  dismissMissionRecommendation,
  getCompletedMissionIds,
  getPublicMission,
  hasLocalPeriodClaim,
  markPeriodClaimedLocal,
  missionPeriodKey,
  recommendMissions,
  replaceCloudMissionAttempts,
  replaceCloudMissionPreferences,
  replaceCloudVerifiedClaims,
  restoreDismissedMissions,
  saveMissionAttemptLocal,
  useDismissedMissions,
  useMissionAttempts,
  type ChallengeTier,
  type LocalizedText,
  type MissionAttemptRecord,
  type MissionPublicSpec,
  type MissionStepEvaluationView,
  type MissionTargetLang,
  type MissionUiLang,
} from "@/lib/missions";
import {
  missionCloudList,
  missionComplete,
  missionHint,
  missionReflection,
  missionSavePrefs,
  missionStart,
  missionSubmitStep,
} from "@/lib/missions.functions";
import { buildRouteSeoHead } from "@/lib/seo";
import { useActiveProfile } from "@/lib/profiles";
import { completeMission, earn, useProgress } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { useMyVocab } from "@/lib/vocab";

export const Route = createFileRoute("/missions")({
  validateSearch: zodValidator(
    z.object({
      mission: fallback(z.string(), "").default(""),
      tab: fallback(z.string(), "").default(""),
    }),
  ),
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "მისიები — LinguaVision"),
      description:
        "Real-world language missions in Georgian, English, and Hebrew: practical scenario simulations and weekly photo-scan challenges.",
      path: "/missions",
      siteOrigin: match.context.siteOrigin,
    }),
  component: MissionsPage,
});

function MeridianMotif() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 80"
      className="hidden h-16 w-16 shrink-0 text-primary/70 sm:block"
      fill="none"
    >
      <circle cx="40" cy="40" r="34" stroke="currentColor" strokeWidth="1.25" strokeDasharray="3 4" />
      <ellipse cx="40" cy="40" rx="18" ry="34" stroke="currentColor" strokeWidth="1.1" />
      <path d="M6 40h68" stroke="currentColor" strokeWidth="1.1" />
      <circle cx="40" cy="40" r="4" fill="currentColor" />
    </svg>
  );
}

function MissionsPage() {
  const t = useT();
  const { lang } = useUiLang();
  const { mission: initialMissionId, tab: initialTab } = Route.useSearch();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
      <header className="flex items-start justify-between gap-6 border-b border-border/70 pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-primary">
            {t("რეალური სიტუაციების პრაქტიკა · სიმულაცია და ფოტო-მისიები")}
          </p>
          <h1 className="mt-1.5 font-display text-4xl font-bold tracking-tight md:text-5xl">
            {lang === "ka" ? (
              <>
                {t("ნამდვილი ცხოვრების")} <span className="text-gold">{t("მისიები")}</span>
              </>
            ) : (
              t("ნამდვილი ცხოვრების მისიები")
            )}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {t("ივარჯიშე ყოველდღიურ, სამგზავრო, სასწავლო და სამუშაო სცენარებში ეტაპობრივი უკუკავშირით — ან შეასრულე კვირის ფოტო-მისიები შენ გარშემო.")}
          </p>
        </div>
        <MeridianMotif />
      </header>

      <ClientOnly fallback={<div aria-busy="true" className="mt-6 h-80 rounded-3xl luxury-card" />}>
        <MissionsHub initialMissionId={initialMissionId} initialTab={initialTab} />
      </ClientOnly>
    </main>
  );
}

type ViewStage = "discovery" | "briefing" | "workspace" | "completion";

export function MissionsHub({
  initialMissionId,
  initialTab,
}: {
  initialMissionId: string;
  initialTab: string;
}) {
  const t = useT();
  const { lang } = useUiLang();
  const uiLang: MissionUiLang = lang === "en" || lang === "he" ? lang : "ka";
  const auth = useAuth();
  const profile = useActiveProfile();
  const settings = useSettings();
  const progress = useProgress(profile.id);
  const events = useLearningEvents(profile.id);
  const vocab = useMyVocab(profile.id);
  const lessons = useLifeLessons(profile.id);
  const intelPrefs = useIntelligencePrefs(profile.id, profile.dailyGoalMin);

  const attempts = useMissionAttempts(profile.id);
  const dismissedIds = useDismissedMissions(profile.id);

  const callStart = useServerFn(missionStart);
  const callHint = useServerFn(missionHint);
  const callSubmit = useServerFn(missionSubmitStep);
  const callComplete = useServerFn(missionComplete);
  const callReflect = useServerFn(missionReflection);
  const callCloudList = useServerFn(missionCloudList);
  const callSavePrefs = useServerFn(missionSavePrefs);

  const [stage, setStage] = useState<ViewStage>(() =>
    initialMissionId && getPublicMission(initialMissionId) ? "briefing" : "discovery",
  );
  const [selectedMission, setSelectedMission] = useState<MissionPublicSpec | null>(() =>
    initialMissionId ? (getPublicMission(initialMissionId) ?? null) : null,
  );
  const [activeAttempt, setActiveAttempt] = useState<MissionAttemptRecord | null>(null);
  const [resumeTarget, setResumeTarget] = useState<MissionAttemptRecord | undefined>(undefined);
  const [domainFilter, setDomainFilter] = useState<MissionCatalogFilter>(
    initialTab === "photo" ? "photo_scan" : "all",
  );
  const [langFilter, setLangFilter] = useState<"all" | MissionTargetLang>("all");

  const [busy, setBusy] = useState(false);
  const [hintText, setHintText] = useState<LocalizedText | null>(null);
  const [lastEvaluation, setLastEvaluation] = useState<MissionStepEvaluationView | null>(null);
  const [lastError, setLastError] = useState<{
    code: string;
    message: string;
    canFallbackDeterministic?: boolean;
  } | null>(null);
  const [completionReward, setCompletionReward] = useState<{
    xpAwarded: number;
    alreadyClaimed: boolean;
    rewardVerified: boolean;
  }>({ xpAwarded: 0, alreadyClaimed: false, rewardVerified: false });

  // Cloud hydration when signed in
  useEffect(() => {
    if (!auth.user) return;
    let cancelled = false;
    void callCloudList({ data: { profileId: profile.id } })
      .then((res) => {
        if (cancelled) return;
        replaceCloudMissionAttempts(profile.id, res.attempts);
        replaceCloudMissionPreferences(
          profile.id,
          res.dismissedMissionIds,
          res.preferredTier,
          res.preferencesUpdatedAt,
        );
        replaceCloudVerifiedClaims(profile.id, res.claims);
      })
      .catch(() => {
        /* non-blocking offline tolerance */
      });
    return () => {
      cancelled = true;
    };
  }, [auth.user, profile.id, callCloudList]);

  const skillProfile = useMemo(
    () =>
      computeSkillProfile({
        profile,
        events,
        vocab,
        lessons,
        progress,
      }),
    [profile, events, vocab, lessons, progress],
  );

  const completedIds = useMemo(
    () => getCompletedMissionIds(profile.id, progress),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- attempts/progress capture changes
    [profile.id, progress, attempts],
  );

  const recommendations = useMemo(
    () =>
      recommendMissions({
        skills: skillProfile.skills,
        prefs: intelPrefs,
        vocab,
        completedMissionIds: completedIds,
        dismissedMissionIds: dismissedIds,
      }),
    [skillProfile.skills, intelPrefs, vocab, completedIds, dismissedIds],
  );

  const persistPrefsCloud = (nextDismissed: string[], tier: ChallengeTier = "standard") => {
    if (!auth.user) return;
    void callSavePrefs({
      data: {
        profileId: profile.id,
        dismissedMissionIds: nextDismissed,
        preferredTier: tier,
      },
    }).catch(() => {
      /* non-fatal */
    });
  };

  const handleDismissRec = (missionId: string) => {
    dismissMissionRecommendation(profile.id, missionId);
    const next = [...new Set([...dismissedIds, missionId])];
    persistPrefsCloud(next);
  };

  const handleRestoreRecs = () => {
    restoreDismissedMissions(profile.id);
    persistPrefsCloud([]);
  };

  const handleSelectMission = (mission: MissionPublicSpec, resume?: MissionAttemptRecord) => {
    setSelectedMission(mission);
    setResumeTarget(resume);
    setHintText(null);
    setLastError(null);
    setLastEvaluation(null);
    setStage("briefing");
  };

  const handleStartMission = async (tier: ChallengeTier, resumeAttemptId?: string) => {
    if (!selectedMission) return;
    setBusy(true);
    setLastError(null);
    setHintText(null);
    setLastEvaluation(null);
    try {
      const compactSkills = skillProfile.skills.map((s) => ({
        skill: s.skill,
        band: s.band,
        scoreEstimate: s.scoreEstimate,
      }));
      const res = await callStart({
        data: {
          profileId: profile.id,
          missionId: selectedMission.id,
          difficulty: tier,
          ...(resumeAttemptId ? { resumeAttemptId } : {}),
          completedMissionIds: completedIds,
          skills: compactSkills,
        },
      });
      if (!res.ok) {
        toast.error(
          res.unlockReason
            ? lt(res.unlockReason, lang)
            : t("მისიის დაწყება ვერ მოხერხდა."),
        );
        return;
      }
      saveMissionAttemptLocal(res.attempt);
      setActiveAttempt(res.attempt);
      setStage("workspace");
    } catch {
      toast.error(t("მისიის დაწყება ვერ მოხერხდა."));
    } finally {
      setBusy(false);
    }
  };

  const handleRequestHint = async (stepId: string) => {
    if (!activeAttempt) return;
    setBusy(true);
    setLastError(null);
    try {
      const res = await callHint({
        data: {
          profileId: profile.id,
          attemptId: activeAttempt.attemptId,
          stepId,
        },
      });
      if (!res.ok) {
        toast.error(t("მინიშნების ჩატვირთვა ვერ მოხერხდა."));
        return;
      }
      setHintText(res.hint);
      setActiveAttempt(res.attempt);
      saveMissionAttemptLocal(res.attempt);
    } catch {
      toast.error(t("მინიშნების ჩატვირთვა ვერ მოხერხდა."));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitStep = async (args: {
    stepId: string;
    choiceId?: string;
    responseText?: string;
    useAiEvaluation: boolean;
  }) => {
    if (!activeAttempt) return;
    setBusy(true);
    setLastError(null);
    try {
      const idem = `step_${activeAttempt.attemptId}_${args.stepId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const res = await callSubmit({
        data: {
          profileId: profile.id,
          attemptId: activeAttempt.attemptId,
          stepId: args.stepId,
          idempotencyKey: idem,
          ...(args.choiceId ? { choiceId: args.choiceId } : {}),
          ...(args.responseText !== undefined ? { responseText: args.responseText } : {}),
          uiLang,
          useAiEvaluation: args.useAiEvaluation,
          aiConsent: settings.aiConsent,
          childSafe: profile.kind === "child",
        },
      });

      if (!res.ok) {
        if (res.error === "ai_unavailable") {
          setLastError({
            code: res.error,
            message: t("AI შეფასება ამჟამად მიუწვდომელია ან კონფიგურირებული არ არის. შეგიძლია გააგრძელო სტანდარტული რუბრიკით."),
            canFallbackDeterministic: true,
          });
        } else if (res.error === "ai_consent_required") {
          setLastError({
            code: res.error,
            message: t("AI შეფასებისთვის საჭიროა პარამეტრებში AI თანხმობის ჩართვა, ან გამოიყენე სტანდარტული შეფასება."),
            canFallbackDeterministic: true,
          });
        } else if (res.error === "pii_detected" || res.error === "safety_blocked") {
          setLastError({
            code: res.error,
            message:
              typeof res.message === "string"
                ? res.message
                : lt(res.message, lang) || t("უსაფრთხოების შეზღუდვა: გთხოვ ჩაასწორო ტექსტი."),
          });
        } else {
          setLastError({
            code: res.error,
            message: t("პასუხის შემოწმება ვერ მოხერხდა."),
          });
        }
        return;
      }

      setActiveAttempt(res.attempt);
      saveMissionAttemptLocal(res.attempt);
      setLastEvaluation(res.evaluation);
      if (res.evaluation.passed) {
        setHintText(null);
      }
      recordLearningEvent(res.learningEventDraft);
    } catch {
      setLastError({
        code: "network",
        message: t("პასუხის შემოწმება ვერ მოხერხდა."),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFinishMission = async () => {
    if (!activeAttempt || !selectedMission) return;
    setBusy(true);
    try {
      const res = await callComplete({
        data: {
          profileId: profile.id,
          attemptId: activeAttempt.attemptId,
        },
      });
      if (!res.ok) {
        toast.error(t("დასრულებამდე ყველა ეტაპი უნდა იყოს ჩაბარებული."));
        return;
      }

      const periodKey = res.periodKey || missionPeriodKey();
      const localAlreadyClaimed = hasLocalPeriodClaim(profile.id, selectedMission.id, periodKey);
      const grantedXp = res.rewardVerified
        ? !res.alreadyClaimed
          ? res.xpAwarded
          : 0
        : !res.alreadyClaimed && !localAlreadyClaimed
          ? res.xpAwarded
          : 0;

      if (grantedXp > 0) {
        completeMission(profile.id, selectedMission.id);
        earn(profile.id, "mission", grantedXp);
        markPeriodClaimedLocal(
          profile.id,
          selectedMission.id,
          periodKey,
          res.attempt.attemptId,
          grantedXp,
          res.rewardVerified,
        );
        toast.success(t("მისია შესრულდა! +{n} XP", { n: grantedXp }));
      } else {
        completeMission(profile.id, selectedMission.id);
      }

      recordLearningEvent({
        profileId: profile.id,
        targetLang: selectedMission.targetLang,
        skill: selectedMission.requiredSkills[0] ?? "pragmatic",
        eventKind: "completion",
        source: "missions",
        score: res.attempt.score,
        passed: true,
        itemId: `mission:${selectedMission.id}`,
        conditions: {
          hintUsed: res.attempt.hintsUsed > 0,
          retries: res.attempt.retriesCount,
          difficulty: selectedMission.cefrMin,
          aiAssisted: res.attempt.evaluationMode === "ai_assisted",
          novelContext: true,
        },
        summary: selectedMission.id,
      });

      saveMissionAttemptLocal(res.attempt);
      setActiveAttempt(res.attempt);
      setCompletionReward({
        xpAwarded: grantedXp,
        alreadyClaimed: grantedXp === 0,
        rewardVerified: res.rewardVerified,
      });
      setStage("completion");
    } catch {
      toast.error(t("მისიის დასრულება ვერ მოხერხდა."));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReflection = async (args: {
    reflectionNote?: string;
    realWorldTryNote?: string;
  }): Promise<boolean> => {
    if (!activeAttempt) return false;
    try {
      const res = await callReflect({
        data: {
          profileId: profile.id,
          attemptId: activeAttempt.attemptId,
          ...(args.reflectionNote !== undefined ? { reflectionNote: args.reflectionNote } : {}),
          ...(args.realWorldTryNote !== undefined ? { realWorldTryNote: args.realWorldTryNote } : {}),
          uiLang,
          childSafe: profile.kind === "child",
        },
      });
      if (!res.ok) {
        toast.error(
          typeof res.message === "string"
            ? res.message
            : lt(res.message, lang) || t("შენიშვნის შენახვა ვერ მოხერხდა."),
        );
        return false;
      }
      setActiveAttempt(res.attempt);
      saveMissionAttemptLocal(res.attempt);

      if (args.realWorldTryNote?.trim() && selectedMission) {
        recordLearningEvent({
          profileId: profile.id,
          targetLang: selectedMission.targetLang,
          skill: selectedMission.requiredSkills[0] ?? "pragmatic",
          eventKind: "self_report",
          source: "self_report",
          score: null,
          passed: null,
          itemId: `mission:self:${selectedMission.id}`,
          conditions: { novelContext: true },
          summary: `${selectedMission.id} (unverified real-world try)`,
        });
      }
      return true;
    } catch {
      toast.error(t("შენიშვნის შენახვა ვერ მოხერხდა."));
      return false;
    }
  };

  return (
    <div className="mt-6 space-y-10">
      {!auth.user && stage === "discovery" && (
        <p className="rounded-2xl border border-border bg-secondary/40 px-4 py-2.5 text-xs text-muted-foreground">
          {t("პროგრესი ინახება ამ ბრაუზერში. მოწყობილობებს შორის სინქრონიზაციისთვის შედი ანგარიშში.")}
        </p>
      )}

      {stage === "discovery" && (
        <>
          <MissionDiscovery
            recommendations={recommendations}
            dismissedIds={dismissedIds}
            onDismissRec={handleDismissRec}
            onRestoreRecs={handleRestoreRecs}
            domainFilter={domainFilter}
            onDomainFilter={setDomainFilter}
            langFilter={langFilter}
            onLangFilter={setLangFilter}
            completedIds={completedIds}
            attempts={attempts}
            skills={skillProfile.skills}
            onSelectMission={handleSelectMission}
          />
          {(domainFilter === "all" || domainFilter === "photo_scan") && <PhotoScanMissions />}
        </>
      )}

      {stage === "briefing" && selectedMission && (
        <MissionBriefing
          mission={selectedMission}
          skills={skillProfile.skills}
          resumeAttempt={resumeTarget}
          preferNoAudio={intelPrefs.preferNoAudio}
          aiConsent={settings.aiConsent}
          loading={busy}
          onBack={() => setStage("discovery")}
          onStart={(tier, resumeId) => void handleStartMission(tier, resumeId)}
        />
      )}

      {stage === "workspace" && selectedMission && activeAttempt && (
        <MissionWorkspace
          mission={selectedMission}
          attempt={activeAttempt}
          aiConsent={settings.aiConsent}
          preferNoAudio={intelPrefs.preferNoAudio}
          preferNoMic={intelPrefs.preferNoMic}
          busy={busy}
          hintText={hintText}
          lastError={lastError}
          lastEvaluation={lastEvaluation}
          onExitPause={() => setStage("discovery")}
          onRequestHint={(stepId) => void handleRequestHint(stepId)}
          onSubmitStep={(args) => void handleSubmitStep(args)}
          onFinishMission={() => void handleFinishMission()}
        />
      )}

      {stage === "completion" && selectedMission && activeAttempt && (
        <MissionCompletion
          mission={selectedMission}
          attempt={activeAttempt}
          xpAwarded={completionReward.xpAwarded}
          alreadyClaimed={completionReward.alreadyClaimed}
          rewardVerified={completionReward.rewardVerified}
          onSaveReflection={handleSaveReflection}
          onPracticeAgain={() => {
            setResumeTarget(undefined);
            setStage("briefing");
          }}
          onBackToCatalog={() => setStage("discovery")}
        />
      )}
    </div>
  );
}
