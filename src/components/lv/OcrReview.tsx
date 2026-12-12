import { useT } from "@/lib/i18n";
// Shows OCR output paragraph by paragraph with a confidence score, lets the user correct it, then opens it in the Reader.
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { BookOpen, Copy, MessagesSquare, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { OcrResult } from "@/lib/ai.functions";
import { sendScene, sendToLifeLesson, sendToReader } from "@/lib/handoff";
import { levelOf } from "@/lib/ocr";
import { cn } from "@/lib/utils";

const TONE = { high: "bg-verified/15 text-verified", medium: "bg-primary/15 text-primary", low: "bg-destructive/15 text-destructive" } as const;
const BAR = { high: "bg-verified", medium: "bg-primary", low: "bg-destructive" } as const;

export function OcrReview({ result, extra, previews }: { result: OcrResult; extra?: React.ReactNode; previews?: string[] }) {
  const t = useT();
  const navigate = useNavigate();
  const [paras, setParas] = useState(() => result.paragraphs.map((p) => ({ text: p.text, score: p.score, edited: false })));
  const text = paras.map((p) => p.text.trim()).filter(Boolean).join("\n\n");
  const avg = paras.length ? Math.round(paras.reduce((a, p) => a + p.score, 0) / paras.length) : 0;
  const low = paras.filter((p) => !p.edited && levelOf(p.score) !== "high").length;
  const open = () => { sendToReader(text); void navigate({ to: "/read" }); };

  return (
    <div className="rounded-3xl glass p-5">
      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{t("ამოცნობილი ტექსტი —")} {paras.length} {t("აბზაცი")}</p>
          <p className="truncate text-xs text-muted-foreground">{t("ენები:")} {result.languages.join(", ") || "—"} {t("· სანდოობა AI-ის საკუთარი შეფასებაა")}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-3 py-1 text-sm font-semibold tabular-nums", TONE[levelOf(avg)])} title={t("საშუალო სანდოობა")}>{t("საშ.")} {avg}%</span>
      </div>
      {low > 0 && <p className="mb-3 text-sm text-muted-foreground">{low} {t("აბზაცი ნაკლებად სანდოა — შეადარე ფოტოს და შეასწორე პირდაპირ ველში.")}</p>}

      <ol className="space-y-3">
        {paras.map((p, i) => {
          const lvl = levelOf(p.score);
          return (
            <li key={i} className="rounded-2xl border bg-background/40 p-3">
              <div className="mb-2 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 text-xs">
                <span className="text-muted-foreground">{t("აბზაცი")} {i + 1}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label={t("აბზაცი {n}-ის სანდოობა", { n: i + 1 })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.score}>
                  <span className={cn("block h-full rounded-full", BAR[lvl])} style={{ width: `${p.score}%` }} />
                </span>
                <span className={cn("rounded-full px-2 py-0.5 font-semibold tabular-nums", TONE[lvl])}>{p.score}%</span>
                <button type="button" aria-label={t("აბზაცი {n}-ის წაშლა", { n: i + 1 })} className="rounded-md p-1 text-muted-foreground hover:text-destructive" onClick={() => setParas(paras.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
              </div>
              <Textarea
                dir="auto"
                value={p.text}
                rows={Math.min(10, Math.max(2, Math.ceil(p.text.length / 60)))}
                onChange={(e) => setParas(paras.map((q, j) => (j === i ? { ...q, text: e.target.value, edited: true } : q)))}
                className="resize-y border-0 bg-transparent p-0 font-read text-lg shadow-none focus-visible:ring-0"
                aria-label={t("აბზაცი {n}-ის ტექსტი", { n: i + 1 })}
              />
              {p.edited && <p className="mt-1 text-xs text-verified">{t("შესწორებულია ხელით")}</p>}
            </li>
          );
        })}
      </ol>
      {extra}
      <div className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Button size="lg" className="rounded-full bg-gold text-base shadow-glow" disabled={!text} onClick={open}>
          <BookOpen /> {t("გახსენი კითხვის რეჟიმში")}
        </Button>
        <Button size="lg" variant="outline" className="rounded-full" disabled={!text} onClick={() => { void navigator.clipboard.writeText(text); toast.success(t("დაკოპირდა")); }}><Copy /> {t("კოპირება")}</Button>
      </div>
      <Button variant="outline" className="mt-2 h-auto min-h-11 w-full whitespace-normal rounded-full py-2" disabled={!text} onClick={() => { sendToLifeLesson({ text, sourceType: "photo", languages: result.languages, paragraphs: paras.map((p) => ({ text: p.text, confidence: p.score })), ...(previews?.length ? { previews } : {}) }); void navigate({ to: "/lesson" }); }}>
        <Sparkles /> {t("შექმენი გაკვეთილი ამ ტექსტიდან")}
      </Button>
      <Button variant="outline" className="mt-2 h-auto min-h-11 w-full whitespace-normal rounded-full py-2" disabled={!text} onClick={() => { sendScene(text.slice(0, 1500)); void navigate({ to: "/teacher" }); }}>
        <MessagesSquare /> {t("გაითამაშე სცენა ამ ტექსტით")}
      </Button>
      <p className="mt-1 text-center text-xs text-muted-foreground">{t("AI მასწავლებელი ამ ტექსტიდან ააწყობს საუბარს: მენიუ — მიმტანთან, წამალი — აფთიაქში.")}</p>
    </div>
  );
}

export const OCR_ERRORS: Record<string, string> = {
  unconfigured: "AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.",
  rate_limited: "ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.",
  credits: "AI კრედიტი ამოიწურა.",
  unavailable: "ამოცნობის სერვისი დროებით მიუწვდომელია. სცადე ხელახლა.",
};
