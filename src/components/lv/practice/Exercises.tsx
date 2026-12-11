import { useT } from "@/lib/i18n";
// The four practice exercises. Rendered in the browser only (questions are random).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Eraser, Eye, Mic, RotateCcw, Square, Trophy, Volume2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recordLearningEvent } from "@/lib/intelligence";
import type { DeckCard } from "@/lib/hebrew";
import { makeChoice, makeCloze, scramble, shuffle, similarity } from "@/lib/practice";
import { getActiveProfile } from "@/lib/profiles";
import type { Activity } from "@/lib/progress";
import { canListen, canSpeak, listenOnce } from "@/lib/speech";
import type { Lang } from "@/lib/text";
import { sayWord } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { Confetti } from "./Hud";

export type ExerciseProps = {
  deck: DeckCard[];
  onEarn: (act: Activity, xp: number) => void;
  learningLang?: Lang;
  explanationLang?: Lang;
};
type Ctx = { item: DeckCard; hit: () => void; next: () => void };
const ROUND = 8;
/** A spoken word counts as correct from this similarity score (0–100). */
export const PASS_SCORE = 80;
const VOICE_LOCALE: Record<Lang, string> = { he: "he-IL", en: "en-US", ka: "ka-GE" };
const LANG_DISPLAY: Record<Lang, string> = { ka: "ქართული", en: "English", he: "עברית" };

function Round({ pool, children }: { pool: DeckCard[]; children: (c: Ctx) => ReactNode }) {
  const t = useT();
  const [run, setRun] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` reshuffles for a new round
  const items = useMemo(() => shuffle(pool).slice(0, ROUND), [pool, run]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const item = items[i];
  if (!items.length) return <p className="rounded-2xl bg-secondary p-4 text-sm text-muted-foreground">{t("ამ სავარჯიშოსთვის სიტყვები ჯერ არ არის.")}</p>;
  if (!item) {
    return (
      <div className="animate-rise py-6 text-center">
        {score >= items.length / 2 && <Confetti />}
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gold text-primary-foreground shadow-glow"><Trophy className="h-8 w-8" /></span>
        <h3 className="mt-4 font-display text-2xl font-bold">{t("რაუნდი დასრულდა!")}</h3>
        <p className="mt-1 text-muted-foreground">{t("სწორი პასუხები:")} <b className="text-foreground" data-testid="round-score">{score} / {items.length}</b></p>
        <Button className="mt-5 rounded-full bg-gold" onClick={() => { setRun((n) => n + 1); setI(0); setScore(0); }}><RotateCcw /> {t("ახალი რაუნდი")}</Button>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${(i / items.length) * 100}%` }} /></div>
        <span className="shrink-0 text-xs text-muted-foreground">{i + 1} / {items.length}</span>
      </div>
      <div key={`${run}-${i}`} className="animate-rise">{children({ item, hit: () => setScore((n) => n + 1), next: () => setI((n) => n + 1) })}</div>
    </div>
  );
}

function SpeakBtn({ text, lang = "he-IL", label }: { text: string; lang?: string; label?: string }) {
  const t = useT();
  label ??= t("მოსმენა");
  if (!canSpeak()) return null;
  return <Button type="button" size="icon" variant="ghost" className="rounded-full" aria-label={label} onClick={() => void sayWord(text, lang)}><Volume2 /></Button>;
}
function Verdict({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <p role="status" className={cn("mt-4 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium", ok ? "bg-verified/15 text-verified" : "bg-destructive/15 text-destructive")}>
      {ok ? <Check className="h-4 w-4 shrink-0" /> : <X className="h-4 w-4 shrink-0" />} <span className="min-w-0">{children}</span>
    </p>
  );
}
function NextBtn({ onClick }: { onClick: () => void }) {
  const t = useT();
  return <Button className="mt-4 w-full rounded-full bg-gold sm:w-auto" onClick={onClick}>{t("შემდეგი")} <ArrowRight className="rtl:-scale-x-100" /></Button>;
}
function optionClass(picked: string | null, option: string, answer: string) {
  return cn(
    "press rounded-2xl border px-4 py-3.5 text-center text-lg font-medium transition-colors",
    !picked && "luxury-surface hover:border-primary/50 hover:bg-secondary/80",
    picked && option === answer && "animate-pop border-verified bg-verified/15 text-verified",
    picked && option === picked && option !== answer && "animate-shake border-destructive bg-destructive/15 text-destructive",
    picked && option !== answer && option !== picked && "luxury-surface opacity-50",
  );
}

