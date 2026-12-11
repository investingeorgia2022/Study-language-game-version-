// Exchange needs an account; a child profile also needs the parent PIN once per visit.
import { Link, useHydrated, useLocation } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { ArrowLeftRight, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePinGuard } from "@/components/lv/PinGuard";
import { GoogleButton } from "@/routes/auth";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useActiveProfile, useFamily } from "@/lib/profiles";
import type { User } from "@supabase/supabase-js";

let childUnlocked = false; // kept for this page visit only

export function ExchangeGate({ children }: { children: (user: User, minor: boolean) => ReactNode }) {
  const t = useT();
  const hydrated = useHydrated();
  const { ready, user } = useAuth();
  const profile = useActiveProfile();
  const fam = useFamily();
  const { guard, dialog } = usePinGuard();
  const [, setOk] = useState(childUnlocked);
  const [gateError, setGateError] = useState<string | null>(null);
  const loc = useLocation();
  const minor = profile.kind === "child";

  if (!hydrated || !ready) return <main className="min-h-[60vh]" aria-busy="true" />;
  if (minor && !childUnlocked) {
    return (
      <main className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-4 py-10">
        <div className="w-full rounded-3xl glass p-7 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gold text-primary-foreground shadow-glow"><Lock className="h-6 w-6" /></span>
          <h1 className="mt-4 font-display text-2xl font-bold">{t("გაცვლას მშობლის ნებართვა სჭირდება")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("{name}-ის პროფილი ბავშვისაა. ბავშვები მხოლოდ თანატოლ არასრულწლოვან პარტნიორებს ხედავენ.", { name: profile.name })}</p>
          {fam.pin ? (
            <Button className="mt-5 w-full rounded-full bg-gold text-primary-foreground" onClick={() => guard(() => { childUnlocked = true; setOk(true); })}>{t("მშობლის PIN-ის შეყვანა")}</Button>
          ) : (
            <>
              <p className="mt-5 rounded-2xl bg-secondary p-3 text-sm">{t("მშობლის PIN ჯერ არ არის დაყენებული. წვდომას მშობელი ხსნის „ოჯახი“ გვერდზე.")}</p>
              <Button asChild variant="ghost" className="mt-3 rounded-full"><Link to="/family">{t("ოჯახის გვერდი")}</Link></Button>
            </>
          )}
        </div>
        {dialog}
      </main>
    );
  }
  if (!user) {
    return (
      <main className="relative mx-auto grid min-h-[75vh] max-w-lg place-items-center overflow-hidden px-4 py-10">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold opacity-20 blur-3xl" />
        <div className="relative w-full rounded-[2rem] glass p-8 text-center shadow-glow">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gold text-primary-foreground shadow-glow"><ArrowLeftRight className="h-7 w-7" /></span>
          <h1 className="mt-5 font-display text-3xl font-bold">{t("ენობრივი გაცვლა")}</h1>
          <p className="mt-2 text-muted-foreground">{t("იპოვე მეწყვილე, რომელიც შენს ენას სწავლობს და შენ მისას — ერთმანეთს დაეხმარეთ.")}</p>
          {gateError ? (
            <p role="status" className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-foreground">
              {gateError}
            </p>
          ) : null}
          <div className="mt-6 space-y-3">
            <GoogleButton
              label={t("გაგრძელება Google-ით")}
              unavailableMessage={t("ღრუბლოვანი ავტორიზაცია ამ გარემოში გამორთულია — შეგიძლია გააგრძელო სტუმრის რეჟიმით.")}
              onAuthError={(msg) => setGateError(msg)}
            />
            <Button asChild variant="outline" className="h-11 w-full rounded-full"><Link to="/auth" search={{ redirect: loc.pathname }}>{t("შესვლა ელფოსტით")}</Link></Button>
          </div>
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-verified" />{t("არასრულწლოვნები მხოლოდ არასრულწლოვნებს უკავშირდებიან.")}</p>
        </div>
      </main>
    );
  }
  return <>{children(user, minor)}</>;
}
