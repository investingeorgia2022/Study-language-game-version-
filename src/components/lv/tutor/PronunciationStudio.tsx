// Dedicated Acoustic Pronunciation Studio:
// Explicit recording -> playback review -> submission to /api/pronunciation-assess,
// strict separation of Pronunciation Accuracy, ASR Confidence, Fluency, Completeness & Prosody,
// per-language capability transparency, word/phoneme feedback, and opt-in Learning Memory saving.
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  BookmarkPlus,
  Check,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Square,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { blobTo16kMonoWav, uint8ToBase64 } from "@/lib/audio-wav";
import { useT } from "@/lib/i18n";
import { recordLearningEvent } from "@/lib/intelligence";
import {
  buildPronunciationMemoryObservation,
  hasRealAcousticMetrics,
  PRONUNCIATION_CAPABILITIES,
  type AcousticPronunciationResult,
  type PronunciationErrorCode,
  type PronunciationErrorType,
  type PronunciationServiceResponse,
  type PronunciationSuggestion,
} from "@/lib/pronunciation";
import { canSpeak, speak } from "@/lib/speech";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";

const VOICE_LOCALE: Record<Lang, string> = {
  he: "he-IL",
  en: "en-US",
  ka: "ka-GE",
};

type PronunciationStudioProps = {
  profileId: string;
  targetLang: Lang;
  uiLang: Lang;
  ttsRate?: number;
  targetText: string;
  onTargetTextChange: (next: string) => void;
  memoryPaused?: boolean;
  onSaveObservation?: (obs: {
    category: "vocab_pattern" | "session_note";
    content: string;
    reason: string;
  }) => void;
};

