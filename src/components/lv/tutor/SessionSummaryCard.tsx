// Grounded end-of-session summary card for the AI Tutor.
// Shows overview, key corrections, 1-click deduplicated vocabulary saving,
// follow-up practice tasks, one clear next action, and opt-in memory confirmation.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Brain,
  CheckCircle2,
  Compass,
  Sparkles,
  SpellCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { normalizeWord, type Lang } from "@/lib/text";
import {
  CORRECTION_CATEGORY_LABEL,
  MEMORY_CATEGORY_LABEL,
  type TutorObservedPattern,
  type TutorSessionSummary,
  type TutorVocabSuggestion,
} from "@/lib/tutor";
import { cn } from "@/lib/utils";
import { hasWord } from "@/lib/vocab";

type SessionSummaryCardProps = {
  summary: TutorSessionSummary;
  targetLang: Lang;
  nativeLang: Lang;
  memoryPaused: boolean;
  onSaveVocab: (item: TutorVocabSuggestion) => boolean;
  onSaveObservedPatterns: (patterns: TutorObservedPattern[]) => void;
  onStartTaskPrompt: (prompt: string) => void;
};

export function SessionSummaryCard({
  summary,
  targetLang,
  nativeLang,
  memoryPaused,
  onSaveVocab,
  onSaveObservedPatterns,
  onStartTaskPrompt,
}: SessionSummaryCardProps) {
  const t = useT();
  const [savedVocab, setSavedVocab] = useState<Record<string, boolean>>({});
  const [selectedPatterns, setSelectedPatterns] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(summary.observedPatterns.map((_, idx) => [idx, true])),
  );
  const [patternsSaved, setPatternsSaved] = useState(false);

  const vocabIdFor = (word: string) =>
    `${targetLang}>${nativeLang}|${normalizeWord(word)}`;

  const handleSaveWord = (item: TutorVocabSuggestion) => {
    const id = vocabIdFor(item.word);
    onSaveVocab(item);
    setSavedVocab((prev) => ({ ...prev, [id]: true }));
  };

  const togglePattern = (idx: number) => {
    setSelectedPatterns((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleSaveMemories = () => {
    const chosen = summary.observedPatterns.filter((_, idx) => Boolean(selectedPatterns[idx]));
    if (chosen.length === 0) return;
    onSaveObservedPatterns(chosen);
    setPatternsSaved(true);
  };

  return (
    <section
      data-testid="session-summary"
      aria-label={t("სესიის შეჯამება")}
      className="space-y-4 rounded-3xl border border-primary/35 bg-primary/5 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground">
          <CheckCircle2 className="h-5 w-5 text-verified" />
          <span>{t("სესიის შეჯამება")}</span>
        </h2>
        <span className="text-xs text-muted-foreground">{t("მხოლოდ ამ საუბარზე დაფუძნებული")}</span>
      </div>

      <p dir="auto" className="text-sm leading-relaxed text-foreground">
        {summary.overview}
      </p>

      {/* Key corrections */}
      {summary.keyCorrections.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <SpellCheck className="h-3.5 w-3.5 text-primary" />
            <span>{t("მთავარი შესწორებები")}</span>
          </h3>
          <ul className="space-y-2">
            {summary.keyCorrections.map((c, idx) => (
              <li
                key={`${c.original}-${idx}`}
                className="rounded-2xl border border-border/70 bg-card/80 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    {t(CORRECTION_CATEGORY_LABEL[c.category])}
                  </span>
                  <span dir="auto" className="line-through opacity-70">
                    {c.original}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-primary rtl:rotate-180" />
                  <span dir="auto" className="font-semibold text-foreground">
                    {c.suggested}
                  </span>
                </div>
                <p dir="auto" className="mt-1 text-muted-foreground">
                  {c.reason}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Useful vocabulary with 1-click SM-2 save */}
      {summary.usefulVocab.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("სასარგებლო სიტყვები და ფრაზები")}
          </h3>
          <div className="flex flex-wrap gap-2">
            {summary.usefulVocab.map((v, idx) => {
              const id = vocabIdFor(v.word);
              const isSaved = Boolean(savedVocab[id]) || hasWord(id);
              return (
                <button
                  key={`${v.word}-${idx}`}
                  type="button"
                  disabled={isSaved}
                  onClick={() => handleSaveWord(v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-colors",
                    isSaved
                      ? "border-verified/35 bg-verified/10 text-verified"
                      : "border-border/70 bg-card hover:border-primary/40 text-foreground",
                  )}
                >
                  {isSaved ? (
                    <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5 shrink-0 text-primary" />
                  )}
                  <span dir="auto" className="font-semibold">
                    {v.word}
                  </span>
                  <span dir="auto" className="text-muted-foreground">
                    — {v.meaning}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Follow-up practice tasks */}
      {summary.practiceTasks.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>{t("შემდეგი სავარჯიშოები")}</span>
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {summary.practiceTasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-border/70 bg-card/80 p-3 text-xs"
              >
                <div>
                  <p dir="auto" className="font-semibold text-foreground">
                    {task.title}
                  </p>
                  <p dir="auto" className="mt-1 text-muted-foreground">
                    {task.prompt}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 w-fit rounded-full text-xs"
                  onClick={() => onStartTaskPrompt(task.prompt)}
                >
                  {t("სცადე ახლა")}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Opt-in Learning Memory observations */}
      {summary.observedPatterns.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-border/70 bg-card/80 p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Brain className="h-4 w-4 text-primary" />
            <span>{t("შევინახოთ სასწავლო მეხსიერებაში?")}</span>
          </h3>
          <p className="text-[11px] text-muted-foreground">
            {memoryPaused
              ? t("მეხსიერება დაპაუზებულია — სურვილისამებრ ჩართე მეხსიერების პანელიდან.")
              : t("აირჩიე მხოლოდ ის დაკვირვებები, რისი დამახსოვრებაც გინდა. არაფერი ინახება შენი თანხმობის გარეშე.")}
          </p>
          <ul className="space-y-1.5">
            {summary.observedPatterns.map((p, idx) => (
              <li key={`${p.content}-${idx}`} className="flex items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  disabled={patternsSaved || memoryPaused}
                  checked={Boolean(selectedPatterns[idx])}
                  onChange={() => togglePattern(idx)}
                  className="mt-0.5 h-3.5 w-3.5 accent-primary"
                />
                <div className="min-w-0">
                  <span className="me-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    {t(MEMORY_CATEGORY_LABEL[p.category])}
                  </span>
                  <span dir="auto" className="font-medium text-foreground">
                    {p.content}
                  </span>
                  <span dir="auto" className="block text-[11px] text-muted-foreground">
                    {p.reason}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {!memoryPaused && (
            <Button
              type="button"
              size="sm"
              disabled={patternsSaved}
              className="h-8 rounded-full bg-gold px-4 text-xs"
              onClick={handleSaveMemories}
            >
              {patternsSaved ? t("შენახულია მეხსიერებაში") : t("არჩეულების შენახვა მეხსიერებაში")}
            </Button>
          )}
        </div>
      )}

      {/* One clear next action + links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-background/70 px-4 py-3">
        <div className="flex items-start gap-2 text-sm">
          <Compass className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p dir="auto" className="font-medium text-foreground">
            <span className="text-muted-foreground">{t("შემდეგი ნაბიჯი")}:</span> {summary.nextAction}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 rounded-full text-xs">
            <Link to="/vocabulary">{t("ლექსიკონი")}</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="h-8 rounded-full text-xs">
            <Link to="/intelligence">{t("ენის ინტელექტი")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
