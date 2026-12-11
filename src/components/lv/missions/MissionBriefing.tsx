// Mission Briefing screen: transparent outcome, safety note, prep vocabulary with 1-click save & optional audio,
// adaptive challenge tier selector, and Start / Resume action.
import { useState } from "react";
import { ArrowLeft, BookmarkCheck, BookmarkPlus, CheckCircle2, Play, ShieldCheck, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SKILL_SHORT_KEY, type SkillEstimate } from "@/lib/intelligence";
import { useT, useUiLang } from "@/lib/i18n";
import {
  CHALLENGE_LABEL_KEY,
  MISSION_TYPE_LABEL_KEY,
  recommendChallengeTier,
  type ChallengeTier,
  type MissionAttemptRecord,
  type MissionPublicSpec,
} from "@/lib/missions";
import { canSpeak, speak } from "@/lib/speech";
import { normalizeWord } from "@/lib/text";
import { cn } from "@/lib/utils";
import { addWord, hasWord } from "@/lib/vocab";
import { TARGET_LANG_NAME, lt } from "./helpers";

type Props = {
  mission: MissionPublicSpec;
  skills: SkillEstimate[];
  resumeAttempt?: MissionAttemptRecord | undefined;
  preferNoAudio: boolean;
  aiConsent: boolean;
  loading: boolean;
  onBack: () => void;
  onStart: (tier: ChallengeTier, resumeId?: string) => void;
};

const TIERS: ChallengeTier[] = ["supported", "standard", "independent"];

