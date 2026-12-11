import { Link } from "@tanstack/react-router";
import { BookOpenCheck, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { dismissCourseOnboarding, useCourseState } from "@/lib/courses";
import { useT } from "@/lib/i18n";
import { useActiveProfile } from "@/lib/profiles";
import { AddCourseDialog } from "./CourseSwitch";

/**
 * Optional, non-blocking onboarding prompt shown only when the active profile
 * has no courses yet and has not dismissed the banner.
 */
export function CourseOnboardingBanner() {
  const t = useT();
  const profile = useActiveProfile();
  const { courses, preferences } = useCourseState();
  const [addOpen, setAddOpen] = useState(false);

  const hasCourses = courses.some((c) => c.profileId === profile.id);
  if (hasCourses || preferences.onboardingDismissed) return null;

  return (
    <>
      <section
        aria-label={t("კურსის არჩევა")}
        className="mb-5 flex flex-col justify-between gap-4 rounded-2xl border border-primary/25 bg-card/85 p-4 sm:flex-row sm:items-center sm:px-5"
      >
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
            <BookOpenCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {t("აირჩიე სასწავლო ენა — ან გააგრძელე შეზღუდვის გარეშე")}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {t("შეგიძლია დაამატო ერთი ან რამდენიმე კურსი (ქართული, ინგლისური, ებრაული) ნებისმიერ დროს.")}
            </p>
            {preferences.ambiguousDataDetected && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                {t("არსებული ზოგადი პროგრესი შენახულია და ავტომატურად არ გადანაწილებულა.")}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="rounded-xl bg-gold text-primary-foreground"
            onClick={() => setAddOpen(true)}
          >
            <Plus className="h-4 w-4" />
            <span>{t("კურსის დამატება")}</span>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-xl">
            <Link to="/settings">{t("პარამეტრები")}</Link>
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 rounded-xl text-muted-foreground"
            aria-label={t("გამოტოვება")}
            title={t("გამოტოვება")}
            onClick={() => dismissCourseOnboarding()}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </section>
      <AddCourseDialog open={addOpen} onOpenChange={setAddOpen} />
    </>
  );
}
