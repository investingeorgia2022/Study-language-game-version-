// Public, privacy-scoped, noindex recipient view for a Verified Language Passport share token.
// Fetches strictly the immutable sanitized snapshot_payload via POST /api/passport-share.
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { AlertCircle, KeyRound, Lock, Printer, RefreshCw, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PassportPortfolioView } from "@/components/lv/passport/PassportPortfolioView";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { translate, useT, useUiLang } from "@/lib/i18n";
import type { SharedPassportSnapshot } from "@/lib/passport";

export const Route = createFileRoute("/passport/$token")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "გაზიარებული ენის პასპორტი — LinguaVision") },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "referrer", content: "no-referrer" },
      {
        name: "description",
        content: "Privacy-scoped shared learning portfolio (not an official certificate).",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PublicPassportRoute,
});

type ShareLoadState =
  | { kind: "loading" }
  | { kind: "ready"; snapshot: SharedPassportSnapshot; expiresAt: string }
  | { kind: "passcode_required"; invalidAttempt: boolean }
  | { kind: "error"; code: "expired" | "revoked" | "not_found" | "rate_limited" | "unavailable" };

function PublicPassportRoute() {
  const { token } = Route.useParams();
  return (
    <ClientOnly
      fallback={
        <main className="mx-auto max-w-5xl px-4 py-8 lg:px-8">
          <div className="h-64 animate-pulse rounded-3xl luxury-card opacity-60" aria-busy="true" />
        </main>
      }
    >
      <PublicPassportView token={token} />
    </ClientOnly>
  );
}

