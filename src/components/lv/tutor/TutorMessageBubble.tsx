// Individual AI Tutor conversation bubble with structured non-shaming corrections,
// optional native gloss toggle, 1-click deduplicated vocabulary save, TTS playback,
// and response feedback/reporting.
import { useState } from "react";
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Flag,
  HelpCircle,
  Languages,
  Lightbulb,
  Mic,
  ShieldAlert,
  Sparkles,
  SpellCheck,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { canSpeak, speak } from "@/lib/speech";
import { normalizeWord, type Lang } from "@/lib/text";
import {
  CORRECTION_CATEGORY_LABEL,
  type FeedbackReason,
  type TutorMessage,
  type TutorVocabSuggestion,
} from "@/lib/tutor";
import { cn } from "@/lib/utils";
import { hasWord } from "@/lib/vocab";

const VOICE: Record<Lang, string> = {
  he: "he-IL",
  en: "en-US",
  ka: "ka-GE",
};

const FEEDBACK_REASONS: { id: FeedbackReason; labelKey: string }[] = [
  { id: "inaccurate_grammar", labelKey: "გრამატიკული უზუსტობა" },
  { id: "wrong_translation", labelKey: "არასწორი თარგმანი" },
  { id: "too_complex", labelKey: "ზედმეტად რთულია" },
  { id: "unsafe_or_harmful", labelKey: "უსაფრთხოების პრობლემა" },
  { id: "other", labelKey: "სხვა" },
];

type TutorMessageBubbleProps = {
  msg: TutorMessage;
  targetLang: Lang;
  nativeLang: Lang;
  ttsRate: number;
  showNativeByDefault: boolean;
  isStreaming?: boolean;
  onSaveVocab: (item: TutorVocabSuggestion) => boolean;
  onReportMessage: (msgId: string, reason: FeedbackReason, details: string) => void;
  onPracticePronunciation?: (text: string) => void;
};

