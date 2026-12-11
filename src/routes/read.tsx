import { Dropdown } from "@/components/lv/Dropdown";
import { ArticleImport } from "@/components/lv/ArticleImport";
import { useT, translate } from "@/lib/i18n";
import { ClientOnly, createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpToLine, BookOpen, Captions, Ear, Eye, EyeOff, FileText, FileUp, Flame, Focus, Languages, ListChecks, Loader2, Minus, Pencil, Plus, Sparkles, Target, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { useReadingEngine } from "@/components/lv/reader/useReadingEngine";
import { ReaderText } from "@/components/lv/reader/ReaderText";
import { FullTextTranslation } from "@/components/lv/reader/FullTextTranslation";
import { WordDetail } from "@/components/lv/reader/WordDetail";
import { ControlBar } from "@/components/lv/reader/ControlBar";
import { SAMPLES } from "@/components/lv/reader/samples";
import { targetFor } from "@/components/lv/reader/targets";
import { extractText } from "@/lib/import-file";
import { loadHistory, saveHistory, setSettings, useSettings, type TranslationMode } from "@/lib/settings";
import { request, whenReady } from "@/lib/translation-service";
import { sendToLifeLesson, sendToShadow, takePendingText } from "@/lib/handoff";
import { buildRouteSeoHead } from "@/lib/seo";
import { recordLearningEvent } from "@/lib/intelligence";
import { bump, today, useActiveProfile } from "@/lib/profiles";
import { dailyGoals, earn, streak, useProgress } from "@/lib/progress";
import { detectLang } from "@/lib/text";

export const Route = createFileRoute("/read")({
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "კითხვა — LinguaVision"),
      description:
        "Paste or import Georgian, English, or Hebrew text and read with instant word-by-word translations in any direction.",
      path: "/read",
      siteOrigin: match.context.siteOrigin,
    }),
  component: ReadPage,
});

function ReadPage() {
  const t = useT();
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const [text, setText] = useState<string | null>(null);
  const [startAt, setStartAt] = useState(0);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Text removed by "clear", kept so it can be brought back until new text is entered.
  const [cleared, setCleared] = useState<string | null>(null);
  const undoClear = (prev: string) => { setDraft(prev); setCleared(null); };
  const clearAll = () => {
    const prev = draft;
    setCleared(prev);
    setDraft("");
    toast(t("ტექსტი წაიშალა"), { action: { label: t("დაბრუნება"), onClick: () => undoClear(prev) } });
  };

  useEffect(() => {
    const pending = takePendingText();
    if (pending) { setDraft(pending); setText(pending); setStartAt(0); return; }
    const h = loadHistory();
    if (h?.text) { setDraft(h.text); setText(h.text); setStartAt(h.position); }
  }, []);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setImporting(true);
    try {
      const { text: got, pages } = await extractText(f);
      if (!got) toast.error(t("ფაილში ტექსტი ვერ მოიძებნა. სკანირებული PDF-ისთვის გამოიყენე „ამოცნობა“ გვერდი."));
      else {
        setDraft(got);
        setCleared(null);
        toast.success(pages ? t("ამოღებულია {n} გვერდი — გადახედე და დაიწყე კითხვა", { n: pages }) : t("ტექსტი ჩაიტვირთა"));
      }
    } catch {
      toast.error(t("ამ ტიპის ფაილი ჯერ არ არის მხარდაჭერილი. სცადე PDF, EPUB ან .txt"));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  if (text !== null) return <Reader key={text} text={text} startAt={startAt} onEdit={() => { setStartAt(0); setText(null); }} />;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{t("რას")} <span className="text-gold">{t("წავიკითხავთ")}</span>?</h1>
      <p className="mt-2 text-muted-foreground">{t("ჩასვი ან აკრიფე ტექსტი, ან შემოიტანე PDF / EPUB / ტექსტური ფაილი.")}</p>
      <div className="mt-6 rounded-3xl luxury-card p-5 sm:p-6">
        <Textarea
          dir="auto"
          value={draft}
          onChange={(e) => { setDraft(e.target.value); if (e.target.value) setCleared(null); }}
          placeholder={t("ჩასვი ტექსტი აქ… · הדבק כאן טקסט… · Paste text here…")}
          className="min-h-56 resize-y rounded-2xl border border-border bg-background-alt/80 p-4 font-read text-xl focus-visible:ring-1"
        />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {SAMPLES.map((s) => (
            <Button key={s.label} size="sm" variant="secondary" className="rounded-xl" onClick={() => { setDraft(s.text); setCleared(null); }}>{s.label}</Button>
          ))}
          {draft && <Button size="sm" variant="ghost" className="rounded-xl text-destructive" onClick={clearAll}><Trash2 /> {t("ტექსტის წაშლა")}</Button>}
          {cleared !== null && !draft && <Button size="sm" variant="outline" className="rounded-xl" onClick={() => undoClear(cleared)}><Undo2 /> {t("დაბრუნება")}</Button>}
          <input ref={fileRef} type="file" accept=".pdf,.epub,.txt,.md,text/plain,application/pdf,application/epub+zip" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button size="sm" variant="outline" className="rounded-xl sm:ms-auto" disabled={importing} onClick={() => fileRef.current?.click()}>
            {importing ? <Loader2 className="animate-spin" /> : <FileUp />} {t("ფაილის შემოტანა")}
          </Button>
        </div>
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-xs font-medium uppercase tracking-wider text-subtle">{t("სტატიის შემოტანა ბმულიდან")}</p>
          <ArticleImport onImport={(got) => { setDraft(got); setCleared(null); setText(got); setStartAt(0); }} />
        </div>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Button size="lg" className="w-full rounded-xl bg-gold text-primary-foreground shadow-glow" disabled={!draft.trim()} onClick={() => setText(draft.trim())}>
          <BookOpen /> {t("კითხვის დაწყება")}
        </Button>
        <Button size="lg" variant="outline" className="rounded-xl" disabled={!draft.trim()} onClick={() => { sendToLifeLesson({ text: draft.trim(), sourceType: "text" }); void navigate({ to: "/lesson" }); }}>
          <Sparkles /> {t("გაკვეთილად ქცევა")}
        </Button>
      </div>
    </main>
  );
}

