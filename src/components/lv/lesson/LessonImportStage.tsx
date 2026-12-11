import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileAudio,
  FileText,
  FileUp,
  Image as ImageIcon,
  Layers,
  ShieldAlert,
  Sparkles,
  Trash2,
  VideoOff,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/lib/i18n";
import {
  classifyInputFile,
  MAX_AUDIO_BYTES,
  MAX_DOCUMENT_BYTES,
  MAX_IMAGE_BYTES,
  MAX_TEXT_CHARS,
  type LifeLessonRecord,
} from "@/lib/life-lesson";
import { setSettings, useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

type ImportStageProps = {
  online: boolean;
  savedLessons: LifeLessonRecord[];
  initialText?: string;
  onSubmitText: (text: string) => void;
  onSelectFile: (file: File) => void;
  onOpenLesson: (lesson: LifeLessonRecord) => void;
  onDeleteLesson: (lesson: LifeLessonRecord) => void;
};

export function LessonImportStage({
  online,
  savedLessons,
  initialText = "",
  onSubmitText,
  onSelectFile,
  onOpenLesson,
  onDeleteLesson,
}: ImportStageProps) {
  const t = useT();
  const settings = useSettings();
  const [pastedText, setPastedText] = useState(initialText);
  const [dragOver, setDragOver] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cameraRef = useRef<HTMLInputElement>(null);
  const imagePdfRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    const cls = classifyInputFile(file);
    if (!cls.ok) {
      if (cls.reason === "video_unsupported") {
        setFileError(
          t(
            "ვიდეო ფაილების პირდაპირი დამუშავება ჯერ არ არის მხარდაჭერილი. გთხოვ ატვირთე აუდიო (.mp3, .wav, .m4a, .ogg) ან ჩასვი .vtt / .srt ტრანსკრიპტი.",
          ),
        );
      } else if (cls.reason === "too_large") {
        setFileError(
          t("ფაილი აღემატება დასაშვებ ზომას (სურათი 15MB, დოკუმენტი 30MB, აუდიო 5.5MB)."),
        );
      } else if (cls.reason === "empty_file") {
        setFileError(t("არჩეული ფაილი ცარიელია."));
      } else {
        setFileError(
          t(
            "ეს ფორმატი მხარდაჭერილი არ არის. გამოიყენე JPG/PNG/WEBP, PDF, EPUB, TXT/MD/CSV, VTT/SRT ან აუდიო (MP3/WAV/M4A/OGG/WEBM).",
          ),
        );
      }
      return;
    }
    onSelectFile(file);
  };

  const trimmedLen = pastedText.trim().length;
  const textTooLong = trimmedLen > MAX_TEXT_CHARS;

  return (
    <div className="space-y-6">
      {!online && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <p className="font-semibold">{t("ოფლაინ რეჟიმი")}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t(
                "ინტერნეტის გარეშე შეგიძლია გააგრძელო უკვე შენახული გაკვეთილები და სიტყვები, ხოლო ახალი AI ანალიზი და OCR საჭიროებს კავშირს.",
              )}
            </p>
          </div>
        </div>
      )}

      {!settings.aiConsent && (
        <div
          role="region"
          aria-label={t("AI დამუშავების თანხმობა")}
          className="rounded-3xl border border-primary/40 bg-primary/8 p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground">
                  {t("AI დამუშავებისთვის საჭიროა თანხმობა")}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {t(
                    "გაკვეთილის შესაქმნელად დამატებული ტექსტი, სურათი ან აუდიო იგზავნება კონფიგურირებულ AI სერვისზე. ჩასწორება და ადგილობრივი შემოტანა ყოველთვის შენს კონტროლშია.",
                  )}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                size="sm"
                className="rounded-xl bg-gold text-primary-foreground shadow-glow"
                onClick={() => setSettings({ aiConsent: true })}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t("თანხმობა და ჩართვა")}
              </Button>
              <Button asChild size="sm" variant="outline" className="rounded-xl">
                <Link to="/settings">{t("პარამეტრები")}</Link>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Calm drop zone + capture/upload actions */}
      <section
        aria-label={t("მასალის შემოტანა")}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "rounded-3xl luxury-card p-5 transition-colors sm:p-7",
          dragOver && "border-primary bg-primary/5",
        )}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                {t("აირჩიე რეალური მასალა")}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  "მენიუ, ჩეკი, წერილი, წიგნის გვერდი, დოკუმენტი, სუბტიტრები ან ხმოვანი ჩანაწერი.",
                )}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary/70 px-3 py-1 text-xs text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {t("ჯერ შეამოწმებ ტექსტს, შემდეგ შეიქმნება გაკვეთილი")}
            </span>
          </div>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <input
            ref={imagePdfRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <input
            ref={docRef}
            type="file"
            accept=".txt,.md,.csv,.epub,.vtt,.srt,text/plain,text/markdown,text/csv,application/epub+zip"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <input
            ref={audioRef}
            type="file"
            accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/webm,.mp3,.wav,.ogg,.m4a,.webm"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-secondary/50 p-4 text-start transition-colors hover:border-primary/45 hover:bg-secondary"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold text-primary-foreground shadow-glow">
                <Camera className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-foreground">{t("კამერით გადაღება")}</span>
              <span className="text-xs text-muted-foreground">{t("ფოტო პირდაპირ კამერიდან")}</span>
            </button>

            <button
              type="button"
              onClick={() => imagePdfRef.current?.click()}
              className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-secondary/50 p-4 text-start transition-colors hover:border-primary/45 hover:bg-secondary"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-background text-primary">
                <ImageIcon className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-foreground">{t("ფოტო ან PDF")}</span>
              <span className="text-xs text-muted-foreground">
                JPG, PNG, WEBP, PDF ({Math.round(MAX_IMAGE_BYTES / 1024 / 1024)}/
                {Math.round(MAX_DOCUMENT_BYTES / 1024 / 1024)} MB)
              </span>
            </button>

            <button
              type="button"
              onClick={() => docRef.current?.click()}
              className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-secondary/50 p-4 text-start transition-colors hover:border-primary/45 hover:bg-secondary"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-background text-primary">
                <FileText className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-foreground">
                {t("დოკუმენტი / სუბტიტრი")}
              </span>
              <span className="text-xs text-muted-foreground">EPUB, TXT, MD, CSV, VTT, SRT</span>
            </button>

            <button
              type="button"
              onClick={() => audioRef.current?.click()}
              className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-secondary/50 p-4 text-start transition-colors hover:border-primary/45 hover:bg-secondary"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-background text-primary">
                <FileAudio className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-foreground">{t("აუდიო ჩანაწერი")}</span>
              <span className="text-xs text-muted-foreground">
                MP3, WAV, M4A, OGG, WEBM ({(MAX_AUDIO_BYTES / 1_000_000).toFixed(1)} MB)
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <FileUp className="h-3.5 w-3.5 shrink-0 text-subtle" />
            <span>{t("ან გადმოათრიე ფაილი აქ.")}</span>
            <span className="inline-flex items-center gap-1 text-subtle">
              <VideoOff className="h-3.5 w-3.5" />
              {t(
                "ვიდეო ფაილები (.mp4/.mov) ჯერ არ არის მხარდაჭერილი — გამოიყენე აუდიო ან .vtt/.srt.",
              )}
            </span>
          </div>

          {fileError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Direct paste text */}
          <div className="border-t border-border pt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label htmlFor="ltl-paste-input" className="text-sm font-semibold text-foreground">
                {t("ან ჩასვი ტექსტი პირდაპირ")}
              </label>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  textTooLong ? "font-semibold text-destructive" : "text-muted-foreground",
                )}
              >
                {trimmedLen} / {MAX_TEXT_CHARS}
              </span>
            </div>
            <Textarea
              id="ltl-paste-input"
              dir="auto"
              value={pastedText}
              onChange={(e) => {
                setPastedText(e.target.value);
                if (fileError) setFileError(null);
              }}
              placeholder={t("ჩასვი შეტყობინება, მენიუ, სტატიის ნაწყვეტი, დიალოგი ან ჩანიშვნა…")}
              className="min-h-36 resize-y rounded-2xl border border-border bg-background-alt/80 p-4 font-read text-lg focus-visible:ring-1"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {t("ტექსტი გაიწმინდება სახიფათო HTML თეგებისგან, აბზაცები და ნიკუდი შენარჩუნდება.")}
              </p>
              <Button
                size="lg"
                className="rounded-xl bg-gold text-primary-foreground shadow-glow"
                disabled={!trimmedLen || textTooLong}
                onClick={() => onSubmitText(pastedText)}
              >
                <Layers className="h-4 w-4" />
                {t("ტექსტის შემოწმებაზე გადასვლა")}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Saved lessons for active profile */}
      {savedLessons.length > 0 && (
        <section
          aria-label={t("შენახული გაკვეთილები")}
          className="rounded-3xl luxury-card p-5 sm:p-6"
        >
          <h2 className="font-display text-lg font-semibold text-foreground">
            {t("შენახული გაკვეთილები")} ({savedLessons.length})
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {savedLessons.map((item) => {
              const confirming = confirmDeleteId === item.id;
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-secondary/40 p-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-display text-sm font-semibold text-foreground">
                        {item.title}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                          item.status === "completed"
                            ? "bg-verified/15 text-verified"
                            : "bg-primary/15 text-primary",
                        )}
                      >
                        {item.status === "completed" ? t("დასრულებული") : t("მზადაა")}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {item.lesson.contextSummary}
                    </p>
                    <p className="mt-2 text-[11px] tabular-nums text-subtle">
                      {item.sourceLang.toUpperCase()} → {item.targetLang.toUpperCase()} ·{" "}
                      {item.level} · {item.linkedVocabKeys.length} {t("შენახული სიტყვა")}
                      {item.quizScore !== null ? ` · ${t("ქვიზი")} ${item.quizScore}%` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      onClick={() => onOpenLesson(item)}
                    >
                      {t("გახსნა")}
                    </Button>
                    {confirming ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="destructive"
                          className="h-8 rounded-xl px-2.5 text-xs"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteLesson(item);
                          }}
                        >
                          {t("დადასტურება")}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 rounded-xl px-2 text-xs"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          {t("გაუქმება")}
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 rounded-xl px-2.5 text-xs text-muted-foreground hover:text-destructive"
                        aria-label={t("წყაროსა და გაკვეთილის წაშლა")}
                        onClick={() => setConfirmDeleteId(item.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t("წაშლა")}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
