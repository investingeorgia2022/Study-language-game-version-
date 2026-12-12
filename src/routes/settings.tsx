import { useState } from "react";
import { useT, translate } from "@/lib/i18n";
import { usePinGuard } from "@/components/lv/PinGuard";
import { AiProviderSettingsCard } from "@/components/lv/AiProviderSettingsCard";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Download, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { clearAllIntelligence, getIntelligencePrefs, getLearningEvents } from "@/lib/intelligence";
import { deleteCloudIntelligence } from "@/lib/intelligence.functions";
import { useActiveProfile } from "@/lib/profiles";
import { clearAllPassportData, getPassportAppeals, getPassportSettings, getPassportSnapshots } from "@/lib/passport";
import { deleteCloudPassportData } from "@/lib/passport.functions";
import { setSettings, useSettings, type Settings } from "@/lib/settings";
import { clearCoursesAndPrefsLocal, getCourses, getPreferences } from "@/lib/courses";
import { clearUnavailable } from "@/lib/translation-service";
import { clearAllTutorData, getTutorMemories, getTutorPrefs, getTutorSessions } from "@/lib/tutor";
import { deleteCloudTutorData } from "@/lib/tutor.functions";
import { getVocab } from "@/lib/vocab";
import { CoursesPreferencesSection } from "@/components/lv/CoursesPreferencesSection";
import { PalettePicker } from "@/components/lv/PalettePicker";