export function MissionBriefing({
  mission,
  skills,
  resumeAttempt,
  preferNoAudio,
  aiConsent,
  loading,
  onBack,
  onStart,
}: Props) {
  const t = useT();
  const { lang } = useUiLang();
  const suggestion = recommendChallengeTier(mission, skills);
  const [tier, setTier] = useState<ChallengeTier>(resumeAttempt?.difficulty ?? suggestion.tier);
  const [savedTick, setSavedTick] = useState(0);
  const ttsOk = canSpeak() && !preferNoAudio && mission.supportsTtsListening;

  const saveTarget =
    mission.targetLang === "ka"
      ? lang === "he"
        ? "he"
        : "en"
      : lang === "he"
        ? "he"
        : lang === "en"
          ? "en"
          : "ka";

  const savePrepWord = (word: string, meaningText: string, example?: string) => {
    const clean = normalizeWord(word);
    if (!clean) return;
    const id = `${mission.targetLang}>${saveTarget}|${clean}`;
    const added = addWord({
      id,
      word,
      meaning: meaningText,
      src: mission.targetLang,
      target: saveTarget,
      source: "dictionary",
      ...(example ? { example } : {}),
    });
    setSavedTick((x) => x + 1);
    if (added) toast.success(t("სიტყვა დაემატა ლექსიკონში"));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack} className="min-h-11 gap-2 rounded-full">
          <ArrowLeft className="h-4 w-4" />
          {t("ყველა მისია")}
        </Button>
        <p className="text-xs text-muted-foreground tabular-nums">
          {TARGET_LANG_NAME[mission.targetLang]} · {mission.proficiencyBand} · ~{mission.estMinutes}{" "}
          {t("წთ შეფასებით")} · {t(MISSION_TYPE_LABEL_KEY[mission.missionType])}
        </p>
      </div>

      <section className="rounded-3xl luxury-card p-6 md:p-8 space-y-6">
        <div>
          <p className="text-xs font-medium text-primary">
            {t("სიმულაციური პრაქტიკის ბრიფინგი")}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight md:text-3xl">
            {lt(mission.title, lang)}
          </h2>
          <p className="mt-2 text-base text-muted-foreground leading-relaxed">
            {lt(mission.outcome, lang)}
          </p>
        </div>

        {/* Context & Roles */}
        <div className="grid gap-4 rounded-2xl bg-secondary/50 p-4 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <p className="text-xs font-medium text-subtle">{t("სცენარის კონტექსტი")}</p>
            <p className="mt-1 text-sm">{lt(mission.scenarioContext, lang)}</p>
          </div>
          <div>
            <p className="text-xs text-subtle">{t("შენი როლი")}</p>
            <p className="text-sm font-semibold">{lt(mission.learnerRole, lang)}</p>
          </div>
          <div>
            <p className="text-xs text-subtle">{t("თანამოსაუბრე")}</p>
            <p className="text-sm font-semibold">{lt(mission.partnerRole, lang)}</p>
          </div>
          <div>
            <p className="text-xs text-subtle">{t("საჭირო უნარები")}</p>
            <p className="text-sm font-semibold">
              {mission.requiredSkills.map((s) => t(SKILL_SHORT_KEY[s])).join(" · ")}
            </p>
          </div>
        </div>

        {/* Safety & AI Transparency */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-border bg-secondary/35 px-4 py-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-verified" />
          <div className="space-y-1">
            <p>{lt(mission.safetyNote, lang)}</p>
            <p>
              {aiConsent
                ? t("შეფასება: ლოკალური რუბრიკა ნაგულისხმევად + არჩევითი AI შეფასება ჩართულია.")
                : t("შეფასება: მუშაობს ლოკალური სტანდარტული რუბრიკით (AI გამორთულია).")}
            </p>
          </div>
        </div>

        {/* Objectives & Criteria */}
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="font-display text-base font-semibold">{t("სასწავლო ამოცანები")}</h3>
            <ul className="mt-2.5 space-y-2 text-sm text-muted-foreground">
              {mission.objectives.map((o, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 text-xs font-semibold text-primary tabular-nums">{i + 1}.</span>
                  <span>{lt(o, lang)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-display text-base font-semibold">{t("წარმატების კრიტერიუმები")}</h3>
            <ul className="mt-2.5 space-y-2 text-sm text-muted-foreground">
              {mission.successCriteria.map((c, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-verified" />
                  <span>{lt(c, lang)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Preparation Vocabulary */}
        <div>
          <h3 className="font-display text-base font-semibold">{t("მოსამზადებელი ფრაზები")}</h3>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2" data-saved-tick={savedTick}>
            {mission.prepVocab.map((item) => {
              const vocabId = `${mission.targetLang}>${saveTarget}|${normalizeWord(item.word)}`;
              const isSaved = hasWord(vocabId);
              const meaningStr = lt(item.meaning, lang);
              return (
                <li
                  key={item.word}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/40 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p
                      dir={mission.targetLang === "he" ? "rtl" : "ltr"}
                      lang={mission.targetLang}
                      className="font-read text-lg font-semibold leading-snug"
                    >
                      {item.word}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {meaningStr}
                      {lang === "ka" && item.translitKa ? ` · ${item.translitKa}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ttsOk && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t("მოსმენა")}
                        onClick={() => speak(item.word, mission.targetLang === "he" ? "he-IL" : mission.targetLang === "en" ? "en-US" : "ka-GE")}
                        className="min-h-10 min-w-10 px-2"
                      >
                        <Volume2 className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={isSaved ? t("უკვე შენახულია") : t("ლექსიკონში შენახვა")}
                      disabled={isSaved}
                      onClick={() => savePrepWord(item.word, meaningStr, item.example)}
                      className="min-h-10 min-w-10 px-2"
                    >
                      {isSaved ? (
                        <BookmarkCheck className="h-4 w-4 text-verified" />
                      ) : (
                        <BookmarkPlus className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Adaptive Challenge Tier */}
        <div className="border-t border-border pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-base font-semibold">{t("სირთულის რეჟიმი")}</h3>
            <p className="text-xs text-muted-foreground">{lt(suggestion.reason, lang)}</p>
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {TIERS.map((k) => {
              const selected = tier === k;
              const xp = mission.xpRules[k];
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={selected}
                  disabled={Boolean(resumeAttempt)}
                  onClick={() => setTier(k)}
                  className={cn(
                    "min-h-12 rounded-2xl border p-3.5 text-start transition-colors",
                    selected
                      ? "border-primary bg-primary/10 shadow-glow"
                      : "border-border bg-secondary/35 hover:bg-secondary/60",
                    resumeAttempt && "opacity-75",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{t(CHALLENGE_LABEL_KEY[k])}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">+{xp} XP</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {k === "supported"
                      ? t("საყრდენი ფრაზებით და რბილი ზღვრით")
                      : k === "standard"
                        ? t("ბალანსირებული შეფასება მინიშნების არჩევით")
                        : t("საყრდენის გარეშე, მაღალი სიზუსტის მოთხოვნით")}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button
            size="lg"
            disabled={loading}
            onClick={() => onStart(tier, resumeAttempt?.attemptId)}
            className="min-h-12 rounded-full bg-gold px-7 text-primary-foreground shadow-glow"
          >
            <Play className="h-4 w-4" />
            {resumeAttempt
              ? t("სცენარის გაგრძელება")
              : t("სიმულაციის დაწყება")}
          </Button>
          <p className="text-xs text-muted-foreground tabular-nums">
            {mission.steps.length} {t("ეტაპი")} · +{mission.xpRules[tier]} XP ({t("კვირაში ერთხელ")})
          </p>
        </div>
      </section>
    </div>
  );
}