// ---- 1. Quiz: four possible answers ----
export function Quiz({ deck, onEarn, learningLang = "he", explanationLang = "ka" }: ExerciseProps) {
  const t = useT();
  const [reverse, setReverse] = useState(false);
  const cards = useMemo(() => deck.map((c) => ({ word: c.pointed, meaning: c.meaning })), [deck]);
  const forwardLabel =
    learningLang === "he" && explanationLang === "ka"
      ? t("עברית → ქართული")
      : `${t(LANG_DISPLAY[learningLang])} → ${t(LANG_DISPLAY[explanationLang])}`;
  const reverseLabel =
    learningLang === "he" && explanationLang === "ka"
      ? t("ქართული → עברית")
      : `${t(LANG_DISPLAY[explanationLang])} → ${t(LANG_DISPLAY[learningLang])}`;
  return (
    <div>
      <div className="mb-4 inline-flex rounded-full border border-border/70 bg-background-alt/80 p-1 text-sm">
        {[false, true].map((r) => (
          <button key={String(r)} type="button" aria-pressed={reverse === r} onClick={() => setReverse(r)} className={cn("rounded-full px-3.5 py-1.5 transition-colors", reverse === r ? "bg-gold text-primary-foreground shadow-glow" : "text-muted-foreground hover:text-foreground")}>
            {r ? reverseLabel : forwardLabel}
          </button>
        ))}
      </div>
      <Round pool={deck}>{(c) => <QuizCard key={String(reverse)} {...c} cards={cards} reverse={reverse} learningLang={learningLang} onEarn={onEarn} />}</Round>
    </div>
  );
}
function QuizCard({ item, hit, next, cards, reverse, learningLang, onEarn }: Ctx & { cards: { word: string; meaning: string }[]; reverse: boolean; learningLang: Lang; onEarn: ExerciseProps["onEarn"] }) {
  const t = useT();
  const [q] = useState(() => makeChoice({ word: item.pointed, meaning: item.meaning }, cards, reverse));
  const [picked, setPicked] = useState<string | null>(null);
  const startedAt = useRef(Date.now());
  const wordDir = learningLang === "he" ? "rtl" : "ltr";
  const reverseQuestion =
    learningLang === "he"
      ? t("რომელია ეს სიტყვა ებრაულად?")
      : learningLang === "en"
        ? t("რომელია ეს სიტყვა ინგლისურად?")
        : t("რომელია ეს სიტყვა ქართულად?");
  const pick = (o: string) => {
    if (picked) return;
    setPicked(o);
    const ok = o === q.answer;
    if (ok) hit();
    onEarn("quiz", ok ? 10 : 0);
    recordLearningEvent({
      profileId: getActiveProfile().id,
      targetLang: learningLang,
      skill: "vocabulary",
      eventKind: "attempt",
      source: "practice",
      score: ok ? 100 : 0,
      passed: ok,
      itemId: `quiz:${item.word}`,
      conditions: {
        mode: reverse ? "recall" : "recognition",
        durationMs: Date.now() - startedAt.current,
        hintUsed: false,
        retries: 0,
        aiAssisted: false,
      },
      summary: item.word,
    });
  };
  return (
    <div>
      <p className="text-sm text-muted-foreground">{reverse ? reverseQuestion : t("რას ნიშნავს ეს სიტყვა?")}</p>
      <div className="mt-2 flex items-center justify-center gap-2 py-4">
        <p dir={reverse ? "auto" : wordDir} data-testid="quiz-prompt" className={cn("text-center font-bold", reverse ? "text-3xl" : learningLang === "he" ? "font-read text-6xl" : "font-read text-4xl sm:text-5xl")}>{q.prompt}</p>
        {!reverse && <SpeakBtn text={item.word} lang={VOICE_LOCALE[learningLang]} />}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {q.options.map((o) => (
          <button key={o} type="button" dir={reverse ? wordDir : "auto"} disabled={picked !== null} aria-label={o} data-correct={o === q.answer} onClick={() => pick(o)} className={cn(optionClass(picked, o, q.answer), reverse && (learningLang === "he" ? "font-read text-3xl" : "font-read text-2xl"))}>{o}</button>
        ))}
      </div>
      {picked && <Verdict ok={picked === q.answer}>{picked === q.answer ? t("სწორია! +10 XP") : <>{t("სწორი პასუხი:")} <b dir="auto">{q.answer}</b></>}</Verdict>}
      {picked && <NextBtn onClick={next} />}
    </div>
  );
}

