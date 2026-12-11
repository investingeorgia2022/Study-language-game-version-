// Landing page for the emailed password link: the link signs the person in, then they choose a password.
import { createFileRoute, Link, useHydrated, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Set a new password — LinguaVision" }, { name: "description", content: "Choose a new password for your LinguaVision account." }, { property: "og:title", content: "Set a new password — LinguaVision" }, { property: "og:description", content: "Choose a new password for your LinguaVision account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const t = useT();
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const { ready, user } = useAuth();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const r = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (r.error) { toast.error(t("ვერ მოხერხდა: {m}", { m: r.error.message })); return; }
    toast.success(t("პაროლი განახლდა."));
    void navigate({ to: "/exchange", replace: true });
  };

  if (!hydrated || !ready) return <main className="min-h-[60vh]" aria-busy="true" />;
  return (
    <main className="mx-auto grid min-h-[75vh] max-w-md place-items-center px-4 py-10">
      <div className="w-full rounded-3xl glass p-7">
        <h1 className="font-display text-3xl font-bold">{t("დააყენე ახალი პაროლი")}</h1>
        {user ? (
          <form className="mt-6 space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <p className="text-sm text-muted-foreground">{user.email}</p>
            <div className="space-y-1.5"><Label htmlFor="npw">{t("ახალი პაროლი")}</Label><Input id="npw" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <Button type="submit" disabled={busy} className="w-full rounded-full bg-gold text-primary-foreground">{t("პაროლის შენახვა")}</Button>
          </form>
        ) : (
          <>
            <p role="alert" className="mt-6 rounded-2xl bg-secondary p-4 text-sm">{t("ბმული არასწორია ან ვადაგასულია. მოითხოვე ახალი შესვლის გვერდიდან.")}</p>
            <Button asChild variant="outline" className="mt-4 h-11 w-full rounded-full"><Link to="/auth">{t("შესვლის გვერდი")}</Link></Button>
          </>
        )}
      </div>
    </main>
  );
}
