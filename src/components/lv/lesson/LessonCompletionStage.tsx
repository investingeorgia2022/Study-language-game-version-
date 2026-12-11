import { Link } from "@tanstack/react-router";
import { Award, BookOpen, CheckCircle2, Dumbbell, Library, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sendToReader } from "@/lib/handoff";
import { useT } from "@/lib/i18n";
import type { LifeLessonRecord } from "@/lib/life-lesson";

type LessonCompletionStageProps = {
  record: LifeLessonRecord;
  xpEarned: number;
  onBackToLesson: () => void;
  onCreateNew: () => void;
};

export function LessonCompletionStage({
  record,
  xpEarned,
  onBackToLesson,
  onCreateNew,
}: LessonCompletionStageProps) {
  const t = useT();

  return (
    <section className="mx-auto max-w-2xl rounded-3xl luxury-card p-6 text-center sm:p-8">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-verified/15 text-verified">
        <CheckCircle2 className="h-7 w-7" />
      </div>
      <h2 className="mt-4 font-display text-2xl font-bold text-foreground sm:text-3xl">
        {t("გაკვეთილი დასრულებულია!")}
      </h2>
      <p dir="auto" className="mt-1.5 text-sm text-muted-foreground">
        {record.title}
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-secondary/40 p-4">
          <p className="text-xs text-muted-foreground">{t("ქვიზის შედეგი")}</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">
            {record.quizScore ?? 0}%
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-secondary/40 p-4">
          <p className="text-xs text-muted-foreground">{t("შენახული სიტყვები")}</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">
            {record.linkedVocabKeys.length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-secondary/40 p-4">
          <p className="text-xs text-muted-foreground">{t("დაგროვებული XP")}</p>
          <p className="mt-1 inline-flex items-center gap-1 font-display text-2xl font-bold tabular-nums text-primary">
            <Award className="h-5 w-5" /> +{xpEarned}
          </p>
        </div>
      </div>

      <p className="mt-5 text-xs text-muted-foreground">
        {t("შენახული სიტყვები უკვე ჩანიშნულია SM-2 განმეორების გრაფიკში.")}
      </p>

      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
        <Button
          asChild
          size="lg"
          className="rounded-xl bg-gold text-primary-foreground shadow-glow"
        >
          <Link to="/practice">
            <Dumbbell className="h-4 w-4" />
            {t("პრაქტიკა და გამეორება")}
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="rounded-xl">
          <Link to="/vocabulary">
            <Library className="h-4 w-4" />
            {t("პირადი ლექსიკონი")}
          </Link>
        </Button>
        <Button
          asChild
          size="lg"
          variant="outline"
          className="rounded-xl"
          onClick={() => sendToReader(record.correctedText)}
        >
          <Link to="/read">
            <BookOpen className="h-4 w-4" />
            {t("მკითხველში გახსნა")}
          </Link>
        </Button>
        <Button size="lg" variant="outline" className="rounded-xl" onClick={onCreateNew}>
          <PlusCircle className="h-4 w-4" />
          {t("ახალი გაკვეთილი")}
        </Button>
      </div>

      <Button
        variant="ghost"
        className="mt-4 rounded-xl text-xs text-muted-foreground"
        onClick={onBackToLesson}
      >
        {t("გაკვეთილზე დაბრუნება")}
      </Button>
    </section>
  );
}
