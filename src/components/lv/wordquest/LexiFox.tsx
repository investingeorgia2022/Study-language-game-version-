// Lexi the Fox — Cinema 3D rendered animated adventure guide with 5 mood states and speech bubble.
import { Crown, HelpCircle, Sparkles } from "lucide-react";
import type { LexiMood } from "@/lib/wordquest";
import { CINEMA_CHARACTERS } from "@/lib/wordquest3d/cinemaAssets";
import { cn } from "@/lib/utils";

type LexiFoxProps = {
  mood?: LexiMood;
  size?: "sm" | "md" | "lg";
  speech?: string;
  className?: string;
  compactBubble?: boolean;
};

const MOOD_CLASS: Record<LexiMood, string> = {
  idle: "wq-lexi-idle",
  walking: "wq-lexi-walking",
  thinking: "wq-lexi-thinking",
  victory: "wq-lexi-victory",
  celebration: "wq-lexi-celebration",
};

const SIZE_CLASS: Record<"sm" | "md" | "lg", string> = {
  sm: "h-16 w-16",
  md: "h-24 w-24",
  lg: "h-32 w-32",
};

const MOOD_RING_CLASS: Record<LexiMood, string> = {
  idle: "border-amber-300/75 ring-amber-400/35",
  walking: "border-sky-300/85 ring-sky-400/40",
  thinking: "border-indigo-300/85 ring-indigo-400/40",
  victory: "border-amber-300 ring-amber-400/55 shadow-[0_0_26px_rgba(251,191,36,0.45)]",
  celebration: "border-yellow-300 ring-yellow-400/65 shadow-[0_0_30px_rgba(250,204,21,0.55)]",
};

export function LexiFox({
  mood = "idle",
  size = "md",
  speech,
  className,
  compactBubble = false,
}: LexiFoxProps) {
  const isVictory = mood === "victory" || mood === "celebration";
  const portraitSrc =
    mood === "celebration"
      ? CINEMA_CHARACTERS.lexiHeroCutout
      : CINEMA_CHARACTERS.lexiExplorer;

  return (
    <div
      data-testid="lexi-fox"
      data-mood={mood}
      className={cn("inline-flex items-center gap-3", className)}
    >
      <div className={cn("relative shrink-0 select-none", SIZE_CLASS[size])}>
        {/* Ground shadow */}
        <div
          aria-hidden="true"
          className="absolute inset-x-3 bottom-0.5 h-3 rounded-full bg-black/45 blur-sm"
        />

        {/* Cinema 3D Animated Portrait Frame */}
        <div
          className={cn(
            "relative h-full w-full overflow-hidden rounded-full border-2 bg-slate-950 ring-2 transition-shadow",
            MOOD_CLASS[mood],
            MOOD_RING_CLASS[mood],
          )}
        >
          <img
            src={portraitSrc}
            alt="Lexi the Fox"
            referrerPolicy="no-referrer"
            className={cn(
              "h-full w-full object-cover",
              mood === "celebration"
                ? "object-[50%_20%] bg-gradient-to-b from-amber-100 to-amber-300"
                : "object-[50%_18%]",
            )}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-amber-300/15"
          />
        </div>

        {/* Mood emblem badge */}
        {mood === "celebration" ? (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1 grid h-6 w-6 place-items-center rounded-full border border-amber-200 bg-amber-400 text-slate-950 shadow-lg"
          >
            <Crown className="h-3.5 w-3.5" />
          </span>
        ) : mood === "thinking" ? (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 grid h-6 w-6 place-items-center rounded-full border border-amber-300 bg-slate-900 text-amber-300 shadow-lg"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </span>
        ) : isVictory ? (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 grid h-6 w-6 place-items-center rounded-full border border-amber-200 bg-amber-500 text-slate-950 shadow-lg"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </span>
        ) : null}
      </div>

      {speech ? (
        <div
          className={cn(
            "relative rounded-2xl border border-amber-400/30 bg-card/90 text-foreground shadow-lg backdrop-blur-md",
            compactBubble ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm leading-relaxed",
          )}
        >
          <span className="font-medium">{speech}</span>
        </div>
      ) : null}
    </div>
  );
}
