// Active Mission Simulation Workspace: calm two-zone desktop layout, mobile-first active task,
// RTL/LTR script handling, optional audio/mic respecting accessibility preferences, progressive hints,
// deterministic + opt-in AI rubric feedback with honest unavailable fallback, and shame-free retry/resume.
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useT, useUiLang } from "@/lib/i18n";
import type {
  LocalizedText,
  MissionAttemptRecord,
  MissionPublicSpec,
  MissionStepEvaluationView,
} from "@/lib/missions";
import { canListen, canSpeak, listenOnce, speak } from "@/lib/speech";
import { cn } from "@/lib/utils";
import { TARGET_LANG_NAME, lt } from "./helpers";

type Props = {
  mission: MissionPublicSpec;
  attempt: MissionAttemptRecord;
  aiConsent: boolean;
  preferNoAudio: boolean;
  preferNoMic: boolean;
  busy: boolean;
  hintText: LocalizedText | null;
  lastError: { code: string; message: string; canFallbackDeterministic?: boolean } | null;
  lastEvaluation: MissionStepEvaluationView | null;
  onExitPause: () => void;
  onRequestHint: (stepId: string) => void;
  onSubmitStep: (args: {
    stepId: string;
    choiceId?: string;
    responseText?: string;
    useAiEvaluation: boolean;
  }) => void;
  onFinishMission: () => void;
};

