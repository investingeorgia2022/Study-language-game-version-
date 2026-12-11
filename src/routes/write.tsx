import { translate } from "@/lib/i18n";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Eraser, Eye, EyeOff, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ALEPH_BET, FINALS, LETTER_SAY } from "@/lib/hebrew";
import { useT } from "@/lib/i18n";
import { recordLearningEvent } from "@/lib/intelligence";
import { useActiveProfile } from "@/lib/profiles";
import { earn } from "@/lib/progress";
import { speak } from "@/lib/speech";
import { TRACE_PASS, toMask, traceScore } from "@/lib/tracing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/write")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "ასოების წერა — LinguaVision") },
      { name: "description", content: "Trace Hebrew letters with your finger in print and handwriting, and get a score for each one." },
      { property: "og:title", content: translate(match.context.uiLang, "ასოების წერა — LinguaVision") },
      { property: "og:description", content: "Trace Hebrew print and handwritten letters with your finger and get a score." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WritePage,
});

const SIZE = 300;
const STYLES = [
  { id: "print", label: "ბეჭდური", font: '600 210px "Noto Sans Hebrew"' },
  { id: "hand", label: "ხელნაწერი", font: '210px "Gveret Levin"' },
] as const;
const LETTERS = [...ALEPH_BET.map((l) => l.char), ...FINALS.map(([f]) => f)];

function WritePage() {
  const t = useT();
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{t("ასოების")} <span className="text-gold">{t("წერა თითით")}</span></h1>
      <p className="mt-2 text-muted-foreground">{t("აირჩიე ასო, გამოიყვანე თითით ან მაუსით და შეამოწმე. ქულა ითვლება იმით, რამდენად ემთხვევა შენი ხაზები ასოს ფორმას.")}</p>
      <ClientOnly fallback={<div aria-busy="true" className="mt-6 h-96 rounded-3xl glass" />}><Pad /></ClientOnly>
    </main>
  );
}

