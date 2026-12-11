// Mission Discovery hub: explainable personalized recommendations, domain/language filters,
// accessible prerequisite visibility, and resume-in-progress controls.
import { Link } from "@tanstack/react-router";
import { ArrowRight, Camera, CheckCircle2, Lock, Play, RotateCcw, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SKILL_SHORT_KEY, type SkillEstimate } from "@/lib/intelligence";
import { useT, useUiLang } from "@/lib/i18n";
import {
  DOMAIN_LABEL_KEY,
  MISSION_TYPE_LABEL_KEY,
  SCENARIO_MISSIONS,
  evaluateMissionUnlock,
  type MissionAttemptRecord,
  type MissionDomain,
  type MissionPublicSpec,
  type MissionRecommendation,
  type MissionTargetLang,
} from "@/lib/missions";
import { cn } from "@/lib/utils";
import { DOMAIN_ICONS, TARGET_LANG_NAME, lt } from "./helpers";

export type MissionCatalogFilter = "all" | MissionDomain | "photo_scan";

type Props = {
  recommendations: MissionRecommendation[];
  dismissedIds: string[];
  onDismissRec: (missionId: string) => void;
  onRestoreRecs: () => void;
  domainFilter: MissionCatalogFilter;
  onDomainFilter: (f: MissionCatalogFilter) => void;
  langFilter: "all" | MissionTargetLang;
  onLangFilter: (f: "all" | MissionTargetLang) => void;
  completedIds: string[];
  attempts: MissionAttemptRecord[];
  skills: SkillEstimate[];
  onSelectMission: (mission: MissionPublicSpec, resumeAttempt?: MissionAttemptRecord) => void;
};

const DOMAIN_FILTERS: { id: MissionCatalogFilter; labelKey: string }[] = [
  { id: "all", labelKey: "ყველა" },
  { id: "daily_life", labelKey: DOMAIN_LABEL_KEY.daily_life },
  { id: "travel", labelKey: DOMAIN_LABEL_KEY.travel },
  { id: "study", labelKey: DOMAIN_LABEL_KEY.study },
  { id: "work", labelKey: DOMAIN_LABEL_KEY.work },
  { id: "social", labelKey: DOMAIN_LABEL_KEY.social },
  { id: "photo_scan", labelKey: "ფოტო-მისიები" },
];

