// Interactive 3-mode animated practice game suite:
// 1. Cosmic Word Hunt (canvas starfield + animated drifting planet orbs + particle bursts)
// 2. Timed Arcade Match & Sentence Sprint (pair matching laser links + timed letter scramble sprint)
// 3. Animated Root Tree Builder (animated SVG root & blooming branch leaves across Hebrew shoresh families)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Flame,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Timer,
  TreeDeciduous,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ROOTS, rootLabel, type DeckCard, type RootFamily } from "@/lib/hebrew";
import { useT } from "@/lib/i18n";
import { makeChoice, scramble, shuffle } from "@/lib/practice";
import type { Activity } from "@/lib/progress";
import { canSpeak } from "@/lib/speech";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";
import { sayWord } from "@/lib/voice";
import { Confetti } from "./Hud";

export type ArcadeMode = "cosmic" | "sprint" | "roots_tree";
export type ArcadeSpeed = "calm" | "standard" | "turbo";
export type ArcadeDirection = "learn_to_explain" | "explain_to_learn";
type GameScreen = "menu" | "playing" | "paused" | "summary";

type Props = {
  deck: DeckCard[];
  onEarn: (act: Activity, xp: number) => void;
  learningLang?: Lang;
  explanationLang?: Lang;
};

const VOICE_LOCALE: Record<Lang, string> = { he: "he-IL", en: "en-US", ka: "ka-GE" };

const SPEED_CONFIG: Record<ArcadeSpeed, { cosmicSecs: number; sprintSecs: number; orbSpeed: number; bonus: number }> = {
  calm: { cosmicSecs: 18, sprintSecs: 24, orbSpeed: 0.55, bonus: 0 },
  standard: { cosmicSecs: 12, sprintSecs: 16, orbSpeed: 1, bonus: 5 },
  turbo: { cosmicSecs: 8, sprintSecs: 11, orbSpeed: 1.55, bonus: 12 },
};

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function playSynthTone(kind: "hit" | "miss" | "win", enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes =
      kind === "win"
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === "hit"
          ? [587.33, 880]
          : [220, 174.61];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "miss" ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      gain.gain.setValueAtTime(0.08, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.17);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context restrictions
  }
}

function shortenLabel(text: string, max = 20): string {
  const clean = text.split(";")[0]?.trim() || text.trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

// ---- Mode 1: Cosmic Word Hunt ----

type OrbNode = {
  id: string;
  label: string;
  isCorrect: boolean;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  phase: number;
  rx: number;
  ry: number;
};

type BurstParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
};

