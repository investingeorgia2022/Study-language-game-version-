import { useUiLang, useT, translate } from "@/lib/i18n";
import { ArticleImport } from "@/components/lv/ArticleImport";
import { FeatureGate } from "@/components/lv/FeatureGate";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { BookOpen, FileUp, Languages, Loader2, ScrollText, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CATEGORIES, LIBRARY, stripNiqqud, type LibText } from "@/lib/library";
import { extractText } from "@/lib/import-file";
import { sendToLifeLesson, sendToReader } from "@/lib/handoff";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/library")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "ბიბლიოთეკა — LinguaVision") },
      { name: "description", content: "Torah, Psalms and prayers with niqqud, Georgian translation and study notes." },
      { property: "og:title", content: translate(match.context.uiLang, "ბიბლიოთეკა — LinguaVision") },
      { property: "og:description", content: "Torah, Psalms and prayers with niqqud, Georgian translation and study notes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GatedLibraryPage,
});

function GatedLibraryPage() {
  const t = useT();
  return <FeatureGate perm="library" title={t("ბიბლიოთეკა")}><LibraryPage /></FeatureGate>;
}

function LibraryPage() {
  const t = useT();
  const { lang } = useUiLang();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<LibText>(LIBRARY[0]!);
  const [query, setQuery] = useState("");
  const [niqqud, setNiqqud] = useState(true);
  const [showKa, setShowKa] = useState(true);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const visibleCategories = useMemo(() => {
    const s = query.trim().toLowerCase();
    return CATEGORIES.map((c) => {
      const items = LIBRARY.filter((x) => {
        if (x.category !== c.id) return false;
        if (!s) return true;
        return (
          t(x.title).toLowerCase().includes(s) ||
          x.title.toLowerCase().includes(s) ||
          x.heTitle.toLowerCase().includes(s) ||
          t(x.source).toLowerCase().includes(s)
        );
      });
      return { ...c, items };
    }).filter((c) => c.items.length > 0);
  }, [query, t]);

  const he = (s: string) => (niqqud ? s : stripNiqqud(s));
  const openInReader = () => {
    sendToReader(selected.verses.map((v) => he(v.he)).join("\n"));
    void navigate({ to: "/read" });
  };
  const openImported = (got: string) => {
    sendToReader(got);
    void navigate({ to: "/read" });
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setImporting(true);
    try {
      const { text: got } = await extractText(f);
      if (!got) toast.error(t("ფაილში ტექსტი ვერ მოიძებნა. სკანირებული PDF-ისთვის გამოიყენე „ამოცნობა“ გვერდი."));
      else openImported(got);
    } catch {
      toast.error(t("ამ ტიპის ფაილი ჯერ არ არის მხარდაჭერილი. სცადე PDF, EPUB ან .txt"));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
        {lang === "ka" ? <>{t("წმინდა")} <span className="text-gold">{t("ბიბლიოთეკა")}</span></> : t("წმინდა ბიბლიოთეკა")}
      </h1>
      <p className="mt-2 text-muted-foreground">{t("თორა, ფსალმუნები და ლოცვები — ნიკუდით, ქართული თარგმანითა და განმარტებით.")}</p>

      <section aria-label={t("სტატიის ან წიგნის შემოტანა")} className="mt-6 rounded-3xl luxury-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">{t("ვებ-სტატია ან წიგნი (EPUB / PDF / TXT)")}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("ჩასვი სტატიის ბმული ან ატვირთე ფაილი — პირდაპირ მკითხველში გაიხსნება.")}</p>
          </div>
          <div>
            <input ref={fileRef} type="file" accept=".pdf,.epub,.txt,.md,text/plain,application/pdf,application/epub+zip" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button size="sm" variant="outline" className="rounded-full" disabled={importing} onClick={() => fileRef.current?.click()}>
              {importing ? <Loader2 className="animate-spin" /> : <FileUp />} {t("ფაილის შემოტანა")}
            </Button>
          </div>
        </div>
        <ArticleImport onImport={openImported} />
      </section>

      <div className="mt-6 grid min-w-0 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("ძებნა…")} className="ps-10" />
          </div>
          {visibleCategories.map((c) => (
            <section key={c.id}>
              <h2 className="mb-2.5 flex items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span>{t(c.label)}</span><span dir="rtl" className="font-read normal-case text-subtle">{c.he}</span>
              </h2>
              <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {c.items.map((x) => (
                  <Button
                    variant="ghost"
                    key={x.id}
                    onClick={() => { setSelected(x); setOpenNote(null); }}
                    className={cn(
                      "h-auto min-w-0 justify-start whitespace-normal rounded-xl px-3.5 py-3 text-start text-sm transition-all",
                      selected.id === x.id
                        ? "bg-gold text-primary-foreground shadow-glow"
                        : "luxury-surface hover:border-primary/30 hover:bg-secondary",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block break-words font-medium">{t(x.title)}</span>
                      <span dir="rtl" className="mt-0.5 block font-read text-xs opacity-85">{x.heTitle}</span>
                    </span>
                  </Button>
                ))}
              </div>
            </section>
          ))}
        </aside>

        <article className="min-w-0 rounded-3xl luxury-card p-5 sm:p-6 md:p-8">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
            <div className="min-w-0">
              <h2 dir="rtl" className="font-read text-3xl text-foreground">{selected.heTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t(selected.title)} · {t(selected.source)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                aria-label={t("გაკვეთილად ქცევა")}
                onClick={() => {
                  sendToLifeLesson({
                    text: selected.verses.map((v) => he(v.he)).join("\n"),
                    sourceType: "text",
                    title: selected.heTitle,
                  });
                  void navigate({ to: "/lesson" });
                }}
              >
                <Sparkles /> <span className="hidden sm:inline">{t("გაკვეთილად ქცევა")}</span>
              </Button>
              <Button size="sm" className="rounded-full bg-gold shadow-glow" aria-label={t("მკითხველში")} onClick={openInReader}>
                <BookOpen /> <span className="hidden sm:inline">{t("მკითხველში")}</span>
              </Button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background-alt/80 px-3.5 py-1.5">
              <Switch id="niq" checked={niqqud} onCheckedChange={setNiqqud} />
              <Label htmlFor="niq" className="text-xs">{t("ნიკუდი")}</Label>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background-alt/80 px-3.5 py-1.5">
              <Switch id="ka" checked={showKa} onCheckedChange={setShowKa} />
              <Label htmlFor="ka" className="text-xs"><Languages className="me-1 inline h-3 w-3 text-primary" />{t("ქართული")}</Label>
            </div>
          </div>

          <ol className="mt-6 space-y-5">
            {selected.verses.map((v) => (
              <li key={v.ref} className="border-b border-border/60 pb-5 last:border-0">
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                  <span className="mt-2 h-fit rounded-full border border-border/70 bg-secondary/80 px-2.5 py-0.5 text-xs tabular-nums text-muted-foreground">{v.ref}</span>
                  <div className="min-w-0">
                    <p dir="rtl" className="break-words font-read text-2xl leading-loose md:text-3xl">{he(v.he)}</p>
                    {showKa && <p className="mt-1.5 break-words text-base leading-relaxed text-foreground/85">{v.ka}</p>}
                    <button onClick={() => setOpenNote(openNote === v.ref ? null : v.ref)} className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                      <ScrollText className="h-3.5 w-3.5" /> {v.note.kind === "rashi" ? t("რაშის განმარტება") : t("კონტექსტი")}
                    </button>
                    {openNote === v.ref && <p className="mt-2.5 rounded-2xl border border-primary/20 bg-background-alt/80 p-3.5 text-sm leading-relaxed">{v.note.text}</p>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-muted-foreground">{t("განმარტებები მოკლე შეჯამებებია მოსწავლეებისთვის და არა ორიგინალის ციტატები.")}</p>
        </article>
      </div>
    </main>
  );
}
