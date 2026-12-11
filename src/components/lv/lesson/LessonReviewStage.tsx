import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  Languages,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Dropdown } from "@/components/lv/Dropdown";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/lib/i18n";
import {
  detectSourceLanguage,
  findUncertainSpans,
  MAX_TEXT_CHARS,
  resolveTargetLang,
  type CefrLevel,
  type ExtractedParagraph,
  type LearningGoal,
  type LessonEmphasis,
  type LessonLengthPref,
  type SourceType,
} from "@/lib/life-lesson";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";

export type ReviewConfig = {
  title: string;
  sourceLang: Lang;
  langConfirmed: boolean;
  targetLang: Lang;
  level: CefrLevel;
  lengthPref: LessonLengthPref;
  emphasis: LessonEmphasis;
  goal: LearningGoal;
  includeAdapted: boolean;
};

type LessonReviewStageProps = {
  sourceType: SourceType;
  rawText: string;
  paragraphs: ExtractedParagraph[];
  previews: string[];
  audioUrl: string | null;
  note: string | null;
  config: ReviewConfig;
  online: boolean;
  aiConsent: boolean;
  onParagraphsChange: (next: ExtractedParagraph[]) => void;
  onConfigChange: (patch: Partial<ReviewConfig>) => void;
  onBack: () => void;
  onGenerate: () => void;
};

const LANG_OPTIONS: { value: Lang; label: string }[] = [
  { value: "he", label: "עברית" },
  { value: "en", label: "English" },
  { value: "ka", label: "ქართული" },
];

const LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

const LENGTH_OPTIONS: { value: LessonLengthPref; label: string }[] = [
  { value: "short", label: "მოკლე" },
  { value: "standard", label: "სტანდარტული" },
  { value: "deep", label: "ღრმა" },
];

const EMPHASIS_OPTIONS: { value: LessonEmphasis; label: string }[] = [
  { value: "balanced", label: "ბალანსირებული" },
  { value: "vocabulary", label: "ლექსიკა" },
  { value: "reading", label: "კითხვა" },
  { value: "grammar", label: "გრამატიკა" },
  { value: "speaking", label: "საუბარი" },
  { value: "writing", label: "წერა" },
];

const GOAL_OPTIONS: { value: LearningGoal; label: string }[] = [
  { value: "general", label: "ზოგადი გაგება" },
  { value: "reading", label: "თავისუფალი კითხვა" },
  { value: "vocabulary", label: "სიტყვების დაგროვება" },
  { value: "grammar", label: "გრამატიკის ათვისება" },
  { value: "speaking", label: "ყოველდღიური საუბარი" },
];

