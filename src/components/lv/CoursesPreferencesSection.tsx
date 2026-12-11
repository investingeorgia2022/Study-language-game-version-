import { useServerFn } from "@tanstack/react-start";
import { BookOpenCheck, Check, Globe, Languages, Pause, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import {
  COURSE_LANG_META,
  removeCourse,
  setActiveCourse,
  setCourseExplanationLang,
  setDefaultExplanationLang,
  togglePauseCourse,
  useCourseState,
  type CourseLang,
} from "@/lib/courses";
import {
  deleteCloudCourse,
  saveCloudPreferences,
  upsertCloudCourse,
} from "@/lib/courses.functions";
import { UI_LANGS, useT, useUiLang } from "@/lib/i18n";
import { useActiveProfile } from "@/lib/profiles";
import { cn } from "@/lib/utils";
import { AddCourseDialog } from "./CourseSwitch";

const COURSE_LANGS: CourseLang[] = ["he", "en", "ka"];

export function CoursesPreferencesSection() {
  const t = useT();
  const { lang: uiLang, setLang: setUiLang } = useUiLang();
  const auth = useAuth();
  const profile = useActiveProfile();
  const { courses, preferences } = useCourseState();
  const runSavePrefs = useServerFn(saveCloudPreferences);
  const runUpsertCourse = useServerFn(upsertCloudCourse);
  const runDeleteCourse = useServerFn(deleteCloudCourse);
  const [addOpen, setAddOpen] = useState(false);

  const profileCourses = courses.filter((c) => c.profileId === profile.id);
  const activeCourse =
    profileCourses.find((c) => c.id === preferences.activeCourseId && c.status === "active") ??
    profileCourses.find((c) => c.status === "active") ??
    null;

  const handleUiLang = async (next: CourseLang) => {
    setUiLang(next);
    if (auth.user) {
      await Promise.allSettled([runSavePrefs({ data: { interfaceLang: next } })]);
    }
  };

  const handleExplanationLang = async (next: CourseLang) => {
    setDefaultExplanationLang(next);
    if (auth.user) {
      await Promise.allSettled([runSavePrefs({ data: { defaultExplanationLang: next } })]);
    }
    toast.success(t("ახსნის ენა განახლდა"));
  };

  const handleCourseExplanation = async (courseId: string, next: CourseLang) => {
    const updated = setCourseExplanationLang(courseId, next);
    if (!updated) return;
    if (auth.user) {
      await Promise.allSettled([
        runUpsertCourse({
          data: {
            id: updated.id,
            profileId: updated.profileId,
            learningLang: updated.learningLang,
            explanationLang: updated.explanationLang,
            status: updated.status,
            origin: updated.origin,
          },
        }),
      ]);
    }
  };

  const handleActivate = async (courseId: string) => {
    const chosen = setActiveCourse(courseId);
    if (!chosen) return;
    if (auth.user) {
      await Promise.allSettled([
        runUpsertCourse({
          data: {
            id: chosen.id,
            profileId: chosen.profileId,
            learningLang: chosen.learningLang,
            explanationLang: chosen.explanationLang,
            status: chosen.status,
            origin: chosen.origin,
          },
        }),
        runSavePrefs({ data: { activeCourseId: chosen.id, onboardingCompleted: true } }),
      ]);
    }
  };

  const handleTogglePause = async (courseId: string) => {
    const updated = togglePauseCourse(courseId);
    if (!updated) return;
    if (auth.user) {
      await Promise.allSettled([
        runUpsertCourse({
          data: {
            id: updated.id,
            profileId: updated.profileId,
            learningLang: updated.learningLang,
            explanationLang: updated.explanationLang,
            status: updated.status,
            origin: updated.origin,
          },
        }),
        runSavePrefs({ data: { activeCourseId: updated.status === "active" ? updated.id : null } }),
      ]);
    }
  };

  const handleRemove = async (courseId: string) => {
    const removed = removeCourse(courseId);
    if (!removed) return;
    if (auth.user) {
      await Promise.allSettled([runDeleteCourse({ data: { courseId } })]);
    }
    toast.success(t("კურსი წაიშალა — სხვა კურსები და პროგრესი შენახულია"));
  };

  return (
    <>
      <section id="courses" className="mt-7 space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-foreground">{t("ენები და სასწავლო კურსები")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("ინტერფეისის ენა, ახსნის ენა და შესასწავლი ენა ერთმანეთისგან სრულიად დამოუკიდებელია.")}
          </p>
        </div>

        {/* 1. Interface Language & 2. Default Explanation Language */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl luxury-card p-5">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground">{t("ინტერფეისის ენა")}</h3>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("ცვლის მხოლოდ მენიუს, ღილაკებსა და ნავიგაციას.")}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {UI_LANGS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={uiLang === l.id}
                  onClick={() => void handleUiLang(l.id)}
                  className={cn(
                    "min-h-10 rounded-xl border px-2 py-2 text-xs font-medium transition-all",
                    uiLang === l.id
                      ? "border-transparent bg-gold text-primary-foreground shadow-glow"
                      : "border-border bg-secondary/60 text-foreground hover:bg-secondary",
                  )}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl luxury-card p-5">
            <div className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground">{t("ახსნის ენა")}</h3>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("ენა, რომელზეც მიიღებ თარგმანსა და განმარტებებს.")}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {COURSE_LANGS.map((id) => {
                const meta = COURSE_LANG_META[id];
                const selected = preferences.defaultExplanationLang === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => void handleExplanationLang(id)}
                    className={cn(
                      "min-h-10 rounded-xl border px-2 py-2 text-xs font-medium transition-all",
                      selected
                        ? "border-primary bg-primary/15 text-foreground ring-1 ring-primary"
                        : "border-border bg-secondary/60 text-foreground hover:bg-secondary",
                    )}
                  >
                    {t(meta.labelKa)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. Multi-Course List */}
        <div className="rounded-3xl luxury-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-5 w-5 text-primary" />
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {t("ჩემი სასწავლო კურსები")}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t("შეგიძლია დაამატო ერთი ან რამდენიმე კურსი (ქართული, ინგლისური, ებრაული) ნებისმიერ დროს.")}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              className="rounded-xl bg-gold text-primary-foreground"
              onClick={() => setAddOpen(true)}
            >
              <Plus className="h-4 w-4" />
              <span>{t("კურსის დამატება")}</span>
            </Button>
          </div>

          {preferences.ambiguousDataDetected && (
            <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
              {t("არსებული ზოგადი პროგრესი შენახულია და ავტომატურად არ გადანაწილებულა.")}
            </p>
          )}

          {profileCourses.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              {t("ჯერ არცერთი კურსი არ არის დამატებული.")}
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {profileCourses.map((course) => {
                const learnMeta = COURSE_LANG_META[course.learningLang];
                const isActive = activeCourse?.id === course.id;
                const isPaused = course.status === "paused";
                return (
                  <div
                    key={course.id}
                    data-testid={`course-card-${course.learningLang}`}
                    className={cn(
                      "flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center",
                      isActive
                        ? "border-primary/45 bg-primary/8"
                        : "border-border bg-secondary/35",
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-grid h-7 w-7 place-items-center rounded-full bg-gold text-xs font-bold text-primary-foreground">
                          {learnMeta.short}
                        </span>
                        <span className="font-semibold text-foreground">{t(learnMeta.labelKa)}</span>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-verified/15 px-2.5 py-0.5 text-[11px] font-medium text-verified">
                            <Check className="h-3 w-3" /> {t("აქტიური")}
                          </span>
                        )}
                        {isPaused && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {t("შეჩერებული")}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{t("ახსნის ენა")}:</span>
                        {COURSE_LANGS.filter((id) => id !== course.learningLang).map((explId) => (
                          <button
                            key={explId}
                            type="button"
                            onClick={() => void handleCourseExplanation(course.id, explId)}
                            className={cn(
                              "rounded-lg border px-2 py-0.5 text-xs transition-colors",
                              course.explanationLang === explId
                                ? "border-primary/50 bg-primary/15 font-medium text-foreground"
                                : "border-border bg-background/50 text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {t(COURSE_LANG_META[explId].labelKa)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {!isActive && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="rounded-xl"
                          onClick={() => void handleActivate(course.id)}
                        >
                          {t("არჩევა")}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="rounded-xl"
                        onClick={() => void handleTogglePause(course.id)}
                      >
                        {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                        <span>{isPaused ? t("გაგრძელება") : t("შეჩერება")}</span>
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={t("კურსის წაშლა")}
                        title={t("კურსის წაშლა")}
                        className="h-8 w-8 rounded-xl text-destructive hover:bg-destructive/10"
                        onClick={() => void handleRemove(course.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <AddCourseDialog open={addOpen} onOpenChange={setAddOpen} />
    </>
  );
}
