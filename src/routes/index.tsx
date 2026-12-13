import { useT, translate } from "@/lib/i18n";
import { createFileRoute, Link, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { ArrowRight, AudioLines, BarChart3, BookOpen, BookOpenText, Brain, CheckCircle2, Clock, Dumbbell, Eye, Flame, Gamepad2, Library, ShieldCheck, Sparkles, Trophy, UserRound, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseOnboardingBanner } from "@/components/lv/CourseOnboardingBanner";
import { CourseSwitch } from "@/components/lv/CourseSwitch";
import { COURSE_LANG_META, getActiveCourse, useCourseState } from "@/lib/courses";
import { buildRouteSeoHead } from "@/lib/seo";
import { today, useActiveProfile } from "@/lib/profiles";
import { dailyGoals, level, streak, useProgress } from "@/lib/progress";
import { loadHistory, useSettings } from "@/lib/settings";
import { useMyVocab } from "@/lib/vocab";

const Hero3D = lazy(() => import("@/components/lv/Hero3D"));

export const Route = createFileRoute("/")({
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "LinguaVision — თარგმანი ყოველი სიტყვის ზემოთ"),
      description:
        "Learn Georgian, English, and Hebrew across all 6 directions with instant word-by-word translations, A1–B1 lessons, and spaced repetition.",
      path: "/",
      siteOrigin: match.context.siteOrigin,
    }),
  component: Index,
});

const features = [
  { icon: Eye, title: "სიტყვა-სიტყვით", text: "აქტიური სიტყვის ქართული თარგმანი ჩნდება პირდაპირ მის ზემოთ და მიჰყვება კითხვას." },
  { icon: AudioLines, title: "აუდიო და ვიზუალური კითხვა", text: "ხმამაღალი კითხვა ან ავტომატური წინსვლა 0.5x–2x სიჩქარით, ხმის გარეშეც." },
  { icon: Brain, title: "სპეისდ რეპეტიცია", text: "შეინახე სიტყვები და გაიმეორე SM-2 მეთოდით, სწორ დროს." },
  { icon: WifiOff, title: "ოფლაინ ლექსიკონი", text: "ჩაშენებული ლექსიკონი და ქეში მუშაობს ინტერნეტის გარეშეც." },
  { icon: ShieldCheck, title: "გამჭვირვალე წყარო", text: "ყოველთვის ჩანს: ლექსიკონი თუ AI. თარგმანს არასოდეს ვიგონებთ." },
  { icon: BookOpenText, title: "עברית · ქართული · English", text: "RTL და LTR, ნიქუდი, შერეული ტექსტები — სწორად." },
];

const TARGET_LABEL = { ka: "ქართული", en: "English", he: "עברית" } as const;

