import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Ear, Footprints, Headphones, Mic, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseSwitch } from "@/components/lv/CourseSwitch";
import { COURSE_LANG_META, getActiveCourse, useCourseState } from "@/lib/courses";
import { translate, useT, useUiLang } from "@/lib/i18n";
import { shuffle } from "@/lib/practice";
import { recordLearningEvent } from "@/lib/intelligence";
import { useActiveProfile } from "@/lib/profiles";
import { earn } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { canListen, canSpeak, hasVoice, listenOnce, speakAsync, stopSpeaking, type Heard } from "@/lib/speech";
import { getStarterDeck } from "@/lib/starter-decks";
import { walkSentences } from "@/lib/studio.functions";
import { normalizeWord, type Lang } from "@/lib/text";
import { grade, useMyVocab } from "@/lib/vocab";
import { buildWalk, judgeWalk, type WalkTask } from "@/lib/walk";
import { cn } from "@/lib/utils";
import { buildRouteSeoHead } from "@/lib/seo";
import { Input } from "@/components/ui/input";
import { PhoneticHints } from "@/components/lv/PhoneticHints";

export const Route = createFileRoute("/walk")({
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "აუდიო გასეირნება — LinguaVision"),
      description:
        "Hands-free voice language practice across Georgian, English, and Hebrew: listen, answer out loud, get instant checks, and keep moving.",
      path: "/walk",
      siteOrigin: match.context.siteOrigin,
    }),
  component: WalkPage,
});

const VOICE = { he: "he-IL", en: "en-US", ka: "ka-GE" } as const;
/** Microphone problems that end the walk; anything else counts as a missed answer. */
const FATAL = new Set(["not-allowed", "service-not-allowed", "audio-capture", "unsupported", "unavailable"]);
type Phase = "idle" | "asking" | "listening" | "right" | "wrong" | "done";
const ASK_PROMPT_KEY: Record<Lang, string> = {
  he: "როგორ იტყვი ებრაულად:",
  en: "როგორ იტყვი ინგლისურად:",
  ka: "როგორ იტყვი ქართულად:",
};
const LISTEN_PHASE_KEY: Record<Lang, string> = {
  he: "ახლა შენ თქვი ებრაულად…",
  en: "ახლა შენ თქვი ინგლისურად…",
  ka: "ახლა შენ თქვი ქართულად…",
};
const PRAISE_PHRASE: Record<Lang, string> = {
  he: "נכון! כל הכבוד",
  en: "Correct! Well done",
  ka: "სწორია! ყოჩაღ",
};
const RETRY_PHRASE: Record<Lang, string> = {
  he: "כמעט. הקשיבו",
  en: "Almost. Listen carefully",
  ka: "თითქმის. მოუსმინეთ",
};

function WalkPage() {
  const t = useT();
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{t("აუდიო გასეირნება")}</h1>
          <p className="mt-2 text-muted-foreground">{t("ჩაიდე ყურსასმენი და დააჭირე დაწყებას. აპი გეკითხება, შენ ხმამაღლა პასუხობ, ის ამოწმებს და აგრძელებს — ეკრანზე ყურება არ გჭირდება.")}</p>
        </div>
        <ClientOnly fallback={null}>
          <CourseSwitch />
        </ClientOnly>
      </div>
      <ClientOnly fallback={<div aria-busy="true" className="mt-6 h-80 rounded-3xl glass" />}><Walk /></ClientOnly>
    </main>
  );
}

