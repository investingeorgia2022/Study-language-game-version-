// Reading engine: active word, visual auto-read and speech playback with honest sync reporting.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { sentenceStarts, toParagraphs, type Lang, type Paragraph } from "@/lib/text";

export type Mode = "visual" | "audio";
export type SyncKind = "word" | "sentence" | null;
export type WordInfo = { index: number; text: string; lang: Lang | null; para: number };

const VOICE_LANG: Record<Lang, string> = { he: "he-IL", ka: "ka-GE", en: "en-US" };

/** Called before a sentence is spoken; resolves when its translations are ready. */
export type Prepare = (from: number, end: number) => Promise<void>;

export function useReadingEngine(text: string, initialPosition = 0, prepare?: Prepare) {
  const prepareRef = useRef(prepare);
  prepareRef.current = prepare;
  const [preparing, setPreparing] = useState(false);
  const paras = useMemo<Paragraph[]>(() => toParagraphs(text), [text]);
  const words = useMemo<WordInfo[]>(() => {
    const out: WordInfo[] = [];
    paras.forEach((p, pi) => p.tokens.forEach((t) => { if (t.kind === "word") out.push({ index: t.index, text: t.text, lang: t.lang ?? p.lang, para: pi }); }));
    return out;
  }, [paras]);
  const starts = useMemo(() => sentenceStarts(paras), [paras]);
  const total = words.length;

  const [active, setActive] = useState(Math.min(initialPosition, Math.max(0, total - 1)));
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<Mode>("visual");
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const [sync, setSync] = useState<SyncKind>(null);
  const [pulse, setPulse] = useState(0);
  const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => { setActive((a) => Math.min(a, Math.max(0, total - 1))); }, [total]);

  const sentenceOf = useCallback((i: number) => {
    let s = 0;
    for (const st of starts) { if (st <= i) s = st; else break; }
    const next = starts.find((st) => st > s) ?? total;
    return { start: s, end: next };
  }, [starts, total]);

  // ---------- Visual auto-read ----------
  useEffect(() => {
    if (!playing || mode !== "visual") return;
    const w = words[active];
    if (!w) return;
    const delay = (380 + Math.min(w.text.length, 14) * 45) / speed;
    const id = window.setTimeout(() => {
      if (active >= total - 1) setPlaying(false);
      else setActive(active + 1);
    }, delay);
    return () => window.clearTimeout(id);
  }, [playing, mode, active, speed, words, total, pulse]);

  // ---------- Audio playback ----------
  const audioRun = useRef(0);
  const speakFrom = useCallback((from: number) => {
    if (!speechSupported) return;
    const run = ++audioRun.current;
    const synth = window.speechSynthesis;
    synth.cancel();
    // One utterance per word also works with mobile voices that never emit boundaries.
    const end = Math.min(from + 1, total);
    const slice = words.slice(from, end);
    if (!slice.length) { setPlaying(false); return; }
    const prep = prepareRef.current;
    if (prep) {
      // Wait until this sentence's translations are in memory, so the bubble never lags the voice.
      setActive(from);
      setPreparing(true);
      void prep(from, end).then(() => {
        if (run !== audioRun.current) return;
        setPreparing(false);
        // Warm up the following sentence while this one is spoken.
        if (end < total) void prep(end, sentenceOf(end).end).catch(() => {});
        speakSlice(run, from, end, slice);
      }).catch(() => { if (run === audioRun.current) { setPreparing(false); setPlaying(false); } });
      return;
    }
    speakSlice(run, from, end, slice);
  }, [speechSupported, sentenceOf, words, total]);

  const speakSlice = (run: number, from: number, end: number, slice: WordInfo[]) => {
    const synth = window.speechSynthesis;
    let str = "";
    const offsets: number[] = [];
    for (const w of slice) { offsets.push(str.length); str += w.text + " "; }
    const lang = slice[0]?.lang ?? "en";
    const u = new SpeechSynthesisUtterance(str);
    u.lang = VOICE_LANG[lang];
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    u.rate = speedRef.current;
    u.onboundary = (e) => {
      if (run !== audioRun.current || e.name !== "word") return;
      setSync("word");
      let k = 0;
      for (let j = 0; j < offsets.length; j++) if ((offsets[j] ?? 0) <= e.charIndex) k = j;
      setActive(from + k);
    };
    u.onstart = () => {
      if (run !== audioRun.current) return;
      flushSync(() => { setActive(from); setSync("word"); });
    };
    u.onend = () => {
      if (run !== audioRun.current) return;
      if (end >= total) { setPlaying(false); return; }
      setActive(end);
      speakFrom(end);
    };
    u.onerror = () => { if (run === audioRun.current) setPlaying(false); };
    flushSync(() => setActive(from));
    synth.speak(u);
  };

  const stopAudio = useCallback(() => {
    audioRun.current++;
    setPreparing(false);
    if (speechSupported) window.speechSynthesis.cancel();
  }, [speechSupported]);

  useEffect(() => () => stopAudio(), [stopAudio]);

  // ---------- Controls ----------
  const play = useCallback(() => {
    if (!total) return;
    const from = active >= total - 1 ? 0 : active;
    setPlaying(true);
    if (mode === "audio") speakFrom(from);
    else setActive(from);
  }, [total, active, mode, speakFrom]);
  const pause = useCallback(() => { setPlaying(false); stopAudio(); }, [stopAudio]);
  const stop = useCallback(() => { setPlaying(false); stopAudio(); setActive(0); }, [stopAudio]);
  const goto = useCallback((i: number) => {
    const n = Math.max(0, Math.min(total - 1, i));
    setActive(n);
    if (playing && mode === "audio") speakFrom(n);
  }, [total, playing, mode, speakFrom]);
  const next = useCallback(() => goto(active + 1), [goto, active]);
  const prev = useCallback(() => goto(active - 1), [goto, active]);
  const repeatWord = useCallback(() => {
    setPulse((p) => p + 1);
    if (speechSupported && mode === "audio") {
      const w = words[active];
      if (w) { stopAudio(); const u = new SpeechSynthesisUtterance(w.text); u.lang = VOICE_LANG[w.lang ?? "en"]; u.rate = speed; window.speechSynthesis.speak(u); setPlaying(false); }
    }
  }, [speechSupported, mode, words, active, stopAudio, speed]);
  const repeatSentence = useCallback(() => goto(sentenceOf(active).start), [goto, sentenceOf, active]);
  const repeatParagraph = useCallback(() => {
    const p = words[active]?.para ?? 0;
    const first = words.find((w) => w.para === p);
    if (first) goto(first.index);
  }, [words, active, goto]);
  const changeMode = useCallback((m: Mode) => { pause(); setSync(null); setMode(m); }, [pause]);
  const changeSpeed = useCallback((s: number) => {
    setSpeed(s);
    speedRef.current = s;
    if (playing && mode === "audio") speakFrom(active);
  }, [playing, mode, speakFrom, active]);

  return {
    paras, words, total, active, playing, mode, speed, sync, speechSupported, preparing,
    play, pause, stop, next, prev, goto, repeatWord, repeatSentence, repeatParagraph,
    setMode: changeMode, setSpeed: changeSpeed, sentenceOf,
  };
}
export type Engine = ReturnType<typeof useReadingEngine>;