function Index() {
  const t = useT();
  return (
    <main className="relative overflow-x-clip">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_58%)]" />
      <section className="relative mx-auto grid max-w-6xl items-center gap-4 px-4 pt-4 pb-6 sm:gap-6 sm:px-6 sm:pt-7 sm:pb-10 md:grid-cols-2 md:gap-8 md:pt-10 md:pb-12">
        <div className="relative z-10 min-w-0 text-center md:text-start">
          <p className="mb-2.5 inline-flex max-w-full items-center gap-2 border-b border-primary/25 pb-1 text-xs font-medium tracking-wide text-muted-foreground sm:mb-3.5">
            <span>{t("עברית → ქართული · English → ქართული")}</span>
          </p>
          <h1 className="font-display text-[1.95rem] font-extrabold leading-[1.1] tracking-tight text-balance sm:text-5xl md:text-[3.35rem]">
            {t("კითხულობ —")} <span className="text-gold">{t("გესმის.")}</span>
          </h1>
          <p className="mx-auto mt-2.5 max-w-lg text-[14.5px] leading-relaxed text-muted-foreground sm:mt-3.5 sm:text-base md:mx-0">
            {t("ჩასვი ებრაული, ინგლისური ან ქართული ტექსტი. LinguaVision თითოეული სიტყვის თარგმანს აჩვენებს მის ზემოთ, სანამ კითხულობ.")}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6 md:justify-start">
            <Button asChild size="lg" className="min-h-10 rounded-xl bg-gold px-5 text-sm font-semibold text-primary-foreground shadow-glow">
              <Link to="/read" className="whitespace-nowrap">{t("დაიწყე კითხვა")} <ArrowRight className="shrink-0 rtl:-scale-x-100" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-10 rounded-xl px-5 text-sm font-semibold">
              <Link to="/vocabulary" className="whitespace-nowrap">{t("ჩემი ლექსიკონი")}</Link>
            </Button>
          </div>
        </div>
        <div className="relative h-[270px] min-[390px]:h-[300px] w-full min-w-0 sm:h-[360px] md:h-[420px]">
          <ClientOnly fallback={<div className="h-full w-full rounded-3xl bg-card/30" />}>
            <Suspense fallback={<div className="h-full w-full rounded-3xl bg-card/30" />}>
              <Hero3D />
            </Suspense>
          </ClientOnly>
        </div>
      </section>

      <section aria-label={t("სწავლის პანელი")} className="relative mx-auto max-w-6xl px-4 pb-8 sm:px-6 sm:pb-10">
        <ClientOnly fallback={<div aria-busy="true" className="h-64 rounded-3xl luxury-card opacity-60" />}>
          <DashboardCommandCenter />
        </ClientOnly>
      </section>

      <section className="relative mx-auto max-w-6xl px-4 pb-8 sm:px-6 sm:pb-12">
        <div className="mb-6 rounded-3xl luxury-card p-5 pt-6 sm:mb-8 sm:p-6 md:p-8">
          <p className="mb-5 text-xs font-medium uppercase tracking-wider text-subtle">{t("ასე გამოიყურება:")}</p>
          <p dir="rtl" className="text-center font-read text-3xl leading-[2.4] md:text-4xl">
            בְּרֵאשִׁית{" "}
            <span className="relative inline-block rounded-lg bg-primary/18 px-1.5 ring-1 ring-primary/70">
              בָּרָא
              <span dir="ltr" className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-primary px-2.5 py-0.5 font-sans text-sm font-semibold text-primary-foreground shadow-glow">{t("შექმნა")}</span>
            </span>{" "}
            אֱלֹהִים
          </p>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="group flex h-full flex-col justify-between rounded-2xl luxury-card p-5 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-primary/35">
              <div>
                <div className="mb-3.5 grid h-10 w-10 place-items-center rounded-xl border border-border bg-secondary text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-display text-base font-semibold text-foreground sm:text-lg">{t(title)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t(text)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

function DashboardCommandCenter() {
  const t = useT();
  const profile = useActiveProfile();
  const settings = useSettings();
  useCourseState();
  const activeCourse = getActiveCourse(profile.id);
  const progress = useProgress(profile.id);
  const vocab = useMyVocab(profile.id);
  const history = loadHistory();

  const courseVocab = activeCourse
    ? vocab.filter(
        (v) => v.src === activeCourse.learningLang && v.target === activeCourse.explanationLang,
      )
    : vocab;
  const days = streak(progress.days);
  const lv = level(progress.xp);
  const goals = dailyGoals(progress);
  const minsToday = Math.floor((profile.stats[today()]?.seconds ?? 0) / 60);
  const readPct = Math.min(100, Math.round((minsToday / Math.max(1, profile.dailyGoalMin)) * 100));
  const overallPct = Math.round((readPct + goals.pct) / 2);
  const completedActivities = Object.values(progress.days).reduce(
    (sum, d) => sum + Object.values(d.acts).reduce((acc, n) => acc + (n ?? 0), 0),
    0,
  );
  const knownCount = courseVocab.filter((v) => v.status === "known").length;
  const activeExplain = activeCourse?.explanationLang ?? settings.target;

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (overallPct / 100) * circumference;

  const quickActions = [
    { to: "/read" as const, label: "კითხვა", icon: BookOpen },
    { to: "/lesson" as const, label: "გაკვეთილები", icon: Sparkles },
    { to: "/games/wordquest" as const, label: "WordQuest თამაში", icon: Gamepad2 },
    { to: "/practice" as const, label: "პრაქტიკა", icon: Dumbbell },
  ];

  return (
    <div className="space-y-4">
      <CourseOnboardingBanner />
      {/* Command Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl luxury-card px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-subtle">{t("სწავლის პანელი")}</p>
          <p className="mt-0.5 truncate font-display text-lg font-semibold text-foreground sm:text-xl">
            {t("გამარჯობა")}, {t(profile.name)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CourseSwitch />
          <span className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 text-xs font-medium text-muted-foreground">
            <span>{t("ახსნა")}:</span>
            <span className="text-primary font-semibold">{TARGET_LABEL[activeExplain]}</span>
          </span>
          <Button asChild size="sm" variant="outline" className="h-9 rounded-xl px-3">
            <Link to="/intelligence" className="whitespace-nowrap">
              <Brain className="h-3.5 w-3.5 text-primary" />
              <span>{t("ინტელექტი")}</span>
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="h-9 rounded-xl px-3">
            <Link to="/family" className="whitespace-nowrap">
              <BarChart3 className="h-3.5 w-3.5 text-primary" />
              <span>{t("სტატისტიკა")}</span>
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="h-9 rounded-xl px-3">
            <Link to="/family" className="whitespace-nowrap">
              <UserRound className="h-3.5 w-3.5 text-primary" />
              <span>{t("პროფილი")}</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Main Hero Progress + 4 Quick Stats */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex h-full flex-col justify-between gap-4 rounded-3xl luxury-card p-5 shadow-glow sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="relative grid h-20 w-20 shrink-0 place-items-center sm:h-24 sm:w-24">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r={radius} fill="none" stroke="currentColor" strokeWidth="7" className="text-secondary" />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                  className="text-primary transition-[stroke-dashoffset] duration-500"
                />
              </svg>
              <span className="absolute font-display text-lg font-bold tabular-nums text-foreground sm:text-xl">{overallPct}%</span>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-subtle">{t("საერთო პროგრესი")}</p>
              <div className="mt-1 flex items-center gap-2">
                <Trophy className="h-4 w-4 shrink-0 text-primary" />
                <span className="font-display text-xl font-bold tabular-nums text-foreground sm:text-2xl">
                  {t("დონე")} {lv}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">· {progress.xp} XP</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("დღის მიზანი")}: <b className="tabular-nums text-foreground">{minsToday}/{profile.dailyGoalMin} {t("წთ")}</b> ({readPct}%)
              </p>
            </div>
          </div>

          <div className="flex flex-row items-center gap-3 sm:flex-col sm:items-end">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-1.5 text-xs font-medium">
              <Flame className="h-3.5 w-3.5 text-primary" />
              <span className="tabular-nums text-foreground">{days} {t("დღე")}</span>
            </div>
            <div className="text-xs tabular-nums text-muted-foreground">
              {t("პრაქტიკა")}: <b className="text-foreground">{goals.pct}%</b>
            </div>
          </div>
        </div>

        <div className="grid h-full grid-cols-2 gap-3">
          <StatCard
            icon={BookOpenText}
            label={
              activeCourse
                ? `${t("ნასწავლი სიტყვები")} (${COURSE_LANG_META[activeCourse.learningLang].short})`
                : t("ნასწავლი სიტყვები")
            }
            value={courseVocab.length}
            sub={knownCount > 0 ? `${knownCount} ${t("ვიცი")}` : undefined}
          />
          <StatCard icon={Clock} label={t("დღევანდელი დრო")} value={`${minsToday} ${t("წთ")}`} sub={`${t("დღის მიზანი")}: ${profile.dailyGoalMin} ${t("წთ")}`} />
          <StatCard icon={CheckCircle2} label={t("დასრულებული აქტივობები")} value={completedActivities} />
          <StatCard icon={Flame} label={t("სერია")} value={`${days} ${t("დღე")}`} accent={days > 0} />
        </div>
      </div>

      {/* Continue Learning + Quick Actions */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex h-full flex-col justify-between gap-4 rounded-3xl luxury-card p-5 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-primary">{t("კითხვის გაგრძელება")}</p>
            {history?.text ? (
              <>
                <p dir="auto" className="mt-1.5 line-clamp-2 font-read text-lg text-foreground">
                  {history.text}
                </p>
                <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                  {t("პოზიცია ტექსტში")}: #{history.position + 1}
                </p>
              </>
            ) : (
              <p className="mt-1.5 text-sm text-muted-foreground">
                {t("ჩასვი ან აკრიფე ტექსტი, ან შემოიტანე PDF / EPUB / ტექსტური ფაილი.")}
              </p>
            )}
          </div>
          <Button asChild className="h-10 shrink-0 rounded-xl bg-gold px-4 text-primary-foreground shadow-glow">
            <Link to="/read" className="whitespace-nowrap">
              <BookOpen className="h-4 w-4" />
              <span>{history?.text ? t("კითხვის გაგრძელება") : t("დაიწყე კითხვა")}</span>
            </Link>
          </Button>
        </div>

        <div className="flex h-full flex-col justify-between rounded-3xl luxury-card p-5">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-subtle">{t("სწრაფი მოქმედებები")}</p>
          <div className="grid grid-cols-2 gap-2.5">
            {quickActions.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="press flex min-h-10 items-center gap-2 rounded-xl border border-border bg-secondary/70 px-3 py-2 text-xs font-medium text-foreground hover:border-primary/45 hover:bg-elevated sm:text-sm"
              >
                <Icon className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate">{t(label)}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, sub, accent }: { icon: typeof Flame; label: string; value: string | number; sub?: string | undefined; accent?: boolean | undefined }) {
  return (
    <div className="flex flex-col justify-between rounded-2xl luxury-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-muted-foreground">{label}</span>
        <Icon className={`h-4 w-4 shrink-0 ${accent ? "text-primary" : "text-subtle"}`} />
      </div>
      <div className="mt-2">
        <p className="font-display text-2xl font-bold tabular-nums text-foreground">{value}</p>
        {sub && <p className="mt-0.5 truncate text-[11px] text-subtle">{sub}</p>}
      </div>
    </div>
  );
}
