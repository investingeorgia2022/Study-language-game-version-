// My Language Intelligence: evidence-based 8-skill map, observed delayed retention,
// explainable adaptive next-best-action recommendations, timeline, and self-reported baseline.
import { useEffect, useMemo, useRef, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Cloud,
  Compass,
  Download,
  EyeOff,
  FileCheck2,
  Filter,
  Footprints,
  GraduationCap,
  Headphones,
  HelpCircle,
  Library,
  MessagesSquare,
  Mic,
  PenLine,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { Dropdown } from "@/components/lv/Dropdown";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { translate, useT, useUiLang, type T } from "@/lib/i18n";
import {
  BAND_LABEL_KEY,
  clearIntelligenceForProfile,
  computeRecommendations,
  computeSkillProfile,
  CONFIDENCE_LABEL_KEY,
  dismissRecommendation,
  EVENT_KIND_LABEL_KEY,
  GOAL_LABEL_KEY,
  mergeLearningEvents,
  recordLearningEvent,
  replaceIntelligenceState,
  restoreRecommendation,
  SELF_LEVEL_LABEL_KEY,
  SKILL_DIMENSIONS,
  SKILL_LABEL_KEY,
  SKILL_SHORT_KEY,
  snoozeRecommendation,
  SOURCE_LABEL_KEY,
  TREND_LABEL_KEY,
  updateIntelligencePrefs,
  useIntelligencePrefs,
  useLearningEvents,
  type AdaptiveRecommendation,
  type ConfidenceLevel,
  type EvidenceSource,
  type LearnerGoal,
  type LearningEvent,
  type RecommendationId,
  type RecommendationReason,
  type SelfReportedLevel,
  type SkillBand,
  type SkillDimension,
  type SkillEstimate,
  type WhyChangedInfo,
} from "@/lib/intelligence";
import {
  deleteCloudIntelligence,
  listCloudIntelligence,
  saveCloudIntelligencePrefs,
  syncLearningEvents,
} from "@/lib/intelligence.functions";
import { useLifeLessons } from "@/lib/life-lesson";
import { useActiveProfile } from "@/lib/profiles";
import { useProgress } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { useMyVocab } from "@/lib/vocab";

export const Route = createFileRoute("/intelligence")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "ჩემი ენის ინტელექტი — LinguaVision") },
      {
        name: "description",
        content:
          "Evidence-based multi-dimensional language skill profile, observed spaced-repetition retention, and explainable next steps.",
      },
      {
        property: "og:title",
        content: translate(match.context.uiLang, "ჩემი ენის ინტელექტი — LinguaVision"),
      },
      {
        property: "og:description",
        content:
          "See what you can currently do across 8 skills, why each estimate changed, your observed retention, and the best next step.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: IntelligencePage,
});

const SKILL_ICONS: Record<SkillDimension, typeof Brain> = {
  vocabulary: Library,
  grammar: Sparkles,
  reading: BookOpen,
  listening: Headphones,
  writing: PenLine,
  speaking: Mic,
  pronunciation: Volume2,
  pragmatic: MessagesSquare,
};

const TARGET_LANG_LABEL = {
  he: "עברית",
  en: "English",
  ka: "ქართული",
} as const;

const SELF_LEVELS: SelfReportedLevel[] = [
  "unset",
  "beginner",
  "elementary",
  "intermediate",
  "advanced",
];

const GOALS: LearnerGoal[] = [
  "general",
  "everyday_life",
  "reading_texts",
  "conversation",
  "heritage_study",
];

const TIME_OPTIONS = [5, 10, 15, 20, 30, 45] as const;

const REC_TITLE_KEY: Record<RecommendationId, string> = {
  review_vocab_due: "ლექსიკონის გამეორება (SM-2)",
  practice_cloze_transfer: "კონტექსტური გამოტოვებული სიტყვები",
  practice_scramble_recall: "სიტყვის აწყობა და აქტიური გახსენება",
  reading_with_check: "კითხვა და თარგმანის შემოწმება",
  life_lesson_transfer: "რეალური მასალის გაკვეთილი და ქვიზი",
  writing_practice: "წერისა და ასოების მოხაზვის პრაქტიკა",
  listening_walk: "აუდიო გასეირნება (მოსმენა და პასუხი)",
  speaking_coach: "ხმამაღლა კითხვის მწვრთნელი",
  pragmatic_tutor: "პრაქტიკული დიალოგი AI მასწავლებელთან",
  grammar_roots: "ებრაული ფესვებისა და სტრუქტურის ანალიზი",
};

function bandStyle(band: SkillBand): { badge: string; bar: string; icon: typeof CheckCircle2 } {
  switch (band) {
    case "proficient":
      return {
        badge: "border-verified/40 bg-verified/15 text-verified",
        bar: "bg-verified",
        icon: CheckCircle2,
      };
    case "functional":
      return {
        badge: "border-primary/40 bg-primary/15 text-primary",
        bar: "bg-primary",
        icon: TrendingUp,
      };
    case "developing":
      return {
        badge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
        bar: "bg-amber-400",
        icon: Compass,
      };
    case "foundational":
      return {
        badge: "border-border bg-secondary text-foreground",
        bar: "bg-muted-foreground",
        icon: AlertCircle,
      };
    case "insufficient_evidence":
    default:
      return {
        badge: "border-border/80 bg-secondary/60 text-muted-foreground",
        bar: "bg-border",
        icon: HelpCircle,
      };
  }
}

function confidenceTone(c: ConfidenceLevel): string {
  switch (c) {
    case "high":
      return "text-verified";
    case "moderate":
      return "text-primary";
    case "low":
      return "text-muted-foreground";
    case "none":
    default:
      return "text-subtle";
  }
}

