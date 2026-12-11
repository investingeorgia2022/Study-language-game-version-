import { useT, useUiLang } from "@/lib/i18n";
import { AudioLines, Eye, Pause, Play, Repeat, Repeat1, SkipBack, SkipForward, Square, Pilcrow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Dropdown } from "@/components/lv/Dropdown";
import { cn } from "@/lib/utils";
import type { Engine } from "./useReadingEngine";

// Every speed the old slider could reach: 0.5x to 2.0x in steps of 0.1.
const SPEEDS = Array.from({ length: 16 }, (_, i) => ((i + 5) / 10).toFixed(1));
// Narrow on phones so all six transport buttons share one row beside the play button.
const ICON_BTN = "h-8 w-[22px] min-[400px]:w-7 sm:w-9 shrink-0 rounded-full text-foreground/90 hover:bg-primary/10 hover:text-foreground [&_svg]:size-4 sm:[&_svg]:size-[18px]";

export function ControlBar({ e }: { e: Engine }) {
  const t = useT();
  const { lang } = useUiLang();
  const position = e.total ? e.active + 1 : 0;
  return (
    <div className="fixed inset-x-0 bottom-[calc(5.65rem+env(safe-area-inset-bottom))] z-30 transform-gpu px-3 pb-2 md:bottom-0 md:pb-3 lg:ps-60">
      <div className="relative mx-auto max-w-3xl rounded-[1.75rem] border border-border bg-card/95 px-2.5 pt-0.5 pb-2 shadow-[0_18px_42px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl sm:px-5">
        {/* Recessed pocket: the top edge dips around the play button. */}
        <div aria-hidden className="pointer-events-none absolute -top-px left-1/2 h-8 w-[52px] -translate-x-1/2 overflow-hidden">
          <div className="absolute top-[-21px] left-0 h-[52px] w-[52px] rounded-full border border-border bg-background shadow-[inset_0_-6px_12px_-4px_rgb(0_0_0/0.55)]" />
        </div>
        <button
          type="button"
          aria-label={e.playing ? t("პაუზა") : t("დაკვრა")}
          title={e.playing ? t("პაუზა") : t("დაკვრა")}
          onClick={e.playing ? e.pause : e.play}
          className={cn(
            "absolute -top-[15px] left-1/2 grid h-10 w-10 -translate-x-1/2 cursor-pointer place-items-center rounded-full bg-gold text-primary-foreground transition-[box-shadow,scale] duration-200 active:scale-95 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            "shadow-[0_6px_14px_-4px_rgb(0_0_0/0.6),inset_0_1px_1px_rgb(255_255_255/0.45),inset_0_-3px_6px_rgb(0_0_0/0.18)]",
            e.playing && "shadow-[0_0_22px_-2px_color-mix(in_oklab,var(--primary)_70%,transparent),inset_0_1px_1px_rgb(255_255_255/0.45),inset_0_-3px_6px_rgb(0_0_0/0.18)]",
          )}
        >
          <Play className={cn("absolute h-[18px] w-[18px] translate-x-px fill-current transition-[opacity,scale] duration-200", e.playing ? "scale-50 opacity-0" : "scale-100 opacity-100")} />
          <Pause className={cn("absolute h-[18px] w-[18px] fill-current transition-[opacity,scale] duration-200", e.playing ? "scale-100 opacity-100" : "scale-50 opacity-0")} />
        </button>

        {/* Row 1: modes and speed, the play button's gap, then transport and repeats. */}
        <div className="flex items-center">
          <div className="flex min-w-0 flex-1 basis-0 items-center">
            {(["visual", "audio"] as const).map((m) => (
              <div key={m} className="flex items-center">
                {m === "audio" && <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-border sm:mx-1.5" />}
                <button
                  type="button"
                  onClick={() => e.setMode(m)}
                  disabled={m === "audio" && !e.speechSupported}
                  aria-label={m === "visual" ? t("ვიზუალური") : t("აუდიო")}
                  title={m === "visual" ? t("ვიზუალური") : t("აუდიო")}
                  aria-pressed={e.mode === m}
                  className={cn(
                    "grid h-8 w-6 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 min-[400px]:w-8 sm:w-9",
                    e.mode === m ? "text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m === "visual" ? <Eye className="h-[18px] w-[18px]" /> : <AudioLines className="h-[18px] w-[18px]" />}
                </button>
              </div>
            ))}
            <Dropdown
              label={t("სიჩქარე")}
              value={e.speed.toFixed(1)}
              onChange={(v) => e.setSpeed(Number(v))}
              options={SPEEDS.map((s) => ({ value: s, label: `${s}x` }))}
              className="ms-0.5 h-6 gap-0 border-border/70 bg-background/50 px-1.5 text-[11px] tabular-nums sm:ms-2 sm:h-7 sm:gap-1 sm:px-2.5 sm:text-xs"
            />
          </div>

          <span aria-hidden className="w-[52px] shrink-0" />

          <div className="flex min-w-0 flex-1 basis-0 items-center justify-between sm:justify-end sm:gap-1">
            <Button size="icon" variant="ghost" className={ICON_BTN} aria-label={t("წინა სიტყვა")} title={t("წინა სიტყვა")} onClick={e.prev}><SkipBack /></Button>
            <Button size="icon" variant="ghost" className={ICON_BTN} aria-label={t("შემდეგი სიტყვა")} title={t("შემდეგი სიტყვა")} onClick={e.next}><SkipForward /></Button>
            <Button size="icon" variant="ghost" className={ICON_BTN} aria-label={t("გაჩერება")} title={t("გაჩერება")} onClick={e.stop}><Square /></Button>
            <Button size="icon" variant="ghost" className={ICON_BTN} aria-label={t("სიტყვის გამეორება")} title={t("სიტყვის გამეორება")} onClick={e.repeatWord}><Repeat1 /></Button>
            <Button size="icon" variant="ghost" className={ICON_BTN} aria-label={t("წინადადების გამეორება")} title={t("წინადადების გამეორება")} onClick={e.repeatSentence}><Repeat /></Button>
            <Button size="icon" variant="ghost" className={ICON_BTN} aria-label={t("აბზაცის გამეორება")} title={t("აბზაცის გამეორება")} onClick={e.repeatParagraph}><Pilcrow /></Button>
          </div>
        </div>

        {/* Row 2: position in the text. */}
        <div className="flex items-center gap-3 ps-9 pe-1 text-[11px] text-muted-foreground sm:ps-12">
          <Slider
            aria-label={t("პოზიცია ტექსტში")}
            dir={lang === "he" ? "rtl" : "ltr"}
            min={1}
            max={Math.max(1, e.total)}
            step={1}
            disabled={!e.total}
            value={[Math.max(1, position)]}
            onValueChange={(v) => e.goto((v[0] ?? 1) - 1)}
            className="h-4 min-w-0 flex-1 [&_[data-orientation=horizontal]]:transition-[width] [&_[role=slider]]:border-2 [&_[role=slider]]:border-primary"
          />
          <span className="shrink-0 tabular-nums">{position}/{e.total}</span>
        </div>

        {e.preparing && <p className="mt-1 animate-pulse px-1 text-[11px] text-primary">{t("თარგმანი მზადდება, რომ კითხვა არ შეფერხდეს…")}</p>}
        {e.mode === "audio" && e.sync === "sentence" && (
          <p className="mt-1 px-1 text-[11px] text-muted-foreground">{t("შენიშვნა: ამ ხმას სიტყვების საზღვრები არ აქვს — სინქრონიზაცია მხოლოდ წინადადების დონეზეა.")}</p>
        )}
        {e.mode === "audio" && e.sync === "word" && <p className="mt-1 px-1 text-[11px] text-verified">{t("სიტყვა-სიტყვით სინქრონიზაცია აქტიურია.")}</p>}
      </div>
    </div>
  );
}
