// Mission Completion summary: explicit simulated vs demonstrated skill vs unverified real-world try,
// honest reward display, vocabulary save, optional reflection, and cross-app follow-up links.
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, BookmarkCheck, BookmarkPlus, CheckCircle2, Compass, GraduationCap, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { sendScene } from "@/lib/handoff";
import { useT, useUiLang } from "@/lib/i18n";
import type { MissionAttemptRecord, MissionPublicSpec } from "@/lib/missions";
import { normalizeWord } from "@/lib/text";
import { addWord, hasWord } from "@/lib/vocab";
import { lt } from "./helpers";

type Props = {
  mission: MissionPublicSpec;
  attempt: MissionAttemptRecord;
  xpAwarded: number;
  alreadyClaimed: boolean;
  rewardVerified?: boolean;
  onSaveReflection: (args: { reflectionNote?: string; realWorldTryNote?: string }) => Promise<boolean>;
  onPracticeAgain: () => void;
  onBackToCatalog: () => void;
};

export function MissionCompletion({
  mission,
  attempt,
  xpAwarded,
  alreadyClaimed,
  rewardVerified = false,
  onSaveReflection,
  onPracticeAgain,
  onBackToCatalog,
}: Props) {
  const t = useT();
  const { lang } = useUiLang();
  const navigate = useNavigate();
  const [reflection, setReflection] = useState(attempt.reflectionNote ?? "");
  const [realWorldNote, setRealWorldNote] = useState(attempt.realWorldSelfReport?.note ?? "");
  const [savingNote, setSavingNote] = useState(false);
  const [savedTick, setSavedTick] = useState(0);

  const handleSaveNotes = async () => {
    setSavingNote(true);
    try {
      const ok = await onSaveReflection({
        reflectionNote: reflection,
        realWorldTryNote: realWorldNote,
      });
      if (ok) toast.success(t("შენიშვნა შენახულია"));
    } finally {
      setSavingNote(false);
    }
  };

  const handleOpenTeacher = () => {
    sendScene(mission.followUp.teacherScenePrompt, mission.targetLang);
    void navigate({ to: "/teacher" });
  };

  const target = lang === "ka" ? "ka" : "en";

  return (
    <div className="space-y-6">
      <section className="rounded-3xl luxury-card p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-verified">
              <CheckCircle2 className="h-4 w-4" />
              {t("სიმულაციური პრაქტიკა დასრულებულია")}
            </p>
            <h2 className="font-display text-2xl font-bold md:text-3xl">
              {lt(mission.title, lang)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {attempt.masteryTier === "independent_demonstrated"
                ? t("დამოუკიდებელი შედეგი დადასტურდა (მინიშნებისა და AI დახმარების გარეშე).")
                : t("პრაქტიკული სიმულაცია შესრულებულია — სცადე დამოუკიდებლად მეტი მტკიცებულებისთვის.")}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-secondary/50 px-4 py-3 text-end tabular-nums">
            <p className="text-xs text-muted-foreground">{t("ქულა და ჯილდო")}</p>
            <p className="font-display text-xl font-bold">
              {attempt.score ?? 0}% ·{" "}
              {alreadyClaimed
                ? t("ამ კვირაში უკვე მიღებულია (+0 XP)")
                : `+${xpAwarded} XP`}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground" data-testid="reward-provenance">
              {rewardVerified || attempt.rewardVerified
                ? t("სერვერით დადასტურებული ჯილდო")
                : t("ლოკალური პრაქტიკის XP — სერვერული ჯილდოსთვის შედი ანგარიშში")}
            </p>
          </div>
        </div>

        {/* Scientific Honesty Notice */}
        <p className="rounded-2xl bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
          {t("ეს სესია არის უსაფრთხო ენობრივი სიმულაცია აპლიკაციაში და არ ნიშნავს რეალურ ცხოვრებაში დამოუკიდებელ გადამოწმებას.")}
        </p>

        {/* Save Prep Phrases */}
        <div>
          <h3 className="font-display text-base font-semibold">{t("გამოსადეგი ფრაზების შენახვა")}</h3>
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2" data-saved-tick={savedTick}>
            {mission.prepVocab.map((item) => {
              const vocabId = `${mission.targetLang}>${target}|${normalizeWord(item.word)}`;
              const isSaved = hasWord(vocabId);
              const meaning = lt(item.meaning, lang);
              return (
                <li
                  key={item.word}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-secondary/35 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p dir={mission.targetLang === "he" ? "rtl" : "ltr"} lang={mission.targetLang} className="font-read font-semibold">
                      {item.word}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{meaning}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isSaved}
                    onClick={() => {
                      addWord({
                        id: vocabId,
                        word: item.word,
                        meaning,
                        src: mission.targetLang,
                        target,
                        source: "dictionary",
                      });
                      setSavedTick((n) => n + 1);
                    }}
                    className="min-h-10 min-w-10 px-2"
                  >
                    {isSaved ? <BookmarkCheck className="h-4 w-4 text-verified" /> : <BookmarkPlus className="h-4 w-4" />}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Optional Reflection & Unverified Real-World Self-Report */}
        <div className="grid gap-4 border-t border-border pt-5 md:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="mission-reflection" className="text-sm font-medium">
              {t("მოკლე რეფლექსია (არასავალდებულო)")}
            </label>
            <Textarea
              id="mission-reflection"
              dir="auto"
              rows={2}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder={t("რა იყო ადვილი ან რა ფრაზა გინდა გაიმეორო?")}
              className="rounded-2xl"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="real-world-try" className="text-sm font-medium">
              {t("რეალურ ცხოვრებაში ცდის ჩანიშვნა (დაუდასტურებელი თვითშეფასება)")}
            </label>
            <Textarea
              id="real-world-try"
              dir="auto"
              rows={2}
              value={realWorldNote}
              onChange={(e) => setRealWorldNote(e.target.value)}
              placeholder={t("მაგ.: კაფეში ებრაულად ვცადე შეკვეთა (XP-ს არ ამატებს)")}
              className="rounded-2xl"
            />
            {attempt.realWorldSelfReport && (
              <p className="text-xs text-muted-foreground">
                {t("სტატუსი: დაუდასტურებელი თვითშეფასება შენახულია.")}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={savingNote}
            onClick={() => void handleSaveNotes()}
            className="min-h-11 rounded-full"
          >
            {t("რეფლექსიის შენახვა")}
          </Button>
        </div>

        {/* Follow-Up Next Steps Across LinguaVision */}
        <div className="border-t border-border pt-5 space-y-3">
          <h3 className="font-display text-base font-semibold">{t("შემდეგი ნაბიჯები")}</h3>
          <p className="text-xs text-muted-foreground">{lt(mission.followUp.summaryNote, lang)}</p>
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={handleOpenTeacher} className="min-h-11 rounded-full bg-gold text-primary-foreground">
              <GraduationCap className="h-4 w-4" />
              {t("გაგრძელება AI მასწავლებელთან")}
            </Button>
            <Button asChild variant="outline" className="min-h-11 rounded-full">
              <Link to="/practice" search={{ tab: mission.followUp.practiceTab }}>
                <Sparkles className="h-4 w-4" />
                {t("პრაქტიკის სავარჯიშო")}
              </Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11 rounded-full">
              <Link to="/intelligence">
                <Compass className="h-4 w-4" />
                {t("ჩემი ენის ინტელექტი")}
              </Link>
            </Button>
            <Button variant="ghost" onClick={onPracticeAgain} className="min-h-11 rounded-full">
              <RotateCcw className="h-4 w-4" />
              {t("ხელახლა ვარჯიში")}
            </Button>
            <Button variant="ghost" onClick={onBackToCatalog} className="min-h-11 rounded-full">
              {t("ყველა მისია")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
