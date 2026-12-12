import { useT } from "@/lib/i18n";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BookmarkCheck, BookmarkPlus, Globe, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { recordLearningEvent } from "@/lib/intelligence";
import { explainGrammar } from "@/lib/learning.functions";
import { getGoogleResult, getResult, keyOf, request, requestGoogleWord, retry, useTranslationVersion } from "@/lib/translation-service";
import { sentenceAround, type Lang } from "@/lib/text";
import { useSettings, type TranslationMode } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { addWord, useMyVocab } from "@/lib/vocab";
import { useActiveProfile } from "@/lib/profiles";
import { choiceKey, getChoice, useChoiceVersion } from "@/lib/word-choices";
import { targetFor } from "./targets";
import { TranslationChoices } from "./TranslationChoices";

type Props = {
  paras: { tokens: ({ kind: "word"; text: string; index: number; lang: Lang | null } | { kind: "sep"; text: string })[]; lang: Lang | null }[];
  active: number;
  fontSize: number;
  preferred: Lang;
  translationMode: TranslationMode;
  onSelect: (i: number) => void;
  text: string;
  profileId: string;
  aiAllowed: boolean;
  choiceMode?: boolean;
};

export function ReaderText({ paras, active, fontSize, preferred, translationMode, onSelect, text, profileId, aiAllowed, choiceMode = false }: Props) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = container.current?.querySelector<HTMLElement>(`[data-word="${active}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 120 || r.bottom > window.innerHeight - 180) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [active]);

  return (
    <div ref={container} className="space-y-8 font-read" style={{ fontSize, lineHeight: translationMode === "all" ? 2.7 : 2.1 }}>
      {paras.map((p, pi) => (
        <p key={pi} dir={p.lang === "he" ? "rtl" : "ltr"} className="break-words">
          {p.tokens.map((t, ti) =>
            t.kind === "sep" ? (
              <span key={ti}>{t.text}</span>
            ) : (
              <Word
                key={ti}
                index={t.index}
                text={t.text}
                lang={t.lang ?? p.lang}
                isActive={t.index === active}
                preferred={preferred}
                showTranslation={translationMode === "all" || (translationMode === "current" && t.index === active)}
                onSelect={onSelect}
                context={p.tokens.map((token) => token.text).join("")}
                fullText={text}
                profileId={profileId}
                aiAllowed={aiAllowed}
                choiceMode={choiceMode}
              />
            ),
          )}
        </p>
      ))}
    </div>
  );
}

const Word = memo(function Word({ index, text, lang, isActive, preferred, showTranslation, onSelect, context, fullText, profileId, aiAllowed, choiceMode }: {
  index: number; text: string; lang: Lang | null; isActive: boolean; preferred: Lang; showTranslation: boolean; onSelect: (i: number) => void;
  context: string; fullText: string; profileId: string; aiAllowed: boolean; choiceMode: boolean;
}) {
  const choiceId = lang ? choiceKey(profileId, fullText, text, lang, targetFor(lang, preferred)) : "";
  const content = <span className="inline-grid max-w-full grid-rows-[auto_auto] align-bottom">{showTranslation && lang && <Bubble text={text} lang={lang} preferred={preferred} choiceId={choiceId} />}<span className="break-words text-center leading-relaxed">{text}</span></span>;
  const target = lang ? targetFor(lang, preferred) : preferred;
  return (
    <span
      data-word={index}
      className={cn(
        "inline-grid max-w-full cursor-pointer grid-rows-[auto_auto] rounded-lg px-1 transition-colors duration-150 align-bottom",
        isActive ? "bg-primary/18 text-foreground ring-1 ring-primary/70 shadow-[0_0_14px_-6px_oklch(0.843_0.094_84.6/0.4)]" : "hover:bg-secondary/75",
      )}
    >
      {lang ? (
        choiceMode ? (
          <TranslationChoices key={`c:${choiceId}`} word={text} src={lang} target={target} context={context} choiceId={choiceId} aiAllowed={aiAllowed} onSelect={() => onSelect(index)}>
            {content}
          </TranslationChoices>
        ) : (
          <WordContextMenu key={`m:${choiceId}`} word={text} src={lang} target={target} context={context} aiAllowed={aiAllowed} onSelect={() => onSelect(index)}>
            {content}
          </WordContextMenu>
        )
      ) : content}
    </span>
  );
});

function WordContextMenu({ word, src, target, context, aiAllowed, onSelect, children }: {
  word: string; src: Lang; target: Lang; context: string; aiAllowed: boolean; onSelect: () => void; children: ReactNode;
}) {
  const t = useT();
  useTranslationVersion();
  const profileId = useActiveProfile().id;
  const vocab = useMyVocab(profileId);
  const runGrammar = useServerFn(explainGrammar);
  const [open, setOpen] = useState(false);
  const [grammar, setGrammar] = useState<string | null>(null);
  const [grammarLoading, setGrammarLoading] = useState(false);
  const [grammarError, setGrammarError] = useState<string | null>(null);

  const { googleTranslateEnabled } = useSettings();
  const id = keyOf(word, src, target);
  const r = getResult(word, src, target);
  const g = googleTranslateEnabled ? getGoogleResult(word, src, target) : undefined;
  const rSource = r?.status === "ok" ? r.source : "";
  const saved = vocab.some((v) => v.id === id);
  const sentence = sentenceAround(context, word) || context.slice(0, 400);

  useEffect(() => {
    if (!open || !googleTranslateEnabled || src === target) return;
    if (rSource && rSource !== "google") {
      requestGoogleWord(word, src, target);
    }
  }, [open, googleTranslateEnabled, word, src, target, rSource]);

  const handleOpenChange = (value: boolean) => {
    setOpen(value);
    if (value) {
      onSelect();
      if (!r) {
        request([{ text: word, src }], () => target, context, aiAllowed);
      } else if (r.status === "unavailable" && (r.reason === "error" || r.reason === "unconfigured") && (aiAllowed || googleTranslateEnabled)) {
        retry(word, src, target, context, aiAllowed);
      }
    }
  };

  const handleSave = () => {
    if (r?.status !== "ok") return;
    const ok = addWord({
      id,
      word,
      meaning: r.t,
      src,
      target,
      source: r.source === "dictionary" ? "dictionary" : "ai",
      example: sentence,
      ...(r.lemma ? { lemma: r.lemma } : {}),
      ...(r.ctx ? { ctx: r.ctx } : {}),
      ...(r.pos ? { pos: r.pos } : {}),
      ...(r.source === "google" ? { note: "Google Translate" } : r.note ? { note: r.note } : {}),
    });
    toast[ok ? "success" : "info"](ok ? t("სიტყვა შენახულია ლექსიკონში") : t("ეს სიტყვა უკვე ლექსიკონშია"));
  };

  const handleGrammar = async () => {
    if (!aiAllowed || grammarLoading) return;
    setGrammarLoading(true);
    setGrammarError(null);
    try {
      const res = await runGrammar({ data: { text: sentence.slice(0, 6000), word: word.slice(0, 100), target } });
      if (res.error || !res.text) {
        setGrammarError(
          res.error === "unconfigured"
            ? t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.")
            : res.error === "rate_limited"
              ? t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.")
              : res.error === "credits"
                ? t("AI კრედიტი ამოიწურა.")
                : t("გრამატიკული ანალიზი დროებით მიუწვდომელია."),
        );
      } else {
        setGrammar(res.text);
        recordLearningEvent({
          profileId,
          targetLang: src,
          skill: "grammar",
          eventKind: "exposure",
          source: "reader",
          score: null,
          passed: null,
          itemId: `reader-grammar:${id}`,
          conditions: { aiAssisted: true, mode: "reading" },
          summary: word,
        });
      }
    } catch {
      setGrammarError(t("გრამატიკული ანალიზი დროებით მიუწვდომელია."));
    } finally {
      setGrammarLoading(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          className="h-auto max-w-full whitespace-normal p-0 font-[inherit] text-[length:inherit] leading-[inherit] hover:bg-transparent"
          aria-label={`${t("სიტყვის მენიუ")}: ${word}`}
        >
          {children}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" collisionPadding={12} className="w-80 max-w-[calc(100vw-24px)] space-y-3 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p dir="auto" className="font-read text-xl font-semibold leading-tight">{word}</p>
            {!r || r.status === "loading" ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("ვთარგმნი…")}
              </p>
            ) : r.status === "ok" ? (
              <div>
                <p dir="auto" className="mt-1 text-sm font-medium text-primary">{r.t}</p>
                {googleTranslateEnabled && r.source !== "google" && g?.status === "ok" && (
                  <p dir="auto" className="mt-1 flex items-center gap-1 text-[11px] text-sky-400">
                    <Globe className="h-3 w-3 shrink-0" />
                    <span>Google: <b className="text-foreground">{g.t}</b></span>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                {r.reason === "unconfigured"
                  ? t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.")
                  : r.reason === "rate_limited"
                    ? `${t("თარგმანი მიუწვდომელია.")} ${t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.")}`
                    : t("თარგმანი მიუწვდომელია.")}
              </p>
            )}
          </div>
          {r?.status === "ok" && (
            r.source === "dictionary" ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-verified/15 px-2 py-0.5 text-[11px] text-verified">
                <ShieldCheck className="h-3 w-3" /> {t("ლექსიკონი")}
              </span>
            ) : r.source === "google" ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-400">
                <Globe className="h-3 w-3" /> Google
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ai/15 px-2 py-0.5 text-[11px] text-ai">
                <Sparkles className="h-3 w-3" /> AI
              </span>
            )
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            variant={saved ? "secondary" : "default"}
            className={cn("h-auto min-h-9 whitespace-normal py-1.5 text-xs", !saved && "bg-gold")}
            disabled={saved || r?.status !== "ok"}
            onClick={handleSave}
          >
            {saved ? <BookmarkCheck className="h-3.5 w-3.5 shrink-0" /> : <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />}
            <span>{saved ? t("შენახულია") : t("ლექსიკონში შენახვა")}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-auto min-h-9 whitespace-normal py-1.5 text-xs"
            disabled={!aiAllowed || grammarLoading}
            onClick={() => void handleGrammar()}
          >
            {grammarLoading ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 shrink-0 text-ai" />}
            <span>{t("AI გრამატიკა")}</span>
          </Button>
        </div>

        {!aiAllowed && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary/60 px-2.5 py-2 text-xs text-muted-foreground">
            <span>{t("AI გრამატიკისთვის ჩართე AI დამუშავება.")}</span>
            <Link to="/settings" className="shrink-0 font-medium text-primary underline">{t("ჩართვა")}</Link>
          </div>
        )}

        {grammarError && <p role="alert" className="text-xs text-destructive">{grammarError}</p>}

        {grammar && (
          <div dir="auto" data-testid="grammar-explanation" className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl bg-secondary/60 p-2.5 text-xs leading-relaxed">
            {grammar}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function Bubble({ text, lang, preferred, choiceId }: { text: string; lang: Lang; preferred: Lang; choiceId: string }) {
  const t = useT();
  useTranslationVersion();
  useChoiceVersion();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const selected = hydrated ? getChoice(choiceId) : undefined;
  const target = targetFor(lang, preferred);
  const r = getResult(text, lang, target);
  return (
    <span
      dir="auto"
      className={cn(
        "pointer-events-none min-h-[2.8em] max-w-[14em] break-words px-1 pt-2 text-center font-sans text-[0.5em] leading-snug font-medium",
        r?.status === "ok" ? "text-primary" : "text-muted-foreground",
      )}
    >
      {!r || r.status === "loading" ? (
        <Loader2 className="inline h-[1em] w-[1em] animate-spin" />
      ) : r.status === "ok" ? (
        selected ?? r.t
      ) : (
        t("თარგმანი მიუწვდომელია")
      )}
    </span>
  );
}
