import { useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Award,
  BookOpen,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Ear,
  Flag,
  HelpCircle,
  Loader2,
  MessageSquare,
  PenTool,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { sendScene, sendToReader, sendToShadow } from "@/lib/handoff";
import { useT } from "@/lib/i18n";
import {
  isListeningAvailable,
  saveLessonVocabCandidate,
  type LessonSectionKey,
  type LifeLessonRecord,
  type VocabCandidate,
} from "@/lib/life-lesson";
import { speak } from "@/lib/speech";
import type { Lang } from "@/lib/text";
import { keyOf } from "@/lib/translation-service";
import { useVocab } from "@/lib/vocab";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type PlayerTab = "source" | "vocab" | "grammar" | "comprehension" | "practice" | "quiz";

type LessonPlayerStageProps = {
  record: LifeLessonRecord;
  audioUrl: string | null;
  online: boolean;
  aiConsent: boolean;
  regeneratingSection: LessonSectionKey | null;
  onMarkSection: (section: LessonSectionKey) => void;
  onLinkVocab: (vocabKey: string) => void;
  onUpdateDraft: (taskIndex: number, value: string) => void;
  onReportAndRegenerate: (section: LessonSectionKey, reason: string) => Promise<boolean>;
  onCompleteQuiz: (score: number) => void;
  onDeleteLesson: () => void;
  onCreateNew: () => void;
};

const TTS_LOCALE: Record<Lang, string> = {
  he: "he-IL",
  en: "en-US",
  ka: "ka-GE",
};

const TABS: { id: PlayerTab; label: string }[] = [
  { id: "source", label: "წყარო" },
  { id: "vocab", label: "ლექსიკონი" },
  { id: "grammar", label: "გრამატიკა" },
  { id: "comprehension", label: "გაგება" },
  { id: "practice", label: "პრაქტიკა" },
  { id: "quiz", label: "ქვიზი" },
];

export function LessonPlayerStage({
  record,
  audioUrl,
  online,
  aiConsent,
  regeneratingSection,
  onMarkSection,
  onLinkVocab,
  onUpdateDraft,
  onReportAndRegenerate,
  onCompleteQuiz,
  onDeleteLesson,
  onCreateNew,
}: LessonPlayerStageProps) {
  const t = useT();
  const navigate = useNavigate();
  const allVocab = useVocab();
  const [tab, setTab] = useState<PlayerTab>("vocab");
  const [highlightedPara, setHighlightedPara] = useState<number | null>(null);
  const [revealedAnswers, setRevealedAnswers] = useState<Record<number, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const paraRefs = useRef<Record<number, HTMLLIElement | null>>({});

  const listeningOk = isListeningAvailable(record.hasUploadedAudio);

  const savedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const item of allVocab) {
      if ((item.profileId ?? "parent") === record.profileId) {
        set.add(item.id);
      }
    }
    return set;
  }, [allVocab, record.profileId]);

  const isVocabSaved = (cand: VocabCandidate) => {
    const k = keyOf(cand.word, record.sourceLang, record.targetLang);
    return savedKeys.has(k) || record.linkedVocabKeys.includes(k);
  };

  const handleSaveWord = (cand: VocabCandidate) => {
    const res = saveLessonVocabCandidate(cand, record);
    onLinkVocab(res.vocabKey);
    if (res.added) {
      toast.success(t("სიტყვა შენახულია პირად ლექსიკონში"));
    } else {
      toast(t("ეს სიტყვა უკვე გაქვს ლექსიკონში"));
    }
    onMarkSection("vocab");
  };

  const handleSaveAllVocab = () => {
    let addedCount = 0;
    let dupCount = 0;
    for (const cand of record.lesson.vocabCandidates) {
      const res = saveLessonVocabCandidate(cand, record);
      onLinkVocab(res.vocabKey);
      if (res.added) addedCount++;
      else dupCount++;
    }
    if (addedCount > 0) {
      toast.success(t("დაემატა {n} ახალი სიტყვა", { n: addedCount }));
    } else if (dupCount > 0) {
      toast(t("ყველა სიტყვა უკვე შენახულია ლექსიკონში"));
    }
    onMarkSection("vocab");
  };

  const jumpToSource = (paragraphIndex: number) => {
    setHighlightedPara(paragraphIndex);
    setTab("source");
    window.setTimeout(() => {
      paraRefs.current[paragraphIndex]?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const trackedSections: LessonSectionKey[] = [
    "vocab",
    "grammar",
    "comprehension",
    "speaking",
    "quiz",
  ];
  const doneCount = trackedSections.filter((s) => record.completedSections.includes(s)).length;

  const submitQuiz = () => {
    const items = record.lesson.reviewQuiz;
    if (items.length === 0) return;
    let correct = 0;
    items.forEach((q, idx) => {
      if (quizAnswers[idx] === q.answer) correct++;
    });
    const score = Math.round((correct / items.length) * 100);
    setQuizSubmitted(true);
    onMarkSection("quiz");
    onCompleteQuiz(score);
  };

  return (
    <div className="space-y-6">
      {/* Lesson header */}
      <header className="rounded-3xl luxury-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-semibold text-primary">
                {record.level}
              </span>
              <span className="rounded-full border border-border bg-secondary/60 px-2.5 py-0.5 uppercase">
                {record.sourceLang} → {record.targetLang}
              </span>
              <span className="tabular-nums">
                {doneCount} / {trackedSections.length} {t("სექცია")}
              </span>
            </div>
            <h2
              dir="auto"
              className="mt-2 font-display text-2xl font-bold text-foreground sm:text-3xl"
            >
              {record.title}
            </h2>
            <p dir="auto" className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {record.lesson.contextSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                sendToReader(record.correctedText);
                void navigate({ to: "/read" });
              }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t("მკითხველში გახსნა")}
            </Button>
            {listeningOk && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  sendToShadow(record.correctedText);
                  void navigate({ to: "/coach" });
                }}
              >
                <Ear className="h-3.5 w-3.5" />
                {t("ხმამაღლა კითხვა")}
              </Button>
            )}
            <Button size="sm" variant="ghost" className="rounded-xl" onClick={onCreateNew}>
              {t("ახალი მასალა")}
            </Button>
          </div>
        </div>

        {/* Honest section completion bar */}
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-gold transition-[width] duration-300"
            style={{ width: `${Math.round((doneCount / trackedSections.length) * 100)}%` }}
          />
        </div>

        {/* Delete source + derived content */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
          <span className="text-muted-foreground">
            {t("შენახული სიტყვები ამ გაკვეთილიდან")}:{" "}
            <strong className="tabular-nums text-foreground">
              {record.linkedVocabKeys.length}
            </strong>
          </span>
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-destructive">{t("წაიშალოს წყაროც და გაკვეთილიც?")}</span>
              <Button
                size="sm"
                variant="destructive"
                className="h-7 rounded-xl px-2.5 text-xs"
                onClick={onDeleteLesson}
              >
                {t("წაშლა")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 rounded-xl px-2 text-xs"
                onClick={() => setConfirmDelete(false)}
              >
                {t("გაუქმება")}
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 rounded-xl px-2 text-xs text-muted-foreground hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("წყაროსა და გაკვეთილის წაშლა")}
            </Button>
          )}
        </div>
      </header>

      {/* Player navigation tabs */}
      <div
        role="tablist"
        aria-label={t("გაკვეთილის სექციები")}
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-secondary/60 p-1.5"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              "shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm",
              tab === item.id
                ? "bg-gold text-primary-foreground shadow-glow"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground",
            )}
          >
            {t(item.label)}
          </button>
        ))}
      </div>

      {/* TAB 1: SOURCE + ADAPTED VERSION */}
      {tab === "source" && (
        <section className="space-y-5">
          <div className="rounded-3xl luxury-card p-5 sm:p-6">
            <h3 className="font-display text-lg font-semibold text-foreground">
              {t("დადასტურებული ორიგინალი ტექსტი")}
            </h3>
            {audioUrl && (
              <div className="mt-3 rounded-2xl border border-border bg-secondary/40 p-3">
                <audio controls src={audioUrl} className="w-full" />
              </div>
            )}
            <ol className="mt-4 space-y-3">
              {record.paragraphs.map((p) => (
                <li
                  key={p.index}
                  ref={(el) => {
                    paraRefs.current[p.index] = el;
                  }}
                  className={cn(
                    "rounded-2xl border p-4 transition-colors",
                    highlightedPara === p.index
                      ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                      : "border-border bg-background/40",
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {t("აბზაცი")} {p.index + 1}
                    </span>
                    {p.uncertain && (
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-600 dark:text-amber-300">
                        {t("დასაზუსტებელი მონაკვეთი")}
                      </span>
                    )}
                  </div>
                  <p dir="auto" className="font-read text-lg leading-relaxed text-foreground">
                    {p.text}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          {record.lesson.adaptedVersion && (
            <div className="rounded-3xl border border-primary/35 bg-primary/5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <h3 className="font-display text-lg font-semibold text-foreground">
                    {t("ადაპტირებული ვერსია (AI)")}
                  </h3>
                  <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    {record.lesson.adaptedVersion.level}
                  </span>
                </div>
                <ReportSectionControl
                  section="adapted"
                  busy={regeneratingSection === "adapted"}
                  disabled={!online || !aiConsent}
                  onSubmit={onReportAndRegenerate}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("ეს არის AI-ის მიერ გამარტივებული სასწავლო ვერსია და არ ცვლის ორიგინალ წყაროს.")}{" "}
                {record.lesson.adaptedVersion.note}
              </p>
              <p
                dir="auto"
                className="mt-4 whitespace-pre-wrap font-read text-lg leading-relaxed text-foreground"
              >
                {record.lesson.adaptedVersion.text}
              </p>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: VOCABULARY & EXPRESSIONS */}
      {tab === "vocab" && (
        <section className="space-y-5">
          <div className="rounded-3xl luxury-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {t("საკვანძო სიტყვები წყაროდან")} ({record.lesson.vocabCandidates.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t(
                    "1 კლიკით შეინახე პირად ლექსიკონში — დუბლიკატები არ იქმნება და ავტომატურად ემატება SM-2 გამეორებას.",
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {record.lesson.vocabCandidates.length > 0 && (
                  <Button
                    size="sm"
                    className="rounded-xl bg-gold text-primary-foreground shadow-glow"
                    onClick={handleSaveAllVocab}
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    {t("ყველა ახალი სიტყვის შენახვა")}
                  </Button>
                )}
                <ReportSectionControl
                  section="vocab"
                  busy={regeneratingSection === "vocab"}
                  disabled={!online || !aiConsent}
                  onSubmit={onReportAndRegenerate}
                />
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {record.lesson.vocabCandidates.map((cand, i) => {
                const saved = isVocabSaved(cand);
                return (
                  <article
                    key={`${cand.word}-${i}`}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-background/50 p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              dir="auto"
                              className="font-read text-xl font-bold text-foreground"
                            >
                              {cand.word}
                            </span>
                            {cand.pos && (
                              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                                {cand.pos}
                              </span>
                            )}
                            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                              {cand.difficulty}
                            </span>
                          </div>
                          <p dir="auto" className="mt-1 text-sm font-medium text-foreground">
                            {cand.meaning}
                          </p>
                        </div>

                        {listeningOk && (
                          <button
                            type="button"
                            aria-label={`${t("გამოთქმა")}: ${cand.word}`}
                            onClick={() => speak(cand.word, TTS_LOCALE[record.sourceLang])}
                            className="shrink-0 rounded-xl border border-border bg-secondary/70 p-2 text-muted-foreground hover:text-primary"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="mt-2.5 rounded-xl bg-secondary/40 p-2.5 text-xs">
                        <span className="font-medium text-subtle">
                          {t("წინადადება წყაროდან")}:{" "}
                        </span>
                        <span dir="auto" className="font-read text-foreground">
                          {cand.sourceSentence}
                        </span>
                      </div>

                      {cand.aiNote && (
                        <p dir="auto" className="mt-2 text-xs text-muted-foreground">
                          <span className="font-semibold text-primary">{t("AI შენიშვნა")}:</span>{" "}
                          {cand.aiNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                      <button
                        type="button"
                        onClick={() => jumpToSource(cand.sourceParagraphIndex)}
                        className="truncate text-xs text-primary hover:underline"
                      >
                        {t("აბზაცი")} {cand.sourceParagraphIndex + 1} ·{" "}
                        {cand.sourceSpan.slice(0, 28)}
                      </button>

                      <Button
                        size="sm"
                        variant={saved ? "secondary" : "outline"}
                        className="h-8 rounded-xl px-3 text-xs"
                        onClick={() => handleSaveWord(cand)}
                      >
                        {saved ? (
                          <BookmarkCheck className="h-3.5 w-3.5 text-verified" />
                        ) : (
                          <BookmarkPlus className="h-3.5 w-3.5" />
                        )}
                        {saved ? t("შენახულია") : t("შენახვა")}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {record.lesson.expressions.length > 0 && (
            <div className="rounded-3xl luxury-card p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {t("სასარგებლო გამოთქმები და კოლოკაციები")}
                </h3>
                <ReportSectionControl
                  section="expressions"
                  busy={regeneratingSection === "expressions"}
                  disabled={!online || !aiConsent}
                  onSubmit={onReportAndRegenerate}
                />
              </div>
              <ul className="mt-4 space-y-2.5">
                {record.lesson.expressions.map((exp, idx) => (
                  <li key={idx} className="rounded-2xl border border-border bg-background/50 p-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span dir="auto" className="font-read text-lg font-semibold text-foreground">
                        {exp.phrase}
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToSource(exp.sourceParagraphIndex)}
                        className="text-xs text-primary hover:underline"
                      >
                        {t("აბზაცი")} {exp.sourceParagraphIndex + 1}
                      </button>
                    </div>
                    <p dir="auto" className="mt-1 text-sm text-foreground">
                      {exp.meaning}
                    </p>
                    {exp.note && (
                      <p dir="auto" className="mt-1 text-xs text-muted-foreground">
                        {exp.note}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: GRAMMAR */}
      {tab === "grammar" && (
        <section className="rounded-3xl luxury-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-foreground">
                {t("გრამატიკული დაკვირვებები")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("წყაროდან მოყვანილი ფრაგმენტი და AI სასწავლო მაგალითი მკაფიოდ გამიჯნულია.")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl"
                onClick={() => onMarkSection("grammar")}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-verified" />
                {record.completedSections.includes("grammar")
                  ? t("შესწავლილია")
                  : t("მონიშნე შესწავლილად")}
              </Button>
              <ReportSectionControl
                section="grammar"
                busy={regeneratingSection === "grammar"}
                disabled={!online || !aiConsent}
                onSubmit={onReportAndRegenerate}
              />
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {record.lesson.grammarNotes.map((g, idx) => (
              <article key={idx} className="rounded-2xl border border-border bg-background/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 dir="auto" className="font-display text-base font-semibold text-foreground">
                    {g.title}
                  </h4>
                  <div className="flex items-center gap-2">
                    {g.certainty === "uncertain" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        {t("დაუზუსტებელი ანალიზი")}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => jumpToSource(g.sourceParagraphIndex)}
                      className="text-xs text-primary hover:underline"
                    >
                      {t("აბზაცი")} {g.sourceParagraphIndex + 1}
                    </button>
                  </div>
                </div>
                <p dir="auto" className="mt-2 text-sm leading-relaxed text-foreground">
                  {g.explanation}
                </p>
                {g.certainty === "uncertain" && g.uncertaintyNote && (
                  <p className="mt-2 rounded-xl bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                    {g.uncertaintyNote}
                  </p>
                )}
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-border/70 bg-secondary/40 p-2.5 text-xs">
                    <span className="block font-semibold text-subtle">{t("წყაროდან")}:</span>
                    <span dir="auto" className="mt-0.5 block font-read text-sm text-foreground">
                      {g.sourceSpan}
                    </span>
                  </div>
                  {g.aiExample && (
                    <div className="rounded-xl border border-primary/25 bg-primary/5 p-2.5 text-xs">
                      <span className="block font-semibold text-primary">{t("AI მაგალითი")}:</span>
                      <span dir="auto" className="mt-0.5 block font-read text-sm text-foreground">
                        {g.aiExample}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: COMPREHENSION & LISTENING */}
      {tab === "comprehension" && (
        <section className="space-y-5">
          <div className="rounded-3xl luxury-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold text-foreground">
                {t("გაგების შეკითხვები")}
              </h3>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => onMarkSection("comprehension")}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-verified" />
                  {record.completedSections.includes("comprehension")
                    ? t("შესწავლილია")
                    : t("მონიშნე შესწავლილად")}
                </Button>
                <ReportSectionControl
                  section="comprehension"
                  busy={regeneratingSection === "comprehension"}
                  disabled={!online || !aiConsent}
                  onSubmit={onReportAndRegenerate}
                />
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {record.lesson.comprehensionQuestions.map((q, idx) => (
                <article
                  key={idx}
                  className="rounded-2xl border border-border bg-background/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p dir="auto" className="font-medium text-foreground">
                      {idx + 1}. {q.question}
                    </p>
                    <button
                      type="button"
                      onClick={() => jumpToSource(q.sourceParagraphIndex)}
                      className="shrink-0 text-xs text-primary hover:underline"
                    >
                      {t("აბზაცი")} {q.sourceParagraphIndex + 1}
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {q.hint && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 rounded-xl px-2.5 text-xs"
                        onClick={() => setRevealedHints((s) => ({ ...s, [idx]: !s[idx] }))}
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        {revealedHints[idx] ? t("მინიშნების დამალვა") : t("მინიშნება")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-xl px-2.5 text-xs"
                      onClick={() => setRevealedAnswers((s) => ({ ...s, [idx]: !s[idx] }))}
                    >
                      {revealedAnswers[idx] ? t("პასუხის დამალვა") : t("პასუხის ნახვა")}
                    </Button>
                  </div>
                  {revealedHints[idx] && q.hint && (
                    <p
                      dir="auto"
                      className="mt-2 rounded-xl bg-secondary/50 p-2.5 text-xs text-muted-foreground"
                    >
                      {q.hint}
                    </p>
                  )}
                  {revealedAnswers[idx] && (
                    <p
                      dir="auto"
                      className="mt-2 rounded-xl border border-verified/30 bg-verified/10 p-2.5 text-sm text-foreground"
                    >
                      {q.answer}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </div>

          {/* Listening tasks: strictly gated on real uploaded audio or real browser speech */}
          <div className="rounded-3xl luxury-card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Ear className="h-4 w-4 text-primary" />
              <h3 className="font-display text-lg font-semibold text-foreground">
                {t("მოსმენის სავარჯიშოები")}
              </h3>
            </div>
            {!listeningOk ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t(
                  "მოსმენის დავალებები ამ მოწყობილობაზე ან ამ წყაროსთვის მიუწვდომელია — საჭიროა ატვირთული აუდიო ან ბრაუზერის ხმოვანი მხარდაჭერა.",
                )}
              </p>
            ) : record.lesson.listeningTasks.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t(
                  "ამ ტექსტის მოსასმენად შეგიძლია გამოიყენო „ხმამაღლა კითხვა“ ღილაკი ზემოთ, ან დაამატო აუდიო წყარო.",
                )}
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {audioUrl && <audio controls src={audioUrl} className="w-full" />}
                {record.lesson.listeningTasks.map((task, i) => (
                  <div key={i} className="rounded-2xl border border-border bg-background/50 p-4">
                    <p dir="auto" className="text-sm font-medium text-foreground">
                      {task.prompt}
                    </p>
                    <p dir="auto" className="mt-1.5 text-xs text-muted-foreground">
                      {task.focusQuestion}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-xl text-xs"
                        onClick={() => speak(task.script, TTS_LOCALE[record.sourceLang])}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        {t("მონაკვეთის მოსმენა")}
                      </Button>
                      <button
                        type="button"
                        onClick={() => jumpToSource(task.sourceParagraphIndex)}
                        className="text-xs text-primary hover:underline"
                      >
                        {t("აბზაცი")} {task.sourceParagraphIndex + 1}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 5: SPEAKING & WRITING PRACTICE */}
      {tab === "practice" && (
        <section className="space-y-5">
          {/* Speaking prompts */}
          <div className="rounded-3xl luxury-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {t("სასაუბრო სცენარები და როლური თამაში")}
                </h3>
              </div>
              <ReportSectionControl
                section="speaking"
                busy={regeneratingSection === "speaking"}
                disabled={!online || !aiConsent}
                onSubmit={onReportAndRegenerate}
              />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {record.lesson.speakingPrompts.map((sp, idx) => (
                <article
                  key={idx}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-background/50 p-4"
                >
                  <div>
                    <h4 dir="auto" className="font-semibold text-foreground">
                      {sp.title}
                    </h4>
                    <p dir="auto" className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {sp.scenario}
                    </p>
                    {sp.starterLine && (
                      <p
                        dir="auto"
                        className="mt-2 rounded-xl bg-secondary/50 p-2.5 font-read text-sm text-foreground"
                      >
                        “{sp.starterLine}”
                      </p>
                    )}
                    {sp.targetWords.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {sp.targetWords.map((w) => (
                          <span
                            key={w}
                            dir="auto"
                            className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground"
                          >
                            {w}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="rounded-xl bg-gold text-primary-foreground shadow-glow"
                    onClick={() => {
                      onMarkSection("speaking");
                      sendScene(
                        `${sp.title}\n${sp.scenario}\n${record.correctedText.slice(0, 900)}`,
                      );
                      void navigate({ to: "/teacher" });
                    }}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {t("გაითამაშე AI მასწავლებელთან")}
                  </Button>
                </article>
              ))}
            </div>
          </div>

          {/* Writing tasks */}
          <div className="rounded-3xl luxury-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PenTool className="h-4 w-4 text-primary" />
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {t("წერითი დავალებები")}
                </h3>
              </div>
              <ReportSectionControl
                section="writing"
                busy={regeneratingSection === "writing"}
                disabled={!online || !aiConsent}
                onSubmit={onReportAndRegenerate}
              />
            </div>

            <div className="mt-4 space-y-4">
              {record.lesson.writingTasks.map((wt, idx) => (
                <div key={idx} className="rounded-2xl border border-border bg-background/50 p-4">
                  <p dir="auto" className="text-sm font-medium text-foreground">
                    {wt.prompt}
                  </p>
                  {wt.targetWords.length > 0 && (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {t("გამოსაყენებელი სიტყვები")}: {wt.targetWords.join(", ")}
                    </p>
                  )}
                  <Textarea
                    dir="auto"
                    rows={3}
                    value={record.writingDrafts[idx] ?? ""}
                    onChange={(e) => onUpdateDraft(idx, e.target.value)}
                    placeholder={t("დაწერე შენი პასუხი აქ…")}
                    className="mt-3 resize-y rounded-xl border border-border bg-background-alt/70 font-read text-base"
                  />
                  {wt.modelHint && (
                    <p dir="auto" className="mt-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-primary">{t("ნიმუში / მინიშნება")}:</span>{" "}
                      {wt.modelHint}
                    </p>
                  )}
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  onMarkSection("writing");
                  toast.success(t("წერითი ნაწილი შენახულია"));
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-verified" />
                {t("წერის შენახვა")}
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* TAB 6: REVIEW QUIZ */}
      {tab === "quiz" && (
        <section className="rounded-3xl luxury-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-foreground">
                {t("შემაჯამებელი ქვიზი")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("შეამოწმე გაკვეთილის მასალა და დააგროვე XP.")}
              </p>
            </div>
            <ReportSectionControl
              section="quiz"
              busy={regeneratingSection === "quiz"}
              disabled={!online || !aiConsent}
              onSubmit={onReportAndRegenerate}
            />
          </div>

          <div className="mt-4 space-y-4">
            {record.lesson.reviewQuiz.map((q, idx) => {
              const chosen = quizAnswers[idx];
              const isCorrect = chosen === q.answer;
              return (
                <article
                  key={idx}
                  className="rounded-2xl border border-border bg-background/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p dir="auto" className="font-medium text-foreground">
                      {idx + 1}. {q.prompt}
                    </p>
                    <button
                      type="button"
                      onClick={() => jumpToSource(q.sourceParagraphIndex)}
                      className="text-xs text-primary hover:underline"
                    >
                      {t("აბზაცი")} {q.sourceParagraphIndex + 1}
                    </button>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const selected = chosen === opt;
                      const showRight = quizSubmitted && opt === q.answer;
                      const showWrong = quizSubmitted && selected && opt !== q.answer;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={quizSubmitted}
                          onClick={() => setQuizAnswers((prev) => ({ ...prev, [idx]: opt }))}
                          className={cn(
                            "rounded-xl border px-3 py-2 text-start text-sm transition-colors",
                            showRight
                              ? "border-verified bg-verified/15 text-foreground"
                              : showWrong
                                ? "border-destructive bg-destructive/15 text-destructive"
                                : selected
                                  ? "border-primary bg-primary/15 text-foreground"
                                  : "border-border bg-secondary/40 text-foreground hover:bg-secondary",
                          )}
                        >
                          <span dir="auto">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && (
                    <p
                      className={cn(
                        "mt-2 text-xs",
                        isCorrect ? "text-verified" : "text-muted-foreground",
                      )}
                    >
                      {isCorrect ? t("სწორია!") : `${t("სწორი პასუხი")}: ${q.answer}`}{" "}
                      {q.explanation ? `— ${q.explanation}` : ""}
                    </p>
                  )}
                </article>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            {record.quizScore !== null && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-verified">
                <Award className="h-4 w-4" />
                {t("ბოლო შედეგი")}: {record.quizScore}%
              </span>
            )}
            <Button
              size="lg"
              className="ms-auto rounded-xl bg-gold text-primary-foreground shadow-glow"
              disabled={
                record.lesson.reviewQuiz.length === 0 ||
                record.lesson.reviewQuiz.some((_, i) => !quizAnswers[i])
              }
              onClick={submitQuiz}
            >
              <CheckCircle2 className="h-4 w-4" />
              {t("ქვიზის დასრულება")}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function ReportSectionControl({
  section,
  busy,
  disabled,
  onSubmit,
}: {
  section: LessonSectionKey;
  busy: boolean;
  disabled: boolean;
  onSubmit: (section: LessonSectionKey, reason: string) => Promise<boolean>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  if (!open) {
    return (
      <Button
        size="sm"
        variant="ghost"
        disabled={busy || disabled}
        className="h-8 rounded-xl px-2.5 text-xs text-muted-foreground hover:text-foreground"
        onClick={() => setOpen(true)}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flag className="h-3.5 w-3.5" />}
        {t("ხარვეზის შეტყობინება")}
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t("რა არის გასასწორებელი?")}
        className="h-8 w-48 rounded-xl text-xs"
      />
      <Button
        size="sm"
        variant="outline"
        disabled={busy || disabled}
        className="h-8 rounded-xl px-2.5 text-xs"
        onClick={async () => {
          const ok = await onSubmit(section, reason);
          if (ok) {
            setOpen(false);
            setReason("");
          }
        }}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        {t("მხოლოდ ამ სექციის განახლება")}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-8 rounded-xl px-2 text-xs"
        onClick={() => setOpen(false)}
      >
        {t("გაუქმება")}
      </Button>
    </div>
  );
}