const TOOL_BTN = "h-8 w-8 shrink-0 rounded-xl border border-border bg-secondary/75 text-muted-foreground hover:border-primary/45 hover:text-foreground [&_svg]:size-3.5 sm:[&_svg]:size-4";

const TRANSLATION_MODES: { value: TranslationMode; label: string; icon: typeof FileText }[] = [
  { value: "full", label: "მთლიანი ტექსტი", icon: FileText },
  { value: "all", label: "ყველა სიტყვა", icon: Captions },
  { value: "current", label: "მიმდინარე სიტყვა", icon: Focus },
  { value: "off", label: "გამორთული", icon: EyeOff },
];
const TARGET_SHORT = { ka: "ქა", en: "EN", he: "עב" } as const;

function Reader({ text, startAt, onEdit }: { text: string; startAt: number; onEdit: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const settings = useSettings();
  const profile = useActiveProfile();
  const [choiceMode, setChoiceMode] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const engineRef = useRef<ReturnType<typeof useReadingEngine> | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const paraOf = (pi: number) => engineRef.current?.paras[pi]?.tokens.map((k) => k.text).join("") ?? "";

  useEffect(() => {
    if (settings.translationMode !== "full") setShowOriginal(false);
  }, [settings.translationMode]);

  // Audio waits for the sentence's translations before speaking it.
  const prepare = useCallback(async (from: number, end: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const s = settingsRef.current;
    const slice = eng.words.slice(from, end).filter((w) => w.lang);
    await whenReady(slice.flatMap((w) => w.lang ? [{ text: w.text, src: w.lang }] : []), (src) => targetFor(src, s.target), paraOf(slice[0]?.para ?? 0), s.aiConsent);
  }, []);

  const e = useReadingEngine(text, startAt, prepare);
  engineRef.current = e;
  const active = e.words[e.active];
  const paraText = active ? e.paras[active.para]?.tokens.map((k) => k.text).join("") ?? "" : "";

  // Sliding window: translate only the active reading window sequentially to avoid API burst limits.
  useEffect(() => {
    if (settings.translationMode !== "all" && settings.translationMode !== "current") return;
    const startOffset = settings.translationMode === "current" ? 1 : 4;
    const endOffset = settings.translationMode === "current" ? 6 : 25;
    const runWindow = () => {
      const win = e.words
        .slice(Math.max(0, e.active - startOffset), e.active + endOffset)
        .filter((w) => w.lang);
      const byPara = new Map<number, typeof win>();
      for (const w of win) {
        const list = byPara.get(w.para) ?? [];
        list.push(w);
        byPara.set(w.para, list);
      }
      for (const [pi, ws] of byPara) {
        const ctx = e.paras[pi]?.tokens.map((k) => k.text).join("") ?? "";
        request(
          ws.flatMap((w) => (w.lang ? [{ text: w.text, src: w.lang }] : [])),
          (src) => targetFor(src, settings.target),
          ctx,
          settings.aiConsent,
        );
      }
    };
    const timer = window.setTimeout(runWindow, 80);
    return () => window.clearTimeout(timer);
  }, [e.active, e.words, e.paras, settings.target, settings.aiConsent, settings.translationMode]);

  // Remember position only with consent.
  useEffect(() => { saveHistory({ text, position: e.active }); }, [text, e.active, settings.historyConsent]);

  // Count reading time for the active profile while this tab is visible, and record a daily read activity each minute.
  useEffect(() => {
    let ticks = 0;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      bump("seconds", 15);
      ticks += 1;
      if (ticks % 4 === 0) {
        earn(profile.id, "read", 5);
        recordLearningEvent({
          profileId: profile.id,
          targetLang: detectLang(text) ?? "he",
          skill: "reading",
          eventKind: "exposure",
          source: "reader",
          score: null,
          passed: null,
          conditions: { mode: "reading", durationMs: 60_000, aiAssisted: settingsRef.current.aiConsent },
          summary: `${text.slice(0, 40)}`,
        });
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [profile.id, text]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement).closest("input,textarea")) return;
      if (ev.code === "Space") { ev.preventDefault(); if (e.playing) e.pause(); else e.play(); }
      else if (ev.key === "ArrowRight") e.next();
      else if (ev.key === "ArrowLeft") e.prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [e]);

  const hasReadableTarget = Boolean(detectLang(text));
  // The settings bar slides away while reading down and returns on the first scroll up.
  const [barHidden, setBarHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 80 || y < last - 6) setBarHidden(false);
      else if (y > last + 6) setBarHidden(true);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const activeMode = TRANSLATION_MODES.find((m) => m.value === settings.translationMode) ?? TRANSLATION_MODES[1]!;
  const ModeIcon = activeMode.icon;
  const fullView = settings.translationMode === "full";

  return (
    <main className="mx-auto max-w-6xl px-4 pt-3 pb-96 sm:px-6 md:pb-64">
      <div
        role="toolbar"
        aria-label={t("კითხვის პარამეტრები")}
        data-hidden={barHidden}
        onFocus={() => setBarHidden(false)}
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 mb-4 flex flex-col gap-2 rounded-2xl border border-border bg-card/95 px-2.5 py-2 shadow-[0_14px_34px_-14px_rgb(0_0_0/0.65)] backdrop-blur-xl transition-[translate,opacity] duration-200 before:pointer-events-none before:absolute before:inset-x-10 before:-top-px before:h-px before:bg-linear-to-r before:from-transparent before:via-primary/70 before:to-transparent data-[hidden=true]:pointer-events-none data-[hidden=true]:-translate-y-[calc(100%+1rem)] data-[hidden=true]:opacity-0 sm:top-[calc(3rem+env(safe-area-inset-top))] sm:flex-row sm:items-center sm:gap-2 sm:px-3 lg:top-3"
      >
        <div className="flex w-full items-center justify-between gap-1.5 sm:contents">
          <div className="flex shrink-0 items-center gap-1 sm:order-1">
            <Button size="icon" variant="ghost" className={TOOL_BTN} aria-label={t("ტექსტის შეცვლა")} title={t("ტექსტის შეცვლა")} onClick={onEdit}><Pencil /></Button>
            <Button size="icon" variant="ghost" className={TOOL_BTN} aria-label={t("ტექსტის თავში")} title={t("ტექსტის თავში")} onClick={() => { e.stop(); window.scrollTo({ top: 0, behavior: "smooth" }); }}><ArrowUpToLine /></Button>
            {hasReadableTarget && <Button size="icon" variant="ghost" className={TOOL_BTN} aria-label={t("გაიმეორე ხმამაღლა")} title={t("გაიმეორე ხმამაღლა")} onClick={() => { e.pause(); sendToShadow(text); void navigate({ to: "/coach" }); }}><Ear /></Button>}
            <Button size="icon" variant="ghost" className={TOOL_BTN} aria-label={t("გაკვეთილად ქცევა")} title={t("გაკვეთილად ქცევა")} onClick={() => { e.pause(); sendToLifeLesson({ text, sourceType: "text" }); void navigate({ to: "/lesson" }); }}><Sparkles /></Button>
          </div>

          <div className="flex min-w-0 items-center gap-1.5 sm:order-3 sm:shrink-0">
            <Dropdown
              label={t("თარგმანის რეჟიმი")}
              title={`${t("თარგმანი")}: ${t(activeMode.label)}`}
              value={settings.translationMode}
              onChange={(v) => setSettings({ translationMode: v })}
              icon={<ModeIcon className={cn("h-3.5 w-3.5 shrink-0", settings.translationMode !== "off" ? "text-primary" : "text-muted-foreground")} />}
              triggerContent={<div className="hidden truncate lg:block">{t(activeMode.label)}</div>}
              className={cn(
                "h-8 shrink-0 gap-1 rounded-xl px-2.5 text-xs sm:gap-1.5 sm:px-3",
                settings.translationMode !== "off" ? "border-primary/40 bg-primary/12 text-foreground" : "border-border bg-secondary/60 text-muted-foreground",
              )}
              options={TRANSLATION_MODES.map((m) => {
                const Icon = m.icon;
                return { value: m.value, label: t(m.label), icon: <Icon className="h-4 w-4 shrink-0 text-primary" /> };
              })}
            />
            <Dropdown
              label={t("თარგმნის ენა")}
              value={settings.target}
              onChange={(v) => setSettings({ target: v })}
              icon={<Languages className="h-3.5 w-3.5 shrink-0 text-primary" />}
              triggerContent={
                <div className="flex items-center">
                  <span className="min-[400px]:hidden">{TARGET_SHORT[settings.target]}</span>
                  <span className="hidden min-[400px]:inline">{settings.target === "ka" ? t("ქართული") : settings.target === "en" ? "English" : "עברית"}</span>
                </div>
              }
              className="h-8 shrink-0 gap-1 rounded-xl border-border px-2.5 text-xs sm:gap-1.5 sm:px-3"
              options={[{ value: "ka" as const, label: t("ქართული") }, { value: "en" as const, label: "English" }, { value: "he" as const, label: "עברית" }]}
            />
          </div>
        </div>

        <div className="flex w-full items-center gap-2 border-t border-border/50 pt-1.5 sm:order-2 sm:w-auto sm:flex-1 sm:border-t-0 sm:pt-0">
          <div className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-border bg-secondary/60 px-1.5">
            <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0 rounded-lg sm:h-7 sm:w-7 [&_svg]:size-3.5" aria-label={t("შრიფტის შემცირება")} onClick={() => setSettings({ fontSize: Math.max(16, settings.fontSize - 2) })}><Minus /></Button>
            <Slider aria-label={t("ტექსტის ზომა")} min={16} max={48} step={2} value={[settings.fontSize]} onValueChange={(v) => setSettings({ fontSize: v[0] ?? 24 })} className="min-w-[76px] flex-1 [&_[role=slider]]:h-3.5 [&_[role=slider]]:w-3.5 [&_[role=slider]]:border-2 [&_[role=slider]]:border-primary" />
            <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0 rounded-lg sm:h-7 sm:w-7 [&_svg]:size-3.5" aria-label={t("შრიფტის გაზრდა")} onClick={() => setSettings({ fontSize: Math.min(48, settings.fontSize + 2) })}><Plus /></Button>
          </div>
          <span className="min-w-[1.75rem] shrink-0 text-center text-xs font-medium tabular-nums text-muted-foreground">{settings.fontSize}</span>
          <span aria-hidden className="h-5 w-px shrink-0 bg-border" />
          <Button
            size="sm"
            variant={choiceMode ? "default" : "ghost"}
            aria-pressed={choiceMode}
            aria-label={t("სწორი თარგმანის ტესტი")}
            title={t("სწორი თარგმანის ტესტი")}
            onClick={() => setChoiceMode((v) => !v)}
            className={cn(
              "h-8 shrink-0 gap-1.5 rounded-xl px-2.5 text-xs sm:px-3",
              choiceMode ? "bg-gold text-primary-foreground shadow-glow" : "border border-border bg-secondary/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <ListChecks className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">{t("სწორი თარგმანის ტესტი")}</span>
          </Button>
        </div>
      </div>

      <ClientOnly><ReaderProgressBar /></ClientOnly>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-8">
        <article className="min-w-0 rounded-3xl luxury-card p-5 sm:p-8 md:p-11">
          {fullView && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                {showOriginal ? t("ორიგინალი ტექსტი") : t("მთლიანი ტექსტის თარგმნა")}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-8 rounded-xl border-primary/40 px-3 text-xs"
                onClick={() => setShowOriginal((v) => !v)}
              >
                <Eye className="h-3.5 w-3.5" />
                {showOriginal ? t("თარგმანის ჩვენება") : t("ორიგინალის ჩვენება")}
              </Button>
            </div>
          )}

          {fullView && !showOriginal ? (
            <FullTextTranslation text={text} target={settings.target} fontSize={settings.fontSize} aiAllowed={settings.aiConsent} />
          ) : (
            <ReaderText paras={e.paras} active={e.active} fontSize={settings.fontSize} preferred={settings.target} translationMode={settings.translationMode} text={text} profileId={profile.id} aiAllowed={settings.aiConsent} choiceMode={choiceMode} onSelect={(index) => { e.pause(); e.goto(index); }} />
          )}
        </article>
        <aside className="lg:sticky lg:top-18 lg:self-start">
          {active?.lang ? (
            <WordDetail word={active.text} lang={active.lang} preferred={settings.target} context={paraText} aiAllowed={settings.aiConsent} />
          ) : (
            <div className="rounded-2xl luxury-card p-5 text-sm text-muted-foreground">{t("აირჩიე სიტყვა.")}</div>
          )}
          {!settings.aiConsent && <p className="mt-3 px-1 text-xs text-muted-foreground">{t("AI დამუშავება გამორთულია — მუშაობს მხოლოდ ჩაშენებული ლექსიკონი.")}</p>}
        </aside>
      </div>
      <ControlBar e={e} />
    </main>
  );
}

function ReaderProgressBar() {
  const t = useT();
  const profile = useActiveProfile();
  const progress = useProgress(profile.id);
  const days = streak(progress.days);
  const goals = dailyGoals(progress);
  const minsToday = Math.floor((profile.stats[today()]?.seconds ?? 0) / 60);
  const readPct = Math.min(100, Math.round((minsToday / Math.max(1, profile.dailyGoalMin)) * 100));

  return (
    <div data-testid="reader-progress" className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl luxury-card px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-4">
        <span className="inline-flex items-center gap-1.5 font-medium text-primary">
          <Flame className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">{t("სერია")}: {days} {t("დღე")}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <Target className="h-3.5 w-3.5 shrink-0 text-verified" />
          <span className="tabular-nums">{t("დღის მიზანი")}: <b className="text-foreground">{minsToday}/{profile.dailyGoalMin} {t("წთ")}</b> ({readPct}%)</span>
        </span>
      </div>
      <Link to="/practice" className="tabular-nums text-muted-foreground transition-colors hover:text-primary">
        {t("პრაქტიკა")}: <b className="text-foreground">{goals.pct}%</b> · {progress.xp} XP
      </Link>
    </div>
  );
}
