import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Globe, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { translateText } from "@/lib/ai.functions";
import { googleTranslateText } from "@/lib/google-translate.functions";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";

const fullCache = new Map<string, string>();
const googleFullCache = new Map<string, string>();

type FullViewMode = "ai" | "google" | "compare";

function splitChunks(text: string, maxLen = 7500): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let cur = "";
  for (const para of text.split(/\n{2,}/)) {
    if (cur && cur.length + para.length + 2 > maxLen) {
      chunks.push(cur);
      cur = "";
    }
    if (para.length > maxLen) {
      for (let i = 0; i < para.length; i += maxLen) chunks.push(para.slice(i, i + maxLen));
    } else {
      cur = cur ? `${cur}\n\n${para}` : para;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function FullTextTranslation({ text, target, fontSize, aiAllowed }: {
  text: string; target: Lang; fontSize: number; aiAllowed: boolean;
}) {
  const t = useT();
  const { googleTranslateEnabled } = useSettings();
  const runTranslate = useServerFn(translateText);
  const runGoogleTranslate = useServerFn(googleTranslateText);
  const cacheKey = `${target}|${text}`;
  const [viewMode, setViewMode] = useState<FullViewMode>("ai");
  const [translated, setTranslated] = useState<string | null>(() => fullCache.get(cacheKey) ?? null);
  const [googleTranslated, setGoogleTranslated] = useState<string | null>(() => googleFullCache.get(cacheKey) ?? null);
  const [usedFallbackGoogle, setUsedFallbackGoogle] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [googleErrorCode, setGoogleErrorCode] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const fetchGoogleFull = useCallback(async (isCancelled: () => boolean): Promise<string | null> => {
    const gCached = googleFullCache.get(cacheKey);
    if (gCached) {
      if (!isCancelled()) {
        setGoogleTranslated(gCached);
        setGoogleErrorCode(null);
      }
      return gCached;
    }
    if (!isCancelled()) {
      setGoogleLoading(true);
      setGoogleErrorCode(null);
    }
    try {
      const chunks = splitChunks(text, 4000);
      const parts: string[] = [];
      for (let i = 0; i < chunks.length; i++) {
        if (i > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 200));
          if (isCancelled()) return null;
        }
        const chunk = chunks[i]!;
        const res = await runGoogleTranslate({ data: { text: chunk, target } }).catch(() => ({
          text: "",
          alternatives: [],
          provider: "google-public" as const,
          error: "unavailable",
        }));
        if (isCancelled()) return null;
        if (res.error || !res.text) {
          setGoogleErrorCode(res.error ?? "unavailable");
          return null;
        }
        parts.push(res.text.trim());
      }
      const joined = parts.join("\n\n");
      googleFullCache.set(cacheKey, joined);
      if (!isCancelled()) {
        setGoogleTranslated(joined);
        setGoogleErrorCode(null);
      }
      return joined;
    } finally {
      if (!isCancelled()) setGoogleLoading(false);
    }
  }, [cacheKey, text, target, runGoogleTranslate]);

  useEffect(() => {
    setUsedFallbackGoogle(false);
    const cached = fullCache.get(cacheKey);
    if (cached) {
      setTranslated(cached);
      setLoading(false);
      setErrorCode(null);
      return;
    }
    if (!aiAllowed) {
      setTranslated(null);
      setLoading(false);
      setErrorCode(null);
      if (googleTranslateEnabled) {
        let cancelled = false;
        void fetchGoogleFull(() => cancelled).then((gText) => {
          if (!cancelled && gText) setUsedFallbackGoogle(true);
        });
        return () => { cancelled = true; };
      }
      return;
    }
    let cancelled = false;
    setTranslated(null);
    setLoading(true);
    setErrorCode(null);
    (async () => {
      const chunks = splitChunks(text);
      const parts: string[] = [];
      for (let i = 0; i < chunks.length; i++) {
        if (i > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 350));
          if (cancelled) return;
        }
        const chunk = chunks[i]!;
        const res = await runTranslate({ data: { text: chunk, target } }).catch(() => ({ text: "", error: "unavailable" }));
        if (cancelled) return;
        if (res.error || !res.text) {
          if (googleTranslateEnabled) {
            setLoading(false);
            const gText = await fetchGoogleFull(() => cancelled);
            if (!cancelled && gText) {
              setUsedFallbackGoogle(true);
              setErrorCode(null);
              return;
            }
          }
          setErrorCode(res.error ?? "unavailable");
          setLoading(false);
          return;
        }
        parts.push(res.text.trim());
      }
      const joined = parts.join("\n\n");
      fullCache.set(cacheKey, joined);
      if (!cancelled) {
        setTranslated(joined);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [cacheKey, text, target, aiAllowed, googleTranslateEnabled, attempt, runTranslate, fetchGoogleFull]);

  useEffect(() => {
    if (!googleTranslateEnabled) return;
    if (viewMode === "google" || viewMode === "compare") {
      let cancelled = false;
      void fetchGoogleFull(() => cancelled);
      return () => { cancelled = true; };
    }
  }, [googleTranslateEnabled, viewMode, cacheKey, fetchGoogleFull]);

  const effectiveMode: FullViewMode =
    !googleTranslateEnabled
      ? "ai"
      : usedFallbackGoogle || (!aiAllowed && googleTranslateEnabled)
        ? "google"
        : viewMode;

  const aiParagraphs = translated ? translated.split(/\n{1,}/).map((p) => p.trim()).filter(Boolean) : [];
  const googleParagraphs = googleTranslated ? googleTranslated.split(/\n{1,}/).map((p) => p.trim()).filter(Boolean) : [];
  const errorText = errorCode === "unconfigured"
    ? t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.")
    : errorCode === "rate_limited"
      ? `${t("თარგმანი მიუწვდომელია.")} ${t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.")}`
      : t("თარგმანი მიუწვდომელია. სცადე ხელახლა.");

  return (
    <section aria-label={t("მთლიანი ტექსტის თარგმნა")}>
      {googleTranslateEnabled && (aiAllowed || usedFallbackGoogle) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-500/20 bg-sky-500/5 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-sky-400">
            <Globe className="h-3.5 w-3.5 shrink-0" />
            {usedFallbackGoogle
              ? t("ნაჩვენებია Google Translate-ით (ავტომატური სარეზერვო არხი)")
              : t("თარგმანის წყარო")}
          </span>
          {aiAllowed && !usedFallbackGoogle && (
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "ai", label: "AI კონტექსტური" },
                  { id: "google", label: "Google Translate" },
                  { id: "compare", label: "შედარება" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={cn(
                    "rounded-xl px-2.5 py-1 text-xs font-medium transition-colors",
                    viewMode === tab.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary/70 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t(tab.label)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {!aiAllowed && !googleTranslateEnabled ? (
        <div className="flex flex-wrap items-center gap-3 py-4 text-sm text-muted-foreground">
          <span>{t("მთლიანი ტექსტის თარგმნას AI დამუშავება სჭირდება.")}</span>
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <Link to="/settings">{t("ჩართვა")}</Link>
          </Button>
        </div>
      ) : effectiveMode === "google" ? (
        googleLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            <span>{t("Google Translate თარგმნის…")}</span>
          </div>
        ) : googleErrorCode ? (
          <div className="flex flex-wrap items-center gap-3 py-4 text-sm text-muted-foreground">
            <span>{t("Google Translate დროებით მიუწვდომელია.")}</span>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => setAttempt((a) => a + 1)}>
              <RefreshCw className="h-3.5 w-3.5" /> {t("ხელახლა ცდა")}
            </Button>
          </div>
        ) : (
          <div
            dir={target === "he" ? "rtl" : "ltr"}
            className="space-y-6 font-read leading-relaxed text-foreground/95"
            style={{ fontSize }}
          >
            {googleParagraphs.map((para, idx) => (
              <p key={idx} className="break-words">{para}</p>
            ))}
          </div>
        )
      ) : effectiveMode === "compare" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-secondary/35 p-4">
            <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-ai">
              <Sparkles className="h-3.5 w-3.5" /> {t("AI კონტექსტური")}
            </p>
            {loading ? (
              <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>{t("მთლიანი ტექსტი ითარგმნება…")}</span>
              </div>
            ) : errorCode ? (
              <p className="text-sm text-muted-foreground">{errorText}</p>
            ) : (
              <div dir={target === "he" ? "rtl" : "ltr"} className="space-y-4 font-read leading-relaxed text-foreground/95" style={{ fontSize }}>
                {aiParagraphs.map((para, idx) => (
                  <p key={idx} className="break-words">{para}</p>
                ))}
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4">
            <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400">
              <Globe className="h-3.5 w-3.5" /> Google Translate
            </p>
            {googleLoading ? (
              <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                <span>{t("Google Translate თარგმნის…")}</span>
              </div>
            ) : googleErrorCode ? (
              <p className="text-sm text-muted-foreground">{t("Google Translate დროებით მიუწვდომელია.")}</p>
            ) : (
              <div dir={target === "he" ? "rtl" : "ltr"} className="space-y-4 font-read leading-relaxed text-foreground/95" style={{ fontSize }}>
                {googleParagraphs.map((para, idx) => (
                  <p key={idx} className="break-words">{para}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>{t("მთლიანი ტექსტი ითარგმნება…")}</span>
        </div>
      ) : errorCode ? (
        <div className="flex flex-wrap items-center gap-3 py-4 text-sm text-muted-foreground">
          <span>{errorText}</span>
          <Button size="sm" variant="outline" className="rounded-full" onClick={() => setAttempt((a) => a + 1)}>
            <RefreshCw className="h-3.5 w-3.5" /> {t("ხელახლა ცდა")}
          </Button>
        </div>
      ) : aiParagraphs.length > 0 ? (
        <div
          dir={target === "he" ? "rtl" : "ltr"}
          className="space-y-6 font-read leading-relaxed text-foreground/95"
          style={{ fontSize }}
        >
          {aiParagraphs.map((para, idx) => (
            <p key={idx} className="break-words">{para}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}