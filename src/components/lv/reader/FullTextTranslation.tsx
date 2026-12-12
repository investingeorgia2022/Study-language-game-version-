import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { translateText } from "@/lib/ai.functions";
import { useT } from "@/lib/i18n";
import type { Lang } from "@/lib/text";

const fullCache = new Map<string, string>();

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
  const runTranslate = useServerFn(translateText);
  const cacheKey = `${target}|${text}`;
  const [translated, setTranslated] = useState<string | null>(() => fullCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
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
  }, [cacheKey, text, target, aiAllowed, attempt, runTranslate]);

  const paragraphs = translated ? translated.split(/\n{1,}/).map((p) => p.trim()).filter(Boolean) : [];
  const errorText = errorCode === "unconfigured"
    ? t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.")
    : errorCode === "rate_limited"
      ? `${t("თარგმანი მიუწვდომელია.")} ${t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.")}`
      : t("თარგმანი მიუწვდომელია. სცადე ხელახლა.");

  return (
    <section aria-label={t("მთლიანი ტექსტის თარგმნა")}>
      {!aiAllowed ? (
        <div className="flex flex-wrap items-center gap-3 py-4 text-sm text-muted-foreground">
          <span>{t("მთლიანი ტექსტის თარგმნას AI დამუშავება სჭირდება.")}</span>
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <Link to="/settings">{t("ჩართვა")}</Link>
          </Button>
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
      ) : paragraphs.length > 0 ? (
        <div
          dir={target === "he" ? "rtl" : "ltr"}
          className="space-y-6 font-read leading-relaxed text-foreground/95"
          style={{ fontSize }}
        >
          {paragraphs.map((para, idx) => (
            <p key={idx} className="break-words">{para}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}