export function PublicPassportView({ token }: { token: string }) {
  const t = useT();
  const { lang } = useUiLang();
  const [state, setState] = useState<ShareLoadState>({ kind: "loading" });
  const [passcode, setPasscode] = useState("");
  const [submittingPasscode, setSubmittingPasscode] = useState(false);

  const loadShare = useCallback(
    async (passcodeAttempt?: string) => {
      try {
        const res = await fetch("/api/passport-share", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            ...(passcodeAttempt ? { passcode: passcodeAttempt } : {}),
          }),
        });

        const payload = (await res.json().catch(() => null)) as {
          error?: string;
          snapshot?: SharedPassportSnapshot;
          expiresAt?: string;
        } | null;

        if (res.ok && payload?.snapshot) {
          setState({
            kind: "ready",
            snapshot: payload.snapshot,
            expiresAt: payload.expiresAt ?? "",
          });
          return;
        }

        if (res.status === 401) {
          setState({
            kind: "passcode_required",
            invalidAttempt: payload?.error === "invalid_passcode",
          });
          return;
        }

        if (res.status === 410) {
          setState({
            kind: "error",
            code: payload?.error === "revoked" ? "revoked" : "expired",
          });
          return;
        }

        if (res.status === 429) {
          setState({ kind: "error", code: "rate_limited" });
          return;
        }

        if (res.status === 503) {
          setState({ kind: "error", code: "unavailable" });
          return;
        }

        setState({ kind: "error", code: "not_found" });
      } catch {
        setState({ kind: "error", code: "unavailable" });
      }
    },
    [token],
  );

  useEffect(() => {
    setState({ kind: "loading" });
    void loadShare();
  }, [loadShare]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) return;
    setSubmittingPasscode(true);
    await loadShare(passcode.trim());
    setSubmittingPasscode(false);
  };

  if (state.kind === "loading") {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10 lg:px-8">
        <div className="h-64 animate-pulse rounded-3xl luxury-card opacity-60" aria-busy="true" />
      </main>
    );
  }

  if (state.kind === "passcode_required") {
    return (
      <main
        dir={lang === "he" ? "rtl" : "ltr"}
        className="mx-auto flex min-h-[60vh] max-w-md items-center px-4 py-12"
      >
        <form
          onSubmit={(e) => void handlePasscodeSubmit(e)}
          className="w-full space-y-4 rounded-3xl luxury-card p-6 sm:p-8"
        >
          <div className="flex items-center gap-2.5 text-primary">
            <Lock className="h-5 w-5" />
            <h1 className="font-display text-xl font-bold text-foreground">
              {t("პასპორტი დაცულია პაროლით")}
            </h1>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("მფლობელმა ამ გაზიარებულ პასპორტს დაუმატა წვდომის პაროლი. შეიყვანე პაროლი სანახავად.")}
          </p>
          <Input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder={t("წვდომის პაროლი")}
            autoFocus
          />
          {state.invalidAttempt && (
            <p className="text-xs font-medium text-destructive">
              {t("პაროლი არასწორია — სცადე თავიდან.")}
            </p>
          )}
          <Button
            type="submit"
            disabled={submittingPasscode || !passcode.trim()}
            className="w-full rounded-xl bg-gold text-primary-foreground shadow-glow"
          >
            <KeyRound className="h-4 w-4" />
            <span>{t("პასპორტის გახსნა")}</span>
          </Button>
        </form>
      </main>
    );
  }

  if (state.kind === "error") {
    const titleKey =
      state.code === "revoked"
        ? "გაზიარების ბმული გაუქმებულია"
        : state.code === "expired"
          ? "გაზიარების ბმულს ვადა გაუვიდა"
          : state.code === "rate_limited"
            ? "ძალიან ბევრი მცდელობა"
            : state.code === "unavailable"
              ? "სერვისი დროებით მიუწვდომელია"
              : "გაზიარებული პასპორტი ვერ მოიძებნა";
    const descKey =
      state.code === "revoked"
        ? "მფლობელმა შეწყვიტა წვდომა ამ პორტფოლიოზე."
        : state.code === "expired"
          ? "ამ ბმულის დროებითი ვადა ამოიწურა. სთხოვე მფლობელს ახალი ბმული."
          : state.code === "rate_limited"
            ? "უსაფრთხოების მიზნით წვდომა დროებით შეიზღუდა — სცადე რამდენიმე წუთში."
            : state.code === "unavailable"
              ? "გაზიარებული პასპორტის სერვერი ამჟამად მიუწვდომელია."
              : "ბმული არასწორია ან წაშლილია.";

    return (
      <main
        dir={lang === "he" ? "rtl" : "ltr"}
        className="mx-auto flex min-h-[60vh] max-w-lg items-center px-4 py-12"
      >
        <div className="w-full space-y-4 rounded-3xl luxury-card p-6 text-center sm:p-8">
          <AlertCircle className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="font-display text-2xl font-bold text-foreground">{t(titleKey)}</h1>
          <p className="text-sm text-muted-foreground">{t(descKey)}</p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {state.code === "unavailable" && (
              <Button variant="outline" size="sm" onClick={() => void loadShare()}>
                <RefreshCw className="h-4 w-4" />
                <span>{t("თავიდან ცდა")}</span>
              </Button>
            )}
            <Button asChild size="sm" variant="ghost">
              <Link to="/">{t("მთავარზე დაბრუნება")}</Link>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      dir={lang === "he" ? "rtl" : "ltr"}
      className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-24 sm:px-6 lg:px-8 print:max-w-none print:p-0 print:pb-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/50 px-4 py-3 text-xs print:hidden">
        <div className="flex items-center gap-2 text-muted-foreground">
          <ShieldAlert className="h-4 w-4 shrink-0 text-primary" />
          <span>
            {t("გაზიარებული სწავლის პორტფოლიო · არაოფიციალური სნეფშოტი (მხოლოდ მოსწავლის მიერ არჩეული სექციები)")}
          </span>
        </div>
        <Button size="sm" variant="outline" onClick={() => window.print()} className="rounded-xl">
          <Printer className="h-3.5 w-3.5" />
          <span>{t("ბეჭდვა / PDF")}</span>
        </Button>
      </div>

      <PassportPortfolioView snapshot={state.snapshot} isOwner={false} />
    </main>
  );
}