export function MissionWorkspace({
  mission,
  attempt,
  aiConsent,
  preferNoAudio,
  preferNoMic,
  busy,
  hintText,
  lastError,
  lastEvaluation,
  onExitPause,
  onRequestHint,
  onSubmitStep,
  onFinishMission,
}: Props) {
  const t = useT();
  const { lang } = useUiLang();
  const activeStep =
    mission.steps.find((s) => s.id === attempt.currentStepId) ?? mission.steps[mission.steps.length - 1]!;
  const stepIndex = mission.steps.findIndex((s) => s.id === activeStep.id);
  const allStepsPassed = mission.steps.every((s) => Boolean(attempt.stepResults[s.id]?.passed));
  const stepEval =
    lastEvaluation && lastEvaluation.stepId === activeStep.id
      ? lastEvaluation
      : attempt.stepResults[activeStep.id] ?? null;

  const [choiceId, setChoiceId] = useState<string>("");
  const [responseText, setResponseText] = useState<string>("");
  const [useAiEval, setUseAiEval] = useState<boolean>(false);
  const [listening, setListening] = useState(false);
  const stopListenRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setChoiceId("");
    setResponseText("");
    return () => {
      stopListenRef.current?.();
      stopListenRef.current = null;
    };
  }, [activeStep.id]);

  const ttsAvailable = canSpeak() && !preferNoAudio && Boolean(activeStep.audioScript);
  const micAvailable = canListen() && !preferNoMic && Boolean(activeStep.supportsVoiceTranscript);
  const speechLang = mission.targetLang === "he" ? "he-IL" : mission.targetLang === "en" ? "en-US" : "ka-GE";

  const toggleVoiceInput = () => {
    if (listening) {
      stopListenRef.current?.();
      stopListenRef.current = null;
      setListening(false);
      return;
    }
    setListening(true);
    stopListenRef.current = listenOnce(speechLang, (res) => {
      setListening(false);
      stopListenRef.current = null;
      if ("heard" in res && res.heard[0]) {
        setResponseText((prev) => (prev ? `${prev} ${res.heard[0]}` : res.heard[0]!));
      }
    });
  };

  const handleSubmit = (forceDeterministic = false) => {
    if (activeStep.kind === "reading_check") {
      onSubmitStep({
        stepId: activeStep.id,
        choiceId,
        useAiEvaluation: false,
      });
    } else {
      onSubmitStep({
        stepId: activeStep.id,
        responseText,
        useAiEvaluation: forceDeterministic ? false : useAiEval && aiConsent && Boolean(activeStep.supportsAiEval),
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
        <Button variant="ghost" size="sm" onClick={onExitPause} className="min-h-10 gap-1.5 rounded-full">
          <ArrowLeft className="h-4 w-4" />
          {t("შეჩერება და გამოსვლა")}
        </Button>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
          <span>
            {t("სიმულაციური პრაქტიკა")} · {TARGET_LANG_NAME[mission.targetLang]}
          </span>
          <span className="font-semibold text-foreground">
            {t("ეტაპი")} {stepIndex + 1} / {mission.steps.length}
          </span>
          {attempt.hintsUsed > 0 && (
            <span>
              {t("მინიშნება")}: {attempt.hintsUsed}
            </span>
          )}
        </div>
      </div>

      {/* Step Progress Track */}
      <ol aria-label={t("მისიის ეტაპები")} className="grid gap-2 sm:grid-cols-3">
        {mission.steps.map((s, idx) => {
          const passed = Boolean(attempt.stepResults[s.id]?.passed);
          const current = s.id === activeStep.id && !allStepsPassed;
          return (
            <li
              key={s.id}
              className={cn(
                "flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs",
                passed
                  ? "border-verified/40 bg-verified/10 text-foreground"
                  : current
                    ? "border-primary bg-primary/10 text-foreground font-semibold"
                    : "border-border/70 bg-secondary/25 text-muted-foreground",
              )}
            >
              {passed ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-verified" />
              ) : (
                <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-current text-[11px] tabular-nums">
                  {idx + 1}
                </span>
              )}
              <span className="truncate">{lt(s.title, lang)}</span>
            </li>
          );
        })}
      </ol>

      {/* Main Two-Zone Workspace (1440px friendly, active task dominant) */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* Zone 1: Active Scenario Step & Learner Input */}
        <section className="rounded-3xl luxury-card p-5 md:p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-primary">
              {lt(activeStep.contextTitle, lang)}
            </p>
            <h2 className="mt-1 font-display text-xl font-bold">{lt(activeStep.title, lang)}</h2>
          </div>

          {/* Target-language context card (always readable full text) */}
          <div className="rounded-2xl border border-border bg-secondary/55 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p
                dir={mission.targetLang === "he" ? "rtl" : "ltr"}
                lang={mission.targetLang}
                className="font-read whitespace-pre-line text-lg leading-relaxed"
              >
                {activeStep.contextText}
              </p>
              {ttsAvailable && activeStep.audioScript && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={t("ტექსტის მოსმენა")}
                  onClick={() => speak(activeStep.audioScript!, speechLang, 0.88)}
                  className="min-h-11 shrink-0 gap-1.5 rounded-full"
                >
                  <Volume2 className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("მოსმენა")}</span>
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{lt(activeStep.accessibilityAlt, lang)}</p>
          </div>

          {/* Instruction */}
          <div className="space-y-1">
            <p className="text-sm font-medium">{lt(activeStep.learnerAction, lang)}</p>
            <p className="text-xs text-muted-foreground">
              {t("შეფასების მიზანი")}: {lt(activeStep.expectedIntent, lang)}
            </p>
          </div>

          {/* Supported Tier Optional Starters */}
          {attempt.difficulty === "supported" &&
            activeStep.startersSupported &&
            activeStep.startersSupported.length > 0 && (
              <div className="rounded-2xl border border-border/80 bg-secondary/35 p-3.5 space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("საყრდენი ნიმუშები (დაკლიკებით ჩაჯდება ველში)")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeStep.startersSupported.map((st, idx) => (
                    <button
                      key={idx}
                      type="button"
                      dir={mission.targetLang === "he" ? "rtl" : "ltr"}
                      lang={mission.targetLang}
                      onClick={() => setResponseText(st)}
                      className="min-h-10 rounded-xl border border-border bg-background/70 px-3 py-1.5 text-start text-sm hover:border-primary"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Input Control: Choice Cards OR Open Response */}
          {activeStep.kind === "reading_check" && activeStep.choices ? (
            <div role="radiogroup" aria-label={lt(activeStep.learnerAction, lang)} className="space-y-2.5">
              {activeStep.choices.map((c) => {
                const picked = choiceId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={picked}
                    onClick={() => setChoiceId(c.id)}
                    dir={mission.targetLang === "he" ? "rtl" : "ltr"}
                    lang={mission.targetLang}
                    className={cn(
                      "min-h-12 w-full rounded-2xl border px-4 py-3 text-start text-base transition-colors",
                      picked
                        ? "border-primary bg-primary/12 font-semibold shadow-glow"
                        : "border-border bg-secondary/35 hover:bg-secondary/65",
                    )}
                  >
                    {c.text}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <Textarea
                aria-label={lt(activeStep.learnerAction, lang)}
                dir="auto"
                lang={mission.targetLang}
                rows={3}
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                placeholder={lt(activeStep.inputPlaceholder, lang)}
                className="min-h-24 rounded-2xl text-base"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {micAvailable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={toggleVoiceInput}
                      className="min-h-10 gap-1.5 rounded-full"
                    >
                      {listening ? <MicOff className="h-4 w-4 text-destructive" /> : <Mic className="h-4 w-4" />}
                      {listening ? t("ჩაწერის შეწყვეტა") : t("ხმით კარნახი (ტრანსკრიპტი)")}
                    </Button>
                  )}

                  {activeStep.supportsAiEval && aiConsent && (
                    <button
                      type="button"
                      aria-pressed={useAiEval}
                      onClick={() => setUseAiEval((v) => !v)}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                        useAiEval
                          ? "border-ai/60 bg-ai/15 text-foreground"
                          : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {useAiEval ? t("AI შეფასება ჩართულია") : t("არჩევითი AI შეფასება")}
                    </button>
                  )}
                </div>

                {useAiEval && aiConsent && (
                  <span className="text-xs text-muted-foreground">
                    {t("AI პასუხი მონიშნული იქნება როგორც სავარჯიშო კონტენტი")}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onRequestHint(activeStep.id)}
              className="min-h-11 gap-1.5 rounded-full"
            >
              <Lightbulb className="h-4 w-4" />
              {t("მინიშნება")}
            </Button>

            <div className="flex flex-wrap items-center gap-2.5">
              {allStepsPassed ? (
                <Button
                  size="lg"
                  disabled={busy}
                  onClick={onFinishMission}
                  className="min-h-11 rounded-full bg-gold px-6 text-primary-foreground shadow-glow"
                >
                  {t("მისიის დასრულება და შეჯამება")}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  size="lg"
                  disabled={
                    busy ||
                    (activeStep.kind === "reading_check" ? !choiceId : responseText.trim().length === 0)
                  }
                  onClick={() => handleSubmit(false)}
                  className="min-h-11 rounded-full bg-gold px-6 text-primary-foreground shadow-glow"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {t("პასუხის შემოწმება")}
                </Button>
              )}
            </div>
          </div>

          {/* Progressive Hint Box */}
          {hintText && (
            <div role="note" className="rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm">
              <p className="text-xs font-semibold text-primary">{t("სასწავლო მინიშნება")}</p>
              <p className="mt-1">{lt(hintText, lang)}</p>
            </div>
          )}

          {/* Recoverable Validation / AI Error */}
          {lastError && (
            <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                <p>{lastError.message}</p>
              </div>
              {lastError.canFallbackDeterministic && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setUseAiEval(false);
                    handleSubmit(true);
                  }}
                  className="min-h-10 rounded-full"
                >
                  {t("სტანდარტული შეფასებით გაგრძელება")}
                </Button>
              )}
            </div>
          )}

          {/* Step Feedback Card */}
          {stepEval && (
            <div
              aria-live="polite"
              className={cn(
                "rounded-2xl border p-4 space-y-2.5",
                stepEval.passed
                  ? "border-verified/40 bg-verified/10"
                  : "border-amber-500/40 bg-amber-500/10",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  {stepEval.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-verified" />
                  ) : (
                    <HelpCircle className="h-4 w-4 text-amber-400" />
                  )}
                  {stepEval.passed ? t("ეტაპი ჩაბარებულია") : t("სცადე კიდევ ერთხელ (ჯარიმის გარეშე)")}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {stepEval.evaluator === "ai_assisted"
                    ? t("AI სავარჯიშო შეფასება")
                    : t("სტანდარტული რუბრიკა")}{" "}
                  · {stepEval.score}%
                </span>
              </div>

              <p className="text-sm">{lt(stepEval.feedback, lang)}</p>

              {stepEval.criteriaMet.length > 0 && (
                <ul className="space-y-1 text-xs text-foreground/90">
                  {stepEval.criteriaMet.map((c, idx) => (
                    <li key={idx}>✓ {lt(c, lang)}</li>
                  ))}
                </ul>
              )}
              {stepEval.criteriaMissed.length > 0 && (
                <ul className="space-y-1 text-xs text-muted-foreground">
                  {stepEval.criteriaMissed.map((c, idx) => (
                    <li key={idx}>• {lt(c, lang)}</li>
                  ))}
                </ul>
              )}

              {stepEval.naturalAlternative && (
                <p
                  dir={mission.targetLang === "he" ? "rtl" : "ltr"}
                  lang={mission.targetLang}
                  className="rounded-xl bg-background/60 px-3 py-2 text-xs"
                >
                  <span className="text-muted-foreground">{t("მაგალითი")}: </span>
                  {stepEval.naturalAlternative}
                </p>
              )}

              {!stepEval.passed && (
                <div className="pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setResponseText((p) => p)}
                    className="min-h-10 gap-1.5 rounded-full"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t("პასუხის გაუმჯობესება")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Zone 2: Scenario Transcript & Safety Reminder */}
        <aside className="rounded-3xl luxury-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">{t("დიალოგის მიმდინარეობა")}</h3>
            <span className="text-xs text-muted-foreground">{lt(mission.partnerRole, lang)}</span>
          </div>

          <ul className="space-y-2.5 max-h-[28rem] overflow-y-auto pe-1">
            {attempt.transcript.map((turn) => (
              <li
                key={turn.id}
                className={cn(
                  "rounded-2xl px-3.5 py-2.5 text-sm",
                  turn.role === "learner"
                    ? "bg-primary/12 border border-primary/25 ms-4"
                    : turn.role === "partner"
                      ? "bg-secondary/75 border border-border me-4"
                      : "bg-secondary/40 text-xs text-muted-foreground",
                )}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>
                    {turn.role === "learner"
                      ? lt(mission.learnerRole, lang)
                      : turn.role === "partner"
                        ? lt(mission.partnerRole, lang)
                        : t("კონტექსტი")}
                  </span>
                  {turn.aiAssisted && <span>{t("AI სავარჯიშო კონტენტი")}</span>}
                </div>
                <p dir="auto" className="mt-1 whitespace-pre-line">
                  {turn.text}
                </p>
              </li>
            ))}
          </ul>

          <p className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
            {lt(mission.safetyNote, lang)}
          </p>
        </aside>
      </div>
    </div>
  );
}