function canRecord(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function scoreTone(score: number | null): string {
  if (score === null) return "border-border/70 bg-background-alt/60 text-muted-foreground";
  if (score >= 82) return "border-verified/40 bg-verified/10 text-verified";
  if (score >= 60) return "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return "border-destructive/40 bg-destructive/10 text-destructive";
}

export function PronunciationStudio({
  profileId,
  targetLang,
  uiLang,
  ttsRate = 0.9,
  targetText,
  onTargetTextChange,
  memoryPaused = false,
  onSaveObservation,
}: PronunciationStudioProps) {
  const t = useT();
  const cap = PRONUNCIATION_CAPABILITIES[targetLang];

  const [recording, setRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AcousticPronunciationResult | null>(null);
  const [savedObs, setSavedObs] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const mapError = (code: PronunciationErrorCode | string): string => {
    switch (code) {
      case "not_configured":
        return t("აკუსტიკური შეფასების სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.");
      case "unsupported_language":
        return t("არჩეულ ენაზე სრული აკუსტიკური შეფასება პროვაიდერის მიერ არ არის მხარდაჭერილი.");
      case "no_speech":
        return t("ჩანაწერში საუბარი ვერ ამოიცნო — სცადე უფრო ახლოს და მკაფიოდ.");
      case "rate_limited":
        return t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.");
      case "quota_exceeded":
        return t("დღიური ლიმიტი ამოიწურა. შეგიძლია გააგრძელო ხვალ ან გადახედო შენახულ სესიებს.");
      case "timeout":
        return t("პასუხს ზედმეტად დიდი დრო დასჭირდა. შეგიძლია თავიდან სცადო.");
      case "unauthorized":
        return t("ავტორიზაცია ვერ დადასტურდა.");
      default:
        return t("გამოთქმის შეფასება დროებით მიუწვდომელია. სცადე ხელახლა.");
    }
  };

  const clearRecording = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setRecordedBlob(null);
    setResult(null);
    setSavedObs(false);
    setErrorMsg(null);
  };

  const startRecording = async () => {
    if (recording || submitting || !canRecord()) return;
    clearRecording();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
        ? "audio/ogg;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType });
      recorderRef.current = rec;
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 200) {
          setErrorMsg(t("ჩანაწერი ძალიან მოკლეა — სცადე ხელახლა."));
          return;
        }
        setRecordedBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
      };
      setRecording(true);
      rec.start();
    } catch {
      setRecording(false);
      setErrorMsg(t("მიკროფონზე წვდომა არ არის დაშვებული. გააგრძელე ტექსტით."));
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const submitForAssessment = async () => {
    const cleanTarget = targetText.trim();
    if (!recordedBlob || !cleanTarget || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setResult(null);
    setSavedObs(false);

    try {
      let mime: "audio/wav" | "audio/ogg;codecs=opus" = "audio/wav";
      let audioBase64: string;
      if (recordedBlob.type.includes("ogg") && typeof AudioContext === "undefined") {
        const bytes = new Uint8Array(await recordedBlob.arrayBuffer());
        audioBase64 = uint8ToBase64(bytes);
        mime = "audio/ogg;codecs=opus";
      } else {
        const wavBytes = await blobTo16kMonoWav(recordedBlob);
        audioBase64 = uint8ToBase64(wavBytes);
        mime = "audio/wav";
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      try {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          headers["Authorization"] = `Bearer ${data.session.access_token}`;
        }
      } catch {
        /* guest mode */
      }

      const res = await fetch("/api/pronunciation-assess", {
        method: "POST",
        headers,
        body: JSON.stringify({
          profileId,
          language: targetLang,
          targetText: cleanTarget.slice(0, 400),
          audioBase64,
          mime,
        }),
      });

      const body = (await res.json()) as PronunciationServiceResponse;
      if (!body.ok) {
        setErrorMsg(mapError(body.error));
        return;
      }

      setResult(body.data);
      // Record acoustic pronunciation telemetry in Personal Language Intelligence ONLY when real metrics were returned
      if (hasRealAcousticMetrics(body.data)) {
        const primaryScore = body.data.overallAccuracy ?? body.data.pronScore;
        recordLearningEvent({
          id: `acoustic:${profileId}:${body.data.assessedAt}`,
          profileId,
          targetLang,
          skill: "pronunciation",
          eventKind: "attempt",
          source: "coach",
          score: primaryScore,
          passed: primaryScore !== null ? primaryScore >= 75 : null,
          conditions: {
            mode: "reading",
            transcriptOnly: false,
            aiAssisted: true,
          },
          summary: cleanTarget.slice(0, 80),
        });
      }
    } catch {
      setErrorMsg(mapError("unavailable"));
    } finally {
      setSubmitting(false);
    }
  };

  const renderErrorType = (type: PronunciationErrorType): string => {
    switch (type) {
      case "Mispronunciation":
        return t("უზუსტო ბგერა");
      case "Omission":
        return t("გამოტოვებულია");
      case "Insertion":
        return t("დამატებული სიტყვა");
      case "UnexpectedBreak":
      case "MissingBreak":
        return t("პაუზა");
      case "Monotone":
        return t("ინტონაცია");
      default:
        return "";
    }
  };

  const renderSuggestion = (s: PronunciationSuggestion): string => {
    const joined = s.words?.join(", ") ?? "";
    switch (s.code) {
      case "focus_weak_words":
        return `${t("განსაკუთრებული ყურადღება მიაქციე სიტყვებს:")} ${joined}`;
      case "practice_omitted_words":
        return `${t("გამოტოვებული სიტყვები სცადე თავიდან:")} ${joined}`;
      case "keep_steady_pace":
        return t("ივარჯიშე უფრო თანაბარ და მშვიდ ტემპში კითხვაზე.");
      case "slow_down_clarity":
        return t("დაანაწევრე ფრაზა ნელა და მკაფიოდ გამოთქვი თითოეული მარცვალი.");
      case "partial_language_metrics":
        return t("ამ ენაზე სრული აკუსტიკური ქულები პროვაიდერის მიერ შეზღუდულია.");
      case "strong_pronunciation":
        return t("ძალიან მკაფიო და სუფთა გამოთქმაა!");
    }
  };

  const handleSaveObservation = () => {
    if (!result || !onSaveObservation || memoryPaused || savedObs) return;
    onSaveObservation(buildPronunciationMemoryObservation(result));
    setSavedObs(true);
    toast.success(t("დაკვირვება შეინახა მეხსიერებაში"));
  };

  const capabilityDisclosure =
    targetLang === "en"
      ? t("ინგლისური (en-US): სრული აკუსტიკური შეფასება — სიტყვები, ფონემები, სისწრაფე, სისრულე და პროსოდია.")
      : targetLang === "he"
        ? t("ებრაული (he-IL): ხელმისაწვდომია სიტყვების სიზუსტე, სისწრაფე, სისრულე და ფონემები; პროსოდია არ იზომება.")
        : t("ქართული (ka-GE): ნაწილობრივი მხარდაჭერა — ტრანსკრიპცია სტაბილურია, აკუსტიკური ქულები დამოკიდებულია პროვაიდერზე, პროსოდია არ იზომება.");

  const micAvailable = canRecord();

  return (
    <section
      dir={uiLang === "he" ? "rtl" : "ltr"}
      aria-label={t("აკუსტიკური გამოთქმის შეფასება")}
      className="space-y-4 rounded-3xl luxury-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
            <Activity className="h-4.5 w-4.5 text-primary" />
            <span>{t("აკუსტიკური გამოთქმის შეფასება")}</span>
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">{capabilityDisclosure}</p>
        </div>
        <span className="rounded-full border border-border/70 bg-background/70 px-2.5 py-0.5 text-[11px] font-mono text-muted-foreground">
          {cap.locale} · {cap.supportTier === "full" ? t("სრული") : t("ნაწილობრივი")}
        </span>
      </div>

      {/* Target text editor + reference TTS playback */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="pronunciation-target-text" className="text-xs font-medium text-muted-foreground">
            {t("წასაკითხი ფრაზა ან სიტყვა")}
          </label>
          {canSpeak() && targetText.trim() && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 rounded-full text-xs"
              onClick={() => speak(targetText, VOICE_LOCALE[targetLang], ttsRate)}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{t("მოსმენა")}</span>
            </Button>
          )}
        </div>
        <Textarea
          id="pronunciation-target-text"
          dir="auto"
          rows={2}
          value={targetText}
          onChange={(e) => onTargetTextChange(e.target.value)}
          placeholder={t("ჩაწერე ან აირჩიე ფრაზა მასწავლებლის პასუხიდან…")}
          className="resize-none text-sm"
        />
      </div>

      {/* Explicit Recording / Review / Submit Controls */}
      {!micAvailable ? (
        <p className="rounded-2xl border border-border/70 bg-background-alt/60 p-3 text-xs text-muted-foreground">
          {t("აუდიო ჩაწერა ამ ბრაუზერში მიუწვდომელია.")}
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {!recording ? (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                disabled={submitting}
                onClick={() => void startRecording()}
              >
                <Mic className="h-4 w-4 text-primary" />
                <span>{recordedBlob ? t("თავიდან ჩაწერა") : t("ჩაწერის დაწყება")}</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                className="rounded-full"
                onClick={stopRecording}
              >
                <Square className="h-4 w-4" />
                <span>{t("ჩაწერის შეჩერება")}</span>
              </Button>
            )}

            {recordedBlob && !recording && (
              <>
                <Button
                  type="button"
                  className="rounded-full bg-gold shadow-glow"
                  disabled={submitting || !targetText.trim()}
                  onClick={() => void submitForAssessment()}
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>{submitting ? t("ვამოწმებ ჩანაწერს…") : t("შეფასებაზე გაგზავნა")}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  disabled={submitting}
                  onClick={clearRecording}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t("გასუფთავება")}</span>
                </Button>
              </>
            )}
          </div>

          {recording && (
            <p role="status" className="flex items-center gap-2 text-xs text-foreground">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-destructive" />
              <span>{t("მიკროფონი ჩართულია — დააჭირე გაჩერებას როცა დაასრულებ.")}</span>
            </p>
          )}

          {audioUrl && !recording && (
            <div className="rounded-2xl border border-border/70 bg-background-alt/60 p-2.5">
              <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                {t("შენი ჩანაწერის მოსმენა გაგზავნამდე")}
              </p>
              <audio controls src={audioUrl} className="h-9 w-full" />
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Multi-metric Results View (strictly separating Pronunciation Accuracy, ASR Confidence, Fluency, Completeness & Prosody) */}
      {result && (
        <div data-testid="acoustic-results" className="space-y-4 rounded-2xl border border-primary/25 bg-background-alt/70 p-4">
          {result.recognizedText && (
            <div className="rounded-xl border border-border/60 bg-card/70 px-3 py-2 text-xs">
              <span className="font-medium text-muted-foreground">{t("გავიგონე:")} </span>
              <span dir="auto" className="font-medium text-foreground">
                {result.recognizedText}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <div className={cn("rounded-xl border p-2.5", scoreTone(result.overallAccuracy))}>
              <span className="block text-[11px] opacity-85">{t("გამოთქმის სიზუსტე")}</span>
              <b data-testid="metric-accuracy" className="mt-1 block text-lg tabular-nums">
                {result.overallAccuracy !== null ? `${result.overallAccuracy}%` : t("არ იზომება")}
              </b>
            </div>
            <div className={cn("rounded-xl border p-2.5", scoreTone(result.asrConfidence))}>
              <span className="block text-[11px] opacity-85">{t("ამოცნობის სანდოობა")}</span>
              <b data-testid="metric-asr-confidence" className="mt-1 block text-lg tabular-nums">
                {result.asrConfidence !== null ? `${result.asrConfidence}%` : t("არ იზომება")}
              </b>
            </div>
            <div className={cn("rounded-xl border p-2.5", scoreTone(result.fluencyScore))}>
              <span className="block text-[11px] opacity-85">{t("სისწრაფე და რიტმი")}</span>
              <b data-testid="metric-fluency" className="mt-1 block text-lg tabular-nums">
                {result.fluencyScore !== null ? `${result.fluencyScore}%` : t("არ იზომება")}
              </b>
            </div>
            <div className={cn("rounded-xl border p-2.5", scoreTone(result.completenessScore))}>
              <span className="block text-[11px] opacity-85">{t("სისრულე")}</span>
              <b data-testid="metric-completeness" className="mt-1 block text-lg tabular-nums">
                {result.completenessScore !== null ? `${result.completenessScore}%` : t("არ იზომება")}
              </b>
            </div>
            <div className={cn("rounded-xl border p-2.5", scoreTone(result.prosodyScore))}>
              <span className="block text-[11px] opacity-85">{t("ინტონაცია (პროსოდია)")}</span>
              <b data-testid="metric-prosody" className="mt-1 block text-lg tabular-nums">
                {result.prosodyScore !== null ? `${result.prosodyScore}%` : t("არ იზომება")}
              </b>
            </div>
          </div>

          {result.words.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t("სიტყვებისა და ბგერების ანალიზი")}</p>
              <div className="flex flex-wrap gap-2">
                {result.words.map((w, idx) => {
                  const errLabel = renderErrorType(w.errorType);
                  return (
                    <div
                      key={`${w.word}-${idx}`}
                      className={cn("rounded-xl border px-2.5 py-1.5 text-xs", scoreTone(w.accuracyScore))}
                    >
                      <div className="flex items-center gap-1.5">
                        <span dir="auto" className="font-semibold">
                          {w.word}
                        </span>
                        {w.accuracyScore !== null && (
                          <span className="tabular-nums opacity-85">{w.accuracyScore}%</span>
                        )}
                        {errLabel && (
                          <span className="rounded bg-background/60 px-1 py-0.5 text-[10px]">
                            {errLabel}
                          </span>
                        )}
                      </div>
                      {w.phonemes.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {w.phonemes.map((ph, pIdx) => (
                            <span
                              key={`${ph.phoneme}-${pIdx}`}
                              className="rounded border border-current/25 bg-background/50 px-1 text-[10px] font-mono"
                            >
                              /{ph.phoneme}/ {ph.accuracyScore}%
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {result.suggestions.length > 0 && (
            <ul className="space-y-1 text-xs text-foreground">
              {result.suggestions.map((s, idx) => (
                <li key={`${s.code}-${idx}`} className="leading-relaxed">
                  • {renderSuggestion(s)}
                </li>
              ))}
            </ul>
          )}

          {onSaveObservation && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-full text-xs"
                disabled={memoryPaused || savedObs}
                onClick={handleSaveObservation}
              >
                {savedObs ? (
                  <Check className="h-3.5 w-3.5 text-verified" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5 text-primary" />
                )}
                <span>
                  {savedObs
                    ? t("შენახულია მეხსიერებაში")
                    : t("დაკვირვების შენახვა მეხსიერებაში")}
                </span>
              </Button>
              {memoryPaused && (
                <span className="text-[11px] text-muted-foreground">
                  {t("სასწავლო მეხსიერება დაპაუზებულია")}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
