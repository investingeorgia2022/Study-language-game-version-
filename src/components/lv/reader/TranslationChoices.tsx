import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { googleTranslateWords } from "@/lib/google-translate.functions";
import { useT } from "@/lib/i18n";
import { recordLearningEvent } from "@/lib/intelligence";
import { getActiveProfile } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { getResult } from "@/lib/translation-service";
import { translateWords } from "@/lib/translate.functions";
import { getChoice, isCorrectTranslation, selectChoice, translationOptions } from "@/lib/word-choices";
import type { Lang } from "@/lib/text";
import type { ReactNode } from "react";

export function TranslationChoices({ word, src, target, context, choiceId, aiAllowed, onSelect, children }: { word: string; src: Lang; target: Lang; context: string; choiceId: string; aiAllowed: boolean; onSelect: () => void; children: ReactNode }) {
  const t = useT();
  const { googleTranslateEnabled } = useSettings();
  const translate = useServerFn(translateWords);
  const googleWords = useServerFn(googleTranslateWords);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<string[] | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<"right" | "wrong" | null>(null);
  const retries = useRef(0);
  useEffect(() => { setOptions(null); setErrorCode(null); setOutcome(null); setAccepted([]); retries.current = 0; }, [choiceId]);
  const load = async (retry = false) => {
    if ((!retry && options !== null) || loading) return;
    setErrorCode(null);
    setOutcome(null);
    const result = getResult(word, src, target);
    const local = result?.status === "ok" ? translationOptions([result.t, result.ctx ?? ""]) : [];
    setOptions(local);
    setAccepted(local);
    if (!aiAllowed && !googleTranslateEnabled) return;
    setLoading(true);
    try {
      let item: { t: string | null; ctx?: string; alternatives?: string[]; accepted?: string[] } | undefined;
      let err: string | null = null;
      if (aiAllowed) {
        const response = await translate({ data: { words: [word], target, context: context.slice(0, 2000), alternatives: true } });
        item = response.items[0];
        err = response.error;
      }
      if ((!item?.t || err) && googleTranslateEnabled) {
        const gResp = await googleWords({ data: { words: [word], target, source: src } }).catch(() => null);
        const gItem = gResp?.items[0];
        if (gItem?.t) {
          item = gItem;
          err = null;
        }
      }
      if (err !== null) setErrorCode(err);
      setOptions(translationOptions([...(item?.alternatives ?? []), item?.t ?? "", ...local]));
      if (item?.t) setAccepted(translationOptions([item.t, item.ctx ?? "", ...(item.accepted ?? [])]));
    } catch { setErrorCode("unavailable"); }
    finally { setLoading(false); }
  };
  const pickOption = (option: string) => {
    const right = isCorrectTranslation(option, accepted);
    if (right) {
      selectChoice(choiceId, option);
      setOutcome("right");
    } else {
      retries.current += 1;
      setOutcome("wrong");
    }
    recordLearningEvent({
      profileId: getActiveProfile().id,
      targetLang: src,
      skill: "reading",
      eventKind: "transfer",
      source: "reader",
      score: right ? Math.max(50, 100 - retries.current * 15) : 0,
      passed: right,
      itemId: `choice:${choiceId}`,
      conditions: { mode: "reading", novelContext: true, retries: retries.current, aiAssisted: aiAllowed },
      summary: word,
    });
  };
  const errorText = errorCode === "unconfigured"
    ? t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.")
    : errorCode === "rate_limited"
      ? `${t("თარგმანი მიუწვდომელია.")} ${t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.")}`
      : t("თარგმანი მიუწვდომელია. სცადე ხელახლა.");
  return <Popover open={open} onOpenChange={(value) => { setOpen(value); if (value) { onSelect(); void load(); } }}>
    <PopoverTrigger asChild><Button variant="ghost" className="h-auto max-w-full whitespace-normal p-0 font-[inherit] text-[length:inherit] leading-[inherit] hover:bg-transparent" aria-label={`${t("თარგმანის არჩევა")}: ${word}`}>{children}</Button></PopoverTrigger>
    <PopoverContent side="top" collisionPadding={12} className="w-72 max-w-[calc(100vw-24px)] rounded-2xl p-3.5 shadow-glow">
      <p className="mb-2.5 text-xs font-semibold text-muted-foreground">{t("აირჩიე სწორი თარგმანი")}</p>
      <div className="grid gap-2">{options?.map((option) => <Button key={option} disabled={loading} variant="outline" className="h-auto min-h-10 justify-between whitespace-normal rounded-xl text-start hover:border-primary/40" onClick={() => pickOption(option)}>{option}{getChoice(choiceId) === option && <Check className="shrink-0 text-verified" />}</Button>)}</div>
      {outcome === "wrong" && <p role="alert" className="mt-3 text-sm text-destructive">{t("ეს თარგმანი წინადადებას არ შეესაბამება. სცადე კიდევ.")}</p>}
      {outcome === "right" && <div role="status" className="relative mt-3 overflow-hidden rounded-xl border border-verified/25 bg-verified/15 p-3 text-sm font-semibold text-verified"><span aria-hidden className="fireworks">{Array.from({ length: 12 }, (_, i) => <i key={i} className="firework-spark" />)}</span>{t("სწორია! მშვენიერი არჩევანია!")}<Button size="sm" variant="ghost" className="mt-2 w-full" onClick={() => setOpen(false)}>{t("გაგრძელება")}</Button></div>}
      {loading && <p role="status" className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin text-primary" />{t("ვთარგმნი…")}</p>}
      {!loading && (options?.length ?? 0) < 3 && <p className="mt-2 text-xs text-muted-foreground">{errorCode ? errorText : t("სხვა სანდო ვარიანტები ვერ მოიძებნა.")}</p>}
      {errorCode && !loading && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => void load(true)}>{t("თავიდან ცდა")}</Button>}
    </PopoverContent>
  </Popover>;
}