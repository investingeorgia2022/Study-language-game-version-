import { translate } from "@/lib/i18n";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { BookmarkCheck, BookmarkPlus, Loader2, Lock, Pause, Play, Sparkles, Sprout } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ROOTS, plainHebrew, rootLabel } from "@/lib/hebrew";
import { useT, useUiLang } from "@/lib/i18n";
import { useActiveProfile } from "@/lib/profiles";
import { useProgress } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { rootUniverse } from "@/lib/studio.functions";
import type { RootWord } from "@/lib/studio.server";
import { keyOf } from "@/lib/translation-service";
import { addWord, useMyVocab } from "@/lib/vocab";
import { sayWord } from "@/lib/voice";
import { cn } from "@/lib/utils";

const RootTree3D = lazy(() => import("@/components/lv/RootTree3D"));

export const Route = createFileRoute("/tree")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "ფესვების ხე — LinguaVision") },
      { name: "description", content: "A living 3D tree of Hebrew roots: every root you explore grows a branch, and its words become leaves." },
      { property: "og:title", content: translate(match.context.uiLang, "ფესვების ხე — LinguaVision") },
      { property: "og:description", content: "A living 3D tree of Hebrew roots that grows as you learn." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TreePage,
});

function TreePage() {
  const t = useT();
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{t("ფესვების")} <span className="text-gold">{t("ცოცხალი ხე")}</span></h1>
      <p className="mt-2 text-muted-foreground">{t("ყოველი ფესვი, რომელსაც პრაქტიკაში გაიცნობ, ხეზე ახალ ტოტად იზრდება, მისი სიტყვები კი ფოთლებად.")}</p>
      <ClientOnly fallback={<div aria-busy="true" className="mt-6 h-96 rounded-3xl glass" />}><Tree /></ClientOnly>
    </main>
  );
}