export function LessonReviewStage({
  sourceType,
  rawText,
  paragraphs,
  previews,
  audioUrl,
  note,
  config,
  online,
  aiConsent,
  onParagraphsChange,
  onConfigChange,
  onBack,
  onGenerate,
}: LessonReviewStageProps) {
  const t = useT();
  const [mobileTab, setMobileTab] = useState<"edit" | "source">("edit");

  const combinedText = paragraphs
    .map((p) => p.text.trim())
    .filter(Boolean)
    .join("\n\n");
  const detection = detectSourceLanguage(combinedText, [config.sourceLang]);
  const uncertainSpans = findUncertainSpans(paragraphs);
  const charCount = combinedText.length;
  const tooLong = charCount > MAX_TEXT_CHARS;
  const needsLangConfirmation = detection.ambiguous && !config.langConfirmed;

  const updateParagraph = (index: number, nextText: string) => {
    const next = paragraphs.map((p, i) =>
      i === index
        ? {
            ...p,
            text: nextText,
            uncertain:
              nextText.includes("[?]") || (typeof p.confidence === "number" && p.confidence < 80),
          }
        : p,
    );
    onParagraphsChange(next);
  };

  const removeParagraph = (index: number) => {
    const filtered = paragraphs
      .filter((_, i) => i !== index)
      .map((p, idx) => ({ ...p, index: idx }));
    onParagraphsChange(filtered);
  };

  const addParagraph = () => {
    onParagraphsChange([...paragraphs, { index: paragraphs.length, text: "" }]);
  };

  const revertRaw = () => {
    const parts = rawText
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text, index) => ({ index, text }));
    onParagraphsChange(parts.length ? parts : [{ index: 0, text: rawText }]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="-ms-2 rounded-xl text-muted-foreground"
            onClick={onBack}
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            {t("მასალის შეცვლა")}
          </Button>
          <h2 className="mt-1 font-display text-2xl font-bold text-foreground">
            {t("წყაროს შემოწმება და ჩასწორება")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t(
              "ამოღებული ტექსტი არ ითარგმნება და არ იკვეცება ავტომატურად — შეასწორე აბზაცები გაკვეთილის შექმნამდე.",
            )}
          </p>
        </div>

        {/* Mobile tab toggle */}
        <div
          className="flex rounded-xl border border-border bg-secondary/70 p-1 lg:hidden"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "edit"}
            onClick={() => setMobileTab("edit")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              mobileTab === "edit"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground",
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            {t("ტექსტის ჩასწორება")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "source"}
            onClick={() => setMobileTab("source")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              mobileTab === "source"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground",
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            {t("ორიგინალი წყარო")}
          </button>
        </div>
      </div>

      {note && (
        <p className="rounded-2xl border border-border bg-secondary/50 px-4 py-2.5 text-xs text-muted-foreground">
          {note}
        </p>
      )}

      {/* Side-by-side on desktop, stacked/tabbed on mobile */}
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        {/* Source viewer panel */}
        <section
          aria-label={t("ორიგინალი წყარო")}
          className={cn(
            "rounded-3xl luxury-card p-5",
            mobileTab === "source" ? "block" : "hidden lg:block",
          )}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t("ორიგინალი წყარო")}</h3>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] uppercase text-muted-foreground">
              {sourceType}
            </span>
          </div>

          {previews.length > 0 && (
            <div className="space-y-3">
              {previews.map((src, i) => (
                <figure
                  key={i}
                  className="overflow-hidden rounded-2xl border border-border bg-background/60"
                >
                  <img
                    src={src}
                    alt={`${t("გვერდი")} ${i + 1}`}
                    className="max-h-96 w-full object-contain"
                  />
                  <figcaption className="border-t border-border/60 px-3 py-1.5 text-[11px] text-muted-foreground">
                    {t("გვერდი")} {i + 1}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}

          {audioUrl && (
            <div className="mb-3 rounded-2xl border border-border bg-secondary/40 p-4">
              <p className="mb-2 text-xs font-medium text-foreground">{t("ატვირთული აუდიო")}</p>
              <audio controls src={audioUrl} className="w-full" />
            </div>
          )}

          {previews.length === 0 && !audioUrl && (
            <div className="max-h-96 overflow-y-auto rounded-2xl border border-border bg-background-alt/60 p-4">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-subtle">
                {t("საწყისი ამოღებული ტექსტი")}
              </p>
              <pre
                dir="auto"
                className="whitespace-pre-wrap font-read text-sm leading-relaxed text-muted-foreground"
              >
                {rawText}
              </pre>
            </div>
          )}
        </section>

        {/* Editable paragraphs panel */}
        <section
          aria-label={t("ტექსტის ჩასწორება")}
          className={cn(
            "rounded-3xl luxury-card p-5",
            mobileTab === "edit" ? "block" : "hidden lg:block",
          )}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("ამოღებული აბზაცები")} ({paragraphs.length})
            </h3>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "text-xs tabular-nums",
                  tooLong ? "font-semibold text-destructive" : "text-muted-foreground",
                )}
              >
                {charCount} / {MAX_TEXT_CHARS}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 rounded-xl px-2 text-xs"
                onClick={revertRaw}
              >
                <RotateCcw className="h-3 w-3" />
                {t("საწყისზე დაბრუნება")}
              </Button>
            </div>
          </div>

          {uncertainSpans.length > 0 && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <p className="font-semibold">
                  {t("აღმოჩნდა დასაზუსტებელი მონაკვეთები")} ({uncertainSpans.length})
                </p>
                <p className="mt-0.5 text-muted-foreground">
                  {t(
                    "[?] ნიშნები ან დაბალი სანდოობის აბზაცები შეგიძლია შეასწორო ორიგინალთან შედარებით.",
                  )}
                </p>
              </div>
            </div>
          )}

          <ol className="space-y-3">
            {paragraphs.map((p, idx) => {
              const hasMarker = p.text.includes("[?]");
              const lowConf = typeof p.confidence === "number" && p.confidence < 80;
              return (
                <li
                  key={idx}
                  className={cn(
                    "rounded-2xl border p-3",
                    hasMarker || lowConf
                      ? "border-amber-500/50 bg-amber-500/5"
                      : "border-border bg-background/40",
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("აბზაცი")} {idx + 1}
                      </span>
                      {typeof p.confidence === "number" && (
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
                          {p.confidence}%
                        </span>
                      )}
                      {(hasMarker || lowConf) && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          {t("დასაზუსტებელი")}
                        </span>
                      )}
                    </div>
                    {paragraphs.length > 1 && (
                      <button
                        type="button"
                        aria-label={t("აბზაცის წაშლა")}
                        onClick={() => removeParagraph(idx)}
                        className="rounded-lg p-1 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <Textarea
                    dir="auto"
                    value={p.text}
                    rows={Math.min(10, Math.max(2, Math.ceil(Math.max(1, p.text.length) / 56)))}
                    onChange={(e) => updateParagraph(idx, e.target.value)}
                    aria-label={`${t("აბზაცი")} ${idx + 1}`}
                    className="resize-y border-0 bg-transparent p-0 font-read text-lg shadow-none focus-visible:ring-0"
                  />
                </li>
              );
            })}
          </ol>

          <Button size="sm" variant="outline" className="mt-3 rounded-xl" onClick={addParagraph}>
            <Plus className="h-3.5 w-3.5" />
            {t("აბზაცის დამატება")}
          </Button>
        </section>
      </div>

      {/* Language detection confirmation & Lesson personalization */}
      <section
        aria-label={t("გაკვეთილის პარამეტრები")}
        className="rounded-3xl luxury-card p-5 sm:p-6"
      >
        <div className="grid gap-5 md:grid-cols-2">
          {/* Source language + ambiguity check */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Languages className="h-4 w-4 text-primary" />
                {t("წყაროს ენა")}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {t("ამოცნობა")}: {detection.lang.toUpperCase()} ({detection.confidence}%)
              </span>
            </div>

            {needsLangConfirmation && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
              >
                {t("ტექსტი მოკლეა ან შერეულია — დაადასტურე წყაროს ძირითადი ენა.")}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    onConfigChange({
                      sourceLang: opt.value,
                      langConfirmed: true,
                      targetLang: resolveTargetLang(opt.value, config.targetLang),
                    })
                  }
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                    config.sourceLang === opt.value
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
              {detection.ambiguous && !config.langConfirmed && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-xl border-verified/50 text-xs text-verified"
                  onClick={() => onConfigChange({ langConfirmed: true })}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t("დავადასტურე")}
                </Button>
              )}
            </div>

            <div className="pt-2">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                {t("ახსნისა და თარგმანის ენა")}
              </p>
              <div className="flex flex-wrap gap-2">
                {LANG_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={opt.value === config.sourceLang}
                    onClick={() => onConfigChange({ targetLang: opt.value })}
                    className={cn(
                      "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40",
                      config.targetLang === opt.value
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Personalization settings */}
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("დონე (CEFR)")}</p>
              <div className="flex flex-wrap gap-1.5">
                {LEVELS.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => onConfigChange({ level: lv })}
                    className={cn(
                      "rounded-xl border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors",
                      config.level === lv
                        ? "border-primary bg-gold text-primary-foreground shadow-glow"
                        : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {lv}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  {t("გაკვეთილის მოცულობა")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {LENGTH_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onConfigChange({ lengthPref: opt.value })}
                      className={cn(
                        "rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors",
                        config.lengthPref === opt.value
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t(opt.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  {t("სწავლის მიზანი")}
                </p>
                <Dropdown
                  label={t("სწავლის მიზანი")}
                  value={config.goal}
                  onChange={(v) => onConfigChange({ goal: v })}
                  className="h-9 w-full justify-between rounded-xl border-border bg-secondary/60 px-3 text-xs text-foreground"
                  options={GOAL_OPTIONS.map((g) => ({
                    value: g.value,
                    label: t(g.label),
                  }))}
                />
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t("აქცენტი")}</p>
              <div className="flex flex-wrap gap-1.5">
                {EMPHASIS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onConfigChange({ emphasis: opt.value })}
                    className={cn(
                      "rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors",
                      config.emphasis === opt.value
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(opt.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/40 px-3.5 py-2.5">
              <Label htmlFor="ltl-adapted" className="text-xs leading-snug text-foreground">
                {t("დაამატე გამარტივებული ვერსია (AI ადაპტაცია)")}
              </Label>
              <Switch
                id="ltl-adapted"
                checked={config.includeAdapted}
                onCheckedChange={(v) => onConfigChange({ includeAdapted: v })}
              />
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="text-xs text-muted-foreground">
            {!aiConsent
              ? t("AI დამუშავება გამორთულია — ჩართე თანხმობა გენერაციისთვის.")
              : !online
                ? t("გაკვეთილის შესაქმნელად საჭიროა ინტერნეტი.")
                : needsLangConfirmation
                  ? t("დაადასტურე წყაროს ენა გაგრძელებამდე.")
                  : t("გაკვეთილის ყოველი განმარტება მიებმება წყაროს კონკრეტულ აბზაცს.")}
          </div>
          <Button
            size="lg"
            className="rounded-xl bg-gold text-primary-foreground shadow-glow"
            disabled={!combinedText || tooLong || !aiConsent || !online || needsLangConfirmation}
            onClick={onGenerate}
          >
            <Sparkles className="h-4 w-4" />
            {t("გაკვეთილის შექმნა")}
          </Button>
        </div>
      </section>
    </div>
  );
}