function CosmicHuntRound({
  deck,
  speed,
  direction,
  soundEnabled,
  paused,
  reducedMotion,
  learningLang,
  onHit,
  onMiss,
  onFinish,
}: {
  deck: DeckCard[];
  speed: ArcadeSpeed;
  direction: ArcadeDirection;
  soundEnabled: boolean;
  paused: boolean;
  reducedMotion: boolean;
  learningLang: Lang;
  onHit: (xpGain: number) => void;
  onMiss: () => void;
  onFinish: () => void;
}) {
  const t = useT();
  const cfg = SPEED_CONFIG[speed];
  const questions = useMemo(() => shuffle(deck).slice(0, Math.min(6, deck.length)), [deck]);
  const cards = useMemo(() => deck.map((c) => ({ word: c.pointed, meaning: c.meaning })), [deck]);

  const [qIdx, setQIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(cfg.cosmicSecs);
  const [feedback, setFeedback] = useState<{ orbId: string; ok: boolean } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const elapsedRef = useRef(0);

  const currentItem = questions[qIdx];
  const reverse = direction === "explain_to_learn";

  const choice = useMemo(() => {
    if (!currentItem) return null;
    return makeChoice({ word: currentItem.pointed, meaning: currentItem.meaning }, cards, reverse);
  }, [cards, currentItem, reverse]);

  const initialOrbs = useMemo<OrbNode[]>(() => {
    if (!choice) return [];
    const anchors = [
      { x: 155, y: 105 },
      { x: 485, y: 105 },
      { x: 175, y: 225 },
      { x: 465, y: 225 },
    ];
    return choice.options.map((opt, idx) => {
      const a = anchors[idx % anchors.length]!;
      return {
        id: `${qIdx}-${idx}`,
        label: opt,
        isCorrect: opt === choice.answer,
        baseX: a.x,
        baseY: a.y,
        x: a.x,
        y: a.y,
        phase: idx * 1.45,
        rx: 28 + (idx % 2) * 14,
        ry: 16 + (idx % 3) * 8,
      };
    });
  }, [choice, qIdx]);

  const [orbs, setOrbs] = useState<OrbNode[]>(initialOrbs);

  useEffect(() => {
    setOrbs(initialOrbs);
    setTimeLeft(cfg.cosmicSecs);
    setFeedback(null);
  }, [initialOrbs, cfg.cosmicSecs]);

  // Countdown timer (ticks only while active)
  useEffect(() => {
    if (paused || !currentItem || feedback?.ok) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          onMiss();
          playSynthTone("miss", soundEnabled);
          setQIdx((q) => {
            if (q + 1 >= questions.length) {
              onFinish();
              return q;
            }
            return q + 1;
          });
          return cfg.cosmicSecs;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [cfg.cosmicSecs, currentItem, feedback?.ok, onFinish, onMiss, paused, questions.length, soundEnabled]);

  // Animated starfield + particle burst canvas + gentle orb orbital motion
  useEffect(() => {
    if (paused) return;
    let rafId = 0;
    let lastTs = performance.now();

    const stars = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 97) % 620) + 10,
      y: ((i * 53) % 280) + 10,
      r: (i % 3) * 0.65 + 0.8,
      twinkle: i * 0.7,
    }));

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      elapsedRef.current += dt;

      if (!reducedMotion) {
        const tSec = elapsedRef.current * cfg.orbSpeed;
        setOrbs((prev) =>
          prev.map((orb) => ({
            ...orb,
            x: Math.max(76, Math.min(564, orb.baseX + Math.cos(tSec * 1.15 + orb.phase) * orb.rx)),
            y: Math.max(60, Math.min(244, orb.baseY + Math.sin(tSec * 1.45 + orb.phase) * orb.ry)),
          })),
        );
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext?.("2d");
      if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (const s of stars) {
          const alpha = 0.25 + 0.55 * Math.abs(Math.sin(elapsedRef.current * 1.3 + s.twinkle));
          ctx.fillStyle = `rgba(247, 217, 140, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        const nextParticles: BurstParticle[] = [];
        for (const p of particlesRef.current) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt * 1.9;
          if (p.life > 0) {
            nextParticles.push(p);
            ctx.fillStyle = p.color;
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
        particlesRef.current = nextParticles;
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [cfg.orbSpeed, paused, reducedMotion]);

  const spawnBurst = (x: number, y: number, color: string) => {
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16;
      const spd = 48 + (i % 4) * 26;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        color,
      });
    }
  };

  const handleOrbClick = (orb: OrbNode) => {
    if (paused || feedback?.ok) return;
    if (orb.isCorrect) {
      setFeedback({ orbId: orb.id, ok: true });
      spawnBurst(orb.x, orb.y, "#F7D98C");
      playSynthTone("hit", soundEnabled);
      onHit(10 + cfg.bonus);
      window.setTimeout(() => {
        if (qIdx + 1 >= questions.length) {
          onFinish();
        } else {
          setQIdx((q) => q + 1);
        }
      }, 420);
    } else {
      setFeedback({ orbId: orb.id, ok: false });
      spawnBurst(orb.x, orb.y, "#F87171");
      playSynthTone("miss", soundEnabled);
      onMiss();
    }
  };

  if (!currentItem || !choice) {
    return (
      <p className="rounded-2xl bg-secondary p-4 text-sm text-muted-foreground">
        {t("ამ სავარჯიშოსთვის სიტყვები ჯერ არ არის.")}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl luxury-surface px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t("დაიჭირე სწორი მნიშვნელობა ორბიტაზე:")}</p>
          <div className="mt-1 flex items-center gap-2">
            <span
              dir={reverse ? "auto" : learningLang === "he" ? "rtl" : "ltr"}
              data-testid="cosmic-prompt"
              className="font-read text-2xl font-bold text-foreground sm:text-3xl"
            >
              {choice.prompt}
            </span>
            {!reverse && canSpeak() && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={t("მოსმენა")}
                onClick={() => void sayWord(currentItem.word, VOICE_LOCALE[learningLang])}
                className="h-8 w-8 rounded-full"
              >
                <Volume2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs font-medium">
          <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-primary">
            {qIdx + 1} / {questions.length}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-3 py-1",
              timeLeft <= 4
                ? "border-destructive/50 bg-destructive/15 text-destructive"
                : "border-border bg-background/70 text-foreground",
            )}
          >
            <Timer className="h-3.5 w-3.5" />
            {timeLeft}s
          </span>
        </div>
      </div>

      {/* Cosmic Canvas + Interactive SVG Orbs */}
      <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-[radial-gradient(circle_at_50%_40%,#162b57_0%,#091228_66%,#050914_100%)] shadow-[0_22px_50px_-20px_rgba(6,12,30,0.85)]">
        <canvas
          ref={canvasRef}
          width={640}
          height={300}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <svg viewBox="0 0 640 300" className="relative z-10 block h-64 w-full sm:h-72">
          <defs>
            <radialGradient id="cosmicOrbGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#26407A" />
              <stop offset="100%" stopColor="#0E1B3A" />
            </radialGradient>
            <radialGradient id="cosmicOrbOk" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#14532D" />
            </radialGradient>
            <radialGradient id="cosmicOrbBad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </radialGradient>
          </defs>

          <ellipse
            cx="320"
            cy="150"
            rx="245"
            ry="105"
            fill="none"
            stroke="#F7D98C"
            strokeOpacity="0.22"
            strokeDasharray="6 6"
          />
          <ellipse
            cx="320"
            cy="150"
            rx="160"
            ry="72"
            fill="none"
            stroke="#93C5FD"
            strokeOpacity="0.16"
          />

          {orbs.map((orb) => {
            const isPicked = feedback?.orbId === orb.id;
            const fillUrl = isPicked
              ? feedback.ok
                ? "url(#cosmicOrbOk)"
                : "url(#cosmicOrbBad)"
              : "url(#cosmicOrbGrad)";
            const strokeCol = isPicked
              ? feedback.ok
                ? "#4ADE80"
                : "#FCA5A5"
              : "#F7D98C";
            return (
              <g
                key={orb.id}
                role="button"
                tabIndex={0}
                aria-label={orb.label}
                data-orb-correct={orb.isCorrect ? "true" : "false"}
                transform={`translate(${orb.x.toFixed(1)}, ${orb.y.toFixed(1)})`}
                onClick={() => handleOrbClick(orb)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleOrbClick(orb);
                  }
                }}
                className="cursor-pointer select-none focus:outline-none"
              >
                <circle
                  r="52"
                  fill={fillUrl}
                  stroke={strokeCol}
                  strokeOpacity={isPicked ? "0.95" : "0.62"}
                  strokeWidth={isPicked ? "2.8" : "1.8"}
                />
                <text
                  x="0"
                  y="0"
                  fill="#F8FAFC"
                  fontSize="13.5"
                  fontWeight="600"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {shortenLabel(orb.label, 18)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// ---- Mode 2: Timed Arcade Match & Sentence Sprint ----

function TimedSprintRound({
  deck,
  speed,
  direction,
  soundEnabled,
  paused,
  learningLang,
  onHit,
  onMiss,
  onFinish,
}: {
  deck: DeckCard[];
  speed: ArcadeSpeed;
  direction: ArcadeDirection;
  soundEnabled: boolean;
  paused: boolean;
  learningLang: Lang;
  onHit: (xpGain: number) => void;
  onMiss: () => void;
  onFinish: () => void;
}) {
  const t = useT();
  const cfg = SPEED_CONFIG[speed];
  const roundPool = useMemo(() => shuffle(deck).slice(0, Math.min(8, deck.length)), [deck]);

  // 4 rounds alternating: 0 & 2 = Pair Match (3 pairs), 1 & 3 = Scramble Sprint
  const totalStages = roundPool.length >= 3 ? 4 : 2;
  const [stageIdx, setStageIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(cfg.sprintSecs);

  const isMatchStage = stageIdx % 2 === 0 && roundPool.length >= 3;
  const matchItems = useMemo(() => {
    const start = (stageIdx === 0 ? 0 : 3) % roundPool.length;
    const picked: DeckCard[] = [];
    for (let i = 0; i < Math.min(3, roundPool.length); i++) {
      picked.push(roundPool[(start + i) % roundPool.length]!);
    }
    return picked;
  }, [roundPool, stageIdx]);
  const rightChoices = useMemo(() => shuffle(matchItems), [matchItems]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedWords, setMatchedWords] = useState<string[]>([]);

  const sprintCard = roundPool[(stageIdx * 2 + 1) % roundPool.length] ?? roundPool[0];
  const [tiles, setTiles] = useState<string[]>([]);
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);

  useEffect(() => {
    setSelectedLeft(null);
    setMatchedWords([]);
    setPickedIndices([]);
    setTimeLeft(cfg.sprintSecs);
    if (sprintCard) {
      setTiles(scramble(sprintCard.word));
    }
  }, [cfg.sprintSecs, sprintCard, stageIdx]);

  const advanceStage = useCallback(() => {
    if (stageIdx + 1 >= totalStages) {
      onFinish();
    } else {
      setStageIdx((s) => s + 1);
    }
  }, [onFinish, stageIdx, totalStages]);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          onMiss();
          playSynthTone("miss", soundEnabled);
          advanceStage();
          return cfg.sprintSecs;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [advanceStage, cfg.sprintSecs, onMiss, paused, soundEnabled]);

  const handlePairRight = (rightCard: DeckCard) => {
    if (paused || !selectedLeft || matchedWords.includes(rightCard.word)) return;
    if (selectedLeft === rightCard.word) {
      const nextMatched = [...matchedWords, rightCard.word];
      setMatchedWords(nextMatched);
      setSelectedLeft(null);
      playSynthTone("hit", soundEnabled);
      onHit(10 + cfg.bonus);
      if (nextMatched.length >= matchItems.length) {
        window.setTimeout(advanceStage, 380);
      }
    } else {
      setSelectedLeft(null);
      playSynthTone("miss", soundEnabled);
      onMiss();
    }
  };

  const handleTilePick = (idx: number) => {
    if (paused || !sprintCard || pickedIndices.includes(idx)) return;
    const next = [...pickedIndices, idx];
    setPickedIndices(next);
    if (next.length < tiles.length) return;
    const built = next.map((i) => tiles[i]).join("");
    if (built === sprintCard.word) {
      playSynthTone("hit", soundEnabled);
      onHit(15 + cfg.bonus);
      window.setTimeout(advanceStage, 380);
    } else {
      playSynthTone("miss", soundEnabled);
      onMiss();
      setPickedIndices([]);
    }
  };

  if (!roundPool.length || !sprintCard) {
    return (
      <p className="rounded-2xl bg-secondary p-4 text-sm text-muted-foreground">
        {t("ამ სავარჯიშოსთვის სიტყვები ჯერ არ არის.")}
      </p>
    );
  }

  const wordDir = learningLang === "he" ? "rtl" : "ltr";
  const pct = Math.max(0, Math.min(100, (timeLeft / cfg.sprintSecs) * 100));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl luxury-surface px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
          {isMatchStage ? t("წყვილების სწრაფი დაკავშირება") : t("სიტყვის სპრინტი")} · {stageIdx + 1}/{totalStages}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold",
            timeLeft <= 4
              ? "border-destructive/50 bg-destructive/15 text-destructive"
              : "border-border bg-background/70 text-foreground",
          )}
        >
          <Zap className="h-3.5 w-3.5 text-primary" />
          {timeLeft}s
        </span>
      </div>

      {/* Timer bar */}
      <svg
        viewBox="0 0 100 4"
        preserveAspectRatio="none"
        aria-label={`${timeLeft}s`}
        className="block h-2 w-full overflow-hidden rounded-full bg-secondary"
      >
        <rect
          x="0"
          y="0"
          width={pct}
          height="4"
          rx="2"
          className={cn("transition-all duration-300", timeLeft <= 4 ? "fill-destructive" : "fill-primary")}
        />
      </svg>

      {isMatchStage ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          <div className="space-y-2.5">
            {matchItems.map((card) => {
              const isMatched = matchedWords.includes(card.word);
              const isSelected = selectedLeft === card.word;
              const text = direction === "explain_to_learn" ? card.meaning : card.pointed;
              return (
                <button
                  key={card.word}
                  type="button"
                  disabled={isMatched || paused}
                  dir={direction === "explain_to_learn" ? "auto" : wordDir}
                  onClick={() => setSelectedLeft(card.word)}
                  className={cn(
                    "press w-full rounded-2xl border px-3 py-3.5 text-center font-read text-lg font-semibold transition-all",
                    isMatched
                      ? "border-verified/45 bg-verified/15 text-verified opacity-75"
                      : isSelected
                        ? "border-primary bg-primary/15 text-primary shadow-glow"
                        : "luxury-surface hover:border-primary/40",
                  )}
                >
                  {shortenLabel(text, 24)}
                </button>
              );
            })}
          </div>
          <div className="space-y-2.5">
            {rightChoices.map((card) => {
              const isMatched = matchedWords.includes(card.word);
              const text = direction === "explain_to_learn" ? card.pointed : card.meaning;
              return (
                <button
                  key={`r-${card.word}`}
                  type="button"
                  disabled={isMatched || paused}
                  dir={direction === "explain_to_learn" ? wordDir : "auto"}
                  data-match-word={card.word}
                  onClick={() => handlePairRight(card)}
                  className={cn(
                    "press w-full rounded-2xl border px-3 py-3.5 text-center text-base font-medium transition-all",
                    isMatched
                      ? "border-verified/45 bg-verified/15 text-verified opacity-75"
                      : "luxury-surface hover:border-primary/40",
                  )}
                >
                  {shortenLabel(text, 24)}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-3xl luxury-surface p-5 text-center">
          <p className="text-xs text-muted-foreground">{t("ააწყვე სიტყვა დროის ამოწურვამდე:")}</p>
          <p className="text-2xl font-bold text-foreground">{sprintCard.meaning}</p>
          <div
            dir={wordDir}
            className="mx-auto flex min-h-14 max-w-md flex-wrap items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-background/70 p-3"
          >
            {pickedIndices.length === 0 ? (
              <span className="text-xs text-muted-foreground">{t("დააჭირე ასოებს")}</span>
            ) : (
              pickedIndices.map((idx, pos) => (
                <button
                  key={`${idx}-${pos}`}
                  type="button"
                  onClick={() => setPickedIndices((prev) => prev.filter((_, p) => p !== pos))}
                  className="grid h-10 w-10 place-items-center rounded-xl bg-gold font-read text-2xl text-primary-foreground shadow-glow"
                >
                  {tiles[idx]}
                </button>
              ))
            )}
          </div>
          <div dir={wordDir} className="flex flex-wrap justify-center gap-2">
            {tiles.map((ch, idx) => (
              <button
                key={`${ch}-${idx}`}
                type="button"
                disabled={pickedIndices.includes(idx) || paused}
                onClick={() => handleTilePick(idx)}
                className="press grid h-12 w-12 place-items-center rounded-2xl border border-border bg-card font-read text-2xl hover:border-primary/40 disabled:opacity-25"
              >
                {ch}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Mode 3: Animated Root Tree Builder ----

type RootCandidate = {
  word: string;
  meaning: string;
  belongs: boolean;
};

function RootTreeRound({
  soundEnabled,
  paused,
  onHit,
  onMiss,
  onFinish,
}: {
  soundEnabled: boolean;
  paused: boolean;
  onHit: (xpGain: number) => void;
  onMiss: () => void;
  onFinish: () => void;
}) {
  const t = useT();
  const families = useMemo<RootFamily[]>(() => shuffle([...ROOTS]).slice(0, 3), []);
  const [fIdx, setFIdx] = useState(0);
  const [foundWords, setFoundWords] = useState<string[]>([]);
  const [wrongWord, setWrongWord] = useState<string | null>(null);

  const family = families[fIdx];

  const candidates = useMemo<RootCandidate[]>(() => {
    if (!family) return [];
    const correct = family.words.slice(0, 3).map((w) => ({
      word: w.word,
      meaning: w.meaning,
      belongs: true,
    }));
    const otherWords = ROOTS.filter((r) => r.letters !== family.letters)
      .flatMap((r) => r.words.slice(0, 1))
      .map((w) => ({ word: w.word, meaning: w.meaning, belongs: false }));
    const distractors = shuffle(otherWords).slice(0, 3);
    return shuffle([...correct, ...distractors]);
  }, [family]);

  useEffect(() => {
    setFoundWords([]);
    setWrongWord(null);
  }, [fIdx]);

  if (!family) return null;
  const targetCount = Math.min(3, family.words.length);

  const handleCandidateClick = (c: RootCandidate) => {
    if (paused || foundWords.includes(c.word)) return;
    if (c.belongs) {
      const next = [...foundWords, c.word];
      setFoundWords(next);
      setWrongWord(null);
      playSynthTone("hit", soundEnabled);
      onHit(12);
      if (next.length >= targetCount) {
        window.setTimeout(() => {
          if (fIdx + 1 >= families.length) {
            onFinish();
          } else {
            setFIdx((idx) => idx + 1);
          }
        }, 550);
      }
    } else {
      setWrongWord(c.word);
      playSynthTone("miss", soundEnabled);
      onMiss();
    }
  };

  const leafSpots = [
    { x: 115, y: 82 },
    { x: 260, y: 50 },
    { x: 405, y: 82 },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl luxury-surface px-4 py-3">
        <div>
          <p className="text-xs text-muted-foreground">{t("იპოვე ამ ფესვის სიტყვები და ააყვავე ხე:")}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span dir="rtl" className="font-read text-2xl font-bold text-primary">
              {rootLabel(family.letters)}
            </span>
            <span className="text-sm font-medium text-foreground">· {family.meaning}</span>
          </div>
        </div>
        <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          {fIdx + 1} / {families.length} · {foundWords.length}/{targetCount}
        </span>
      </div>

      {/* Animated SVG Root Tree */}
      <div className="overflow-hidden rounded-3xl border border-primary/25 bg-[radial-gradient(circle_at_50%_75%,#182b4f_0%,#0a1328_72%,#060b17_100%)] p-3">
        <svg viewBox="0 0 520 220" className="mx-auto block h-48 w-full sm:h-56">
          {/* Root system */}
          <path
            d="M 260 198 C 235 206, 200 212, 170 214 M 260 198 C 285 206, 320 212, 350 214"
            fill="none"
            stroke="#C79A4B"
            strokeWidth="3"
            strokeOpacity="0.55"
            strokeLinecap="round"
          />
          {/* Main trunk */}
          <path
            d="M 260 202 C 258 164, 262 135, 260 105"
            fill="none"
            stroke="#E3B965"
            strokeWidth="7"
            strokeLinecap="round"
          />
          {/* 3 animated branches */}
          {[
            "M 260 135 C 215 125, 165 110, 115 82",
            "M 260 112 C 260 90, 260 72, 260 50",
            "M 260 135 C 305 125, 355 110, 405 82",
          ].map((d, idx) => {
            const bloomed = idx < foundWords.length;
            return (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke={bloomed ? "#F7D98C" : "#64748B"}
                strokeOpacity={bloomed ? "0.95" : "0.42"}
                strokeWidth={bloomed ? "4.5" : "2.6"}
                strokeLinecap="round"
                className="transition-all duration-500"
              />
            );
          })}

          {/* Root core medallion */}
          <circle cx="260" cy="182" r="24" fill="#13264D" stroke="#F7D98C" strokeWidth="2.2" />
          <text
            x="260"
            y="182"
            fill="#F7D98C"
            fontSize="14"
            fontWeight="700"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {rootLabel(family.letters)}
          </text>

          {/* Leaf nodes */}
          {leafSpots.map((spot, idx) => {
            const word = foundWords[idx];
            const bloomed = Boolean(word);
            return (
              <g key={idx} transform={`translate(${spot.x}, ${spot.y})`}>
                <circle
                  r={bloomed ? "34" : "20"}
                  fill={bloomed ? "#14532D" : "#0F1D3A"}
                  stroke={bloomed ? "#4ADE80" : "#64748B"}
                  strokeOpacity={bloomed ? "0.95" : "0.4"}
                  strokeWidth={bloomed ? "2.4" : "1.4"}
                  strokeDasharray={bloomed ? undefined : "4 4"}
                  className="transition-all duration-500"
                />
                <text
                  x="0"
                  y="0"
                  fill={bloomed ? "#F0FDF4" : "#94A3B8"}
                  fontSize={bloomed ? "15" : "12"}
                  fontWeight="700"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {word ?? "?"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Candidate word cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {candidates.map((c) => {
          const found = foundWords.includes(c.word);
          const isWrong = wrongWord === c.word;
          return (
            <button
              key={c.word}
              type="button"
              disabled={found || paused}
              data-root-belongs={c.belongs ? "true" : "false"}
              onClick={() => handleCandidateClick(c)}
              className={cn(
                "press rounded-2xl border p-3 text-center transition-all",
                found
                  ? "border-verified bg-verified/15 text-verified"
                  : isWrong
                    ? "animate-shake border-destructive bg-destructive/15 text-destructive"
                    : "luxury-surface hover:border-primary/45",
              )}
            >
              <span dir="rtl" className="block font-read text-2xl font-bold">
                {c.word}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{c.meaning}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---- Main Interactive Game Suite Wrapper ----

export function ArcadeGame({ deck, onEarn, learningLang = "he" }: Props) {
  const t = useT();
  const reducedMotion = useReducedMotion();

  const [mode, setMode] = useState<ArcadeMode>("cosmic");
  const [speed, setSpeed] = useState<ArcadeSpeed>("standard");
  const [direction, setDirection] = useState<ArcadeDirection>("learn_to_explain");
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [screen, setScreen] = useState<GameScreen>("menu");
  const [runSeed, setRunSeed] = useState(0);
  const [scoreXp, setScoreXp] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const awardedRef = useRef(false);

  const startNewGame = (nextMode: ArcadeMode = mode) => {
    setMode(nextMode);
    setScoreXp(0);
    setHits(0);
    setMisses(0);
    setCombo(0);
    setMaxCombo(0);
    awardedRef.current = false;
    setRunSeed((s) => s + 1);
    setScreen("playing");
  };

  const handleHit = useCallback((baseXp: number) => {
    setHits((h) => h + 1);
    setCombo((c) => {
      const next = c + 1;
      setMaxCombo((m) => Math.max(m, next));
      const multiplierBonus = next >= 3 ? 5 : 0;
      setScoreXp((xp) => xp + baseXp + multiplierBonus);
      return next;
    });
  }, []);

  const handleMiss = useCallback(() => {
    setMisses((m) => m + 1);
    setCombo(0);
  }, []);

  const handleFinish = useCallback(() => {
    setScreen("summary");
  }, []);

  useEffect(() => {
    if (screen === "summary" && !awardedRef.current) {
      awardedRef.current = true;
      playSynthTone("win", soundEnabled);
      if (scoreXp > 0) {
        onEarn("arcade", scoreXp);
      }
    }
  }, [onEarn, scoreXp, screen, soundEnabled]);

  const modes: { id: ArcadeMode; title: string; desc: string; icon: typeof Sparkles }[] = [
    {
      id: "cosmic",
      title: "კოსმოსური ნადირობა",
      desc: "დაიჭირე სწორი მნიშვნელობა მოძრავ ორბიტებზე",
      icon: Sparkles,
    },
    {
      id: "sprint",
      title: "ტაიმერიანი არკადა",
      desc: "წყვილების დაკავშირება და სიტყვის სწრაფი აწყობა",
      icon: Zap,
    },
    {
      id: "roots_tree",
      title: "ანიმაციური ფესვების ხე",
      desc: "ააყვავე ფესვების ხე სწორი სიტყვათა ოჯახებით",
      icon: TreeDeciduous,
    },
  ];

  const totalAttempts = hits + misses;
  const accuracy = totalAttempts > 0 ? Math.round((hits / totalAttempts) * 100) : 0;

  if (screen === "menu") {
    return (
      <div className="space-y-6">
        <div className="rounded-3xl border border-primary/25 bg-[radial-gradient(circle_at_top_right,#152852_0%,#0b142a_65%,#070c1a_100%)] p-5 text-slate-100 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                {t("3 ინტერაქტიული რეჟიმი")}
              </span>
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                {t("აირჩიე თამაშის რეჟიმი და პარამეტრები")}
              </h3>
              <p className="mt-1 text-sm text-slate-300">
                {t("ყოველი დასრულებული რაუნდი გაძლევს XP ქულებს, სერიას და კომბო ბონუსს.")}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {modes.map((m) => {
              const Icon = m.icon;
              const selected = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "press flex flex-col items-start rounded-2xl border p-4 text-start transition-all",
                    selected
                      ? "border-primary bg-primary/20 text-white shadow-glow"
                      : "border-white/15 bg-white/5 text-slate-200 hover:border-primary/40 hover:bg-white/10",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-10 w-10 place-items-center rounded-xl",
                      selected ? "bg-gold text-primary-foreground" : "bg-white/10 text-primary",
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-3 font-semibold leading-snug">{t(m.title)}</span>
                  <span className="mt-1 text-xs text-slate-300">{t(m.desc)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Game Settings Panel */}
        <div className="rounded-2xl luxury-surface p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Settings2 className="h-4 w-4 text-primary" />
            <span>{t("თამაშის პარამეტრები")}</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">{t("სიჩქარე და სირთულე")}</Label>
              <div className="inline-flex w-full rounded-xl border border-border/80 bg-background/70 p-1">
                {(
                  [
                    { id: "calm" as const, label: "მშვიდი" },
                    { id: "standard" as const, label: "სტანდარტული" },
                    { id: "turbo" as const, label: "ტურბო" },
                  ]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={speed === s.id}
                    onClick={() => setSpeed(s.id)}
                    className={cn(
                      "flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-all",
                      speed === s.id ? "bg-gold text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(s.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">{t("თარგმანის მიმართულება")}</Label>
              <div className="inline-flex w-full rounded-xl border border-border/80 bg-background/70 p-1">
                {(
                  [
                    { id: "learn_to_explain" as const, label: "სწავლა → თარგმანი" },
                    { id: "explain_to_learn" as const, label: "თარგმანი → სწავლა" },
                  ]
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={direction === d.id}
                    onClick={() => setDirection(d.id)}
                    className={cn(
                      "flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-all",
                      direction === d.id
                        ? "bg-gold text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(d.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5">
              <Label htmlFor="arcade-sound-toggle" className="text-xs font-medium text-foreground">
                {t("ხმოვანი ეფექტები")}
              </Label>
              <Switch
                id="arcade-sound-toggle"
                checked={soundEnabled}
                onCheckedChange={setSoundEnabled}
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="button"
              onClick={() => startNewGame(mode)}
              className="min-h-11 w-full rounded-full bg-gold px-7 text-primary-foreground shadow-glow sm:w-auto"
            >
              <Play className="h-4 w-4" />
              <span>{t("თამაშის დაწყება")}</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === "summary") {
    return (
      <div className="animate-rise rounded-3xl luxury-surface p-6 text-center">
        {accuracy >= 50 && <Confetti />}
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gold text-primary-foreground shadow-glow">
          <Trophy className="h-8 w-8" />
        </span>
        <h3 className="mt-4 font-display text-2xl font-bold text-foreground">{t("თამაში დასრულდა!")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {t(modes.find((m) => m.id === mode)?.title ?? "ინტერაქტიული თამაში")}
        </p>

        <div className="mx-auto mt-5 grid max-w-md grid-cols-3 gap-3">
          <div className="rounded-2xl border border-border bg-card p-3">
            <span className="block text-xs text-muted-foreground">XP</span>
            <strong data-testid="arcade-earned-xp" className="mt-1 block text-xl font-bold text-primary">
              +{scoreXp}
            </strong>
          </div>
          <div className="rounded-2xl border border-border bg-card p-3">
            <span className="block text-xs text-muted-foreground">{t("სიზუსტე")}</span>
            <strong className="mt-1 block text-xl font-bold text-foreground">{accuracy}%</strong>
          </div>
          <div className="rounded-2xl border border-border bg-card p-3">
            <span className="block text-xs text-muted-foreground">{t("მაქს. კომბო")}</span>
            <strong className="mt-1 block text-xl font-bold text-foreground">x{Math.max(1, maxCombo)}</strong>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button
            type="button"
            onClick={() => startNewGame(mode)}
            className="min-h-11 rounded-full bg-gold px-6 text-primary-foreground shadow-glow"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t("თავიდან თამაში")}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setScreen("menu")}
            className="min-h-11 rounded-full px-6"
          >
            <Settings2 className="h-4 w-4" />
            <span>{t("რეჟიმის შეცვლა")}</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Live In-Game HUD & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-gold px-3 py-1 text-primary-foreground shadow-sm">
            +{scoreXp} XP
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-2.5 py-1 text-warning">
              <Flame className="h-3.5 w-3.5" />
              x{combo}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={soundEnabled ? t("ხმის გამორთვა") : t("ხმის ჩართვა")}
            onClick={() => setSoundEnabled((s) => !s)}
            className="h-9 w-9 rounded-full"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setScreen((s) => (s === "paused" ? "playing" : "paused"))}
            className="h-9 rounded-full px-3 text-xs"
          >
            {screen === "paused" ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{screen === "paused" ? t("გაგრძელება") : t("პაუზა")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setScreen("menu")}
            className="h-9 rounded-full px-3 text-xs"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>{t("მენიუ")}</span>
          </Button>
        </div>
      </div>

      {/* Active Stage + Pause Curtain */}
      <div className="relative">
        {mode === "cosmic" && (
          <CosmicHuntRound
            key={`cosmic-${runSeed}`}
            deck={deck}
            speed={speed}
            direction={direction}
            soundEnabled={soundEnabled}
            paused={screen === "paused"}
            reducedMotion={reducedMotion}
            learningLang={learningLang}
            onHit={handleHit}
            onMiss={handleMiss}
            onFinish={handleFinish}
          />
        )}
        {mode === "sprint" && (
          <TimedSprintRound
            key={`sprint-${runSeed}`}
            deck={deck}
            speed={speed}
            direction={direction}
            soundEnabled={soundEnabled}
            paused={screen === "paused"}
            learningLang={learningLang}
            onHit={handleHit}
            onMiss={handleMiss}
            onFinish={handleFinish}
          />
        )}
        {mode === "roots_tree" && (
          <RootTreeRound
            key={`roots-${runSeed}`}
            soundEnabled={soundEnabled}
            paused={screen === "paused"}
            onHit={handleHit}
            onMiss={handleMiss}
            onFinish={handleFinish}
          />
        )}

        {screen === "paused" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-3xl bg-background/85 backdrop-blur-md p-6 text-center">
            <h4 className="font-display text-xl font-bold text-foreground">{t("თამაში დაპაუზებულია")}</h4>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Button
                type="button"
                onClick={() => setScreen("playing")}
                className="min-h-10 rounded-full bg-gold px-5 text-primary-foreground"
              >
                <Play className="h-4 w-4" />
                <span>{t("გაგრძელება")}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => startNewGame(mode)}
                className="min-h-10 rounded-full px-5"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t("თავიდან")}</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