function drawLetter(ctx: CanvasRenderingContext2D, letter: string, font: string) {
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.font = font;
  ctx.textAlign = "center";
  const m = ctx.measureText(letter);
  ctx.fillText(letter, SIZE / 2, SIZE / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
}

function Pad() {
  const t = useT();
  const profile = useActiveProfile();
  const [letter, setLetter] = useState(LETTERS[0] ?? "א");
  const [style, setStyle] = useState<(typeof STYLES)[number]["id"]>("print");
  const [hint, setHint] = useState(true);
  const [result, setResult] = useState<{ score: number; coverage: number; accuracy: number } | null>(null);
  const [empty, setEmpty] = useState(true);
  const guide = useRef<HTMLCanvasElement>(null);
  const pad = useRef<HTMLCanvasElement>(null);
  const target = useRef<Uint8Array | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const rewarded = useRef(new Set<string>());
  const font = (STYLES.find((s) => s.id === style) ?? STYLES[0]).font;

  const clear = useCallback(() => {
    pad.current?.getContext("2d")?.clearRect(0, 0, SIZE, SIZE);
    setResult(null); setEmpty(true);
  }, []);

  // Draw the faint guide and keep the letter's shape for scoring, once its font is ready.
  useEffect(() => {
    let off = false;
    clear();
    target.current = null;
    void document.fonts.load(font, letter).then(() => {
      const g = guide.current?.getContext("2d");
      if (off || !g || !guide.current) return;
      const shape = document.createElement("canvas");
      shape.width = SIZE; shape.height = SIZE;
      const sc = shape.getContext("2d");
      if (!sc) return;
      sc.fillStyle = "#000";
      drawLetter(sc, letter, font);
      target.current = toMask(sc.getImageData(0, 0, SIZE, SIZE).data, SIZE, SIZE);
      g.fillStyle = getComputedStyle(guide.current).color;
      drawLetter(g, letter, font);
    });
    return () => { off = true; };
  }, [letter, font, clear]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
  };
  const stroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = pad.current?.getContext("2d");
    if (!ctx || !last.current) return;
    const p = point(e);
    ctx.strokeStyle = getComputedStyle(e.currentTarget).color;
    ctx.lineWidth = 16; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(last.current.x, last.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    last.current = p;
  };
  const check = () => {
    const ctx = pad.current?.getContext("2d");
    if (!ctx || !target.current) return;
    const r = traceScore(target.current, toMask(ctx.getImageData(0, 0, SIZE, SIZE).data, SIZE, SIZE));
    setResult(r);
    const key = `${style}|${letter}`;
    recordLearningEvent({
      profileId: profile.id,
      targetLang: "he",
      skill: "writing",
      eventKind: "attempt",
      source: "write",
      score: r.score,
      passed: r.score >= TRACE_PASS,
      itemId: `trace:${key}`,
      conditions: { mode: "tracing", hintUsed: hint, aiAssisted: false },
      summary: letter,
    });
    if (r.score >= TRACE_PASS && !rewarded.current.has(key)) {
      rewarded.current.add(key);
      earn(profile.id, "write", 5);
      toast.success(t("კარგია! +5 XP"));
    }
  };
  const index = ALEPH_BET.findIndex((l) => l.char === letter);
  const info = ALEPH_BET[index];

  return (
    <div className="mt-6 grid gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
      <div className="order-2 md:order-1">
        <div className="flex flex-wrap gap-2">
          {STYLES.map((s) => (
            <button key={s.id} type="button" aria-pressed={style === s.id} onClick={() => setStyle(s.id)} className={cn("press rounded-full px-4 py-2 text-sm font-medium", style === s.id ? "bg-gold text-primary-foreground shadow-glow" : "glass")}>{t(s.label)}</button>
          ))}
        </div>
        <ul dir="rtl" aria-label={t("ასოები")} className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-9">
          {LETTERS.map((l) => (
            <li key={l}><button type="button" aria-pressed={l === letter} aria-label={`${t("ასო")} ${l}`} onClick={() => setLetter(l)} className={cn("press grid aspect-square w-full place-items-center rounded-2xl text-2xl", style === "hand" ? "font-hand" : "font-read", l === letter ? "bg-gold text-primary-foreground shadow-glow" : "glass hover:border-primary")}>{l}</button></li>
          ))}
        </ul>
        {style === "hand" && <p className="mt-3 text-xs text-muted-foreground">{t("ხელნაწერი ებრაული ასოები ბეჭდურისგან განსხვავდება — ასე წერენ რვეულში.")}</p>}
      </div>

      <section aria-label={t("სახატავი დაფა")} className="order-1 rounded-3xl glass p-4 md:order-2">
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <p className="truncate text-sm text-muted-foreground">{info ? <>{info.name} · {info.sound}</> : t("ბოლოკიდური ფორმა")}</p>
          <div className="flex gap-1">
            {info && <Button size="icon" variant="ghost" className="rounded-full" aria-label={t("ასოს სახელის მოსმენა")} onClick={() => speak(LETTER_SAY[index] ?? letter)}><Volume2 /></Button>}
            <Button size="icon" variant="ghost" className="rounded-full" aria-pressed={hint} aria-label={hint ? t("მინიშნების დამალვა") : t("მინიშნების ჩვენება")} onClick={() => setHint((v) => !v)}>{hint ? <Eye /> : <EyeOff />}</Button>
          </div>
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-2xl border bg-background/50">
          <canvas ref={guide} width={SIZE} height={SIZE} aria-hidden className={cn("absolute inset-0 h-full w-full text-foreground transition-opacity", hint ? "opacity-20" : "opacity-0")} />
          <canvas
            ref={pad} width={SIZE} height={SIZE} data-testid="write-pad" aria-label={`${t("გამოიყვანე ასო")} ${letter}`}
            className="absolute inset-0 h-full w-full cursor-crosshair touch-none text-primary"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = point(e); setEmpty(false); setResult(null); stroke(e); }}
            onPointerMove={stroke}
            onPointerUp={() => { last.current = null; }}
            onPointerCancel={() => { last.current = null; }}
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline" className="rounded-full" disabled={empty} onClick={clear}><Eraser /> {t("გასუფთავება")}</Button>
          <Button className="rounded-full bg-gold" disabled={empty} onClick={check}><Check /> {t("შემოწმება")}</Button>
        </div>
        {result && (
          <div role="status" className={cn("animate-rise mt-3 rounded-2xl p-3 text-sm", result.score >= TRACE_PASS ? "bg-verified/15 text-verified" : "bg-secondary")}>
            <p className="font-semibold">{t("ქულა")}: <span data-testid="write-score">{result.score}</span>%</p>
            <p className="mt-0.5 text-xs opacity-90">
              {result.score >= TRACE_PASS ? t("ასო სწორად გამოიყვანე.") : result.coverage < result.accuracy ? t("ასოს ნაწილი აკლია — გააგრძელე ხაზები ბოლომდე.") : t("ხაზები ასოს ფორმიდან გადის — სცადე უფრო ზუსტად.")}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
