
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import {
  inspectBrowserSupabaseKey,
  safePath,
  useAuth,
} from "@/lib/auth";
import { useT } from "@/lib/i18n";

const MISCONFIGURED_BROWSER_KEY_MSG =
  "ბრაუზერის გასაღები არასწორია: VITE_SUPABASE_PUBLISHABLE_KEY-ში ჩაწერილია საიდუმლო გასაღები საჯარო publishable/anon გასაღების ნაცვლად.";
const CLOUD_AUTH_UNAVAILABLE_MSG =
  "ღრუბლოვანი ავტორიზაცია ამ გარემოში გამორთულია — შეგიძლია გააგრძელო სტუმრის რეჟიმით.";

const APP_URL = "https://www.linguavision.net";

function getAuthRedirectOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return APP_URL;
}

function hasPkceVerifierInStorage(): boolean {
  if (typeof window === "undefined") return false;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.includes("-code-verifier")) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

function stripAuthQueryParams(keys: string[]) {
  if (typeof window === "undefined") return;
  const clean = new URL(window.location.href);
  let changed = false;
  for (const key of keys) {
    if (clean.searchParams.has(key)) {
      clean.searchParams.delete(key);
      changed = true;
    }
  }
  if (clean.hash) {
    clean.hash = "";
    changed = true;
  }
  if (changed) {
    window.history.replaceState(
      window.history.state,
      "",
      clean.pathname + clean.search,
    );
  }
}

