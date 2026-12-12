import { useEffect } from "react";
import { useT } from "@/lib/i18n";
import { BookmarkCheck, BookmarkPlus, Globe, RotateCw, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/lib/settings";
import { getGoogleResult, getResult, keyOf, requestGoogleWord, retry, useTranslationVersion } from "@/lib/translation-service";
import { hebrewPrefixes, sentenceAround, type Lang } from "@/lib/text";
import { addWord, useMyVocab } from "@/lib/vocab";
import { useActiveProfile } from "@/lib/profiles";
import { targetFor } from "./targets";

const LANG_NAME: Record<Lang, string> = { he: "עברית", ka: "ქართული", en: "English" };
const REASON: Record<string, string> = {
  "no-ai": "ლექსიკონში არ არის, AI დამუშავება კი გამორთულია.",
  unconfigured: "AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.",
  "not-found": "სანდო თარგმანი ვერ მოიძებნა.",
  error: "თარგმნის სერვისი დროებით მიუწვდომელია.",
  rate_limited: "ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.",
  credits: "AI კრედიტი ამოიწურა.",
};

export function WordDetail({ word, lang, preferred, context, aiAllowed }: { word: string; lang: Lang; preferred: Lang; context: string; aiAllowed: boolean }) {
  const t = useT();
  useTranslationVersion();
  const { googleTranslateEnabled } = useSettings();
  const vocab = useMyVocab(useActiveProfile().id);
  const target = targetFor(lang, preferred);
  const r = getResult(word, lang, target);
  const g = googleTranslateEnabled ? getGoogleResult(word, lang, target) : undefined;
  const rSource = r?.status === "ok" ? r.source : "";
  const id = keyOf(word, lang, target);
  const saved = vocab.some((v) => v.id === id);
  const prefixes = lang === "he" ? hebrewPrefixes(word) : [];

  useEffect(() => {
    if (!googleTranslateEnabled || lang === target) return;
    if (rSource && rSource !== "google") {
      requestGoogleWord(word, lang, target);
    }
  }, [googleTranslateEnabled, word, lang, target, rSource]);

  const save = () => {
    if (r?.status !== "ok") return;
    const ok = addWord({
      id,
      word,
      meaning: r.t,
      src: lang,
      target,
      source: r.source === "dictionary" ? "dictionary" : "ai",
      example: sentenceAround(context, word),
      ...(r.lemma ? { lemma: r.lemma } : {}),
      ...(r.ctx ? { ctx: r.ctx } : {}),
      ...(r.pos ? { pos: r.pos } : {}),
      ...(r.source === "google" ? { note: "Google Translate" } : r.note ? { note: r.note } : {}),
    });
    toast[ok ? "success" : "info"](ok ? t("სიტყვა შენახულია ლექსიკონში") : t("ეს სიტყვა უკვე ლექსიკონშია"));
  };

  return (
    <div className="rounded-3xl luxury-card p-6">
      <div className="mb-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-medium">{LANG_NAME[lang]} → {LANG_NAME[target]}</span>
        {r?.status === "ok" && (
          r.source === "dictionary" ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-verified/15 px-2.5 py-0.5 text-verified"><ShieldCheck className="h-3 w-3" /> {t("ლექსიკონი")}</span>
          ) : r.source === "google" ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-0.5 text-sky-400"><Globe className="h-3 w-3" /> Google Translate</span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg bg-ai/15 px-2.5 py-0.5 text-ai"><Sparkles className="h-3 w-3" /> {t("AI თარგმანი")}</span>
          )
        )}
      </div>
      <p dir="auto" className="font-read text-4xl font-semibold text-foreground">{word}</p>
      {!r || r.status === "loading" ? (
        <p className="mt-3 animate-pulse text-sm text-muted-foreground">{t("ვთარგმნი…")}</p>
      ) : r.status === "ok" ? (
        <div className="mt-3 space-y-2.5">
          <p dir="auto" className="font-display text-2xl font-semibold text-primary">{r.t}</p>
          {r.ctx && <p className="text-sm text-foreground/90"><span className="text-muted-foreground">{t("კონტექსტში:")} </span>{r.ctx}</p>}
          <div className="flex flex-wrap gap-1.5 text-xs">
            {r.pos && <span className="rounded-lg border border-border bg-secondary px-2.5 py-0.5 text-muted-foreground">{r.pos}</span>}
            {r.lemma && <span dir="auto" className="rounded-lg border border-border bg-secondary px-2.5 py-0.5 text-muted-foreground">{t("ფუძე:")} <b className="text-foreground">{r.lemma}</b></span>}
            {r.root && <span dir="auto" className="rounded-lg border border-border bg-secondary px-2.5 py-0.5 text-muted-foreground">{t("ძირი:")} <b className="text-foreground">{r.root}</b></span>}
          </div>
          {r.note && <p dir="auto" className="text-sm leading-relaxed text-muted-foreground">{r.note}</p>}

          {googleTranslateEnabled && r.source !== "google" && lang !== target && (
            <div data-testid="google-alt-card" className="mt-3 rounded-2xl border border-sky-500/25 bg-sky-500/8 p-3 text-xs">
              <div className="flex items-center justify-between gap-2 text-sky-400">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Globe className="h-3.5 w-3.5" />
                  {t("Google Translate ალტერნატივა")}
                </span>
                {g?.status === "ok" && (
                  <span className="text-[11px] text-muted-foreground">
                    {g.t.trim().toLowerCase() === r.t.trim().toLowerCase() ? t("ემთხვევა") : t("ალტერნატივა")}
                  </span>
                )}
              </div>
              {!g || g.status === "loading" ? (
                <p className="mt-1.5 animate-pulse text-muted-foreground">{t("იტვირთება Google ვარიანტი…")}</p>
              ) : g.status === "ok" ? (
                <div className="mt-1.5 space-y-1">
                  <p dir="auto" className="text-sm font-semibold text-foreground">{g.t}</p>
                  {g.alternatives && g.alternatives.filter((a) => a.toLowerCase() !== g.t.toLowerCase()).length > 0 && (
                    <p dir="auto" className="text-[11px] text-muted-foreground">
                      {t("ვარიანტები:")} {g.alternatives.filter((a) => a.toLowerCase() !== g.t.toLowerCase()).slice(0, 3).join(" · ")}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-muted-foreground">{t("Google ვარიანტი დროებით მიუწვდომელია.")}</p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-muted-foreground">{t("თარგმანი მიუწვდომელია.")} {t(REASON[r.reason] ?? "")}</p>
          <Button size="sm" variant="outline" onClick={() => retry(word, lang, target, context, aiAllowed)}><RotateCw /> {t("ხელახლა")}</Button>
        </div>
      )}
      {prefixes.length > 0 && (
        <div className="mt-5 border-t border-border pt-4 text-sm">
          <p className="mb-1.5 text-xs text-subtle">{t("შესაძლო პრეფიქსები (ავტომატური ანალიზი, გადაუმოწმებელი)")}</p>
          <div className="space-y-1">
            {prefixes.map((p) => <p key={p.prefix}><span className="font-read text-lg text-primary">{p.prefix}</span> — <span className="text-muted-foreground">{t(p.meaning)}</span></p>)}
          </div>
        </div>
      )}
      <Button className="mt-5 w-full rounded-xl" variant={saved ? "secondary" : "default"} disabled={saved || r?.status !== "ok"} onClick={save}>
        {saved ? <><BookmarkCheck /> {t("შენახულია")}</> : <><BookmarkPlus /> {t("შენახვა ლექსიკონში")}</>}
      </Button>
    </div>
  );
}
