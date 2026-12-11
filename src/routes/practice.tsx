import { translate } from "@/lib/i18n";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { useMemo, useState } from "react";
import { CalendarDays, Footprints, Gamepad2, Languages, ListChecks, MapPin, Mic, PenLine, Shuffle, Sprout, TextCursorInput, TreeDeciduous, Volume2 } from "lucide-react";
import { z } from "zod";
import { CourseSwitch } from "@/components/lv/CourseSwitch";
import { ArcadeGame } from "@/components/lv/practice/ArcadeGame";
import { Cloze, Pronounce, Quiz, Scramble } from "@/components/lv/practice/Exercises";
import { Alphabet, Roots } from "@/components/lv/practice/Guides";
import { BadgeGrid, Celebration, Hud } from "@/components/lv/practice/Hud";
import { COURSE_LANG_META, getActiveCourse, useCourseState } from "@/lib/courses";
import { type DeckCard } from "@/lib/hebrew";
import { useT } from "@/lib/i18n";
import { useActiveProfile } from "@/lib/profiles";
import { earn, type Activity } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { buildRouteSeoHead } from "@/lib/seo";
import { getStarterDeck } from "@/lib/starter-decks";
import { normalizeWord } from "@/lib/text";
import { useMyVocab } from "@/lib/vocab";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "quiz", label: "ვიქტორინა", text: "4 სავარაუდო პასუხი", icon: ListChecks },
  { id: "scramble", label: "ასოების აწყობა", text: "შეადგინე სიტყვა", icon: Shuffle },
  { id: "cloze", label: "გამოტოვებული სიტყვა", text: "შეავსე წინადადება", icon: TextCursorInput },
  { id: "pronounce", label: "გამოთქმა", text: "ილაპარაკე მიკროფონში", icon: Mic },
  { id: "arcade", label: "ინტერაქტიული თამაში", text: "კოსმოსი, არკადა, ხე", icon: Gamepad2 },
  { id: "alphabet", label: "ანბანი და ნიკუდი", text: "ასოები და ხმოვნები", icon: Languages },
  { id: "roots", label: "ფესვები", text: "სიტყვათა ოჯახები", icon: Sprout },
] as const;
type TabId = (typeof TABS)[number]["id"];
const MORE = [
  { to: "/games/wordquest", label: "WordQuest 3D", text: "სათავგადასავლო თამაში და Multiplayer", icon: Gamepad2 },
  { to: "/weekly", label: "კვირის თავი", text: "გეგმა შაბათამდე", icon: CalendarDays },
  { to: "/walk", label: "აუდიო გასეირნება", text: "ივარჯიშე ეკრანის გარეშე", icon: Footprints },
  { to: "/coach", label: "ხმამაღლა კითხვა", text: "მწვრთნელი გისმენს", icon: Volume2 },
  { to: "/write", label: "ასოების წერა", text: "გამოიყვანე თითით", icon: PenLine },
  { to: "/missions", label: "მისიები", text: "რეალური სცენარები და ფოტო-მისიები", icon: MapPin },
  { to: "/tree", label: "ფესვების ხე", text: "იზრდება შენთან ერთად", icon: TreeDeciduous },
] as const;

export const Route = createFileRoute("/practice")({
  validateSearch: zodValidator(z.object({ tab: fallback(z.string(), "quiz").default("quiz") })),
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "პრაქტიკა — LinguaVision"),
      description:
        "Interactive practice across Georgian, English, and Hebrew: word quiz, letter scramble, missing words, pronunciation trainer, alphabet and roots.",
      path: "/practice",
      siteOrigin: match.context.siteOrigin,
    }),
  component: PracticePage,
});

function PracticePage() {
  const t = useT();
  const { tab } = Route.useSearch();
  const active = TABS.find((x) => x.id === tab) ?? TABS[0];
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
            {t("პრაქტიკის")} <span className="text-gold">{t("ცენტრი")}</span>
          </h1>
          <p className="mt-2 text-muted-foreground">{t("ივარჯიშე ყოველდღე: დააგროვე XP, შეინარჩუნე სერია და გახსენი ბეიჯები.")}</p>
        </div>
        <ClientOnly fallback={null}>
          <CourseSwitch />
        </ClientOnly>
      </div>
      <ClientOnly fallback={<div aria-busy="true" className="mt-6 h-44 rounded-3xl luxury-card" />}>
        <Hub tab={active.id} />
      </ClientOnly>
    </main>
  );
}

