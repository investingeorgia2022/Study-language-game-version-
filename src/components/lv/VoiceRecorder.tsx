// Parent's voice: record practice words once; exercises then play the recording instead of the browser voice.
import { useEffect, useRef, useState } from "react";
import { Mic, Play, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PRACTICE_DECK } from "@/lib/hebrew";
import { useT } from "@/lib/i18n";
import { deleteVoice, sayWord, saveVoice, useVoiceKeys, voiceKey } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { useVocab } from "@/lib/vocab";

export function VoiceRecorder() {
  const t = useT();
  const keys = useVoiceKeys();
  const vocab = useVocab();
  const deck = [...new Map([...vocab.filter((v) => v.src === "he").map((v) => ({ word: voiceKey(v.word), pointed: v.word, meaning: v.meaning })), ...PRACTICE_DECK].map((c) => [voiceKey(c.word), c])).values()];
  const [recording, setRecording] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  useEffect(() => () => { window.clearTimeout(timeout.current); if (rec.current) { rec.current.onstop = null; if (rec.current.state === "recording") rec.current.stop(); } streamRef.current?.getTracks().forEach((tr) => tr.stop()); }, []);
  const supported = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices;

  const start = async (word: string) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setRecording(null);
        window.clearTimeout(timeout.current);
        if (chunks.length) void saveVoice(word, new Blob(chunks, { type: r.mimeType })).then(() => toast.success(t("ხმა შენახულია"))).catch(() => toast.error(t("ჩანაწერის შენახვა ვერ მოხერხდა.")));
      };
      rec.current = r;
      r.start();
      setRecording(word);
      // A single word never needs more than a few seconds.
      timeout.current = window.setTimeout(() => { if (r.state === "recording") r.stop(); }, 4000);
    } catch {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      toast.error(t("მიკროფონზე წვდომა არ არის ნებადართული. ჩართე ბრაუზერის პარამეტრებში."));
    }
  };
  const stop = () => { if (rec.current?.state === "recording") rec.current.stop(); };
  const cards = all ? deck : deck.slice(0, 8);

  return (
    <section aria-label={t("მშობლის ხმა")} className="rounded-3xl luxury-card p-5 sm:p-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 className="flex min-w-0 items-center gap-2 font-display text-xl font-semibold"><Mic className="h-5 w-5 shrink-0 text-primary" /> <span className="truncate">{t("მშობლის ხმა")}</span></h2>
        <span className="shrink-0 rounded-full border border-border bg-secondary px-3 py-1 text-xs tabular-nums" data-testid="voice-count">{keys.length} / {deck.length}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{t("ჩაწერე სიტყვები შენი ხმით — სავარჯიშოებში ბავშვი შენს ხმას მოისმენს. ჩანაწერები მხოლოდ ამ მოწყობილობაზე ინახება.")}</p>
      {!supported ? <p className="mt-3 text-sm text-muted-foreground">{t("ამ ბრაუზერს ხმის ჩაწერა არ შეუძლია.")}</p> : (
        <>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {cards.map((c) => {
              const has = keys.includes(voiceKey(c.word));
              const live = recording === c.word;
              return (
                <li key={c.word} data-recorded={has} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border/70 bg-background-alt/75 px-3.5 py-2.5">
                  <span dir="rtl" lang="he" className="font-read text-2xl">{c.pointed}</span>
                  <span className="truncate text-sm text-muted-foreground">{c.meaning}</span>
                  <span className="flex shrink-0 gap-1">
                    {has && !live && <Button size="icon" variant="ghost" className="rounded-full" aria-label={`${t("მოსმენა")}: ${c.word}`} onClick={() => void sayWord(c.word)}><Play /></Button>}
                    {has && !live && <Button size="icon" variant="ghost" className="rounded-full" aria-label={`${t("ჩანაწერის წაშლა")}: ${c.word}`} onClick={() => void deleteVoice(c.word)}><Trash2 /></Button>}
                    <Button size="icon" variant={live ? "destructive" : has ? "ghost" : "default"} className={cn("rounded-full", live && "animate-pulse-ring")} disabled={recording !== null && !live} aria-label={`${live ? t("ჩაწერის დასრულება") : t("ჩაწერა")}: ${c.word}`} onClick={() => (live ? stop() : void start(c.word))}>{live ? <Square /> : <Mic />}</Button>
                  </span>
                </li>
              );
            })}
          </ul>
          {deck.length > 8 && <Button variant="ghost" className="mt-3 rounded-full" onClick={() => setAll(!all)}>{all ? t("ნაკლების ჩვენება") : t("ყველა სიტყვის ჩვენება")} ({deck.length})</Button>}
        </>
      )}
    </section>
  );
}