export const Route = createFileRoute("/auth")({
  validateSearch: zodValidator(
    z.object({
      redirect: z.string().optional(),
    }),
  ),
  head: () => ({
    meta: [
      { title: "Sign in — LinguaVision" },
      {
        name: "description",
        content:
          "Sign in to LinguaVision for Hebrew language exchange and learning.",
      },
      { property: "og:title", content: "Sign in — LinguaVision" },
      {
        property: "og:description",
        content: "Access your LinguaVision language exchange account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

export function GoogleButton({
  label,
  misconfiguredMessage,
  unavailableMessage,
  onAuthError,
}: {
  label: string;
  misconfiguredMessage?: string;
  unavailableMessage?: string;
  onAuthError?: (message: string, isFormatted?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy}
      onClick={async () => {
        setBusy(true);

        if (!isSupabaseConfigured()) {
          const msg = unavailableMessage ?? CLOUD_AUTH_UNAVAILABLE_MSG;
          onAuthError?.(msg, true);
          toast.info(msg);
          setBusy(false);
          return;
        }

        const keyCheck = inspectBrowserSupabaseKey();
        if (!keyCheck.valid) {
          const msg =
            misconfiguredMessage ??
            "Browser API key misconfigured: replace the secret key in VITE_SUPABASE_PUBLISHABLE_KEY with a public publishable/anon key.";
          console.error("[auth] blocked google oauth due to secret key", {
            kind: keyCheck.kind,
          });
          onAuthError?.(msg, Boolean(misconfiguredMessage));
          toast.error(msg);
          setBusy(false);
          return;
        }

        try {
          const origin = getAuthRedirectOrigin();
          const redirectTo = `${origin}/auth`;
          console.info("[auth] starting google oauth", {
            origin,
            redirectTo,
          });

          const { error } = await supabase.auth.signInWithOAuth({
            provider: "google",
            options: {
              redirectTo,
            },
          });

          if (error) {
            if (error.name === "ConfigError" || error.status === 503) {
              const msg = unavailableMessage ?? CLOUD_AUTH_UNAVAILABLE_MSG;
              onAuthError?.(msg, true);
              toast.info(msg);
            } else {
              console.error("[auth] signInWithOAuth error", {
                name: error.name,
                message: error.message,
                status: error.status,
              });
              onAuthError?.(error.message, false);
              toast.error(error.message);
            }
            setBusy(false);
          }
        } catch (error) {
          const msg =
            error instanceof Error ? error.message : "Google login failed";
          console.error("[auth] signInWithOAuth threw", {
            message: msg,
          });
          onAuthError?.(msg, false);
          toast.error(msg);
          setBusy(false);
        }
      }}
      className="flex h-11 w-full items-center justify-center gap-[10px] rounded-full border border-[#747775] bg-white px-3 text-[14px] font-medium leading-5 text-[#1F1F1F] disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3]"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
      >
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
        />
      </svg>
      {label}
    </button>
  );
}

function AuthPage() {
  const t = useT();
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const { ready, user } = useAuth();

  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [callbackPending, setCallbackPending] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const cloudAuthConfigured = isSupabaseConfigured();

  useEffect(() => {
    let cancelled = false;
    const keyCheck = inspectBrowserSupabaseKey();
    if (!keyCheck.valid) {
      const msg = t(MISCONFIGURED_BROWSER_KEY_MSG);
      console.error("[auth] detected secret key in browser config", {
        kind: keyCheck.kind,
      });
      setAuthError(msg);
      stripAuthQueryParams(["code", "sb_flow_id", "error", "error_code", "error_description"]);
      return;
    }

    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(
      window.location.hash.replace(/^#/, ""),
    );

    const urlErr =
      search.get("error_description") ||
      search.get("error") ||
      hash.get("error_description") ||
      hash.get("error");

    if (urlErr) {
      const msg = t("ვერ მოხერხდა: {m}", { m: urlErr });
      console.error("[auth] oauth redirect error param", { message: urlErr });
      setAuthError(msg);
      toast.error(msg);
      stripAuthQueryParams(["error", "error_code", "error_description"]);
      return;
    }

    const hasCode = search.has("code");
    if (!hasCode) return;

    const hasVerifier = hasPkceVerifierInStorage();
    console.info("[auth] oauth callback detected", {
      origin: window.location.origin,
      hasCode: true,
      hasVerifier,
    });

    setCallbackPending(true);
    setAuthError(null);

    const resolveCallback = async () => {
      try {
        const authWithInit = supabase.auth as typeof supabase.auth & {
          initialize?: () => Promise<{ error: { name?: string; message: string; status?: number } | null }>;
        };
        if (typeof authWithInit.initialize === "function") {
          const initRes = await authWithInit.initialize();
          if (cancelled) return;
          if (initRes?.error) {
            const msg = t("ვერ მოხერხდა: {m}", { m: initRes.error.message });
            console.error("[auth] pkce initialize failed", {
              name: initRes.error.name,
              message: initRes.error.message,
              status: initRes.error.status,
              hasVerifier,
            });
            setAuthError(msg);
            toast.error(msg);
            stripAuthQueryParams(["code", "sb_flow_id"]);
            setCallbackPending(false);
            return;
          }
        }

        const { data, error } = await supabase.auth.getSession();
        if (cancelled) return;

        if (error) {
          const msg = t("ვერ მოხერხდა: {m}", { m: error.message });
          console.error("[auth] getSession after callback failed", {
            name: error.name,
            message: error.message,
          });
          setAuthError(msg);
          toast.error(msg);
          stripAuthQueryParams(["code", "sb_flow_id"]);
          setCallbackPending(false);
          return;
        }

        if (!data.session) {
          const msg = t("ვერ მოხერხდა. სცადე ხელახლა.");
          console.error("[auth] pkce callback finished without session", {
            origin: window.location.origin,
            hasVerifier,
          });
          setAuthError(msg);
          toast.error(msg);
          stripAuthQueryParams(["code", "sb_flow_id"]);
          setCallbackPending(false);
          return;
        }

        console.info("[auth] pkce callback succeeded", {
          origin: window.location.origin,
          hasUser: Boolean(data.session.user),
        });
      } catch (err) {
        if (cancelled) return;
        const rawMsg = err instanceof Error ? err.message : String(err);
        const msg = t("ვერ მოხერხდა: {m}", { m: rawMsg });
        console.error("[auth] callback resolution exception", { message: rawMsg });
        setAuthError(msg);
        toast.error(msg);
        stripAuthQueryParams(["code", "sb_flow_id"]);
        setCallbackPending(false);
      }
    };

    void resolveCallback();
    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    try {
      if (redirect) {
        sessionStorage.setItem("lv.authNext", redirect);
      }

      if (ready && user) {
        const next = safePath(
          sessionStorage.getItem("lv.authNext") ?? redirect,
        );

        sessionStorage.removeItem("lv.authNext");
        console.info("[auth] authenticated, navigating into app", { next });
        void navigate({ to: next, replace: true });
      }
    } catch {
      if (ready && user) {
        void navigate({ to: safePath(redirect), replace: true });
      }
    }
  }, [ready, user, redirect, navigate]);

  const submit = async () => {
    const cleanEmail = email.trim();
    setBusy(true);
    setAuthError(null);

    if (!isSupabaseConfigured()) {
      const msg = t(CLOUD_AUTH_UNAVAILABLE_MSG);
      setAuthError(msg);
      toast.info(msg);
      setBusy(false);
      return;
    }

    const keyCheck = inspectBrowserSupabaseKey();
    if (!keyCheck.valid) {
      const msg = t(MISCONFIGURED_BROWSER_KEY_MSG);
      console.error("[auth] blocked password auth due to secret key", {
        kind: keyCheck.kind,
      });
      setAuthError(msg);
      toast.error(msg);
      setBusy(false);
      return;
    }

    try {
      const origin = getAuthRedirectOrigin();
      console.info("[auth] submitting password auth", { mode });
      const r =
        mode === "in"
          ? await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password,
            })
          : await supabase.auth.signUp({
              email: cleanEmail,
              password,
              options: {
                emailRedirectTo: `${origin}/auth`,
              },
            });

      if (r.error) {
        const msg = t("ვერ მოხერხდა: {m}", { m: r.error.message });
        console.error("[auth] password auth error", {
          mode,
          name: r.error.name,
          message: r.error.message,
          status: r.error.status,
        });
        setAuthError(msg);
        toast.error(msg);
        return;
      }

      if (mode === "up" && !r.data.session) {
        setSent(true);
      }
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : t("ვერ მოხერხდა. სცადე ხელახლა.");
      const msg =
        error instanceof Error ? t("ვერ მოხერხდა: {m}", { m: rawMsg }) : rawMsg;
      console.error("[auth] password auth threw", { mode, message: rawMsg });
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (!email.trim()) {
      const msg = t("ჯერ შეიყვანე ელფოსტა.");
      setAuthError(msg);
      toast.error(msg);
      return;
    }

    if (!isSupabaseConfigured()) {
      const msg = t(CLOUD_AUTH_UNAVAILABLE_MSG);
      setAuthError(msg);
      toast.info(msg);
      return;
    }

    const keyCheck = inspectBrowserSupabaseKey();
    if (!keyCheck.valid) {
      const msg = t(MISCONFIGURED_BROWSER_KEY_MSG);
      console.error("[auth] blocked password reset due to secret key", {
        kind: keyCheck.kind,
      });
      setAuthError(msg);
      toast.error(msg);
      return;
    }

    setBusy(true);
    setAuthError(null);

    try {
      const origin = getAuthRedirectOrigin();
      const r = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${origin}/reset-password`,
        },
      );

      if (r.error) {
        const msg = t("ვერ მოხერხდა: {m}", { m: r.error.message });
        console.error("[auth] resetPasswordForEmail error", {
          name: r.error.name,
          message: r.error.message,
          status: r.error.status,
        });
        setAuthError(msg);
        toast.error(msg);
        return;
      }

      setResetSent(true);
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : t("ვერ მოხერხდა. სცადე ხელახლა.");
      const msg =
        error instanceof Error ? t("ვერ მოხერხდა: {m}", { m: rawMsg }) : rawMsg;
      console.error("[auth] resetPasswordForEmail threw", { message: rawMsg });
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto grid min-h-[75vh] max-w-md place-items-center px-4 py-10">
      <div className="w-full rounded-3xl luxury-card p-7 shadow-glow">
        <h1 className="font-display text-3xl font-bold">
          {mode === "in" ? t("შესვლა") : t("რეგისტრაცია")}
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "in"
            ? t("ანგარიში საჭიროა ენობრივი გაცვლისთვის.")
            : t(
                "სასწავლო ენების არჩევა შეგიძლია რეგისტრაციის შემდეგ, ნებისმიერ დროს.",
              )}
        </p>

        {!cloudAuthConfigured && (
          <div className="mt-4 space-y-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-sm">
            <p className="text-foreground/90">{t(CLOUD_AUTH_UNAVAILABLE_MSG)}</p>
            <Button
              type="button"
              variant="secondary"
              className="w-full rounded-full"
              onClick={() =>
                void navigate({
                  to: redirect && redirect !== "/exchange" ? safePath(redirect) : "/",
                  replace: true,
                })
              }
            >
              {t("გაგრძელება სტუმრის რეჟიმით")}
            </Button>
          </div>
        )}

        {authError && (
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {authError}
          </p>
        )}

        {callbackPending ? (
          <div
            role="status"
            aria-busy="true"
            className="mt-6 rounded-2xl bg-secondary p-4 text-center text-sm text-muted-foreground"
          >
            {t("იტვირთება…")}
          </div>
        ) : sent ? (
          <p role="status" className="mt-6 rounded-2xl bg-secondary p-4 text-sm">
            {t("შეამოწმე ელფოსტა და დაადასტურე ანგარიში, შემდეგ შედი.")}
          </p>
        ) : (
          <>
            <div className="mt-6">
              <GoogleButton
                label={
                  mode === "in"
                    ? t("შესვლა Google-ით")
                    : t("რეგისტრაცია Google-ით")
                }
                misconfiguredMessage={t(MISCONFIGURED_BROWSER_KEY_MSG)}
                unavailableMessage={t(CLOUD_AUTH_UNAVAILABLE_MSG)}
                onAuthError={(message, isFormatted) =>
                  setAuthError(
                    isFormatted ? message : t("ვერ მოხერხდა: {m}", { m: message }),
                  )
                }
              />
            </div>

            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              {t("ან")}
              <span className="h-px flex-1 bg-border" />
            </div>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="em">{t("ელფოსტა")}</Label>
                <Input
                  id="em"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pw">{t("პაროლი")}</Label>
                <Input
                  id="pw"
                  type="password"
                  autoComplete={
                    mode === "in" ? "current-password" : "new-password"
                  }
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <Button
                type="submit"
                disabled={busy}
                aria-busy={busy}
                className="w-full rounded-full bg-gold text-primary-foreground"
              >
                {busy
                  ? t("იტვირთება…")
                  : mode === "in"
                    ? t("შესვლა")
                    : t("ანგარიშის შექმნა")}
              </Button>
            </form>

            {mode === "in" &&
              (resetSent ? (
                <p
                  role="status"
                  className="mt-4 rounded-2xl bg-secondary p-4 text-sm"
                >
                  {t(
                    "თუ ეს ელფოსტა რეგისტრირებულია, პაროლის დასაყენებელი ბმული გამოგზავნილია.",
                  )}
                </p>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  className="mt-3 w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
                  onClick={() => void forgot()}
                >
                  {t("დაგავიწყდა პაროლი?")}
                </button>
              ))}
          </>
        )}

        <button
          type="button"
          className="mt-4 w-full text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
          onClick={() => {
            setMode(mode === "in" ? "up" : "in");
            setSent(false);
            setResetSent(false);
            if (inspectBrowserSupabaseKey().valid) {
              setAuthError(null);
            }
          }}
        >
          {mode === "in"
            ? t("არ გაქვს ანგარიში? დარეგისტრირდი")
            : t("უკვე გაქვს ანგარიში? შედი")}
        </button>
      </div>
    </main>
  );
}