function formatDateShort(ts: number | null, lang: string, t: T): string {
  if (!ts) return t("ჯერ არ შეფასებულა");
  const locale = lang === "he" ? "he-IL" : lang === "en" ? "en-US" : "ka-GE";
  try {
    return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(ts);
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function formatDateTime(ts: number, lang: string): string {
  const locale = lang === "he" ? "he-IL" : lang === "en" ? "en-US" : "ka-GE";
  try {
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(ts);
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace("T", " ");
  }
}

function formatReason(reason: RecommendationReason, t: T): string {
  const vars = reason.vars ? { ...reason.vars } : undefined;
  if (vars && typeof vars["skill"] === "string") {
    vars["skill"] = t(vars["skill"]);
  }
  if (vars && typeof vars["goal"] === "string") {
    vars["goal"] = t(vars["goal"]);
  }
  switch (reason.key) {
    case "reason_overdue_reviews":
      return t("დაგროვდა {n} ვადაგადაცილებული სიტყვა", vars);
    case "reason_due_today":
      return t("დღეს გასამეორებელია {n} სიტყვა", vars);
    case "reason_forgetting_risk":
      return t("დავიწყების რისკი მაღალია — დროა გამეორებისთვის", vars);
    case "reason_weak_skill":
      return t("„{skill}“ საჭიროებს დამატებით გამყარებას", vars);
    case "reason_insufficient_skill":
      return t("„{skill}“ ჯერ ნაკლებად არის შეფასებული", vars);
    case "reason_recent_errors":
      return t("ბოლო {n} შეცდომა დაფიქსირდა უნარში: {skill}", vars);
    case "reason_goal_match":
      return t("შეესაბამება შენს მიზანს: {goal}", vars);
    case "reason_fits_time":
      return t("ჯდება შენს დროში (~{min} წთ)", vars);
    case "reason_variety_switch":
      return t("მრავალფეროვნებისთვის — სცადე სხვა ტიპის სავარჯიშო", vars);
    case "reason_prerequisite_vocab":
      return t("პირველ რიგში სასურველია საბაზისო სიტყვების გამეორებაც", vars);
  }
}

function formatWhyChanged(why: WhyChangedInfo, t: T): string {
  const deltaStr = why.delta > 0 ? `+${why.delta}` : String(why.delta);
  switch (why.key) {
    case "no_evidence":
      return t("ამ უნარში შეფასებული ცდები ჯერ არ დაფიქსირებულა.");
    case "no_acoustic":
      return t("გამოთქმის აკუსტიკური შეფასება მიუწვდომელია — ტექსტური ტრანსკრიპტით ქულა არ ითვლება.");
    case "completion_only":
      return t("მხოლოდ გაკვეთილის ან კითხვის დასრულება დაფიქსირდა; ცოდნის შესაფასებლად საჭიროა შემოწმებული ცდები.");
    case "need_more_samples":
      return t("დაგროვდა {n} შეფასებული ცდა; საიმედო შეფასებისთვის საჭიროა მინიმუმ 3 ცდა.", {
        n: why.sampleCount,
      });
    case "up_delayed_recall":
      return t("შეფასება გაიზარდა ({delta} ქულა) დაყოვნებულ გახსენებაში ნაჩვენები შედეგით.", {
        delta: deltaStr,
      });
    case "up_transfer":
      return t("შეფასება გაიზარდა ({delta} ქულა) ახალ კონტექსტში წარმატებული გამოყენებით.", {
        delta: deltaStr,
      });
    case "up_practice":
      return t("ბოლო {n} ცდაში შედეგი გაუმჯობესდა ({delta} ქულა).", {
        n: why.sampleCount,
        delta: deltaStr,
      });
    case "down_scaffolding":
      return t("შეფასება შემცირდა ({delta} ქულა) — ბოლო ცდებში ხშირი იყო მინიშნება ან AI დახმარება.", {
        delta: deltaStr,
      });
    case "down_errors":
      return t("შეფასება შემცირდა ({delta} ქულა) ბოლო {n} ცდაში დაფიქსირებული შეცდომების გამო.", {
        delta: deltaStr,
        n: why.sampleCount,
      });
    case "steady_evidence":
      return t("სტაბილური შედეგი {n} დამოუკიდებელი შეფასების საფუძველზე.", {
        n: why.sampleCount,
      });
  }
}

function translateDynamicInsight(text: string, t: T): string {
  const sampleMatch = /^დაგროვდა (\d+) შეფასებული ცდა;/.exec(text);
  if (sampleMatch) {
    return t("დაგროვდა {n} შეფასებული ცდა; საიმედო შეფასებისთვის საჭიროა მინიმუმ 3 ცდა.", {
      n: Number(sampleMatch[1]),
    });
  }
  const transferMatch = /^დაყოვნებული გახსენება\/გადატანა \((\d+)\)$/.exec(text);
  if (transferMatch) {
    return `${t("დაყოვნებული გახსენება/გადატანა")} (${transferMatch[1]})`;
  }
  return t(text);
}

function ActionRouteLink({
  rec,
  className,
  children,
}: {
  rec: AdaptiveRecommendation;
  className?: string;
  children: React.ReactNode;
}) {
  if (rec.to === "/practice") {
    return (
      <Link to="/practice" search={{ tab: rec.search?.["tab"] ?? "quiz" }} className={className}>
        {children}
      </Link>
    );
  }
  if (rec.to === "/vocabulary") return <Link to="/vocabulary" className={className}>{children}</Link>;
  if (rec.to === "/read") return <Link to="/read" className={className}>{children}</Link>;
  if (rec.to === "/lesson") return <Link to="/lesson" className={className}>{children}</Link>;
  if (rec.to === "/write") return <Link to="/write" className={className}>{children}</Link>;
  if (rec.to === "/walk") return <Link to="/walk" className={className}>{children}</Link>;
  if (rec.to === "/coach") return <Link to="/coach" className={className}>{children}</Link>;
  if (rec.to === "/teacher") return <Link to="/teacher" className={className}>{children}</Link>;
  return <Link to="/practice" search={{ tab: "quiz" }} className={className}>{children}</Link>;
}

function IntelligencePage() {
  return (
    <ClientOnly
      fallback={
        <main className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
          <div className="h-64 animate-pulse rounded-3xl luxury-card opacity-60" aria-busy="true" />
        </main>
      }
    >
      <IntelligenceWorkspace />
    </ClientOnly>
  );
}

export function IntelligenceWorkspace() {
  const t = useT();
  const { lang } = useUiLang();
  const auth = useAuth();
  const profile = useActiveProfile();
  const settings = useSettings();
  const progress = useProgress(profile.id);
  const vocab = useMyVocab(profile.id);
  const lessons = useLifeLessons(profile.id);
  const events = useLearningEvents(profile.id);
  const prefs = useIntelligencePrefs(profile.id, profile.dailyGoalMin);

  const runSyncEvents = useServerFn(syncLearningEvents);
  const runSavePrefs = useServerFn(saveCloudIntelligencePrefs);
  const runListCloud = useServerFn(listCloudIntelligence);
  const runDeleteCloud = useServerFn(deleteCloudIntelligence);

  const [selectedSkill, setSelectedSkill] = useState<SkillDimension | null>(null);
  const [filterSkill, setFilterSkill] = useState<SkillDimension | "all">("all");
  const [filterDays, setFilterDays] = useState<"7" | "30" | "all">("30");
  const [filterSource, setFilterSource] = useState<EvidenceSource | "all">("all");
  const [showHiddenDrawer, setShowHiddenDrawer] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const pulledForUser = useRef<string | null>(null);

  const summary = useMemo(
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

  const recommendations = useMemo(
    () =>
      computeRecommendations({
        profile,
        prefs,
        skills: summary.skills,
        events,
        reviewQueue: summary.reviewQueue,
        lessons,
        aiConsent: settings.aiConsent,
      }),
    [profile, prefs, summary.skills, events, summary.reviewQueue, lessons, settings.aiConsent],
  );

  // Pull & merge cloud intelligence once per authenticated session
  useEffect(() => {
    if (!auth.user || pulledForUser.current === auth.user.id) return;
    pulledForUser.current = auth.user.id;
    void (async () => {
      try {
        const cloud = await runListCloud({ data: { profileId: profile.id } });
        if (cloud.events.length > 0) {
          const allLocal = events;
          const merged = mergeLearningEvents(allLocal, cloud.events);
          replaceIntelligenceState(merged);
        }
        const cloudPref = cloud.prefs[profile.id];
        if (cloudPref && prefs.selfReportedUpdatedAt === null && cloudPref.selfReportedUpdatedAt !== null) {
          updateIntelligencePrefs(profile.id, cloudPref);
        }
      } catch {
        /* local-first fallback stays fully functional */
      }
    })();
  }, [auth.user, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const persistPrefs = (patch: Parameters<typeof updateIntelligencePrefs>[1]) => {
    const updated = updateIntelligencePrefs(profile.id, patch);
    if (auth.user) {
      void runSavePrefs({ data: updated }).catch(() => {});
    }
    return updated;
  };

  const handleSyncNow = async () => {
    if (!auth.user) return;
    setSyncing(true);
    try {
      const cloud = await runListCloud({ data: { profileId: profile.id } });
      const merged = mergeLearningEvents(events, cloud.events);
      replaceIntelligenceState(merged);
      const localOnly = merged.slice(0, 200);
      if (localOnly.length > 0) {
        await runSyncEvents({ data: { events: localOnly } });
      }
      await runSavePrefs({ data: prefs });
      toast.success(t("ღრუბლოვანი სინქრონიზაცია დასრულდა"));
    } catch {
      toast.error(t("სინქრონიზაცია ვერ მოხერხდა"));
    } finally {
      setSyncing(false);
    }
  };

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: { id: profile.id, name: profile.name, targetLang: settings.target },
      preferences: prefs,
      skillSummary: summary,
      recommendations,
      events,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `linguavision-intelligence-${profile.id}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("ანგარიში ჩამოიტვირთა"));
  };

  const handleClearProfile = async () => {
    clearIntelligenceForProfile(profile.id);
    setConfirmClear(false);
    if (auth.user) {
      try {
        await runDeleteCloud({ data: { profileId: profile.id } });
      } catch {
        /* local clear already succeeded */
      }
    }
    toast.success(t("ინტელექტის მონაცემები გასუფთავდა"));
  };

  const handleSelfLevelChange = (nextLevel: SelfReportedLevel) => {
    const now = Date.now();
    persistPrefs({ selfReportedLevel: nextLevel, selfReportedUpdatedAt: now });
    recordLearningEvent({
      profileId: profile.id,
      targetLang: settings.target,
      skill: "pragmatic",
      eventKind: "self_report",
      source: "self_report",
      score: null,
      passed: null,
      conditions: {},
      summary: `${t("თვითშეფასებული დონე")}: ${t(SELF_LEVEL_LABEL_KEY[nextLevel])}`,
    });
    toast.success(t("თვითშეფასება შენახულია"));
  };

  const toggleFocusSkill = (skill: SkillDimension) => {
    const exists = prefs.focusSkills.includes(skill);
    const next = exists
      ? prefs.focusSkills.filter((s) => s !== skill)
      : [...prefs.focusSkills, skill].slice(0, 4);
    persistPrefs({ focusSkills: next });
  };

  const activeHiddenIds = useMemo(() => {
    const now = Date.now();
    const set = new Set<RecommendationId>(prefs.dismissedRecs as RecommendationId[]);
    for (const [id, until] of Object.entries(prefs.snoozedRecs)) {
      if (until > now) set.add(id as RecommendationId);
    }
    return [...set];
  }, [prefs.dismissedRecs, prefs.snoozedRecs]);

  const filteredEvents = useMemo(() => {
    const cutoff =
      filterDays === "all" ? 0 : Date.now() - Number(filterDays) * 86_400_000;
    return events.filter((ev) => {
      if (filterSkill !== "all" && ev.skill !== filterSkill) return false;
      if (filterSource !== "all" && ev.source !== filterSource) return false;
      if (cutoff > 0 && ev.timestamp < cutoff) return false;
      return true;
    });
  }, [events, filterSkill, filterDays, filterSource]);

  const availableSources = useMemo(() => {
    return [...new Set(events.map((e) => e.source))];
  }, [events]);

  const topRec = recommendations[0] ?? null;
  const secondaryRecs = recommendations.slice(1, 4);
  const inspectedSkill: SkillEstimate | null = useMemo(
    () => (selectedSkill ? summary.skills.find((s) => s.skill === selectedSkill) ?? null : null),
    [selectedSkill, summary.skills],
  );

  return (
    <main
      dir={lang === "he" ? "rtl" : "ltr"}
      className="mx-auto max-w-6xl space-y-8 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8"
    >
      {/* Top Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-6">
        <div className="min-w-0 space-y-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <Brain className="h-3.5 w-3.5 shrink-0" />
            <span>{t("პერსონალური ენობრივი ინტელექტი")}</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
            {t("ჩემი ენის ინტელექტი")}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t(profile.name)} · {TARGET_LANG_LABEL[settings.target]} ·{" "}
            {t("შეფასება ეფუძნება მხოლოდ დაკვირვებულ ცდებსა და დაყოვნებულ გახსენებას.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="outline" className="min-h-10 rounded-xl">
            <Link to="/passport">
              <FileCheck2 className="h-4 w-4 text-primary" />
              <span>{t("ენის პასპორტი")}</span>
            </Link>
          </Button>
          {auth.user && (
            <Button
              size="sm"
              variant="outline"
              disabled={syncing}
              onClick={() => void handleSyncNow()}
              className="min-h-10 rounded-xl"
            >
              <Cloud className={cn("h-4 w-4 text-primary", syncing && "animate-pulse")} />
              <span>{t("სინქრონიზაცია")}</span>
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={handleExport} className="min-h-10 rounded-xl">
            <Download className="h-4 w-4" />
            <span>{t("ექსპორტი")}</span>
          </Button>
          {confirmClear ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-destructive/40 bg-destructive/10 px-2.5 py-1">
              <span className="text-xs text-destructive">{t("ნამდვილად წავშალოთ?")}</span>
              <Button
                size="sm"
                variant="destructive"
                className="h-7 rounded-lg px-2.5 text-xs"
                onClick={() => void handleClearProfile()}
              >
                {t("დიახ")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 rounded-lg px-2 text-xs"
                onClick={() => setConfirmClear(false)}
              >
                {t("არა")}
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmClear(true)}
              className="min-h-10 rounded-xl text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t("გასუფთავება")}</span>
            </Button>
          )}
        </div>
      </header>

      {/* 1. Hero Adaptive Next Best Action */}
      <section aria-label={t("შემდეგი საუკეთესო ნაბიჯი")} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
            {t("შემდეგი საუკეთესო ნაბიჯი")}
          </h2>
          {activeHiddenIds.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowHiddenDrawer((v) => !v)}
              className="rounded-xl text-xs text-muted-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {t("დამალული და გადადებული")} ({activeHiddenIds.length})
              </span>
            </Button>
          )}
        </div>

        {showHiddenDrawer && activeHiddenIds.length > 0 && (
          <div className="rounded-2xl border border-border bg-secondary/40 p-4">
            <p className="mb-2.5 text-xs font-medium text-muted-foreground">
              {t("შეგიძლია აღადგინო დამალული ან გადადებული რეკომენდაციები:")}
            </p>
            <div className="flex flex-wrap gap-2">
              {activeHiddenIds.map((id) => (
                <Button
                  key={id}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    restoreRecommendation(profile.id, id);
                    toast.success(t("რეკომენდაცია აღდგა"));
                  }}
                  className="h-8 rounded-xl text-xs"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t(REC_TITLE_KEY[id])}</span>
                </Button>
              ))}
            </div>
          </div>
        )}

        {topRec ? (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <article className="flex flex-col justify-between gap-5 rounded-3xl luxury-card p-6 shadow-glow">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/15 px-2.5 py-1 font-medium text-primary">
                    <Sparkles className="h-3.5 w-3.5" />
                    {t(SKILL_SHORT_KEY[topRec.skill])}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-2.5 py-1 text-muted-foreground tabular-nums">
                    <Clock className="h-3 w-3" />
                    ~{topRec.estMin} {t("წთ")}
                  </span>
                </div>

                <h3 className="font-display text-2xl font-bold leading-snug text-foreground">
                  {t(topRec.titleKey)}
                </h3>

                <div className="rounded-2xl border border-border/80 bg-secondary/45 p-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                    {t("რეკომენდებულია, რადგან:")}
                  </p>
                  <ul className="mt-1.5 space-y-1 text-sm text-foreground">
                    {topRec.reasons.map((r, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span>{formatReason(r, t)}</span>
                      </li>
                    ))}
                  </ul>
                  {topRec.prerequisitesNoteKey && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t(topRec.prerequisitesNoteKey)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <ActionRouteLink
                  rec={topRec}
                  className="press inline-flex min-h-11 items-center gap-2 rounded-xl bg-gold px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow"
                >
                  <span>{t(topRec.actionLabelKey)}</span>
                  <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                </ActionRouteLink>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      snoozeRecommendation(profile.id, topRec.id, 24);
                      toast.success(t("გადაიდო 24 საათით"));
                    }}
                    className="h-9 rounded-xl text-xs text-muted-foreground"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>{t("გადადება (24 სთ)")}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      dismissRecommendation(profile.id, topRec.id);
                      toast.success(t("რეკომენდაცია დაიმალა"));
                    }}
                    className="h-9 rounded-xl text-xs text-muted-foreground"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>{t("დამალვა")}</span>
                  </Button>
                </div>
              </div>
            </article>

            {/* Alternative Next Actions */}
            <div className="flex flex-col gap-3">
              <p className="text-xs font-medium uppercase tracking-wider text-subtle">
                {t("ალტერნატიული ნაბიჯები")}
              </p>
              {secondaryRecs.length === 0 ? (
                <div className="rounded-2xl luxury-surface p-4 text-sm text-muted-foreground">
                  {t("სხვა აქტივობებისთვის შეცვალე მიზანი ან დროის ბიუჯეტი ქვემოთ.")}
                </div>
              ) : (
                secondaryRecs.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between gap-2.5 rounded-2xl luxury-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="font-medium text-primary">
                            {t(SKILL_SHORT_KEY[rec.skill])}
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">
                            ~{rec.estMin} {t("წთ")}
                          </span>
                        </div>
                        <p className="mt-1 font-display text-sm font-semibold text-foreground">
                          {t(rec.titleKey)}
                        </p>
                        {rec.reasons[0] && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {formatReason(rec.reasons[0], t)}
                          </p>
                        )}
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("დამალვა")}
                        onClick={() => dismissRecommendation(profile.id, rec.id)}
                        className="h-8 w-8 shrink-0 rounded-lg text-muted-foreground"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <ActionRouteLink
                        rec={rec}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                      >
                        <span>{t(rec.actionLabelKey)}</span>
                        <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                      </ActionRouteLink>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-3xl luxury-card p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {t("ყველა რეკომენდაცია დროებით დამალულია.")}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => persistPrefs({ dismissedRecs: [], snoozedRecs: {} })}
              className="mt-3 rounded-xl"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t("ყველას აღდგენა")}</span>
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/35 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{t("რეალისტური სიტუაციების სცენარები")}</p>
            <p className="text-xs text-muted-foreground">
              {t("გამოსცადე უნარები ყოველდღიურ, სამგზავრო და სასწავლო სიმულაციებში.")}
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="min-h-10 rounded-full">
            <Link to="/missions">
              <span>{t("მისიების გახსნა")}</span>
              <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
            </Link>
          </Button>
        </div>
      </section>

      {/* 2. 8-Dimension Skill Map */}
      <section aria-label={t("8 ენობრივი უნარის რუკა")} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
              {t("8 ენობრივი უნარის რუკა")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("თითოეული უნარი ფასდება ცალკე — დასრულება ან ტექსტის ნახვა არ ნიშნავს ცოდნის დადასტურებას.")}
            </p>
          </div>
          {selectedSkill && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelectedSkill(null)}
              className="rounded-xl text-xs"
            >
              {t("დეტალის დახურვა")}
            </Button>
          )}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {summary.skills.map((sk) => {
            const Icon = SKILL_ICONS[sk.skill];
            const style = bandStyle(sk.band);
            const BandIcon = style.icon;
            const isSelected = selectedSkill === sk.skill;
            const pct = sk.scoreEstimate ?? 0;

            return (
              <button
                key={sk.skill}
                type="button"
                aria-expanded={isSelected}
                onClick={() => setSelectedSkill(isSelected ? null : sk.skill)}
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-2xl luxury-card p-4 text-start transition-colors hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  isSelected && "border-primary/70 ring-1 ring-primary/50",
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-secondary text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                        style.badge,
                      )}
                    >
                      <BandIcon className="h-3 w-3 shrink-0" />
                      <span>{t(BAND_LABEL_KEY[sk.band])}</span>
                    </span>
                  </div>

                  <div>
                    <p className="font-display text-sm font-semibold text-foreground">
                      {t(SKILL_LABEL_KEY[sk.skill])}
                    </p>
                    <p className={cn("mt-0.5 text-[11px]", confidenceTone(sk.confidence))}>
                      {t(CONFIDENCE_LABEL_KEY[sk.confidence])}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-display text-lg font-bold tabular-nums text-foreground">
                      {sk.scoreEstimate !== null ? `${sk.scoreEstimate}/100` : "—"}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      {sk.trend === "improving" && <TrendingUp className="h-3 w-3 text-verified" />}
                      {sk.trend === "declining" && <TrendingDown className="h-3 w-3 text-destructive" />}
                      <span>{t(TREND_LABEL_KEY[sk.trend])}</span>
                    </span>
                  </div>

                  <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn("h-full transition-[width] duration-300", style.bar)}
                      style={{ width: `${sk.scoreEstimate !== null ? pct : 0}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-subtle">
                    <span className="tabular-nums">
                      {sk.substantiveCount} {t("შეფასებული")} · {sk.evidenceCount} {t("სულ")}
                    </span>
                    <span>{formatDateShort(sk.lastAssessedAt, lang, t)}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Skill Explainability Panel */}
        {inspectedSkill && (
          <div
            role="region"
            aria-live="polite"
            aria-label={t(SKILL_LABEL_KEY[inspectedSkill.skill])}
            className="rounded-3xl luxury-card border-primary/40 p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-primary">
                  {t("მტკიცებულების დეტალური ანალიზი")}
                </p>
                <h3 className="mt-1 font-display text-xl font-bold text-foreground">
                  {t(SKILL_LABEL_KEY[inspectedSkill.skill])}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatWhyChanged(inspectedSkill.whyChanged, t)}
                </p>
              </div>
              <ActionRouteLink
                rec={
                  recommendations.find((r) => r.skill === inspectedSkill.skill) ?? {
                    id: inspectedSkill.nextActivityId,
                    skill: inspectedSkill.skill,
                    to:
                      inspectedSkill.skill === "vocabulary"
                        ? "/vocabulary"
                        : inspectedSkill.skill === "reading"
                          ? "/read"
                          : inspectedSkill.skill === "listening"
                            ? "/walk"
                            : inspectedSkill.skill === "writing"
                              ? "/write"
                              : inspectedSkill.skill === "speaking" ||
                                  inspectedSkill.skill === "pronunciation"
                                ? "/coach"
                                : inspectedSkill.skill === "pragmatic"
                                  ? "/teacher"
                                  : "/practice",
                    titleKey: "",
                    actionLabelKey: "ვარჯიშის გახსნა",
                    estMin: 6,
                    priorityScore: 0,
                    reasons: [],
                  }
                }
                className="press inline-flex min-h-10 items-center gap-2 rounded-xl bg-gold px-4 py-2 text-xs font-semibold text-primary-foreground shadow-glow"
              >
                <span>{t("ამ უნარზე ვარჯიში")}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
              </ActionRouteLink>
            </div>

            {inspectedSkill.unavailableReason === "no_acoustic_analysis" && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-border bg-secondary/60 p-3.5 text-sm text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p>
                  {t(
                    "გამოთქმის აკუსტიკური ანალიზი არ არის ხელმისაწვდომი: მიკროფონის სავარჯიშო ამოწმებს მხოლოდ ამოცნობილ ტექსტს (ტრანსკრიპტს) და არ ზომავს ფონეტიკურ სიზუსტეს.",
                  )}
                </p>
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-2xl luxury-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-verified">
                  {t("ძლიერი მხარეები")}
                </p>
                {inspectedSkill.strengths.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-sm text-foreground">
                    {inspectedSkill.strengths.map((st, idx) => (
                      <li key={idx}>• {translateDynamicInsight(st, t)}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("ჯერ საკმარისი წარმატებული ცდები არ დაგროვდა.")}
                  </p>
                )}
              </div>

              <div className="rounded-2xl luxury-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {t("გასაძლიერებელი მიმართულება")}
                </p>
                {inspectedSkill.gaps.length > 0 ? (
                  <ul className="mt-2 space-y-1.5 text-sm text-foreground">
                    {inspectedSkill.gaps.map((gp, idx) => (
                      <li key={idx}>• {translateDynamicInsight(gp, t)}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("მკვეთრი ხარვეზი ამ ეტაპზე არ ფიქსირდება.")}
                  </p>
                )}
              </div>

              <div className="rounded-2xl luxury-surface p-4 sm:col-span-2 lg:col-span-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-subtle">
                  {t("მტკიცებულების წყაროები")}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {inspectedSkill.evidenceTypes.length > 0 ? (
                    inspectedSkill.evidenceTypes.map((et) => (
                      <span
                        key={et}
                        className="rounded-lg border border-border bg-secondary px-2 py-0.5 text-[11px] text-foreground"
                      >
                        {t(EVENT_KIND_LABEL_KEY[et])}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">{t("მონაცემი არ არის")}</span>
                  )}
                </div>
                {inspectedSkill.sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {inspectedSkill.sources.map((src) => (
                      <span
                        key={src}
                        className="rounded-lg border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] text-primary"
                      >
                        {t(SOURCE_LABEL_KEY[src])}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Secondary Composite Summary (never headline, with confidence & disclaimer) */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl luxury-surface px-5 py-4 text-sm">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-subtle">
              {t("მეორადი შეჯამებული ინდიკატორი")}
            </p>
            {summary.composite.available && summary.composite.band ? (
              <p className="text-foreground">
                <b>{t(BAND_LABEL_KEY[summary.composite.band])}</b> ·{" "}
                <span className="tabular-nums">{summary.composite.score}/100</span> ·{" "}
                <span className="text-muted-foreground">
                  {t(CONFIDENCE_LABEL_KEY[summary.composite.averageConfidence])} (
                  {summary.composite.assessedSkillCount}/{summary.composite.totalSkillCount}{" "}
                  {t("უნარი")})
                </span>
              </p>
            ) : (
              <p className="text-muted-foreground">
                {t("საერთო ინდიკატორისთვის საჭიროა მინიმუმ 2 შეფასებული უნარი (ამჟამად {n}/8).", {
                  n: summary.composite.assessedSkillCount,
                })}
              </p>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("ეს არ არის ოფიციალური CEFR სერტიფიკატი — სრულ სურათს 8-ვე უნარი ცალ-ცალკე აჩვენებს.")}
          </p>
        </div>
      </section>

      {/* 3. Observed Delayed Retention (1d / 7d / 30d) + SM-2 Queue */}
      <section aria-label={t("დაყოვნებული დამახსოვრება და გამეორება")} className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-3xl luxury-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-foreground sm:text-xl">
                {t("დაყოვნებული დამახსოვრება (დაკვირვებული)")}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("ითვლება მხოლოდ 1+ დღის შემდეგ რეალურად შესრულებული გამეორებებიდან — პროგნოზის გარეშე.")}
              </p>
            </div>
            <Footprints className="h-5 w-5 shrink-0 text-primary" />
          </div>

          <div className="mt-5 space-y-3.5">
            {summary.delayedRetention.map((bucket) => (
              <div key={bucket.intervalDays} className="space-y-1.5 rounded-2xl luxury-surface p-3.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-foreground">
                    {bucket.intervalDays === 1
                      ? t("1–6 დღის შემდეგ")
                      : bucket.intervalDays === 7
                        ? t("7–29 დღის შემდეგ")
                        : t("30+ დღის შემდეგ")}
                  </span>
                  {bucket.observedCount > 0 && bucket.retentionPct !== null ? (
                    <span className="font-display font-bold tabular-nums text-primary">
                      {bucket.retentionPct}% ({bucket.retainedCount}/{bucket.observedCount})
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {t("დაკვირვება ჯერ არ არის")}
                    </span>
                  )}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full bg-primary transition-[width]"
                    style={{ width: `${bucket.retentionPct ?? 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-3xl luxury-card p-5 sm:p-6">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-foreground sm:text-xl">
                  {t("SM-2 გამეორების რიგი")}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("დაყოფილია ვადაგადაცილებულ, დღევანდელ და დაგეგმილ სიტყვებად.")}
                </p>
              </div>
              <Library className="h-5 w-5 shrink-0 text-primary" />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl luxury-surface p-3">
                <span className="block text-[11px] text-muted-foreground">{t("ვადაგადაცილებული")}</span>
                <strong
                  className={cn(
                    "mt-1 block font-display text-xl tabular-nums",
                    summary.reviewQueue.overdue.length > 0 ? "text-destructive" : "text-foreground",
                  )}
                >
                  {summary.reviewQueue.overdue.length}
                </strong>
              </div>
              <div className="rounded-2xl luxury-surface p-3">
                <span className="block text-[11px] text-muted-foreground">{t("დღეს გასამეორებელი")}</span>
                <strong className="mt-1 block font-display text-xl tabular-nums text-primary">
                  {summary.reviewQueue.dueToday.length}
                </strong>
              </div>
              <div className="rounded-2xl luxury-surface p-3">
                <span className="block text-[11px] text-muted-foreground">{t("დაგეგმილი")}</span>
                <strong className="mt-1 block font-display text-xl tabular-nums text-foreground">
                  {summary.reviewQueue.upcoming.length}
                </strong>
              </div>
              <div className="rounded-2xl luxury-surface p-3">
                <span className="block text-[11px] text-muted-foreground">{t("ნასწავლი")}</span>
                <strong className="mt-1 block font-display text-xl tabular-nums text-verified">
                  {summary.reviewQueue.knownCount}
                </strong>
              </div>
            </div>

            {(summary.reviewQueue.overdue.length > 0 || summary.reviewQueue.dueToday.length > 0) && (
              <div className="mt-4 space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">{t("პირველი გასამეორებელი:")}</p>
                <div className="flex flex-wrap gap-2">
                  {[...summary.reviewQueue.overdue, ...summary.reviewQueue.dueToday]
                    .slice(0, 4)
                    .map((w) => (
                      <span
                        key={w.id}
                        className="rounded-xl border border-border bg-secondary/70 px-3 py-1 text-xs"
                      >
                        <b dir="auto">{w.word}</b> · {w.meaning}
                      </span>
                    ))}
                </div>
              </div>
            )}
          </div>

          <Button asChild className="min-h-11 w-full rounded-xl bg-gold text-primary-foreground shadow-glow sm:w-auto">
            <Link to="/vocabulary">
              <RefreshCw className="h-4 w-4" />
              <span>{t("ლექსიკონის გამეორება")}</span>
            </Link>
          </Button>
        </div>
      </section>

      {/* 4. Filterable Evidence Timeline */}
      <section aria-label={t("მტკიცებულებების ქრონოლოგია")} className="rounded-3xl luxury-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground sm:text-xl">
              {t("მტკიცებულებების ქრონოლოგია")}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("ნაჩვენებია რეალური დაფიქსირებული მოვლენები")} ({filteredEvents.length}/{events.length})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5" />
            </span>
            <Dropdown
              label={t("უნარის ფილტრი")}
              value={filterSkill}
              onChange={(v) => setFilterSkill(v)}
              className="h-9 rounded-xl border-border bg-secondary px-3 text-xs text-foreground"
              options={[
                { value: "all" as const, label: t("ყველა უნარი") },
                ...SKILL_DIMENSIONS.map((sk) => ({
                  value: sk,
                  label: t(SKILL_SHORT_KEY[sk]),
                })),
              ]}
            />

            <Dropdown
              label={t("პერიოდის ფილტრი")}
              value={filterDays}
              onChange={(v) => setFilterDays(v)}
              className="h-9 rounded-xl border-border bg-secondary px-3 text-xs text-foreground"
              options={[
                { value: "7" as const, label: t("ბოლო 7 დღე") },
                { value: "30" as const, label: t("ბოლო 30 დღე") },
                { value: "all" as const, label: t("სრული ისტორია") },
              ]}
            />

            <Dropdown
              label={t("წყაროს ფილტრი")}
              value={filterSource}
              onChange={(v) => setFilterSource(v)}
              className="h-9 rounded-xl border-border bg-secondary px-3 text-xs text-foreground"
              options={[
                { value: "all" as const, label: t("ყველა წყარო") },
                ...availableSources.map((src) => ({
                  value: src,
                  label: t(SOURCE_LABEL_KEY[src]),
                })),
              ]}
            />
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            {t("ამ ფილტრით სასწავლო მოვლენები ჯერ არ არის. დაიწყე კითხვა, გამეორება ან პრაქტიკა.")}
          </div>
        ) : (
          <ol className="mt-4 space-y-2.5">
            {filteredEvents.slice(0, 30).map((ev) => (
              <EventRow key={ev.id} ev={ev} lang={lang} t={t} />
            ))}
          </ol>
        )}
      </section>

      {/* 5. Self-Reported Baseline & Learning Preferences (Explicitly Separated) */}
      <section
        aria-label={t("თვითშეფასება და სასწავლო პარამეტრები")}
        className="rounded-3xl luxury-card p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              <GraduationCap className="h-3.5 w-3.5 text-primary" />
              {t("თვითშეფასება (არ ცვლის გაზომილ ქულებს)")}
            </span>
            <h2 className="mt-2 font-display text-lg font-semibold text-foreground sm:text-xl">
              {t("სასწავლო პროფილი და პარამეტრები")}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("ეს არჩევანი გვეხმარება რეკომენდაციების მორგებაში და გამიჯნულია რეალური ტესტების შედეგებისგან.")}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">
                {t("თვითშეფასებული საწყისი დონე")}
              </p>
              <div className="flex flex-wrap gap-2">
                {SELF_LEVELS.map((lvl) => {
                  const active = prefs.selfReportedLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelfLevelChange(lvl)}
                      className={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t(SELF_LEVEL_LABEL_KEY[lvl])}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">
                {t("სწავლის მთავარი მიზანი")}
              </p>
              <div className="flex flex-wrap gap-2">
                {GOALS.map((g) => {
                  const active = prefs.learningGoal === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={active}
                      onClick={() => persistPrefs({ learningGoal: g })}
                      className={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t(GOAL_LABEL_KEY[g])}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">
                {t("ხელმისაწვდომი დრო დღეში")}
              </p>
              <div className="flex flex-wrap gap-2">
                {TIME_OPTIONS.map((min) => {
                  const active = prefs.availableMinutes === min;
                  return (
                    <button
                      key={min}
                      type="button"
                      aria-pressed={active}
                      onClick={() => persistPrefs({ availableMinutes: min })}
                      className={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-medium tabular-nums transition-colors",
                        active
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {min} {t("წთ")}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">
                {t("პრიორიტეტული უნარები")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SKILL_DIMENSIONS.filter((s) => s !== "pronunciation").map((sk) => {
                  const active = prefs.focusSkills.includes(sk);
                  return (
                    <button
                      key={sk}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleFocusSkill(sk)}
                      className={cn(
                        "rounded-xl border px-2.5 py-1 text-xs transition-colors",
                        active
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t(SKILL_SHORT_KEY[sk])}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                aria-pressed={prefs.preferNoAudio}
                onClick={() => persistPrefs({ preferNoAudio: !prefs.preferNoAudio })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs",
                  prefs.preferNoAudio
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-secondary/50 text-muted-foreground",
                )}
              >
                <VolumeX className="h-3.5 w-3.5" />
                <span>{t("აუდიოს გარეშე რეჟიმი")}</span>
              </button>
              <button
                type="button"
                aria-pressed={prefs.preferNoMic}
                onClick={() => persistPrefs({ preferNoMic: !prefs.preferNoMic })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs",
                  prefs.preferNoMic
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-secondary/50 text-muted-foreground",
                )}
              >
                <Mic className="h-3.5 w-3.5" />
                <span>{t("მიკროფონის გარეშე რეჟიმი")}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function EventRow({ ev, lang, t }: { ev: LearningEvent; lang: string; t: T }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl luxury-surface px-4 py-3 text-xs sm:text-sm">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
            {t(SKILL_SHORT_KEY[ev.skill])}
          </span>
          <span className="rounded-md border border-border bg-secondary px-2 py-0.5 text-[11px] text-foreground">
            {t(EVENT_KIND_LABEL_KEY[ev.eventKind])}
          </span>
          <span className="text-[11px] text-muted-foreground">{t(SOURCE_LABEL_KEY[ev.source])}</span>
        </div>
        {ev.summary && (
          <p dir="auto" className="truncate text-xs text-muted-foreground">
            {t(ev.summary)}
          </p>
        )}
        <div className="flex flex-wrap gap-1.5 text-[11px] text-subtle">
          {ev.conditions.hintUsed && (
            <span className="rounded bg-secondary px-1.5 py-0.5">{t("მინიშნებით")}</span>
          )}
          {ev.conditions.aiAssisted && (
            <span className="rounded bg-secondary px-1.5 py-0.5">{t("AI დახმარებით")}</span>
          )}
          {ev.conditions.novelContext && (
            <span className="rounded bg-secondary px-1.5 py-0.5">{t("ახალი კონტექსტი")}</span>
          )}
          {typeof ev.conditions.delayDays === "number" && ev.conditions.delayDays >= 1 && (
            <span className="rounded bg-secondary px-1.5 py-0.5">
              {t("{n} დღის შემდეგ", { n: Math.round(ev.conditions.delayDays) })}
            </span>
          )}
          {ev.conditions.transcriptOnly && (
            <span className="rounded bg-secondary px-1.5 py-0.5">{t("მხოლოდ ტრანსკრიპტი")}</span>
          )}
          {typeof ev.conditions.retries === "number" && ev.conditions.retries > 0 && (
            <span className="rounded bg-secondary px-1.5 py-0.5">
              {t("მცდელობა: {n}", { n: ev.conditions.retries + 1 })}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3 text-end">
        {ev.score !== null && (
          <span
            className={cn(
              "font-display text-base font-bold tabular-nums",
              ev.passed === false ? "text-destructive" : "text-verified",
            )}
          >
            {ev.score}%
          </span>
        )}
        <span className="text-[11px] tabular-nums text-subtle">
          {formatDateTime(ev.timestamp, lang)}
        </span>
      </div>
    </li>
  );
}
