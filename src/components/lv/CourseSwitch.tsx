import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BookOpenCheck, Check, Pause, Plus, Settings2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import {
  addCourse,
  COURSE_LANG_META,
  fallbackExplanationFor,
  setActiveCourse,
  useCourseState,
  type CourseLang,
} from "@/lib/courses";
import { saveCloudPreferences, upsertCloudCourse } from "@/lib/courses.functions";
import { useT } from "@/lib/i18n";
import { useActiveProfile } from "@/lib/profiles";
import { cn } from "@/lib/utils";

const ALL_COURSE_LANGS: CourseLang[] = ["he", "en", "ka"];

export function AddCourseDialog({
  open,
  onOpenChange,
  defaultLearningLang = "he",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultLearningLang?: CourseLang;
}) {
  const t = useT();
  const auth = useAuth();
  const profile = useActiveProfile();
  const { preferences } = useCourseState();
  const runUpsertCourse = useServerFn(upsertCloudCourse);
  const runSavePrefs = useServerFn(saveCloudPreferences);

  const [learningLang, setLearningLang] = useState<CourseLang>(defaultLearningLang);
  const [explanationLang, setExplanationLang] = useState<CourseLang>(() =>
    fallbackExplanationFor(defaultLearningLang, preferences.defaultExplanationLang),
  );
  const [busy, setBusy] = useState(false);

  const onSelectLearning = (lang: CourseLang) => {
    setLearningLang(lang);
    if (explanationLang === lang) {
      setExplanationLang(fallbackExplanationFor(lang, preferences.defaultExplanationLang));
    }
  };

  const handleSave = async () => {
    const cleanExplanation = fallbackExplanationFor(learningLang, explanationLang);
    setBusy(true);
    const { course } = addCourse({
      profileId: profile.id,
      learningLang,
      explanationLang: cleanExplanation,
      makeActive: true,
    });
    if (auth.user) {
      await Promise.allSettled([
        runUpsertCourse({
          data: {
            id: course.id,
            profileId: course.profileId,
            learningLang: course.learningLang,
            explanationLang: course.explanationLang,
            status: course.status,
            origin: course.origin,
          },
        }),
        runSavePrefs({
          data: {
            activeCourseId: course.id,
            onboardingCompleted: true,
          },
        }),
      ]);
    }
    setBusy(false);
    toast.success(t("სასწავლო კურსი დამატებულია"));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{t("კურსის დამატება")}</DialogTitle>
          <DialogDescription>
            {t("აირჩიე შესასწავლი ენა და ახსნის ენა. ინტერფეისის ენა დამოუკიდებელი რჩება.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("შესასწავლი ენა")}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {ALL_COURSE_LANGS.map((id) => {
                const meta = COURSE_LANG_META[id];
                const selected = learningLang === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectLearning(id)}
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-xs font-medium transition-all",
                      selected
                        ? "border-transparent bg-gold text-primary-foreground shadow-glow"
                        : "border-border bg-secondary/60 text-foreground hover:bg-secondary",
                    )}
                  >
                    <span className="text-sm font-bold">{meta.short}</span>
                    <span className="mt-0.5 truncate">{t(meta.labelKa)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t("ახსნის ენა")}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {ALL_COURSE_LANGS.map((id) => {
                const meta = COURSE_LANG_META[id];
                const disabled = id === learningLang;
                const selected = explanationLang === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => setExplanationLang(id)}
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-xs font-medium transition-all",
                      disabled && "cursor-not-allowed opacity-35",
                      selected && !disabled
                        ? "border-primary bg-primary/15 text-foreground ring-1 ring-primary"
                        : "border-border bg-secondary/60 text-foreground hover:bg-secondary",
                    )}
                  >
                    <span className="text-sm font-bold">{meta.short}</span>
                    <span className="mt-0.5 truncate">{t(meta.labelKa)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            {t("გაუქმება")}
          </Button>
          <Button type="button" disabled={busy} className="rounded-xl bg-gold text-primary-foreground" onClick={() => void handleSave()}>
            <Plus className="h-4 w-4" />
            <span>{t("კურსის დამატება")}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Independent active learning course switcher (does not alter interface language). */
export function CourseSwitch({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const auth = useAuth();
  const profile = useActiveProfile();
  const { courses, preferences } = useCourseState();
  const runSavePrefs = useServerFn(saveCloudPreferences);
  const runUpsertCourse = useServerFn(upsertCloudCourse);
  const [addOpen, setAddOpen] = useState(false);

  const profileCourses = courses.filter((c) => c.profileId === profile.id);
  const activeCourse =
    profileCourses.find((c) => c.id === preferences.activeCourseId && c.status === "active") ??
    profileCourses.find((c) => c.status === "active") ??
    null;

  const activeMeta = activeCourse ? COURSE_LANG_META[activeCourse.learningLang] : null;

  const handleSelectCourse = async (courseId: string) => {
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
        runSavePrefs({
          data: {
            activeCourseId: chosen.id,
            onboardingCompleted: true,
          },
        }),
      ]);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("სასწავლო კურსი")}
          title={t("სასწავლო კურსი")}
          className={cn(
            "press flex shrink-0 items-center gap-1.5 rounded-full border border-border/70 bg-secondary/70 text-xs font-semibold text-foreground transition-colors hover:bg-secondary data-[state=open]:bg-secondary",
            compact ? "h-9 px-2.5 sm:h-8" : "h-8 max-w-[9.5rem] px-2.5",
          )}
        >
          <BookOpenCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span data-testid="course-current" className="truncate">
            {activeMeta
              ? compact
                ? activeMeta.short
                : t(activeMeta.labelKa)
              : compact
                ? "+"
                : t("კურსის არჩევა")}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56 rounded-2xl glass p-1.5">
          <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t("სასწავლო კურსები")}
          </div>
          {profileCourses.length === 0 ? (
            <div className="px-3 py-2 text-xs text-muted-foreground">
              {t("ჯერ არცერთი კურსი არ არის დამატებული.")}
            </div>
          ) : (
            profileCourses.map((c) => {
              const learnMeta = COURSE_LANG_META[c.learningLang];
              const explMeta = COURSE_LANG_META[c.explanationLang];
              const isActive = activeCourse?.id === c.id;
              return (
                <DropdownMenuItem
                  key={c.id}
                  onSelect={() => void handleSelectCourse(c.id)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2",
                    isActive && "bg-secondary",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                      isActive
                        ? "bg-gold text-primary-foreground shadow-glow"
                        : "bg-secondary text-muted-foreground",
                    )}
                  >
                    {learnMeta.short}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{t(learnMeta.labelKa)}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {t("ახსნა")}: {t(explMeta.labelKa)}
                      {c.status === "paused" ? ` · ${t("შეჩერებული")}` : ""}
                    </span>
                  </span>
                  {c.status === "paused" ? (
                    <Pause className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  ) : isActive ? (
                    <Check className="h-4 w-4 shrink-0 text-verified" />
                  ) : null}
                </DropdownMenuItem>
              );
            })
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => setAddOpen(true)}
            className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-primary"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="font-medium">{t("კურსის დამატება")}</span>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="cursor-pointer rounded-xl px-3 py-2">
            <Link to="/settings" className="flex items-center gap-2 text-muted-foreground">
              <Settings2 className="h-4 w-4 shrink-0" />
              <span>{t("კურსების მართვა")}</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AddCourseDialog open={addOpen} onOpenChange={setAddOpen} />
    </>
  );
}