export function TutorMessageBubble({
  msg,
  targetLang,
  nativeLang,
  ttsRate,
  showNativeByDefault,
  isStreaming = false,
  onSaveVocab,
  onReportMessage,
  onPracticePronunciation,
}: TutorMessageBubbleProps) {
  const t = useT();
  const [showGloss, setShowGloss] = useState(showNativeByDefault);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<FeedbackReason>("inaccurate_grammar");
  const [details, setDetails] = useState("");
  const [savedKeys, setSavedKeys] = useState<Record<string, boolean>>({});

  const vocabIdFor = (word: string) =>
    `${targetLang}>${nativeLang}|${normalizeWord(word)}`;

  const handleSave = (v: TutorVocabSuggestion) => {
    const id = vocabIdFor(v.word);
    onSaveVocab(v);
    setSavedKeys((prev) => ({ ...prev, [id]: true }));
  };

  const submitReport = () => {
    onReportMessage(msg.id, reason, details.trim());
    setReporting(false);
    setDetails("");
  };

  if (msg.role === "user") {
    return (
      <div className="animate-rise ms-auto max-w-[85%] rounded-2xl bg-gold px-4 py-3 text-primary-foreground shadow-glow">
        <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
          {msg.content}
        </p>
      </div>
    );
  }

  return (
    <article
      data-testid={isStreaming ? "streaming-tutor-bubble" : undefined}
      className={cn(
        "animate-rise max-w-[92%] rounded-2xl border px-4 py-3.5 sm:max-w-[86%]",
        msg.safetyNotice
          ? "border-amber-500/40 bg-amber-500/10 text-foreground"
          : "border-border/70 bg-background-alt/85 text-foreground",
      )}
    >
      {/* Header row */}
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-ai">
        <span className="flex items-center gap-1.5">
          {msg.safetyNotice ? (
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>{msg.safetyNotice ? t("უსაფრთხოების შეტყობინება") : t("AI მასწავლებელი")}</span>
          {isStreaming && (
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
              {t("პასუხობს…")}
            </span>
          )}
          {!isStreaming && msg.incomplete && (
            <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
              {t("შეწყვეტილი პასუხი")}
            </span>
          )}
        </span>

        {!isStreaming && (
          <div className="ms-auto flex items-center gap-1">
            {msg.nativeGloss && (
              <button
                type="button"
                onClick={() => setShowGloss((v) => !v)}
                aria-expanded={showGloss}
                className="inline-flex items-center gap-1 rounded-full border border-border/70 px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <Languages className="h-3 w-3" />
                <span>{showGloss ? t("თარგმანის დამალვა") : t("განმარტება")}</span>
              </button>
            )}
            {onPracticePronunciation && !msg.safetyNotice && msg.content.trim() && (
              <button
                type="button"
                aria-label={t("გამოთქმის შეფასება")}
                title={t("გამოთქმის შეფასება")}
                className="rounded-full p-1 text-muted-foreground transition-colors hover:text-primary"
                onClick={() => onPracticePronunciation(msg.content.replace(/\*\*/g, "").trim())}
              >
                <Mic className="h-3.5 w-3.5" />
              </button>
            )}
            {canSpeak() && !msg.safetyNotice && (
              <button
                type="button"
                aria-label={t("მოსმენა")}
                className="rounded-full p-1 text-muted-foreground transition-colors hover:text-primary"
                onClick={() => speak(msg.content, VOICE[targetLang], ttsRate)}
              >
                <Volume2 className="h-4 w-4" />
              </button>
            )}
            {!msg.safetyNotice && (
              <button
                type="button"
                aria-label={t("პასუხის შეფასება")}
                title={t("პასუხის შეფასება")}
                disabled={Boolean(msg.reported)}
                onClick={() => setReporting((v) => !v)}
                className={cn(
                  "rounded-full p-1 transition-colors",
                  msg.reported
                    ? "text-amber-500 opacity-75"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Flag className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main reply */}
      <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
        {msg.content ? msg.content.replace(/\*\*/g, "") : isStreaming ? "" : ""}
        {isStreaming && (
          <span
            data-testid="streaming-cursor"
            aria-hidden="true"
            className="ms-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary align-middle"
          />
        )}
      </p>

      {/* Optional native-language gloss */}
      {msg.nativeGloss && showGloss && (
        <p
          dir="auto"
          data-testid="native-gloss"
          className="mt-2 rounded-xl border border-border/60 bg-card/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground"
        >
          {msg.nativeGloss}
        </p>
      )}

      {/* Structured corrections */}
      {msg.corrections && msg.corrections.length > 0 && (
        <div data-testid="correction" className="mt-3 space-y-2">
          {msg.corrections.map((c, idx) => (
            <div
              key={`${c.original}-${idx}`}
              className="rounded-xl border border-primary/25 bg-primary/8 px-3 py-2.5 text-sm"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-primary">
                <SpellCheck className="h-3.5 w-3.5" />
                <span>{t("შესწორება")}</span>
                <span className="rounded-md border border-primary/25 bg-background/70 px-1.5 py-0.5 text-[10px]">
                  {t(CORRECTION_CATEGORY_LABEL[c.category])}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm">
                <span dir="auto" className="line-through opacity-70">
                  {c.original}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary rtl:rotate-180" />
                <span dir="auto" className="font-semibold text-foreground">
                  {c.suggested}
                </span>
              </div>
              <p dir="auto" className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {c.reason}
              </p>
              {c.naturalAlternative && c.naturalAlternative !== c.suggested && (
                <p dir="auto" className="mt-1 text-xs text-foreground/85">
                  <span className="font-medium text-muted-foreground">
                    {t("ბუნებრივი ვარიანტი")}:
                  </span>{" "}
                  {c.naturalAlternative}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Self-correction prompt */}
      {msg.selfCorrectionPrompt && (
        <p className="mt-2.5 flex items-start gap-2 rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-xs text-foreground">
          <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span dir="auto">{msg.selfCorrectionPrompt}</span>
        </p>
      )}

      {/* Optional coaching tip */}
      {msg.tip && (
        <p
          data-testid="tip"
          className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] gap-2 rounded-xl border border-verified/25 bg-verified/10 px-3 py-2 text-xs"
        >
          <Lightbulb className="mt-0.5 h-4 w-4 text-verified" />
          <span dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
            <b className="block text-[11px] text-muted-foreground">{t("რჩევა")}</b>
            {msg.tip}
          </span>
        </p>
      )}

      {/* Inline 1-click vocabulary suggestions */}
      {msg.vocabSuggestions && msg.vocabSuggestions.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("სასარგებლო სიტყვები")}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {msg.vocabSuggestions.map((v, idx) => {
              const id = vocabIdFor(v.word);
              const isSaved = Boolean(savedKeys[id]) || hasWord(id);
              return (
                <button
                  key={`${v.word}-${idx}`}
                  type="button"
                  disabled={isSaved}
                  onClick={() => handleSave(v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs transition-colors",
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
                  {isSaved && <span className="text-[10px]">({t("შენახულია")})</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Report / feedback inline form */}
      {reporting && !msg.reported && (
        <div className="mt-3 space-y-2 rounded-xl border border-border/70 bg-card p-3 text-xs">
          <p className="font-medium text-foreground">{t("პასუხის ხარვეზის შეტყობინება")}</p>
          <div className="flex flex-wrap gap-1">
            {FEEDBACK_REASONS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setReason(r.id)}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] transition-colors",
                  reason === r.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border/70 bg-background text-muted-foreground",
                )}
              >
                {t(r.labelKey)}
              </button>
            ))}
          </div>
          <Input
            dir="auto"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t("დამატებითი კომენტარი (არასავალდებულო)")}
            className="h-8 text-xs"
          />
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setReporting(false)}
            >
              {t("გაუქმება")}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 rounded-full bg-gold px-3 text-xs"
              onClick={submitReport}
            >
              {t("გაგზავნა")}
            </Button>
          </div>
        </div>
      )}

      {msg.reported && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {t("უკუკავშირი მიღებულია. მადლობა.")}
        </p>
      )}
    </article>
  );
}
