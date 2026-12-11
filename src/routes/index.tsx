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
      <section className="relative mx-auto grid max-w-6xl items-center gap-5 px-4 pt-5 pb-8 sm:gap-7 sm:px-6 sm:pt-8 sm:pb-12 md:grid-cols-2 md:gap-8 md:pt-14 md:pb-16">
        <div className="relative z-10 min-w-0 text-center md:text-start">
          <p className="mb-3 inline-flex max-w-full items-center gap-2 border-b border-primary/25 pb-1.5 text-xs font-medium tracking-wide text-muted-foreground sm:mb-4">
            <span>{t("עברית → ქართული · English → ქართული")}</span>
          </p>
          <h1 className="font-display text-[2rem] font-extrabold leading-[1.1] tracking-tight text-balance sm:text-5xl md:text-6xl">
            {t("კითხულობ —")} <span className="text-gold">{t("გესმის.")}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-[15px] leading-relaxed text-muted-foreground sm:mt-4 sm:text-lg md:mx-0">
            {t("ჩასვი ებრაული, ინგლისური ან ქართული ტექსტი. LinguaVision თითოეული სიტყვის თარგმანს აჩვენებს მის ზემოთ, სანამ კითხულობ.")}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:mt-7 sm:gap-3 md:justify-start">
            <Button asChild size="lg" className="min-h-11 rounded-xl bg-gold px-5 text-sm font-medium text-primary-foreground shadow-glow">
              <Link to="/read">{t("დაიწყე კითხვა")} <ArrowRight className="shrink-0 rtl:-scale-x-100" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-11 rounded-xl px-5 text-sm font-medium">
              <Link to="/vocabulary">{t("ჩემი ლექსიკონი")}</Link>
            </Button>
          </div>
        </div>
        <div className="relative h-[290px] min-[390px]:h-[325px] w-full min-w-0 sm:h-[400px] md:h-[480px]">
          <ClientOnly fallback={<div className="h-full w-full rounded-3xl bg-card/30" />}>
            <Suspense fallback={<div className="h-full w-full rounded-3xl bg-card/30" />}>
              <Hero3D />
            </Suspense>
          </ClientOnly>
        </div>
      </section>

      <section aria-label={t("სწავლის პანელი")} className="relative mx-auto max-w-6xl px-4 pb-10 sm:px-6 sm:pb-12">
        <ClientOnly fallback={<div aria-busy="true" className="h-64 rounded-3xl luxury-card opacity-60" />}>
          <DashboardCommandCenter />
        </ClientOnly>
      </section>

      <section className="relative mx-auto max-w-6xl px-4 pb-10 sm:px-6 sm:pb-16">
        <div className="mb-8 rounded-3xl luxury-card p-5 pt-7 sm:mb-10 sm:p-6 md:p-10">
          <p className="mb-6 text-xs font-medium uppercase tracking-wider text-subtle">{t("ასე გამოიყურება:")}</p>
          <p dir="rtl" className="text-center font-read text-3xl leading-[2.6] md:text-4xl">
            בְּרֵאשִׁית{" "}
            <span className="relative inline-block rounded-lg bg-primary/18 px-1.5 ring-1 ring-primary/70">
              בָּרָא
              <span dir="ltr" className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-primary px-2.5 py-0.5 font-sans text-sm font-semibold text-primary-foreground shadow-glow">{t("შექმნა")}</span>
            </span>{" "}
            אֱלֹהִים
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="group rounded-2xl luxury-card p-6 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-primary/35">
              <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-border bg-secondary text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-display text-lg font-semibold text-foreground">{t(title)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t(text)}</p>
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
    <div className="space-y-5">
      <CourseOnboardingBanner />
      {/* Command Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl luxury-card px-4 py-3.5 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-subtle">{t("სწავლის პანელი")}</p>
          <p className="mt-0.5 truncate font-display text-lg font-semibold text-foreground sm:text-xl">
            {t("გამარჯობა")}, {t(profile.name)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CourseSwitch />
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <span>{t("ახსნა")}:</span>
            <span className="text-primary font-semibold">{TARGET_LABEL[activeExplain]}</span>
          </span>
          <Button asChild size="sm" variant="outline" className="min-h-10 rounded-xl px-3 sm:min-h-9">
            <Link to="/intelligence">
              <Brain className="h-3.5 w-3.5 text-primary" />
              <span>{t("ინტელექტი")}</span>
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="min-h-10 rounded-xl px-3 sm:min-h-9">
            <Link to="/family">
              <BarChart3 className="h-3.5 w-3.5 text-primary" />
              <span>{t("სტატისტიკა")}</span>
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="min-h-10 rounded-xl px-3 sm:min-h-9">
            <Link to="/family">
              <UserRound className="h-3.5 w-3.5 text-primary" />
              <span>{t("პროფილი")}</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Main Hero Progress + 4 Quick Stats */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-between gap-5 rounded-3xl luxury-card p-6 shadow-glow sm:flex-row sm:items-center">
          <div className="flex items-center gap-5">
            <div className="relative grid h-24 w-24 shrink-0 place-items-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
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
              <span className="absolute font-display text-xl font-bold tabular-nums text-foreground">{overallPct}%</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wider text-subtle">{t("საერთო პროგრესი")}</p>
              <div className="mt-1 flex items-center gap-2">
                <Trophy className="h-4 w-4 shrink-0 text-primary" />
                <span className="font-display text-2xl font-bold tabular-nums text-foreground">
                  {t("დონე")} {lv}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">· {progress.xp} XP</span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {t("დღის მიზანი")}: <b className="tabular-nums text-foreground">{minsToday}/{profile.dailyGoalMin} {t("წთ")}</b> ({readPct}%)
              </p>
            </div>
          </div>

          <div className="flex flex-row gap-3 sm:flex-col sm:items-end">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-1.5 text-xs font-medium">
              <Flame className="h-3.5 w-3.5 text-primary" />
              <span className="tabular-nums text-foreground">{days} {t("დღე")}</span>
            </div>
            <div className="text-xs tabular-nums text-muted-foreground">
              {t("პრაქტიკა")}: <b className="text-foreground">{goals.pct}%</b>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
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
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-between gap-4 rounded-3xl luxury-card p-6 sm:flex-row sm:items-center">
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
          <Button asChild className="min-h-11 shrink-0 rounded-xl bg-gold px-4 text-primary-foreground shadow-glow sm:min-h-10">
            <Link to="/read">
              <BookOpen className="h-4 w-4" />
              <span>{history?.text ? t("კითხვის გაგრძელება") : t("დაიწყე კითხვა")}</span>
            </Link>
          </Button>
        </div>

        <div className="rounded-3xl luxury-card p-5">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-subtle">{t("სწრაფი მოქმედებები")}</p>
          <div className="grid grid-cols-2 gap-2.5">
            {quickActions.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="press flex min-h-11 items-center gap-2.5 rounded-xl border border-border bg-secondary/70 px-3.5 py-2.5 text-sm font-medium text-foreground hover:border-primary/45 hover:bg-elevated"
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