// ---- 2. Word scramble ----
export function Scramble({ deck, onEarn, learningLang = "he" }: ExerciseProps) {
  return <Round pool={deck}>{(c) => <ScrambleCard {...c} learningLang={learningLang} onEarn={onEarn} />}</Round>;
}
function ScrambleCard({ item, hit, next, learningLang, onEarn }: Ctx & { learningLang: Lang; onEarn: ExerciseProps["onEarn"] }) {
  const t = useT();
  const [tiles] = useState(() => scramble(item.word));
  const [order, setOrder] = useState<number[]>([]);
  const [state, setState] = useState<"play" | "ok" | "bad" | "shown">("play");
  const retries = useRef(0);
  const startedAt = useRef(Date.now());
  const wordDir = learningLang === "he" ? "rtl" : "ltr";
  const place = (i: number) => {
    if (state !== "play" || order.includes(i)) return;
    const nextOrder = [...order, i];
    setOrder(nextOrder);
    if (nextOrder.length < tiles.length) return;
    if (nextOrder.map((n) => tiles[n]).join("") === item.word) {
      setState("ok");
      hit();
      onEarn("scramble", 15);
      recordLearningEvent({
        profileId: getActiveProfile().id,
        targetLang: learningLang,
        skill: "vocabulary",
        eventKind: "attempt",
        source: "practice",
        score: retries.current > 0 ? 75 : 100,
        passed: true,
        itemId: `scramble:${item.word}`,
        conditions: {
          mode: "scramble",
          retries: retries.current,
          durationMs: Date.now() - startedAt.current,
          hintUsed: false,
          aiAssisted: false,
        },
        summary: item.word,
      });
    } else {
      retries.current += 1;
      setState("bad");
      recordLearningEvent({
        profileId: getActiveProfile().id,
        targetLang: learningLang,
        skill: "vocabulary",
        eventKind: "attempt",
        source: "practice",
        score: 0,
        passed: false,
        itemId: `scramble:${item.word}`,
        conditions: {
          mode: "scramble",
          retries: retries.current,
          durationMs: Date.now() - startedAt.current,
          hintUsed: false,
          aiAssisted: false,
        },
        summary: item.word,
      });
    }
  };
  const clear = () => { setOrder([]); setState("play"); };
  const revealAnswer = () => {
    setState("shown");
    recordLearningEvent({
      profileId: getActiveProfile().id,
      targetLang: learningLang,
      skill: "vocabulary",
      eventKind: "attempt",
      source: "practice",
      score: 20,
      passed: false,
      itemId: `scramble:${item.word}`,
      conditions: { mode: "scramble", hintUsed: true, retries: retries.current, aiAssisted: false },
      summary: item.word,
    });
  };
  const finished = state === "ok" || state === "shown";
  return (
    <div>
      <p className="text-sm text-muted-foreground">
        {learningLang === "he"
          ? t("ააწყვე ებრაული სიტყვა ასოებისგან (მარჯვნიდან მარცხნივ):")
          : t("ააწყვე სიტყვა ასოებისგან:")}
      </p>
      <p className="mt-2 text-center text-2xl font-bold">{item.meaning}</p>
      <div dir={wordDir} data-testid="scramble-answer" className={cn("mt-5 flex min-h-16 flex-wrap items-center justify-center gap-2 rounded-2xl border border-dashed border-border/80 bg-background-alt/60 p-3", state === "ok" && "animate-pop border-verified bg-verified/10", state === "bad" && "animate-shake border-destructive bg-destructive/10")}>
        {state === "shown"
          ? <span className="font-read text-4xl">{item.pointed}</span>
          : order.map((n, pos) => (
            <button key={n} type="button" disabled={state !== "play"} aria-label={`${t("ამოღება")}: ${tiles[n]}`} onClick={() => setOrder(order.filter((_, p) => p !== pos))} className="press grid h-12 w-12 place-items-center rounded-xl bg-gold font-read text-3xl text-primary-foreground shadow-glow">{tiles[n]}</button>
          ))}
        {state === "play" && order.length === 0 && <span className="text-sm text-muted-foreground">{t("დააჭირე ასოებს")}</span>}
      </div>
      <div dir={wordDir} className="mt-4 flex flex-wrap justify-center gap-2">
        {tiles.map((ch, i) => (
          <button key={i} type="button" data-testid="tile" data-letter={ch} disabled={order.includes(i) || state !== "play"} onClick={() => place(i)} className="press grid h-14 w-14 place-items-center rounded-2xl luxury-surface font-read text-4xl hover:border-primary/40 disabled:opacity-25">{ch}</button>
        ))}
      </div>
      {state === "ok" && <Verdict ok>{t("სწორია! +15 XP —")} <span dir={wordDir} className="font-read text-lg">{item.pointed}</span></Verdict>}
      {state === "bad" && <Verdict ok={false}>{t("ჯერ არა — სცადე ხელახლა.")}</Verdict>}
      <div className="mt-4 flex flex-wrap gap-2">
        {!finished && <Button variant="outline" className="rounded-full" onClick={clear} disabled={order.length === 0}><Eraser /> {t("გასუფთავება")}</Button>}
        {!finished && <Button variant="ghost" className="rounded-full" onClick={revealAnswer}><Eye /> {t("პასუხის ჩვენება")}</Button>}
        {finished && <SpeakBtn text={item.word} lang={VOICE_LOCALE[learningLang]} />}
        {finished && <Button className="rounded-full bg-gold" onClick={next}>{t("შემდეგი")} <ArrowRight className="rtl:-scale-x-100" /></Button>}
      </div>
    </div>
  );
}