function Walk() {
  const t = useT();
  const { lang } = useUiLang();
  const profile = useActiveProfile();
  const settings = useSettings();
  useCourseState();
  const activeCourse = getActiveCourse(profile.id);
  const learningLang: Lang = activeCourse?.learningLang ?? "he";
  const explanationLang: Lang =
    activeCourse?.explanationLang ??
    (settings.target === learningLang ? (learningLang === "ka" ? "en" : "ka") : settings.target);
  const targetVoice = VOICE[learningLang];
  const wordDir = learningLang === "he" ? "rtl" : "ltr";

  const vocab = useMyVocab(profile.id);
  const more = useServerFn(walkSentences);
  const [, setVoices] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [tasks, setTasks] = useState<WalkTask[]>([]);
  const [i, setI] = useState(0);
  const [heard, setHeard] = useState("");
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const manualAnswer = useRef<((r: Heard) => void) | null>(null);
  const manual = !canListen();
  const run = useRef(0);
  const stopListening = useRef<() => void>(() => {});
  const lock = useRef<WakeLockSentinel | null>(null);
  const release = () => { void lock.current?.release().catch(() => {}); lock.current = null; };
  const halt = () => { run.current++; stopListening.current(); manualAnswer.current?.({ error: "cancelled" }); manualAnswer.current = null; stopSpeaking(); release(); };

  // Voices arrive after the page loads on most phones.
  useEffect(() => {
    if (!canSpeak()) return () => halt();
    const f = () => setVoices((v) => v + 1);
    window.speechSynthesis.addEventListener("voiceschanged", f);
    return () => { window.speechSynthesis.removeEventListener("voiceschanged", f); halt(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once
  }, []);

  const listen = () => new Promise<Heard>((resolve) => { if (manual) { setAnswer(""); manualAnswer.current = resolve; } else { stopListening.current = listenOnce(targetVoice, resolve); } });

  const start = async () => {
    const id = ++run.current;
    const alive = () => run.current === id;
    const own = vocab
      .filter((v) => v.src === learningLang && v.target === explanationLang && v.meaning)
      .map((v) => ({ id: v.id, word: normalizeWord(v.word), meaning: v.meaning, target: v.target, due: v.due, status: v.status, ...(v.example ? { example: v.example } : {}) }));
    let list = buildWalk(
      own.filter((v) => v.word),
      shuffle(getStarterDeck(learningLang, explanationLang)),
      8,
      Date.now(),
      explanationLang,
    );
    setError(null); setScore({ right: 0, total: 0 }); setTasks(list); setI(0); setHeard(""); setPhase("asking");
    try { lock.current = await navigator.wakeLock.request("screen"); } catch { /* the screen may dim; the walk still runs */ }
    // Sentence tasks from the same words are prepared while the word round runs.
    let extra = settings.aiConsent && hasVoice(VOICE[explanationLang])
      ? more({ data: { words: list.slice(0, 6).map((x) => ({ word: x.expect, meaning: x.ask })), lang: explanationLang, targetLang: learningLang } }).catch(() => null)
      : null;
    for (let k = 0; k < list.length; k++) {
      if (!alive()) return;
      if (k === list.length - 1 && extra) {
        const r = await extra;
        extra = null;
        if (!alive()) return;
        if (r && !r.error) { list = [...list, ...r.tasks.map((x) => ({ ask: x.ask, askLang: explanationLang, expect: x.expect, kind: "sentence" as const }))]; setTasks(list); }
      }
      const task = list[k];
      if (!task) continue;
      setI(k); setHeard(""); setPhase("asking");
      if (hasVoice(VOICE[task.askLang])) await speakAsync(`${translate(task.askLang, ASK_PROMPT_KEY[learningLang])} ${task.ask}`, VOICE[task.askLang], 0.95);
      else await speakAsync(task.expect, targetVoice, 0.8);
      if (!alive()) return;
      setPhase("listening");
      const r = await listen();
      if (!alive()) return;
      if ("error" in r && FATAL.has(r.error)) { halt(); setError("მიკროფონზე წვდომა არ არის ნებადართული. ჩართე ბრაუზერის პარამეტრებში."); setPhase("idle"); return; }
      const said = "heard" in r ? r.heard : [];
      const ok = judgeWalk(said, task);
      setHeard(said[0] ?? "");
      setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
      if (task.vocabId) grade(task.vocabId, ok ? 4 : 2, { mode: "recall", source: "walk" });
      recordLearningEvent({
        profileId: profile.id,
        targetLang: learningLang,
        skill: "listening",
        eventKind: task.kind === "sentence" ? "transfer" : "attempt",
        source: "walk",
        score: ok ? 100 : 0,
        passed: ok,
        itemId: `walk:${task.expect}`,
        conditions: { mode: "listening", novelContext: task.kind === "sentence", aiAssisted: false },
        summary: task.expect,
      });
      if (ok) earn(profile.id, "walk", task.kind === "sentence" ? 10 : 5);
      setPhase(ok ? "right" : "wrong");
      if (ok) {
        await speakAsync(PRAISE_PHRASE[learningLang], targetVoice, 1);
        if (alive() && task.sentence && task.sentence !== task.expect) await speakAsync(task.sentence, targetVoice, 0.85);
      } else {
        await speakAsync(RETRY_PHRASE[learningLang], targetVoice, 1);
        if (alive()) await speakAsync(task.expect, targetVoice, 0.7);
        if (alive()) await speakAsync(task.expect, targetVoice, 0.7);
      }
    }
    if (alive()) { release(); setPhase("done"); }
  };

  const task = tasks[i];
  const running = phase !== "idle" && phase !== "done";
  const answered = phase === "right" || phase === "wrong";
  const phaseLabel =
    phase === "asking"
      ? t("მოუსმინე…")
      : phase === "listening"
        ? t(LISTEN_PHASE_KEY[learningLang])
        : phase === "right"
          ? t("სწორია!")
          : phase === "wrong"
            ? t("თითქმის — მოუსმინე სწორ ვარიანტს")
            : "";

  return (
    <>
      {manual && <p role="status" className="mt-4 rounded-lg border p-4 text-sm text-muted-foreground">{t("ხმის ამოცნობა მიუწვდომელია — პასუხი ტექსტით აკრიფე. მოსმენა და შეფასება კვლავ მუშაობს.")}</p>}
      {!canSpeak() && <p role="status" className="mt-2 text-sm text-muted-foreground">{t("ეს ბრაუზერი ხმოვან გამოთქმას არ უჭერს მხარს.")}</p>}
      <section aria-label={t("აუდიო გასეირნება")} className="mt-6 rounded-3xl glass p-6 text-center md:p-8">
        <p className="mb-4 text-xs font-medium text-muted-foreground">
          {COURSE_LANG_META[learningLang].flag} {COURSE_LANG_META[learningLang].nativeLabel} → {COURSE_LANG_META[explanationLang].nativeLabel}
        </p>
        <Button type="button" data-testid="walk-toggle" onClick={() => { if (running) { halt(); setPhase("idle"); } else void start(); }}
          className={cn("press mx-auto grid h-36 w-36 place-items-center rounded-full bg-gold text-primary-foreground shadow-glow", phase === "listening" && "animate-pulse-ring")}>
          <span className="grid justify-items-center gap-1 text-sm font-semibold">
            {running ? (phase === "listening" ? <Mic className="h-9 w-9" /> : phase === "asking" ? <Ear className="h-9 w-9" /> : <Footprints className="h-9 w-9" />) : <Play className="h-9 w-9" />}
            {running ? <span className="flex items-center gap-1"><Square className="h-3 w-3" /> {t("შეჩერება")}</span> : phase === "done" ? t("კიდევ ერთხელ") : t("დაწყება")}
          </span>
        </Button>

        {running && task && (
          <div className="mt-6" aria-live="polite">
            <p className="text-xs text-muted-foreground">{i + 1} / {tasks.length} · {task.kind === "sentence" ? t("წინადადება") : t("სიტყვა")}</p>
            <p data-testid="walk-phase" className={cn("mt-1 font-display text-xl font-semibold", phase === "right" && "text-verified", phase === "wrong" && "text-destructive")}>{phaseLabel}</p>
            <p dir="auto" className="mt-3 text-lg">{task.ask}</p>
            {manual && phase === "listening" && <form className="mt-4 grid gap-2" onSubmit={(ev) => { ev.preventDefault(); const resolve = manualAnswer.current; manualAnswer.current = null; resolve?.({ heard: [answer] }); }}><Input dir={wordDir} lang={learningLang} aria-label={t("პასუხი")} value={answer} onChange={(ev) => setAnswer(ev.target.value)} autoFocus /><Button type="submit" disabled={!answer.trim()}>{t("შემოწმება")}</Button></form>}
            {answered && <p dir={wordDir} lang={learningLang} className="mt-2 font-read text-3xl text-gold">{task.expect}</p>}
            {answered && heard && <p className="mt-1 text-sm text-muted-foreground">{t("გავიგონე:")} <span dir={wordDir} lang={learningLang} className="font-read text-lg">{heard}</span></p>}
            {answered && learningLang === "he" && <PhoneticHints text={task.expect} />}
          </div>
        )}
        {phase === "done" && (
          <div className="mt-6" role="status">
            <p className="font-display text-2xl font-semibold">{t("გასეირნება დასრულდა!")}</p>
            <p className="mt-1 text-muted-foreground">{t("სწორი პასუხები:")} <b data-testid="walk-score">{score.right} / {score.total}</b></p>
          </div>
        )}
        {phase === "idle" && !error && <p className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground"><Headphones className="h-4 w-4" /> {t("ერთი გასეირნება — დაახლოებით 8 სიტყვა და რამდენიმე წინადადება.")}</p>}
        {error && <p role="alert" className="mt-6 text-sm text-destructive">{t(error)}</p>}
      </section>

      <section className="mt-4 rounded-3xl glass p-5 text-sm text-muted-foreground">
        <h2 className="font-display text-lg font-semibold text-foreground">{t("როგორ მუშაობს")}</h2>
        <ul className="mt-2 list-disc space-y-1 ps-5">
          <li>{t("ჯერ მოდის შენი ლექსიკონის სიტყვები, რომელთა გამეორების დროც დადგა, შემდეგ — ჩაშენებული სიტყვები.")}</li>
          <li>{t("სწორი პასუხის შემდეგ მოისმენ წინადადებას, სადაც ეს სიტყვა შეგხვდა.")}</li>
          <li>{t("პასუხები შენს გამეორების გრაფიკში ითვლება.")}</li>
          {!hasVoice(VOICE[lang]) && <li>{t("ამ მოწყობილობას ახსნის ენის ხმა არ აქვს: სიტყვას სასწავლო ენაზე მოისმენ და გაიმეორებ, მნიშვნელობა კი ეკრანზე ჩანს.")}</li>}
        </ul>
        {vocab.length === 0 && <Button asChild variant="outline" className="mt-4 rounded-full"><Link to="/read">{t("კითხვაზე გადასვლა")}</Link></Button>}
      </section>
    </>
  );
}
