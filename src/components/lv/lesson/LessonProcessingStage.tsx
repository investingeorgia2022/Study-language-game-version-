import { AlertTriangle, Loader2, RotateCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

export type ProcessingStageKind =
  "reading_file" | "rendering_pdf" | "running_ocr" | "transcribing_audio" | "generating_lesson";

type LessonProcessingStageProps = {
  stage: ProcessingStageKind;
  error: string | null;
  canRetry: boolean;
  onRetry: () => void;
  onCancel: () => void;
};

const STAGE_LABELS: Record<ProcessingStageKind, string> = {
  reading_file: "ფაილის წაკითხვა და შემოწმება…",
  rendering_pdf: "PDF გვერდების მომზადება…",
  running_ocr: "სურათიდან ტექსტის ამოცნობა (OCR)…",
  transcribing_audio: "აუდიო ჩანაწერის ტრანსკრიპცია…",
  generating_lesson: "პერსონალიზებული გაკვეთილის შექმნა…",
};

export function LessonProcessingStage({
  stage,
  error,
  canRetry,
  onRetry,
  onCancel,
}: LessonProcessingStageProps) {
  const t = useT();

  return (
    <section
      aria-live="polite"
      className="mx-auto max-w-xl rounded-3xl luxury-card p-6 text-center sm:p-8"
    >
      {error ? (
        <div className="space-y-4">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-destructive/15 text-destructive">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-semibold text-foreground">
            {t("დამუშავება ვერ დასრულდა")}
          </h2>
          <p role="alert" className="text-sm text-muted-foreground">
            {error}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {canRetry && (
              <Button
                size="lg"
                className="rounded-xl bg-gold text-primary-foreground shadow-glow"
                onClick={onRetry}
              >
                <RotateCw className="h-4 w-4" />
                {t("ხელახლა ცდა")}
              </Button>
            )}
            <Button size="lg" variant="outline" className="rounded-xl" onClick={onCancel}>
              {t("უკან დაბრუნება")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/15 text-primary">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-foreground">
              {t(STAGE_LABELS[stage])}
            </h2>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {t("პროცესი მიმდინარეობს რეალურ სერვისზე — ტექსტს ან თარგმანს არასოდეს ვიგონებთ.")}
            </p>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-gold" />
          </div>
          <Button variant="ghost" className="rounded-xl text-muted-foreground" onClick={onCancel}>
            <XCircle className="h-4 w-4" />
            {t("გაუქმება")}
          </Button>
        </div>
      )}
    </section>
  );
}