function Tree() {
  const t = useT();
  const profile = useActiveProfile();
  const s = useProgress(profile.id);
  const learned = (s.roots ?? []).filter((l) => ROOTS.some((r) => r.letters === l));
  const [selected, setSelected] = useState<string | null>(null);
  const [spin, setSpin] = useState(false);
  useEffect(() => { setSpin(!window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  const family = ROOTS.find((r) => r.letters === selected && learned.includes(r.letters)) ?? null;
  return (
    <>
      <div className="relative mt-6 h-[420px] overflow-hidden rounded-3xl glass md:h-[520px]">
        <Suspense fallback={<div aria-busy="true" className="h-full" />}>
          <RootTree3D roots={ROOTS} learned={learned} selected={selected} onSelect={setSelected} spin={spin} />
        </Suspense>
        <div className="absolute inset-x-3 top-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <p className="truncate rounded-full bg-background/60 px-3 py-1 text-sm backdrop-blur-sm"><b data-testid="tree-count">{learned.length}</b> / {ROOTS.length} {t("ფესვი გაზრდილია")}</p>
          <Button size="icon" variant="ghost" className="rounded-full bg-background/60 backdrop-blur-sm" aria-label={spin ? t("ბრუნვის შეჩერება") : t("ბრუნვის ჩართვა")} onClick={() => setSpin((v) => !v)}>{spin ? <Pause /> : <Play />}</Button>
        </div>
        {learned.length === 0 && (
          <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-background/70 p-4 text-center backdrop-blur-sm">
            <p className="text-sm">{t("ხე ჯერ ცარიელია. გააანალიზე პირველი ფესვი და ტოტი გაიზრდება.")}</p>
            <Button asChild className="mt-3 rounded-full bg-gold"><Link to="/practice" search={{ tab: "roots" }}><Sprout /> {t("ფესვების ანალიზი")}</Link></Button>
          </div>
        )}
      </div>

      {family && (
        <section aria-label={rootLabel(family.letters)} className="animate-rise mt-4 rounded-3xl glass p-5">
          <h2 className="font-display text-xl font-semibold"><span dir="rtl" className="font-read text-3xl text-gold">{rootLabel(family.letters)}</span> — {family.meaning}</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {family.words.map((w) => (
              <li key={w.word}><button type="button" onClick={() => void sayWord(plainHebrew(w.word))} className="press grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-secondary px-4 py-2.5 text-start hover:bg-accent">
                <span dir="rtl" className="font-read text-2xl">{w.word}</span><span className="truncate text-sm text-muted-foreground">{w.meaning}</span>
              </button></li>
            ))}
          </ul>
          <Universe key={family.letters} letters={family.letters} known={family.words.map((w) => plainHebrew(w.word))} />
        </section>
      )}

      <h2 className="mt-8 font-display text-2xl font-semibold">{t("ყველა ფესვი")}</h2>
      <ul dir="rtl" className="mt-3 flex flex-wrap gap-2">
        {ROOTS.map((r) => {
          const has = learned.includes(r.letters);
          return (
            <li key={r.letters}>
              {has
                ? <button type="button" aria-pressed={selected === r.letters} onClick={() => setSelected(r.letters)} className={cn("press rounded-full px-3 py-1.5 font-read text-lg", selected === r.letters ? "bg-gold text-primary-foreground shadow-glow" : "bg-verified/15 text-verified")}>{rootLabel(r.letters)}</button>
                : <span className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 font-read text-lg text-muted-foreground"><Lock className="h-3.5 w-3.5" /> {rootLabel(r.letters)}</span>}
            </li>
          );
        })}
      </ul>
      {learned.length > 0 && learned.length < ROOTS.length && (
        <Button asChild variant="outline" className="mt-5 rounded-full"><Link to="/practice" search={{ tab: "roots" }}><Sprout /> {t("კიდევ ერთი ფესვის გაზრდა")}</Link></Button>
      )}
    </>
  );
}

const KIND_LABEL = { verb: "ზმნები", noun: "არსებითი სახელები", adjective: "ზედსართავი სახელები", other: "სხვა სიტყვები" } as const;
const ORDER = ["verb", "noun", "adjective", "other"] as const;

/** The wider AI-built family of a grown root: verbs by binyan, nouns and adjectives; each word can be heard and saved. */
function Universe({ letters, known }: { letters: string; known: string[] }) {
  const t = useT();
  const { lang } = useUiLang();
  const settings = useSettings();
  const profile = useActiveProfile();
  const vocab = useMyVocab(profile.id);
  const ask = useServerFn(rootUniverse);
  const cacheKey = `lv.universe.${letters}.${lang}`;
  const [words, setWords] = useState<RootWord[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(cacheKey); setWords(raw ? (JSON.parse(raw) as RootWord[]) : null); } catch { setWords(null); }
  }, [cacheKey]);
  const open = async () => {
    setBusy(true); setError(false);
    const r = await ask({ data: { root: letters, target: lang } }).catch(() => ({ words: [] as RootWord[], error: "unavailable" }));
    setBusy(false);
    const fresh = r.words.filter((w) => !known.includes(plainHebrew(w.word)));
    if (r.error || !fresh.length) { setError(true); return; }
    setWords(fresh);
    try { localStorage.setItem(cacheKey, JSON.stringify(fresh)); } catch { /* storage full: keep it for this visit only */ }
  };
  const save = (w: RootWord) => {
    const ok = addWord({ id: keyOf(plainHebrew(w.word), "he", lang), word: w.word, meaning: w.meaning, src: "he", target: lang, source: "ai", note: `${rootLabel(letters)}${w.pattern ? ` · ${w.pattern}` : ""}` });
    toast[ok ? "success" : "info"](ok ? t("სიტყვა შენახულია ლექსიკონში") : t("ეს სიტყვა უკვე ლექსიკონშია"));
  };
  if (!words) {
    return (
      <div className="mt-4 border-t pt-4">
        {settings.aiConsent ? (
          <Button className="h-auto min-h-10 whitespace-normal rounded-full bg-gold py-2" disabled={busy} onClick={() => void open()}>{busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("გაშალე მთელი ოჯახი")}</Button>
        ) : <p className="text-sm text-muted-foreground">{t("მთელი ოჯახის გასაშლელად ჩართე AI დამუშავება პარამეტრებში.")}</p>}
        <p className="mt-2 text-xs text-muted-foreground">{t("ერთი ფესვი — ათობით სიტყვა: ზმნები ყველა ბინიანში, არსებითი და ზედსართავი სახელები.")}</p>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{t("ოჯახის გაშლა ახლა ვერ მოხერხდა. სცადე ხელახლა.")}</p>}
      </div>
    );
  }
  return (
    <div className="mt-4 border-t pt-4" data-testid="root-universe">
      <p className="flex items-center gap-1 text-xs text-ai"><Sparkles className="h-3 w-3" /> {t("AI-ს მიერ შედგენილი ოჯახი — {n} სიტყვა. გადაამოწმე ლექსიკონში, თუ ზუსტი მნიშვნელობა გჭირდება.", { n: words.length })}</p>
      {ORDER.map((kind) => {
        const group = words.filter((w) => w.kind === kind);
        if (!group.length) return null;
        return (
          <div key={kind} className="mt-3">
            <h3 className="text-sm font-semibold text-muted-foreground">{t(KIND_LABEL[kind])}</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {group.map((w) => {
                const saved = vocab.some((v) => v.id === keyOf(plainHebrew(w.word), "he", lang));
                return (
                  <li key={w.word} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 rounded-2xl bg-secondary ps-4 pe-1">
                    <button type="button" onClick={() => void sayWord(plainHebrew(w.word))} className="press grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-2.5 text-start">
                      <span dir="rtl" lang="he" className="font-read text-2xl">{w.word}</span>
                      <span className="min-w-0"><span dir="auto" className="block truncate text-sm">{w.meaning}</span>{w.pattern && <span dir="rtl" lang="he" className="block truncate text-xs text-muted-foreground">{w.pattern}</span>}</span>
                    </button>
                    <Button size="icon" variant="ghost" className="rounded-full" disabled={saved} aria-label={saved ? t("შენახულია") : t("შენახვა ლექსიკონში")} onClick={() => save(w)}>{saved ? <BookmarkCheck className="text-verified" /> : <BookmarkPlus />}</Button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