export function MissionDiscovery({
  recommendations,
  dismissedIds,
  onDismissRec,
  onRestoreRecs,
  domainFilter,
  onDomainFilter,
  langFilter,
  onLangFilter,
  completedIds,
  attempts,
  skills,
  onSelectMission,
}: Props) {
  const t = useT();
  const { lang } = useUiLang();
  const doneSet = new Set(completedIds);

  const inProgressByMission = new Map<string, MissionAttemptRecord>();
  for (const a of attempts) {
    if (a.status === "in_progress" && !inProgressByMission.has(a.missionId)) {
      inProgressByMission.set(a.missionId, a);
    }
  }

  const filteredMissions = SCENARIO_MISSIONS.filter((m) => {
    if (domainFilter !== "all" && domainFilter !== "photo_scan" && m.domain !== domainFilter) return false;
    if (langFilter !== "all" && m.targetLang !== langFilter) return false;
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Explainable Recommended Scenarios */}
      {domainFilter !== "photo_scan" && (
        <section aria-labelledby="rec-heading" className="rounded-3xl luxury-card p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold text-primary-foreground shadow-glow">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 id="rec-heading" className="font-display text-lg font-semibold">
                  {t("შერჩეული სცენარები შენთვის")}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {t("რეკომენდაცია ეყრდნობა შენს მიზანს, შენახულ სიტყვებსა და უნარების მტკიცებულებას.")}
                </p>
              </div>
            </div>
            {dismissedIds.length > 0 && (
              <Button variant="ghost" size="sm" onClick={onRestoreRecs} className="min-h-10 gap-1.5 text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                {t("დამალულის აღდგენა")}
              </Button>
            )}
          </div>

          {recommendations.length > 0 ? (
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {recommendations.map(({ mission, reasons }) => {
                const resume = inProgressByMission.get(mission.id);
                return (
                  <article
                    key={mission.id}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-secondary/45 p-4"
                  >
                    <div>
                      <p className="text-xs font-medium text-muted-foreground tabular-nums">
                        {TARGET_LANG_NAME[mission.targetLang]} · {mission.proficiencyBand} · ~{mission.estMinutes}{" "}
                        {t("წთ შეფასებით")}
                      </p>
                      <h3 className="mt-1.5 font-display text-base font-semibold leading-snug">
                        {lt(mission.title, lang)}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                        {lt(mission.outcome, lang)}
                      </p>
                      {reasons.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-xs text-foreground/85">
                          {reasons.map((r, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span aria-hidden="true" className="mt-1 h-1 w-1 shrink-0 rounded-full bg-primary" />
                              <span>{lt(r, lang)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                      <Button
                        size="sm"
                        className="min-h-10 rounded-full bg-gold px-4 text-primary-foreground"
                        onClick={() => onSelectMission(mission, resume)}
                      >
                        <Play className="h-3.5 w-3.5" />
                        {resume ? t("გაგრძელება") : t("დაწყება")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t("რეკომენდაციის დამალვა")}
                        onClick={() => onDismissRec(mission.id)}
                        className="min-h-10 min-w-10 px-2 text-muted-foreground"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {t("ამ ფილტრით რეკომენდაციები დროებით დამალულია ან უკვე შესრულებულია.")}
            </p>
          )}
        </section>
      )}

      {/* Domain & Language Filter Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label={t("სცენარის სფერო")} className="flex flex-wrap gap-2">
            {DOMAIN_FILTERS.map((f) => {
              const active = domainFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onDomainFilter(f.id)}
                  className={cn(
                    "min-h-11 rounded-full px-4 text-sm font-medium transition-colors",
                    active
                      ? "bg-gold text-primary-foreground shadow-glow"
                      : "border border-border bg-secondary/50 text-foreground hover:bg-secondary",
                  )}
                >
                  {f.id === "photo_scan" && <Camera className="me-1.5 inline h-3.5 w-3.5" />}
                  {t(f.labelKey)}
                </button>
              );
            })}
          </div>

          {domainFilter !== "photo_scan" && (
            <div role="group" aria-label={t("სამიზნე ენა")} className="flex items-center gap-1.5">
              {(["all", "he", "en", "ka"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={langFilter === code}
                  onClick={() => onLangFilter(code)}
                  className={cn(
                    "min-h-10 rounded-full px-3 text-xs font-medium transition-colors",
                    langFilter === code
                      ? "border border-primary bg-primary/15 text-foreground"
                      : "border border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {code === "all" ? t("ყველა ენა") : TARGET_LANG_NAME[code]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mission Catalog Grid */}
      {domainFilter !== "photo_scan" && (
        <section aria-labelledby="catalog-heading">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="catalog-heading" className="font-display text-xl font-semibold">
              {t("რეალისტური სცენარები")}
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {completedIds.filter((id) => SCENARIO_MISSIONS.some((m) => m.id === id)).length} /{" "}
              {SCENARIO_MISSIONS.length} {t("დასრულებული")}
            </span>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {filteredMissions.map((mission) => {
              const Icon = DOMAIN_ICONS[mission.domain];
              const unlock = evaluateMissionUnlock(mission, completedIds, skills);
              const isDone = doneSet.has(mission.id);
              const resume = inProgressByMission.get(mission.id);
              const skillLabels = mission.requiredSkills.map((sk) => t(SKILL_SHORT_KEY[sk])).join(", ");

              return (
                <article
                  key={mission.id}
                  data-mission-id={mission.id}
                  className={cn(
                    "flex flex-col justify-between rounded-3xl p-5 transition-colors",
                    unlock.unlocked ? "luxury-card hover:border-primary/35" : "border border-border/80 bg-secondary/30",
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            "grid h-10 w-10 shrink-0 place-items-center rounded-2xl",
                            isDone
                              ? "bg-verified/15 text-verified"
                              : unlock.unlocked
                                ? "bg-gold text-primary-foreground"
                                : "bg-secondary text-muted-foreground",
                          )}
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-5 w-5" />
                          ) : unlock.unlocked ? (
                            <Icon className="h-5 w-5" />
                          ) : (
                            <Lock className="h-5 w-5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {t(DOMAIN_LABEL_KEY[mission.domain])} · {TARGET_LANG_NAME[mission.targetLang]} ·{" "}
                            {mission.proficiencyBand} · ~{mission.estMinutes} {t("წთ შეფასებით")}
                          </p>
                          <h3 className="mt-0.5 font-display text-lg font-semibold leading-snug">
                            {lt(mission.title, lang)}
                          </h3>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                      {lt(mission.outcome, lang)}
                    </p>

                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs border-t border-border/60 pt-3">
                      <div>
                        <dt className="text-subtle">{t("ფორმატი")}</dt>
                        <dd className="font-medium">{t(MISSION_TYPE_LABEL_KEY[mission.missionType])}</dd>
                      </div>
                      <div>
                        <dt className="text-subtle">{t("საჭირო უნარები")}</dt>
                        <dd className="font-medium truncate" title={skillLabels}>
                          {skillLabels}
                        </dd>
                      </div>
                    </dl>

                    {!unlock.unlocked && (
                      <p className="mt-3 rounded-2xl bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">
                        <Lock className="me-1.5 inline h-3.5 w-3.5" />
                        {lt(unlock.reason, lang)}
                      </p>
                    )}
                    {unlock.unlocked && unlock.viaSkillEvidence && !isDone && (
                      <p className="mt-2.5 text-xs text-verified">
                        <CheckCircle2 className="me-1 inline h-3.5 w-3.5" />
                        {lt(unlock.reason, lang)}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
                    {unlock.unlocked ? (
                      <Button
                        className="min-h-11 rounded-full bg-gold px-5 text-primary-foreground"
                        onClick={() => onSelectMission(mission, resume)}
                      >
                        {resume ? t("სცენარის გაგრძელება") : isDone ? t("თავიდან გავლა") : t("მისიის გახსნა")}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    ) : unlock.missingPrereqId ? (
                      <Button
                        variant="outline"
                        className="min-h-11 rounded-full"
                        onClick={() => {
                          const target = SCENARIO_MISSIONS.find((x) => x.id === unlock.missingPrereqId);
                          if (target) onSelectMission(target);
                        }}
                      >
                        {t("საბაზისო მისიაზე გადასვლა")}
                      </Button>
                    ) : (
                      <Button asChild variant="outline" className="min-h-11 rounded-full">
                        <Link to="/intelligence">{t("უნარების ნახვა")}</Link>
                      </Button>
                    )}

                    <span className="text-xs text-muted-foreground tabular-nums">
                      {isDone
                        ? t("სიმულაცია გავლილია")
                        : resume
                          ? t("დაუმთავრებელი ცდა")
                          : `${mission.steps.length} ${t("ეტაპი")}`}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
