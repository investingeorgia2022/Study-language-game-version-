// Browser speech helpers (Web Speech API). Call only from event handlers or effects.
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;
export function listVoices(lang = "he-IL"): SpeechSynthesisVoice[] {
  if (!canSpeak()) return [];
  const code = lang.slice(0, 2).toLowerCase();
  return window.speechSynthesis.getVoices().filter((v) => {
    const l = v.lang.toLowerCase();
    return l.startsWith(code) || (code === "he" && l.startsWith("iw"));
  });
}

const voiceFor = (lang: string, voiceURI?: string) => {
  const matches = listVoices(lang);
  if (voiceURI) {
    const exact = matches.find((v) => v.voiceURI === voiceURI);
    if (exact) return exact;
  }
  return matches[0];
};

/** Reads text aloud; returns false when the browser cannot speak. */
export function speak(text: string, lang = "he-IL", rate = 0.85, voiceURI?: string): boolean {
  if (!canSpeak()) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  const voice = voiceFor(lang, voiceURI);
  if (voice) u.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return true;
}

/** True when this device has a voice for the language (voices can load late: re-check on "voiceschanged"). */
export const hasVoice = (lang: string) => canSpeak() && voiceFor(lang) !== undefined;
/** Reads text aloud and resolves when it has finished (or cannot be spoken). */
export function speakAsync(text: string, lang = "he-IL", rate = 0.85, voiceURI?: string): Promise<void> {
  return new Promise((resolve) => {
    if (!canSpeak() || !text.trim()) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = rate;
    const voice = voiceFor(lang, voiceURI);
    if (voice) u.voice = voice;
    // Some browsers never fire "end": give up after a generous time for the text length.
    const guard = window.setTimeout(resolve, 4000 + text.length * 250);
    const done = () => { window.clearTimeout(guard); resolve(); };
    u.onend = done; u.onerror = done;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  });
}
export const stopSpeaking = () => { if (canSpeak()) window.speechSynthesis.cancel(); };

type Rec = {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; abort(): void;
};
type RecCtor = new () => Rec;
function recCtor(): RecCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
export const canListen = () => recCtor() !== null;
export type Heard = { heard: string[] } | { error: string };
/** Listens for one phrase and reports what the browser heard (best guesses first). Returns a stop function. */
export function listenOnce(lang: string, done: (r: Heard) => void): () => void {
  const C = recCtor();
  if (!C) { done({ error: "unsupported" }); return () => {}; }
  let finished = false;
  const finish = (r: Heard) => { if (!finished) { finished = true; done(r); } };
  try {
    const rec = new C();
    rec.lang = lang; rec.interimResults = false; rec.maxAlternatives = 3;
    rec.onresult = (e) => {
      const alts = e.results[0];
      const heard: string[] = [];
      if (alts) for (let i = 0; i < alts.length; i++) { const a = alts[i]; if (a?.transcript) heard.push(a.transcript); }
      finish(heard.length ? { heard } : { error: "no-speech" });
    };
    rec.onerror = (e) => finish({ error: e.error });
    rec.onend = () => finish({ error: "no-speech" });
    rec.start();
    return () => { finished = true; rec.abort(); };
  } catch {
    finish({ error: "unavailable" });
    return () => {};
  }
}
