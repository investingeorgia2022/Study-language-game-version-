import { translate } from "@/lib/i18n";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ClientOnly, createFileRoute, Link, useNavigate, type ErrorComponentProps } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, BookmarkPlus, CalendarDays, Mic, Sprout } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { sendToReader } from "@/lib/handoff";
import { ROOTS, plainHebrew, rootLabel } from "@/lib/hebrew";
import { useT, useUiLang } from "@/lib/i18n";
import { hebrewWords, lookup, requestWords, saveWords } from "@/lib/save-words";
import { useTranslationVersion } from "@/lib/translation-service";
import { getWeekly, type Weekly } from "@/lib/weekly.functions";
import { cn } from "@/lib/utils";

const weeklyQuery = (israel: boolean) => queryOptions({ queryKey: ["weekly", israel], queryFn: () => getWeekly({ data: { israel } }), staleTime: 3_600_000 });

export const Route = createFileRoute("/weekly")({
  validateSearch: zodValidator(z.object({ israel: fallback(z.boolean(), true).default(true) })),
  loaderDeps: ({ search }) => ({ israel: search["israel"] }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(weeklyQuery(deps.israel)),
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "კვირის თავი — LinguaVision") },
      { name: "description", content: "This week's Torah portion in Hebrew: a reading for every day until Shabbat, its key words and roots." },
      { property: "og:title", content: translate(match.context.uiLang, "კვირის თავი — LinguaVision") },
      { property: "og:description", content: "This week's Torah portion with a day-by-day reading plan, key words and roots." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WeeklyPage,
  errorComponent: WeeklyError,
  notFoundComponent: () => <main className="mx-auto max-w-3xl px-4 py-10"><p className="text-muted-foreground">Not found</p></main>,
});

function WeeklyError({ reset }: ErrorComponentProps) {
  const t = useT();
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <p role="alert">{t("კვირის თავი ვერ ჩაიტვირთა.")}</p>
      <Button className="mt-3 rounded-full" variant="outline" onClick={reset}>{t("ხელახლა ცდა")}</Button>
    </main>
  );
}

const DAYS = ["კვირა", "ორშაბათი", "სამშაბათი", "ოთხშაბათი", "ხუთშაბათი", "პარასკევი", "შაბათი"];
// Particles and names that are not worth a flashcard.
const SKIP = new Set(["את", "ואת", "אל", "ואל", "על", "ועל", "כי", "אשר", "לא", "ולא", "כל", "וכל", "גם", "וגם", "אם", "ואם", "מן", "עד", "או", "הוא", "והוא", "היא", "הם", "זה", "לו", "לי", "לך", "בו", "עם", "לה", "להם", "יהוה", "אלהים", "ויאמר", "ויהי", "לאמר"]);

function WeeklyPage() {
  const t = useT();
  const { lang } = useUiLang();
  const { israel } = Route.useSearch();
  const { data } = useSuspenseQuery(weeklyQuery(israel));
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{t("კვირის")} <span className="text-gold">{t("თავი")}</span></h1>
      <p className="mt-2 text-muted-foreground">{t("ფარაშათ ჰაშავუა: ყოველ დღეს ერთი მონაკვეთი, რომ შაბათისთვის მთელი თავი წაკითხული გქონდეს.")}</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("კითხვის განრიგი")}>
        {[true, false].map((v) => (
          <Link key={String(v)} to="/weekly" search={{ israel: v }} resetScroll={false} aria-current={v === israel ? "true" : undefined} className={cn("press rounded-full px-4 py-2 text-sm font-medium", v === israel ? "bg-gold text-primary-foreground shadow-glow" : "glass")}>{v ? t("ისრაელის განრიგი") : t("დიასპორის განრიგი")}</Link>
        ))}
      </div>
      {data.error ? (
        <p role="alert" className="mt-6 rounded-3xl glass p-5">{t("კვირის თავი ახლა მიუწვდომელია. სცადე მოგვიანებით.")}</p>
      ) : (
        <>
          <section className="mt-6 rounded-3xl glass p-5 shadow-glow md:p-7">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{t("ამ კვირის თავი")}</p>
            <h2 dir="rtl" lang="he" data-testid="weekly-name" className="mt-1 font-read text-5xl font-semibold text-gold md:text-6xl">{data.name.he}</h2>
            <p className="mt-1 text-lg" dir="ltr" lang="en">{data.name.en} · <span className="text-muted-foreground">{data.ref}</span></p>
            {lang !== "ka" && <p className="mt-3 text-sm text-muted-foreground" lang={lang} dir={lang === "he" ? "rtl" : "ltr"}>{lang === "he" ? data.description.he : data.description.en}</p>}
            <p className="mt-3 text-xs text-muted-foreground">{t("ტექსტის წყარო: Sefaria.")}</p>
          </section>
          <Plan data={data} />
          <ClientOnly fallback={<div aria-busy="true" className="mt-6 h-40 rounded-3xl glass" />}><KeyWords data={data} /></ClientOnly>
        </>
      )}
    </main>
  );
}

