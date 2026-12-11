import { useT } from "@/lib/i18n";
// Progress header, badges and celebration effects for the practice hub.
import { Crown, Flame, Footprints, Lock, Mic, Sprout, Star, Target, Trophy, Zap, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BADGES, dailyGoals, level, levelFloor, streak, useProgress } from "@/lib/progress";
import { cn } from "@/lib/utils";

const BADGE_ICON: Record<string, LucideIcon> = { first: Footprints, streak3: Flame, streak7: Crown, xp500: Star, speaker: Mic, rooter: Sprout };
const CONFETTI = ["bg-primary", "bg-accent", "bg-verified", "bg-ai"];

export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          className={cn("animate-confetti absolute top-0 h-3 w-2 rounded-xs", CONFETTI[i % CONFETTI.length])}
          style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 90}ms`, animationDuration: `${1.6 + (i % 5) * 0.3}s` }}
        />
      ))}
    </div>
  );
}

export function Hud({ pid, gain }: { pid: string; gain: { id: number; xp: number } | null }) {
  const t = useT();
  const s = useProgress(pid);
  const lv = level(s.xp);
  const floor = levelFloor(lv);
  const next = levelFloor(lv + 1);
  const days = streak(s.days);
  const goals = dailyGoals(s);
  return (
    <section aria-label={t("პროგრესი")} className="rounded-3xl luxury-card p-5 shadow-glow">
      <div className="grid grid-cols-3 gap-2.5 md:gap-4">
        <Stat icon={Zap} label="XP" value={s.xp} testId="hud-xp">
          {gain && <span key={gain.id} className="animate-float-up pointer-events-none absolute -top-1 end-2 text-sm font-bold text-verified">+{gain.xp}</span>}
        </Stat>
        <Stat icon={Flame} label={t("დღე ზედიზედ")} value={days} testId="hud-streak" hot={days > 0} />
        <Stat icon={Trophy} label={t("დონე")} value={lv} testId="hud-level" />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Bar label={t("დონე {n}-მდე", { n: lv + 1 })} right={`${s.xp - floor} / ${next - floor} XP`} pct={((s.xp - floor) / (next - floor)) * 100} />
        <Bar label={t("დღიური მიზანი")} right={`${goals.pct}%`} pct={goals.pct} testId="hud-goal" />
      </div>
      <ul className="mt-3.5 flex flex-wrap gap-2">
        {goals.items.map((g) => (
          <li key={g.act} className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs", g.done >= g.target ? "border-verified/25 bg-verified/15 text-verified" : "border-border/70 bg-background-alt/75 text-muted-foreground")}>
            <Target className="h-3.5 w-3.5 shrink-0" /> {t(g.label)} · <span className="tabular-nums">{g.done}/{g.target}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stat({ icon: Icon, label, value, hot, testId, children }: { icon: LucideIcon; label: string; value: number; hot?: boolean; testId: string; children?: React.ReactNode }) {
  return (
    <div className="relative min-w-0 rounded-2xl border border-border/70 bg-background-alt/75 px-3 py-3 text-center">
      <p className="flex items-center justify-center gap-1.5 font-display text-2xl font-bold tabular-nums md:text-3xl">
        <Icon className={cn("h-5 w-5 shrink-0", hot ? "text-primary" : "text-muted-foreground")} />
        <span data-testid={testId}>{value}</span>
      </p>
      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function Bar({ label, right, pct, testId }: { label: string; right: string; pct: number; testId?: string }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div>
      <p className="mb-1.5 flex justify-between gap-2 text-xs text-muted-foreground"><span className="truncate">{label}</span><span className="shrink-0 tabular-nums">{right}</span></p>
      <div role="progressbar" aria-label={label} aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} data-testid={testId} className="h-2.5 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function BadgeGrid({ pid }: { pid: string }) {
  const t = useT();
  const s = useProgress(pid);
  return (
    <section className="mt-8">
      <h2 className="font-display text-2xl font-semibold">{t("ბეიჯები")}</h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {BADGES.map((b) => {
          const has = s.badges.includes(b.id);
          const Icon = BADGE_ICON[b.id] ?? Star;
          return (
            <li key={b.id} className={cn("press rounded-2xl luxury-card p-4 text-center", !has && "opacity-60")}>
              <span className={cn("mx-auto grid h-12 w-12 place-items-center rounded-2xl", has ? "bg-gold text-primary-foreground shadow-glow" : "bg-secondary text-muted-foreground")}>
                {has ? <Icon className="h-6 w-6" /> : <Lock className="h-5 w-5" />}
              </span>
              <p className="mt-2.5 text-sm font-semibold">{t(b.label)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{t(b.hint)}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Full-screen win moment when new badges unlock. */
export function Celebration({ badges, onClose }: { badges: string[]; onClose: () => void }) {
  const t = useT();
  const list = BADGES.filter((b) => badges.includes(b.id));
  return (
    <>
      <Confetti />
      <div role="dialog" aria-modal="true" aria-label={t("ახალი ბეიჯი")} className="fixed inset-0 z-50 grid place-items-center bg-background/75 p-4 backdrop-blur-sm">
        <div className="animate-pop w-full max-w-sm rounded-3xl luxury-card p-7 text-center shadow-glow">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gold text-primary-foreground shadow-glow"><Trophy className="h-8 w-8" /></span>
          <h2 className="mt-4 font-display text-2xl font-bold">{t("ახალი ბეიჯი!")}</h2>
          <ul className="mt-3 space-y-2">
            {list.map((b) => {
              const Icon = BADGE_ICON[b.id] ?? Star;
              return <li key={b.id} className="flex items-center justify-center gap-2 rounded-2xl border border-border/70 bg-secondary px-3 py-2 font-semibold"><Icon className="h-4 w-4 text-primary" /> {t(b.label)}</li>;
            })}
          </ul>
          <Button autoFocus className="mt-5 w-full rounded-full bg-gold" onClick={onClose}>{t("გაგრძელება")}</Button>
        </div>
      </div>
    </>
  );
}
