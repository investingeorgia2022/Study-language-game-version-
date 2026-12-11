import { useT } from "@/lib/i18n";
// Parental lock: when the active child profile is not allowed to use a feature, ask for the parent PIN.
import { Link, useHydrated } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UNLOCK_MS, allowed, canAccess, unlockWithPin, unlockedUntil, useActiveProfile, useFamily, type Permissions } from "@/lib/profiles";

export function FeatureGate({ perm, title, children }: { perm: keyof Permissions; title: string; children: ReactNode }) {
  const t = useT();
  const hydrated = useHydrated();
  const fam = useFamily();
  const profile = useActiveProfile();
  const [, tick] = useState(0);
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const until = hydrated ? unlockedUntil(profile.id, perm) : 0;

  // Lock again when the temporary access runs out.
  useEffect(() => {
    const left = until - Date.now();
    if (left <= 0) return;
    const id = window.setTimeout(() => tick((n) => n + 1), left + 50);
    return () => window.clearTimeout(id);
  }, [until]);

  if (!hydrated) return <main className="min-h-[60vh]" aria-busy="true" />;
  if (canAccess(profile, perm, until)) {
    return (
      <>
        {!allowed(profile, perm) && (
          <p className="mx-auto mt-4 flex w-fit max-w-[92vw] items-center gap-2 rounded-full glass px-4 py-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0 text-verified" /> {t("მშობლის PIN-ით დროებით გახსნილია (")}{Math.round(UNLOCK_MS / 60_000)} {t("წუთით)")}
          </p>
        )}
        {children}
      </>
    );
  }

  const submit = () => {
    if (unlockWithPin(perm, pin)) { setPin(""); setWrong(false); tick((n) => n + 1); }
    else setWrong(true);
  };
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-4 py-10">
      <div className="w-full rounded-3xl glass p-7 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gold text-primary-foreground shadow-glow"><Lock className="h-6 w-6" /></span>
        <h1 className="mt-4 font-display text-2xl font-bold">„{title}{t("“ დაბლოკილია")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("პროფილისთვის")} <b className="text-foreground">{profile.name}</b> {t("ეს გვერდი მშობელმა გამორთო.")}</p>
        {fam.pin ? (
          <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <label htmlFor="gate-pin" className="block text-sm">{t("შეიყვანე მშობლის PIN, რომ დროებით გაიხსნას")}</label>
            <Input id="gate-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setWrong(false); }} className="text-center text-2xl tracking-[0.5em]" aria-invalid={wrong} />
            {wrong && <p role="alert" className="text-sm text-destructive">{t("არასწორი PIN")}</p>}
            <Button type="submit" className="w-full rounded-full bg-gold" disabled={pin.length < 4}>{t("გახსნა")}</Button>
          </form>
        ) : (
          <p className="mt-5 rounded-2xl bg-secondary p-3 text-sm">{t("მშობლის PIN ჯერ არ არის დაყენებული. წვდომას მშობელი ხსნის „ოჯახი“ გვერდზე.")}</p>
        )}
        <Button asChild variant="ghost" className="mt-3 rounded-full"><Link to="/family">{t("ოჯახის გვერდი")}</Link></Button>
      </div>
    </main>
  );
}