function Plan({ data }: { data: Weekly }) {
  const t = useT();
  const navigate = useNavigate();
  const [today, setToday] = useState<number | null>(null);
  useEffect(() => { setToday(new Date().getDay()); }, []);
  const open = (text: string, to: "/read" | "/coach") => { sendToReader(text); void navigate({ to }); };
  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 font-display text-2xl font-semibold"><CalendarDays className="h-6 w-6" /> {t("გეგმა შაბათამდე")}</h2>
      <ol className="mt-3 grid gap-3 md:grid-cols-2">
        {data.aliyot.map((a, i) => (
          <li key={a.ref} data-today={today === i} className={cn("rounded-3xl p-4", today === i ? "glass border-primary shadow-glow" : "glass")}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <p className="truncate font-semibold">{t(DAYS[i] ?? "")}{today === i && <span className="ms-2 rounded-full bg-gold px-2 py-0.5 text-xs text-primary-foreground">{t("დღეს")}</span>}</p>
              <span className="shrink-0 text-xs text-muted-foreground">{a.verses.length} {t("მუხლი")}</span>
            </div>
            <p dir="ltr" className="text-start text-xs text-muted-foreground">{a.ref}</p>
            <p dir="rtl" lang="he" className="mt-2 line-clamp-2 font-read text-xl leading-relaxed">{a.verses[0]}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" className="rounded-full bg-gold" onClick={() => open(a.verses.join("\n"), "/read")}><BookOpen /> {t("კითხვა თარგმანით")}</Button>
              <Button size="sm" variant="outline" className="rounded-full" onClick={() => open(a.verses.slice(0, 6).join("\n"), "/coach")}><Mic /> {t("ხმამაღლა კითხვა")}</Button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function KeyWords({ data }: { data: Weekly }) {
  const t = useT();
  useTranslationVersion();
  const [saving, setSaving] = useState(false);
  const all = useMemo(() => data.aliyot.flatMap((a) => a.verses).join(" "), [data]);
  const words = useMemo(() => hebrewWords(all, 80).filter((w) => w.length >= 3 && !SKIP.has(w)).slice(0, 12), [all]);
  const roots = useMemo(() => {
    const seen = new Set(all.split(/[\s\u05BE]+/).map(plainHebrew));
    return ROOTS.filter((r) => r.words.some((w) => seen.has(plainHebrew(w.word)) || (w.alt !== undefined && seen.has(plainHebrew(w.alt)))));
  }, [all]);
  useEffect(() => { void requestWords(words, all); }, [words, all]);
  const save = async () => {
    setSaving(true);
    const r = await saveWords(words, all);
    setSaving(false);
    toast.success(t("ლექსიკონში დაემატა {n} სიტყვა", { n: r.added }) + (r.unavailable.length ? ` · ${t("თარგმანის გარეშე დარჩა {n}", { n: r.unavailable.length })}` : ""));
  };
  return (
    <section className="mt-8 rounded-3xl glass p-5 md:p-7">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="truncate font-display text-2xl font-semibold">{t("თავის ხშირი სიტყვები")}</h2>
        <Button size="sm" variant="outline" className="rounded-full" disabled={saving} onClick={() => void save()}><BookmarkPlus /> {t("ლექსიკონში")}</Button>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {words.map((w) => {
          const r = lookup(w);
          return (
            <li key={w} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-secondary px-4 py-2.5">
              <span dir="rtl" lang="he" className="font-read text-2xl">{w}</span>
              <span className="truncate text-sm">{r?.status === "ok" ? r.t : r?.status === "unavailable" ? <span className="text-muted-foreground">{t("თარგმანი მიუწვდომელია")}</span> : <span className="text-muted-foreground">…</span>}</span>
              {r?.status === "ok" && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    r.source === "dictionary"
                      ? "bg-verified/15 text-verified"
                      : r.source === "google"
                        ? "bg-sky-500/15 text-sky-400"
                        : "bg-ai/15 text-ai",
                  )}
                >
                  {r.source === "dictionary" ? t("შემოწმებული") : r.source === "google" ? "Google" : "AI"}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {roots.length > 0 && (
        <>
          <h3 className="mt-6 flex items-center gap-2 font-display text-lg font-semibold"><Sprout className="h-5 w-5" /> {t("ნაცნობი ფესვები ამ თავში")}</h3>
          <ul dir="rtl" className="mt-2 flex flex-wrap gap-2">
            {roots.map((r) => <li key={r.letters}><Link to="/practice" search={{ tab: "roots" }} className="press block rounded-full bg-verified/15 px-3 py-1.5 font-read text-lg text-verified">{rootLabel(r.letters)}</Link></li>)}
          </ul>
        </>
      )}
    </section>
  );
}