// ---- 3. Cloze: the missing word in a sentence ----
export function Cloze({ deck, onEarn, learningLang = "he" }: ExerciseProps) {
  const pool = useMemo(() => deck.filter((c) => makeCloze(c) !== null), [deck]);
  const cards = useMemo(() => pool.map((c) => ({ word: c.word, meaning: c.meaning })), [pool]);
  return <Round pool={pool}>{(c) => <ClozeCard {...c} cards={cards} learningLang={learningLang} onEarn={onEarn} />}</Round>;
}
function ClozeCard({ item, hit, next, cards, learningLang, onEarn }: Ctx & { cards: { word: string; meaning: string }[]; learningLang: Lang; onEarn: ExerciseProps["onEarn"] }) {
  const t = useT();
  const [q] = useState(() => makeChoice({ word: item.word, meaning: item.meaning }, cards, true));
  const [picked, setPicked] = useState<string | null>(null);
  const startedAt = useRef(Date.now());
  const gap = makeCloze(item);
  if (!gap) return null;
  const wordDir = learningLang === "he" ? "rtl" : "ltr";
  const pick = (o: string) => {
    if (picked) return;
    setPicked(o);
    const ok = o === q.answer;
    if (ok) hit();
    onEarn("cloze", ok ? 10 : 0);
    recordLearningEvent({
      profileId: getActiveProfile().id,
      targetLang: learningLang,
      skill: "grammar",
      eventKind: "transfer",
      source: "practice",
      score: ok ? 100 : 0,
      passed: ok,
      itemId: `cloze:${item.word}`,
      conditions: {
        mode: "cloze",
        novelContext: true,
        durationMs: Date.now() - startedAt.current,
        hintUsed: false,
        retries: 0,
        aiAssisted: false,
      },
      summary: item.word,
    });
  };
  return (
    <div>
      <p className="text-sm text-muted-foreground">{t("რომელი სიტყვა აკლია წინადადებას?")}</p>
      <p dir={wordDir} data-testid="cloze-sentence" className={cn("mt-4 text-center font-read leading-relaxed", learningLang === "he" ? "text-3xl md:text-4xl" : "text-2xl md:text-3xl")}>
        {gap.before}
        <span className={cn("mx-1 inline-block min-w-20 rounded-lg border-b-2 px-2", picked === q.answer ? "animate-pop border-verified text-verified" : "border-primary text-primary")}>{picked ? q.answer : "\u00A0"}</span>
        {gap.after}
      </p>
      {item.exampleKa && <p className="mt-2 text-center text-muted-foreground">{item.exampleKa}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        {q.options.map((o) => (
          <button key={o} type="button" dir={wordDir} disabled={picked !== null} data-correct={o === q.answer} onClick={() => pick(o)} className={cn(optionClass(picked, o, q.answer), "font-read text-2xl")}>{o}</button>
        ))}
      </div>
      {picked && <Verdict ok={picked === q.answer}>{picked === q.answer ? t("სწორია! +10 XP") : <>{t("სწორი სიტყვა:")} <b dir={wordDir} className="font-read text-lg">{q.answer}</b> — {item.meaning}</>}</Verdict>}
      {picked && <NextBtn onClick={next} />}
    </div>
  );
}

// ---- 4. Pronunciation trainer ----
const MIC_ERRORS: Record<string, string> = {
  "not-allowed": "მიკროფონზე წვდომა არ არის ნებადართული. ჩართე ბრაუზერის პარამეტრებში.",
  "service-not-allowed": "მიკროფონზე წვდომა არ არის ნებადართული. ჩართე ბრაუზერის პარამეტრებში.",
  "no-speech": "ხმა ვერ გავიგე — სცადე ხელახლა, უფრო ახლოს მიკროფონთან.",
  "audio-capture": "მიკროფონი ვერ მოიძებნა.",
  network: "ხმის ამოცნობას ინტერნეტი სჭირდება.",
};
export function Pronounce({ deck, onEarn, learningLang = "he" }: ExerciseProps) {
  const t = useT();
  if (!canListen()) {
    return <p className="rounded-2xl bg-secondary p-4 text-sm">{t("ეს ბრაუზერი ხმის ამოცნობას არ უჭერს მხარს. გამოთქმის ტრენერი მუშაობს Chrome-ში, Edge-სა და Safari-ში.")}</p>;
  }
  return (
    <div>
      <Round pool={deck}>{(c) => <PronounceCard {...c} learningLang={learningLang} onEarn={onEarn} />}</Round>
      <p className="mt-4 text-xs text-muted-foreground">{t("ხმას ამუშავებს შენი ბრაუზერის ხმის ამოცნობის სერვისი; ჩანაწერს LinguaVision არ ინახავს.")}</p>
    </div>
  );
}
function PronounceCard({ item, hit, next, learningLang, onEarn }: Ctx & { learningLang: Lang; onEarn: ExerciseProps["onEarn"] }) {
  const t = useT();
  const [listening, setListening] = useState(false);
  const [result, setResult] = useState<{ score: number; heard: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const passed = useRef(false);
  const wordDir = learningLang === "he" ? "rtl" : "ltr";
  const locale = VOICE_LOCALE[learningLang];
  useEffect(() => () => stop.current?.(), []);
  const start = () => {
    setError(null); setResult(null); setListening(true);
    stop.current = listenOnce(locale, (r) => {
      setListening(false);
      if ("error" in r) { if (r.error !== "aborted") setError(t(MIC_ERRORS[r.error] ?? "ხმის ამოცნობა ვერ მოხერხდა. სცადე ხელახლა.")); return; }
      const best = r.heard.map((heard) => ({ heard, score: similarity(heard, item.word) })).sort((a, b) => b.score - a.score)[0];
      if (!best) return;
      setResult(best);
      if (best.score >= PASS_SCORE && !passed.current) { passed.current = true; hit(); onEarn("pronounce", 10); }
      recordLearningEvent({
        profileId: getActiveProfile().id,
        targetLang: learningLang,
        skill: "speaking",
        eventKind: "attempt",
        source: "practice",
        score: best.score,
        passed: best.score >= PASS_SCORE,
        itemId: `speak:${item.word}`,
        conditions: { transcriptOnly: true, aiAssisted: false, mode: "recall" },
        summary: item.word,
      });
    });
  };
  const cancel = () => { stop.current?.(); setListening(false); };
  return (
    <div className="text-center">
      <p className="text-sm text-muted-foreground">{t("წაიკითხე სიტყვა ხმამაღლა:")}</p>
      <div className="mt-2 flex items-center justify-center gap-2">
        <p dir={wordDir} className={cn("font-read font-bold", learningLang === "he" ? "text-6xl" : "text-4xl sm:text-5xl")}>{item.pointed}</p>
        <SpeakBtn text={item.word} lang={locale} label={t("ნიმუშის მოსმენა")} />
      </div>
      <p className="mt-1 text-muted-foreground">{item.meaning}</p>
      <button type="button" onClick={listening ? cancel : start} aria-label={listening ? t("შეჩერება") : t("ჩაწერის დაწყება")} className={cn("press mx-auto mt-6 grid h-20 w-20 place-items-center rounded-full bg-gold text-primary-foreground shadow-glow", listening && "animate-pulse-ring")}>
        {listening ? <Square className="h-7 w-7" /> : <Mic className="h-8 w-8" />}
      </button>
      <p className="mt-2 text-sm text-muted-foreground">{listening ? t("გისმენ…") : t("დააჭირე და ილაპარაკე")}</p>
      {result && (
        <div className="mx-auto mt-4 max-w-sm">
          <div className="flex items-center justify-between text-sm"><span>{t("სიზუსტე")}</span><b data-testid="pron-score">{result.score}%</b></div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-secondary"><div className={cn("h-full rounded-full transition-[width] duration-500", result.score >= PASS_SCORE ? "bg-verified" : "bg-gold")} style={{ width: `${result.score}%` }} /></div>
          <p className="mt-2 text-sm text-muted-foreground">{t("გავიგე:")} <span dir={wordDir} className="font-read text-lg text-foreground">{result.heard}</span></p>
          <Verdict ok={result.score >= PASS_SCORE}>{result.score >= PASS_SCORE ? t("შესანიშნავია! +10 XP") : result.score >= 50 ? t("თითქმის — მოუსმინე ნიმუშს და სცადე კიდევ.") : t("ჯერ არ ემთხვევა — მოუსმინე ნიმუშს და სცადე ხელახლა.")}</Verdict>
        </div>
      )}
      {error && <p role="alert" className="mx-auto mt-4 max-w-sm rounded-2xl bg-destructive/15 px-4 py-2.5 text-sm text-destructive">{error}</p>}
      <NextBtn onClick={next} />
    </div>
  );
}