export const Route = createFileRoute("/settings")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "პარამეტრები — LinguaVision") },
      { name: "description", content: "Privacy, consent and reading preferences." },
      { property: "og:title", content: translate(match.context.uiLang, "პარამეტრები — LinguaVision") },
      { property: "og:description", content: "Privacy, consent and reading preferences." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const TOGGLES: { key: keyof Pick<Settings, "aiConsent" | "googleTranslateEnabled" | "historyConsent" | "showTranslation">; title: string; text: string }[] = [
  { key: "aiConsent", title: "AI დამუშავება", text: "უცნობი სიტყვები იგზავნება AI თარგმნის სერვისზე. გამორთვისას მუშაობს მხოლოდ ჩაშენებული ლექსიკონი." },
  {
    key: "googleTranslateEnabled",
    title: "Google Translate (ალტერნატიული თარგმანი)",
    text: "ჭკვიანი ჰიბრიდული რეჟიმი: AI-ს პარალელურად გაჩვენებს Google Translate-ის ვარიანტს შესადარებლად და ავტომატურად აზღვევს თარგმანს, თუ AI გამორთულია ან მიუწვდომელია.",
  },
  { key: "historyConsent", title: "კითხვის ისტორიის შენახვა", text: "ამ ბრაუზერში დაიმახსოვრებს ბოლო ტექსტს და პოზიციას. გამორთვისას ისტორია იშლება." },
  { key: "showTranslation", title: "თარგმანი სიტყვის ზემოთ", text: "აქტიური სიტყვის თარგმანი ჩანს პირდაპირ მის ზემოთ." },
];

function SettingsPage() {
  const t = useT();
  const s = useSettings();
  const auth = useAuth();
  const profile = useActiveProfile();
  const runDeleteCloud = useServerFn(deleteCloudIntelligence);
  const runDeleteCloudTutor = useServerFn(deleteCloudTutorData);
  const runDeleteCloudPassport = useServerFn(deleteCloudPassportData);
  const { guard, dialog } = usePinGuard();
  const exportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: s,
      preferences: getPreferences(),
      courses: getCourses(),
      vocabulary: getVocab(),
      intelligence: {
        preferences: getIntelligencePrefs(profile.id),
        events: getLearningEvents(profile.id),
      },
      tutor: {
        preferences: getTutorPrefs(profile.id),
        memories: getTutorMemories(profile.id),
        sessions: getTutorSessions(profile.id),
      },
      passport: {
        settings: getPassportSettings(profile.id, profile.name),
        appeals: getPassportAppeals(profile.id),
        snapshots: getPassportSnapshots(profile.id),
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "linguavision-data.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const deleteAll = async () => {
    if (!confirm(t("წაიშალოს ყველა მონაცემი ამ ბრაუზერიდან?"))) return;
    if (auth.user) {
      await Promise.allSettled([
        runDeleteCloud({ data: {} }),
        runDeleteCloudTutor({ data: {} }),
        runDeleteCloudPassport({ data: {} }),
      ]);
    }
    [
      "lv.vocab",
      "lv.history",
      "lv.settings",
      "lv.intelligence.events.v1",
      "lv.intelligence.prefs.v1",
      "lv.tutor.memories.v1",
      "lv.tutor.sessions.v1",
      "lv.tutor.prefs.v1",
      "lv.passport.v1",
    ].forEach((k) => localStorage.removeItem(k));
    clearAllIntelligence();
    clearAllTutorData();
    clearAllPassportData();
    clearCoursesAndPrefsLocal();
    toast.success(t("მონაცემები წაიშალა"));
    window.location.reload();
  };
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        toast.error(t("ვერ მოხერხდა: {m}", { m: error.message }));
        return;
      }
      setLogoutConfirmOpen(false);
      toast.success(t("ანგარიშიდან გამოხვედი"));
    } finally {
      setSigningOut(false);
    }
  };
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 lg:px-8">
      <h1 className="font-display text-4xl font-bold tracking-tight">{t("პარამეტრები")}</h1>
      <p className="mt-2 text-muted-foreground">{t("ყველა მონაცემი ამჟამად ინახება მხოლოდ ამ მოწყობილობაზე.")}</p>

      <ClientOnly fallback={<div className="mt-7 h-56 rounded-3xl luxury-card opacity-60" />}>
        <CoursesPreferencesSection />
      </ClientOnly>

      <section className="mt-7">
        <h2 className="mb-3 font-display text-xl font-semibold text-foreground">{t("კონფიდენციალურობა და AI")}</h2>
        <div className="space-y-3">
          {TOGGLES.map((o) => (
            <label key={o.key} className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-2xl luxury-card p-5 transition-colors hover:border-primary/25">
              <span className="min-w-0">
                <span className="block font-semibold text-foreground">{t(o.title)}</span>
                <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{t(o.text)}</span>
              </span>
              <Switch
                checked={s[o.key]}
                onCheckedChange={(v) => {
                  const apply = () => {
                    setSettings({ [o.key]: v });
                    if (o.key === "aiConsent" || o.key === "googleTranslateEnabled") clearUnavailable();
                  };
                  if (o.key === "showTranslation" || o.key === "googleTranslateEnabled") apply();
                  else guard(apply);
                }}
              />
            </label>
          ))}
        </div>
      </section>

      <ClientOnly fallback={<div className="mt-8 h-48 rounded-3xl luxury-card opacity-60" />}>
        <AiProviderSettingsCard />
      </ClientOnly>

      <section className="mt-8 rounded-3xl luxury-card p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold text-foreground">{t("გარეგნობა")}</h2>
        <p className="mt-1 text-xs font-medium uppercase tracking-wider text-primary">{t("ფერები")}</p>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">{t("აირჩიე აპის ფერთა პალიტრა. მუქი და ნათელი რეჟიმი ორივე მუშაობს.")}</p>
        <PalettePicker />
      </section>

      {auth.user && (
        <section className="mt-8 rounded-3xl luxury-card p-5 sm:p-6">
          <h2 className="font-display text-xl font-semibold text-foreground">{t("ანგარიში")}</h2>
          {auth.user.email && (
            <p className="mt-1 text-sm text-muted-foreground">{auth.user.email}</p>
          )}
          <div className="mt-4">
            <Button variant="outline" className="rounded-xl" onClick={() => setLogoutConfirmOpen(true)}>
              <LogOut /> {t("ანგარიშიდან გასვლა")}
            </Button>
          </div>
        </section>
      )}

      <section className="mt-8 rounded-3xl luxury-card p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold text-foreground">{t("მონაცემების მართვა")}</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="outline" className="rounded-xl" onClick={exportData}>
            <Download /> {t("მონაცემების ექსპორტი")}
          </Button>
          <Button variant="destructive" className="rounded-xl" onClick={() => guard(() => void deleteAll())}>
            <Trash2 /> {t("ყველაფრის წაშლა")}
          </Button>
        </div>
      </section>
      {dialog}

      <AlertDialog open={logoutConfirmOpen} onOpenChange={setLogoutConfirmOpen}>
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("აპლიკაციიდან გასვლა?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("ნამდვილად გსურთ აპლიკაციიდან გასვლა?")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={signingOut}>
              {t("გაუქმება")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={signingOut}
              onClick={(ev) => {
                ev.preventDefault();
                void signOut();
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {signingOut ? t("გასვლა...") : t("გასვლა")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
