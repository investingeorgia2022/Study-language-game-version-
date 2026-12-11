// AI wingman for the exchange chat: polish a draft before sending, and write a story together.
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookmarkCheck, BookmarkPlus, BookOpenText, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { exchangePolish, exchangeSendMessage, exchangeStoryOpening, exchangeStoryReview } from "@/lib/exchange.functions";
import { qk, type XLang, type XMessage, type XProfile } from "@/lib/exchange";
import { useT } from "@/lib/i18n";
import { detectLang } from "@/lib/text";
import { keyOf } from "@/lib/translation-service";
import { addWord } from "@/lib/vocab";

/** Marks the message that opens a shared story; lines after it belong to the story. */
export const STORY_MARK = "📖";
/** The lines written since the last story opening (the opening included), oldest first. */
export function storyLines(msgs: Pick<XMessage, "content">[]): string[] {
  let start = -1;
  msgs.forEach((m, i) => { if (m.content.startsWith(STORY_MARK)) start = i; });
  return start < 0 ? [] : msgs.slice(start).map((m) => m.content.replace(STORY_MARK, "").trim()).filter(Boolean);
}

/** "How would a native say it?" for the draft in the composer. */
export function PolishButton({ text, native, onUse }: { text: string; native: XLang; onUse: (polished: string) => void }) {
  const t = useT();
  const fn = useServerFn(exchangePolish);
  const [open, setOpen] = useState(false);
  const q = useMutation({ mutationFn: (draft: string) => fn({ data: { text: draft, native } }) });
  const draft = text.trim();
  return (
    <>
      <Button type="button" size="icon" variant="ghost" className="rounded-full text-ai" disabled={draft.length < 2 || q.isPending} aria-label={t("გაგზავნამდე გაასწორე AI-ით")} onClick={() => { setOpen(true); q.mutate(draft); }}>
        {q.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
      </Button>
      {open && !q.isPending && q.data && (
        <div role="status" data-testid="polish" className="col-span-full row-start-1 rounded-2xl border border-ai/30 bg-background/80 p-3 text-sm">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <p className="flex items-center gap-1 text-xs text-ai"><Sparkles className="h-3 w-3" /> {t("AI-ს შემოთავაზება")}</p>
            <button type="button" aria-label={t("დახურვა")} className="rounded-full p-0.5 text-muted-foreground hover:text-foreground" onClick={() => setOpen(false)}><X className="h-4 w-4" /></button>
          </div>
          {q.data.error ? <p className="mt-1 text-muted-foreground">{t("შემოთავაზება ახლა მიუწვდომელია. სცადე ხელახლა.")}</p>
            : !q.data.changed ? <p className="mt-1">{t("ბუნებრივად ჟღერს — შეგიძლია გააგზავნო 👍")}</p>
            : (
              <>
                <p className="mt-1 text-xs text-muted-foreground">{t("მშობლიურ ენაზე მოლაპარაკე ასე იტყოდა:")}</p>
                <p dir="auto" className="mt-1 whitespace-pre-wrap break-words font-medium">{q.data.polished}</p>
                {q.data.note && <p dir="auto" className="mt-1 text-xs text-muted-foreground">{q.data.note}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" size="sm" className="rounded-full bg-gold text-primary-foreground" onClick={() => { onUse(q.data.polished); setOpen(false); }}>{t("გამოიყენე ეს")}</Button>
                  <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => setOpen(false)}>{t("დატოვე ჩემი")}</Button>
                </div>
              </>
            )}
        </div>
      )}
    </>
  );
}

/** Start a story both partners continue one sentence at a time, then get feedback and phrases to keep. */
export function StoryMode({
  matchId,
  sessionId,
  me,
  partner,
  msgs,
  active,
  aiConsentAllowed,
}: {
  matchId: string;
  sessionId?: string | undefined;
  me: XProfile;
  partner: XProfile;
  msgs: XMessage[];
  active: boolean;
  aiConsentAllowed: boolean;
}) {
  const t = useT();
  const qc = useQueryClient();
  const openFn = useServerFn(exchangeStoryOpening);
  const sendFn = useServerFn(exchangeSendMessage);
  const reviewFn = useServerFn(exchangeStoryReview);
  const native = me.native_language as XLang;
  const shared = me.interests.filter((i) => partner.interests.includes(i));
  const lines = storyLines(msgs);
  const review = useMutation({
    mutationFn: () => {
      if (!aiConsentAllowed) {
        return Promise.resolve({ feedback: "", phrases: [], error: "consent_required" });
      }
      return reviewFn({
        data: {
          lines: lines.slice(-40).map((l) => l.slice(0, 600)),
          native,
          matchId,
          ...(sessionId ? { sessionId } : {}),
        },
      });
    },
  });
  const [saved, setSaved] = useState<string[]>([]);
  const start = useMutation({
    mutationFn: async () => {
      const r = await openFn({ data: { a: native, b: partner.native_language as XLang, interests: shared.length ? shared : me.interests } });
      if (r.error) throw new Error(r.error);
      const sent = await sendFn({
        data: {
          matchId,
          content: `${STORY_MARK} ${r.a}\n${r.b}`,
        },
      });
      if (!sent.ok) throw new Error(sent.error ?? "send_failed");
    },
    onSuccess: () => { review.reset(); setSaved([]); void qc.invalidateQueries({ queryKey: qk.messages(matchId) }); },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "unsafe_link") {
        toast.error(t("საეჭვო ან შემოკლებული ბმული დაიბლოკა უსაფრთხოების მიზნით."));
      } else if (msg === "scam_or_pii") {
        toast.error(t("პირადი/ფინანსური მონაცემების გაზიარება ან თაღლითობის მსგავსი ტექსტი დაიბლოკა."));
      } else if (msg === "rate_limit") {
        toast.error(t("ძალიან ბევრი შეტყობინება — ცოტა ხნით შეჩერდი."));
      } else if (msg === "harassment" || msg === "spam_flood") {
        toast.error(t("შეტყობინება დაიბლოკა უსაფრთხოების წესებით."));
      } else {
        toast.error(t("ამბის დაწყება ახლა ვერ მოხერხდა. სცადე ხელახლა."));
      }
    },
  });
  const keep = (phrase: string, meaning: string) => {
    const src = detectLang(phrase) ?? "he";
    addWord({ id: keyOf(phrase, src, native), word: phrase, meaning, src, target: native, source: "ai", example: lines.find((l) => l.includes(phrase))?.slice(0, 240) ?? phrase });
    setSaved((s) => [...s, phrase]);
  };
  return (
    <>
      {lines.length === 0
        ? <Button variant="outline" size="sm" className="min-h-11 rounded-full" disabled={!active || start.isPending} onClick={() => start.mutate()}>{start.isPending ? <Loader2 className="animate-spin" /> : <BookOpenText />} {t("ერთობლივი ამბავი")}</Button>
        : <Button variant="outline" size="sm" className="min-h-11 rounded-full" disabled={lines.length < 3 || review.isPending} onClick={() => {
            if (!aiConsentAllowed) {
              toast.info(t("ამბის AI შეჯამებისთვის საჭიროა ორივე მონაწილის თანხმობა კონფიდენციალურობის პანელში."));
              return;
            }
            review.mutate();
          }}>{review.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("ამბის შეჯამება")} ({lines.length})</Button>}
      {lines.length > 0 && !review.data && <p className="basis-full text-xs text-muted-foreground">{t("ამბავი დაწყებულია: წერეთ რიგრიგობით, თითო წინადადება. სამი წინადადების შემდეგ შეგიძლია შეჯამება ითხოვო.")}</p>}
      {review.data && (review.data.error ? <p className="basis-full text-sm text-muted-foreground">{review.data.error === "consent_required" ? t("ამბის AI შეჯამებისთვის საჭიროა ორივე მონაწილის თანხმობა კონფიდენციალურობის პანელში.") : t("შეჯამება ახლა მიუწვდომელია. სცადე ხელახლა.")}</p> : (
        <div data-testid="story-review" className="basis-full space-y-2 rounded-2xl border border-ai/30 bg-background/60 p-3 text-sm">
          <p className="flex items-center gap-1 text-xs text-ai"><Sparkles className="h-3 w-3" /> {t("AI-ს მიერ შექმნილი")}</p>
          <p dir="auto">{review.data.feedback}</p>
          {review.data.phrases.length > 0 && (
            <ul className="space-y-1">
              {review.data.phrases.map((p) => {
                const done = saved.includes(p.phrase);
                return (
                  <li key={p.phrase} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-secondary/60 ps-3 pe-1">
                    <span className="min-w-0 py-1.5"><b dir="auto" className="block truncate">{p.phrase}</b><span dir="auto" className="block truncate text-xs text-muted-foreground">{p.meaning}</span></span>
                    <Button size="icon" variant="ghost" className="rounded-full" disabled={done} aria-label={done ? t("შენახულია") : t("შენახვა ლექსიკონში")} onClick={() => keep(p.phrase, p.meaning)}>{done ? <BookmarkCheck className="text-verified" /> : <BookmarkPlus />}</Button>
                  </li>
                );
              })}
            </ul>
          )}
          <Button variant="outline" size="sm" className="min-h-11 rounded-full" disabled={!active || start.isPending} onClick={() => start.mutate()}>{start.isPending ? <Loader2 className="animate-spin" /> : <BookOpenText />} {t("ახალი ამბავი")}</Button>
        </div>
      ))}
    </>
  );
}