function Hub({ tab }: { tab: TabId }) {
  const t = useT();
  const profile = useActiveProfile();
  const settings = useSettings();
  useCourseState();
  const activeCourse = getActiveCourse(profile.id);
  const learningLang = activeCourse?.learningLang ?? "he";
  const explanationLang =
    activeCourse?.explanationLang ??
    (settings.target === learningLang ? (learningLang === "ka" ? "en" : "ka") : settings.target);

  const mine = useMyVocab(profile.id);
  const [gain, setGain] = useState<{ id: number; xp: number } | null>(null);
  const [won, setWon] = useState<string[]>([]);
  const own = mine.filter((v) => v.src === learningLang && v.target === explanationLang && v.meaning);
  const ownKey = own.map((v) => v.id).join("|");
  // Starter deck for the active course pair plus the learner's own saved words.
  const deck = useMemo(() => {
    const starter = getStarterDeck(learningLang, explanationLang);
    const seen = new Set(starter.map((c) => c.word));
    const extra: DeckCard[] = [];
    for (const v of own) {
      const word = normalizeWord(v.word);
      if (!word || seen.has(word)) continue;
      seen.add(word);
      extra.push({
        word,
        pointed: v.word,
        meaning: v.meaning,
        ...(v.example ? { example: v.example } : {}),
      });
    }
    return [...starter, ...extra];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ownKey & language pair capture list changes
  }, [ownKey, learningLang, explanationLang]);
  const onEarn = (act: Activity, xp: number) => {
    const unlocked = earn(profile.id, act, xp);
    if (xp > 0) setGain({ id: Date.now(), xp });
    if (unlocked.length) setWon(unlocked);
  };
  const current = TABS.find((x) => x.id === tab) ?? TABS[0];
  return (
    <>
      <div className="mt-6">
        <Hud pid={profile.id} gain={gain} />
      </div>
      <nav aria-label={t("სავარჯიშოები")} className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {TABS.map(({ id, label, text, icon: Icon }) => (
          <Link
            key={id}
            to="/practice"
            search={{ tab: id }}
            resetScroll={false}
            aria-current={id === tab ? "page" : undefined}
            className={cn(
              "press rounded-2xl p-3.5 text-start transition-all",
              id === tab
                ? "bg-gold text-primary-foreground shadow-glow"
                : "luxury-surface hover:border-primary/35",
            )}
          >
            <Icon className="h-5 w-5" />
            <span className="mt-2.5 block text-sm font-semibold leading-tight">{t(label)}</span>
            <span className={cn("mt-0.5 block text-xs", id === tab ? "opacity-85" : "text-muted-foreground")}>{t(text)}</span>
          </Link>
        ))}
      </nav>
      <section aria-label={t(current.label)} className="mt-5 rounded-3xl luxury-card p-5 md:p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold">{t(current.label)}</h2>
          <span className="text-xs font-medium text-muted-foreground">
            {COURSE_LANG_META[learningLang].flag} {COURSE_LANG_META[learningLang].nativeLabel} → {COURSE_LANG_META[explanationLang].nativeLabel}
          </span>
        </div>
        {tab === "quiz" && <Quiz key={`${learningLang}>${explanationLang}:quiz`} deck={deck} onEarn={onEarn} learningLang={learningLang} explanationLang={explanationLang} />}
        {tab === "scramble" && <Scramble key={`${learningLang}>${explanationLang}:scramble`} deck={deck} onEarn={onEarn} learningLang={learningLang} explanationLang={explanationLang} />}
        {tab === "cloze" && <Cloze key={`${learningLang}>${explanationLang}:cloze`} deck={deck} onEarn={onEarn} learningLang={learningLang} explanationLang={explanationLang} />}
        {tab === "pronounce" && <Pronounce key={`${learningLang}>${explanationLang}:pronounce`} deck={deck} onEarn={onEarn} learningLang={learningLang} explanationLang={explanationLang} />}
        {tab === "arcade" && <ArcadeGame key={`${learningLang}>${explanationLang}:arcade`} deck={deck} onEarn={onEarn} learningLang={learningLang} explanationLang={explanationLang} />}
        {tab === "alphabet" && <Alphabet onEarn={onEarn} />}
        {tab === "roots" && <Roots onEarn={onEarn} />}
      </section>
      {(tab === "quiz" || tab === "scramble" || tab === "pronounce" || tab === "cloze" || tab === "arcade") && (
        <p className="mt-2.5 text-xs text-muted-foreground">
          {t("სავარჯიშოებში")} {deck.length} {t("სიტყვაა: ჩაშენებული სია და შენს ლექსიკონში შენახული სიტყვები.")}
        </p>
      )}
      <section className="mt-8">
        <h2 className="font-display text-2xl font-semibold">{t("მეტი თავგადასავალი")}</h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {MORE.map(({ to, label, text, icon: Icon }) => (
            <li key={to}>
              <Link to={to} className="press block h-full rounded-2xl luxury-card p-4 transition-colors hover:border-primary/35">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold text-primary-foreground shadow-glow">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="mt-3 block text-sm font-semibold leading-tight">{t(label)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{t(text)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <BadgeGrid pid={profile.id} />
      {won.length > 0 && <Celebration badges={won} onClose={() => setWon([])} />}
    </>
  );
}
