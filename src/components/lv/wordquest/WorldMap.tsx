// Cinema 3D Archipelago World Map showcasing all 10 real Cinema 3D worlds,
// celestial starlight sky trails, animated Cinema portals, lock/unlock badges, and Lexi.
import { Compass, Lock, Sparkles, Star, Trophy } from "lucide-react";
import { useT } from "@/lib/i18n";
import {
  isIslandUnlocked,
  WORDQUEST_ISLANDS,
  type IslandDefinition,
  type IslandId,
  type MissionProgressRecord,
} from "@/lib/wordquest";
import { CINEMA_CHARACTERS, getCinemaIslandConfig } from "@/lib/wordquest3d/cinemaAssets";
import { cn } from "@/lib/utils";
import { LexiFox } from "./LexiFox";

type WorldMapProps = {
  totalStars: number;
  selectedIslandId: IslandId;
  progress: MissionProgressRecord[];
  onSelectIsland: (island: IslandDefinition) => void;
};

export function WorldMap({
  totalStars,
  selectedIslandId,
  progress,
  onSelectIsland,
}: WorldMapProps) {
  const t = useT();

  const starsForIsland = (island: IslandDefinition) => {
    const earned = island.missions.reduce((sum, m) => {
      const rec = progress.find((p) => p.islandId === island.id && p.missionId === m.id);
      return sum + (rec?.stars ?? 0);
    }, 0);
    return { earned, max: island.missions.length * 3 };
  };

  const selectedIsland =
    WORDQUEST_ISLANDS.find((isl) => isl.id === selectedIslandId) ?? WORDQUEST_ISLANDS[0]!;
  const selectedCinema = getCinemaIslandConfig(selectedIsland.id);

  return (
    <div className="space-y-6">
      <div
        data-testid="wordquest-world-map"
        className="wq-perspective relative overflow-hidden rounded-3xl border border-amber-400/35 bg-slate-950 p-4 shadow-2xl md:p-6"
      >
        {/* Cinema 3D Selected Biome Panorama Backdrop */}
        <img
          src={selectedCinema.backdropUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="wq-cinema-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/65 to-slate-950/92"
        />

        {/* Top Adventure Compass Header */}
        <div className="relative z-10 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-slate-950/85 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-3 text-slate-100">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Compass className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                {t("მცურავი კუნძულების არქიპელაგი")}
              </p>
              <p className="font-display text-base font-extrabold">{t(selectedIsland.nameKey)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm font-bold text-amber-300 tabular-nums">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 shadow">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              {totalStars} / {WORDQUEST_ISLANDS.reduce((sum, isl) => sum + isl.missions.length * 3, 0)}
            </span>
          </div>
        </div>

        {/* Interactive Cinema 3D Sky Map (Desktop & Landscape Tablet) */}
        <div className="relative hidden h-[470px] w-full overflow-hidden rounded-2xl border border-white/15 bg-slate-950/70 md:block">
          <img
            src={CINEMA_CHARACTERS.showcaseBanner}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="wq-cinema-kenburns pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(2,6,23,0.18)_0%,rgba(2,6,23,0.72)_100%)]"
          />

          {/* Glowing Golden-Cyan Portal Skyways */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <linearGradient id="wq-portal-line" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#fde047" stopOpacity="1" />
              </linearGradient>
            </defs>
            {WORDQUEST_ISLANDS.slice(0, -1).map((from, i) => {
              const to = WORDQUEST_ISLANDS[i + 1]!;
              const unlocked = isIslandUnlocked(to, totalStars);
              const mx = (from.mapPos.x + to.mapPos.x) / 2;
              const my = Math.min(from.mapPos.y, to.mapPos.y) - 6;
              return (
                <path
                  key={`${from.id}-${to.id}`}
                  d={`M ${from.mapPos.x} ${from.mapPos.y} Q ${mx} ${my} ${to.mapPos.x} ${to.mapPos.y}`}
                  fill="none"
                  stroke={unlocked ? "url(#wq-portal-line)" : "rgba(148,163,184,0.34)"}
                  strokeWidth={unlocked ? "0.8" : "0.45"}
                  strokeDasharray={unlocked ? "2.4 1.1" : "1.5 1.8"}
                  className={unlocked ? "lv-light-stream" : undefined}
                />
              );
            })}
          </svg>

          {WORDQUEST_ISLANDS.map((island, idx) => {
            const unlocked = isIslandUnlocked(island, totalStars);
            const isSelected = island.id === selectedIslandId;
            const { earned, max } = starsForIsland(island);
            const floatClass = idx % 2 === 0 ? "wq-island-float-a" : "wq-island-float-b";
            const cinemaCfg = getCinemaIslandConfig(island.id);

            return (
              <div
                key={island.id}
                style={{
                  left: `${island.mapPos.x}%`,
                  top: `${island.mapPos.y}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
              >
                <button
                  type="button"
                  onClick={() => onSelectIsland(island)}
                  aria-label={`${t(island.nameKey)} (${earned}/${max})`}
                  className={cn(
                    "group relative flex min-h-12 flex-col items-center focus:outline-none",
                    floatClass,
                  )}
                >
                  {isSelected ? (
                    <div className="pointer-events-none absolute -top-14 -right-11 z-20">
                      <LexiFox mood={unlocked ? "walking" : "thinking"} size="sm" />
                    </div>
                  ) : null}

                  {/* Glowing portal halo */}
                  <span
                    aria-hidden="true"
                    style={{ background: island.glowColor }}
                    className={cn(
                      "wq-portal-pulse absolute -inset-2.5 rounded-full blur-md transition-opacity",
                      isSelected ? "opacity-100" : "opacity-55 group-hover:opacity-95",
                    )}
                  />

                  {/* Cinema 3D Scene Portal Medallion */}
                  <div className="relative flex flex-col items-center transition-transform group-hover:-translate-y-1">
                    <div
                      className={cn(
                        "relative h-20 w-32 overflow-hidden rounded-2xl border-2 bg-slate-900 shadow-[0_14px_28px_rgba(0,0,0,0.75)]",
                        isSelected
                          ? "scale-105 border-amber-300 ring-2 ring-amber-400/50"
                          : "border-white/45",
                        !unlocked && "opacity-80 grayscale-[0.65]",
                      )}
                    >
                      <img
                        src={cinemaCfg.backdropUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className={cn(
                          "h-full w-full object-cover transition-transform duration-700 group-hover:scale-110",
                          isSelected && "wq-cinema-kenburns",
                        )}
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-black/15"
                      />
                      {!unlocked ? (
                        <span className="absolute top-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full border border-white/25 bg-slate-950/90 text-amber-300 shadow">
                          <Lock className="h-3.5 w-3.5" />
                        </span>
                      ) : earned === max ? (
                        <span className="absolute top-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full border border-amber-200 bg-amber-500 text-slate-950 shadow">
                          <Trophy className="h-3.5 w-3.5" />
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Ornate Nameplate */}
                  <div
                    className={cn(
                      "mt-2 rounded-xl border px-3 py-1 text-center backdrop-blur-md",
                      isSelected
                        ? "border-amber-300/75 bg-slate-900/95 text-amber-200"
                        : "border-white/20 bg-slate-950/90 text-slate-100",
                    )}
                  >
                    <div className="whitespace-nowrap text-xs font-bold">{t(island.nameKey)}</div>
                    <div className="mt-0.5 flex items-center justify-center gap-1 text-[11px] text-amber-300 tabular-nums">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {unlocked
                        ? `${earned}/${max}`
                        : `${island.starsRequired} ${t("ვარსკვლავი")}`}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* 10 Cinema 3D Biome Showcase Cards (Mobile + Desktop Quick Selector) */}
        <div className="relative z-10 mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {WORDQUEST_ISLANDS.map((island) => {
            const unlocked = isIslandUnlocked(island, totalStars);
            const isSelected = island.id === selectedIslandId;
            const { earned, max } = starsForIsland(island);
            const pct = max > 0 ? Math.round((earned / max) * 100) : 0;
            const cinemaCfg = getCinemaIslandConfig(island.id);

            return (
              <button
                key={island.id}
                type="button"
                onClick={() => onSelectIsland(island)}
                className={cn(
                  "press group relative flex h-full min-h-[112px] flex-col justify-between overflow-hidden rounded-2xl border p-3 text-start transition-all",
                  isSelected
                    ? "border-amber-400 bg-slate-900/95 shadow-[0_0_24px_rgba(245,158,11,0.3)]"
                    : "border-white/15 bg-slate-900/85 hover:border-amber-400/55",
                )}
              >
                {/* Card Cinema Scene Backdrop */}
                <img
                  src={cinemaCfg.backdropUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className={cn(
                    "pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40 transition-transform duration-700 group-hover:scale-105",
                    !unlocked && "grayscale",
                  )}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/78 to-slate-950/60"
                />

                <div className="relative z-10 flex items-center gap-3">
                  <div
                    className={cn(
                      "h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-white/30 bg-slate-950 shadow-lg",
                      !unlocked && "opacity-75 grayscale",
                    )}
                  >
                    <img
                      src={cinemaCfg.backdropUrl}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1 text-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold">{t(island.nameKey)}</span>
                      {!unlocked ? (
                        <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                      ) : isSelected ? (
                        <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-300">
                      {t(island.difficultyLabelKey)}
                    </p>
                  </div>
                </div>

                <div className="relative z-10 mt-3 space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-300 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {unlocked
                        ? `${earned}/${max}`
                        : `${t("საჭიროა")} ${island.starsRequired}`}
                    </span>
                    <span className="text-[11px] text-amber-200/90">
                      +{island.rewardCoins} 🪙
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
