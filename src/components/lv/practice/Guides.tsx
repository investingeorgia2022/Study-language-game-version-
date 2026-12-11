import { useT } from "@/lib/i18n";
// Alphabet + niqqud guide and the root (shoresh) analyzer.
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Loader2, Search, ShieldCheck, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { analyzeRoot, type RootAnalysis } from "@/lib/ai.functions";
import { recordLearningEvent } from "@/lib/intelligence";
import { getActiveProfile } from "@/lib/profiles";
import { learnRoot } from "@/lib/progress";
import { ALEPH_BET, FINALS, FINAL_VALUE, GEMATRIA, LETTER_SAY, NIKUD, NIKUD_EXAMPLES, ROOTS, findRoot, plainHebrew, rootLabel } from "@/lib/hebrew";
import type { Activity } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { canSpeak, speak } from "@/lib/speech";
import { cn } from "@/lib/utils";

type Earn = (act: Activity, xp: number) => void;

export function Alphabet({ onEarn }: { onEarn: Earn }) {
  const t = useT();
  const [sel, setSel] = useState(0);
  const seen = useRef(new Set<number>());
  const letter = ALEPH_BET[sel] ?? ALEPH_BET[0]!;
  const final = FINALS.find(([, base]) => base === letter.char)?.[0];
  const say = LETTER_SAY[sel] ?? letter.char;
  const open = (i: number) => {
    setSel(i);
    speak(LETTER_SAY[i] ?? "");
    if (!seen.current.has(i)) {
      seen.current.add(i);
      onEarn("alphabet", 2);
      const l = ALEPH_BET[i];
      if (l) {
        recordLearningEvent({
          profileId: getActiveProfile().id,
          targetLang: "he",
          skill: "grammar",
          eventKind: "exposure",
          source: "alphabet",
          score: null,
          passed: null,
          itemId: `letter:${l.char}`,
          conditions: { aiAssisted: false },
          summary: l.name,
        });
      }
    }
  };
  return (
    <div>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <h3 className="font-display text-xl font-semibold">{t("22 ასო")}</h3>
          <ul dir="rtl" className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-8">
            {ALEPH_BET.map((l, i) => (
              <li key={l.char}>
                <button type="button" aria-label={t(l.name)} aria-pressed={sel === i} onClick={() => open(i)} className={cn("press grid aspect-square w-full place-items-center rounded-2xl font-read text-3xl transition-all", sel === i ? "bg-gold text-primary-foreground shadow-glow" : "luxury-surface hover:border-primary/40")}>{l.char}</button>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 font-display text-xl font-semibold">{t("5 ბოლოკიდური ფორმა (სოფიტ)")}</h3>
          <p className="text-sm text-muted-foreground">{t("ეს ხუთი ასო სიტყვის ბოლოს სხვა ფორმით იწერება.")}</p>
          <ul dir="rtl" className="mt-3 flex flex-wrap gap-2">
            {FINALS.map(([f, base]) => {
              const i = ALEPH_BET.findIndex((l) => l.char === base);
              return (
                <li key={f}>
                  <button type="button" aria-label={`${t(ALEPH_BET[i]?.name ?? "")} ${t("სოფიტ")}`} onClick={() => open(i)} className={cn("press flex h-14 items-center gap-2 rounded-2xl px-4 font-read text-3xl transition-all", sel === i ? "bg-gold text-primary-foreground shadow-glow" : "luxury-surface hover:border-primary/40")}>
                    {f} <span className="text-base opacity-60">← {base}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <aside aria-live="polite" data-testid="letter-detail" key={sel} className="animate-rise rounded-3xl luxury-card p-5 text-center shadow-glow">
          <p className="font-read text-8xl leading-none">{letter.char}{final && <span className="ms-3 text-5xl text-muted-foreground">{final}</span>}</p>
          <h3 className="mt-3 font-display text-2xl font-bold">{t(letter.name)}</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3 rounded-xl border border-border/60 bg-background-alt/75 px-3 py-2"><dt className="text-muted-foreground">{t("ქართულად ჟღერს")}</dt><dd className="font-semibold">{letter.sound === "—" ? t("უხმო (ხმოვანს ატარებს)") : t(letter.sound)}</dd></div>
            <div className="flex justify-between gap-3 rounded-xl border border-border/60 bg-background-alt/75 px-3 py-2"><dt className="text-muted-foreground">{t("გემატრია")}</dt><dd className="font-semibold tabular-nums" data-testid="letter-value">{GEMATRIA[letter.char]}</dd></div>
            {final && <div className="flex justify-between gap-3 rounded-xl border border-border/60 bg-background-alt/75 px-3 py-2"><dt className="text-muted-foreground">{t("სოფიტ")} {final} {t("(დიდი თვლით)")}</dt><dd className="font-semibold tabular-nums">{FINAL_VALUE[final]}</dd></div>}
          </dl>
          {canSpeak()
            ? <Button className="mt-4 w-full rounded-full bg-gold shadow-glow" onClick={() => speak(say)}><Volume2 /> {t("გამოთქმის მოსმენა")}</Button>
            : <p className="mt-4 text-xs text-muted-foreground">{t("ეს ბრაუზერი ხმოვან გამოთქმას არ უჭერს მხარს.")}</p>}
        </aside>
      </div>

      <h3 className="mt-8 font-display text-xl font-semibold">{t("ნიკუდი — ხმოვნების ნიშნები")}</h3>
      <p className="text-sm text-muted-foreground">{t("ებრაულში ხმოვნები ასოს ქვეშ ან ზემოთ დასმული წერტილებითა და ხაზებით აღინიშნება. აქ ყველა ნიშანი ნაჩვენებია ასო ბეთზე (ב).")}</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {NIKUD.map((n, i) => {
          const ex = NIKUD_EXAMPLES[i];
          return (
            <li key={n.name}>
              <button type="button" onClick={() => speak(plainHebrew(ex?.[0] ?? "") || n.mark)} className="press grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-2xl luxury-surface p-4 text-start hover:border-primary/40">
                <span className="grid h-16 w-16 place-items-center rounded-2xl border border-border/70 bg-background-alt/75 font-read text-4xl">{n.mark}</span>
                <span className="min-w-0">
                  <span className="block font-semibold">{t(n.name)} <span className="text-muted-foreground">— „{t(n.sound)}“</span></span>
                  {ex && <span className="mt-1 block text-sm text-muted-foreground">{t("მაგ.:")} <span dir="rtl" className="font-read text-xl text-foreground">{ex[0]}</span> — {ex[1]}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Roots({ onEarn }: { onEarn: Earn }) {
  const t = useT();
  const settings = useSettings();
  const ask = useServerFn(analyzeRoot);
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [ai, setAi] = useState<RootAnalysis | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set<string>());
  const family = query ? findRoot(query) : null;
  const reward = (letters: string) => { if (!seen.current.has(letters)) { seen.current.add(letters); onEarn("roots", 5); } };
  const analyze = (text: string) => {
    const q = text.trim();
    setInput(q); setQuery(q); setAi(null);
    const f = q ? findRoot(q) : null;
    if (f) {
      reward(f.letters);
      learnRoot(getActiveProfile().id, f.letters);
      recordLearningEvent({
        profileId: getActiveProfile().id,
        targetLang: "he",
        skill: "grammar",
        eventKind: "exposure",
        source: "roots",
        score: null,
        passed: null,
        itemId: `root:${f.letters}`,
        conditions: { aiAssisted: false },
        summary: f.letters,
      });
    }
  };
  const askAi = async () => {
    setBusy(true);
    const r = await ask({ data: { word: query } }).catch((): RootAnalysis => ({ root: null, meaning: "", family: [], error: "unavailable" }));
    setBusy(false); setAi(r);
    if (r.root) {
      reward(plainHebrew(r.root));
      recordLearningEvent({
        profileId: getActiveProfile().id,
        targetLang: "he",
        skill: "grammar",
        eventKind: "exposure",
        source: "roots",
        score: null,
        passed: null,
        itemId: `root:${plainHebrew(r.root)}`,
        conditions: { aiAssisted: true },
        summary: r.root,
      });
    }
  };
  return (
    <div>
      <p className="text-sm text-muted-foreground">{t("ებრაული სიტყვების უმეტესობა სამასოიანი ფესვიდან (שֹׁרֶשׁ) მოდის. იცი ფესვი — იცნობ მთელ სიტყვათა ოჯახს.")}</p>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); analyze(input); }}>
        <Input dir="rtl" aria-label={t("ებრაული სიტყვა ან ფესვი")} value={input} onChange={(e) => setInput(e.target.value)} placeholder="מכתב" className="h-12 font-read text-2xl" />
        <Button type="submit" className="h-12 shrink-0 rounded-full bg-gold px-5 shadow-glow" disabled={!input.trim()}><Search /> {t("ანალიზი")}</Button>
      </form>
      <ul dir="rtl" className="mt-3 flex flex-wrap gap-2">
        {ROOTS.map((r) => (
          <li key={r.letters}><button type="button" onClick={() => analyze(r.letters)} className={cn("press rounded-full border px-3 py-1.5 font-read text-lg transition-colors", family?.letters === r.letters ? "border-primary bg-primary text-primary-foreground" : "border-border/70 bg-secondary/80 hover:border-primary/40")}>{rootLabel(r.letters)}</button></li>
        ))}
      </ul>

      {family && (
        <FamilyCard key={family.letters} letters={family.letters} meaning={family.meaning} words={family.words} verified />
      )}
      {query && !family && !ai && (
        <div className="animate-rise mt-5 rounded-2xl border border-border/70 bg-background-alt/75 p-4">
          <p data-testid="root-unknown">„<span dir="rtl" className="font-read text-lg">{query}</span>{t("“ — ამ სიტყვის ფესვი შემოწმებულ სიაში არ არის.")}</p>
          {plainHebrew(query).length === 0
            ? <p className="mt-1 text-sm text-muted-foreground">{t("ჩაწერე სიტყვა ებრაული ასოებით.")}</p>
            : settings.aiConsent
              ? <Button variant="outline" className="mt-3 rounded-full" disabled={busy} onClick={() => void askAi()}>{busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {t("ვკითხო AI-ს")}</Button>
              : <p className="mt-1 text-sm text-muted-foreground">{t("AI ანალიზი გამორთულია.")} <Link to="/settings" className="underline">{t("ჩართვა")}</Link></p>}
        </div>
      )}
      {ai && (ai.root
        ? <FamilyCard letters={plainHebrew(ai.root)} meaning={ai.meaning} words={ai.family} verified={false} />
        : <p role="status" className="animate-rise mt-5 rounded-2xl border border-border/70 bg-background-alt/75 p-4">{ai.error ? t("AI ანალიზი დროებით მიუწვდომელია. სცადე ხელახლა.") : t("ფესვი ვერ დადგინდა — ამ სიტყვას სანდო სამასოიანი ფესვი არ მოეძებნა.")}</p>)}
    </div>
  );
}

function FamilyCard({ letters, meaning, words, verified }: { letters: string; meaning: string; words: { word: string; meaning: string }[]; verified: boolean }) {
  const t = useT();
  return (
    <div data-testid="root-family" className="animate-rise mt-5 rounded-3xl luxury-card p-5">
      <p className={cn("flex items-center gap-1.5 text-xs", verified ? "text-verified" : "text-ai")}>
        {verified ? <><ShieldCheck className="h-4 w-4" /> {t("შემოწმებული")}</> : <><Sparkles className="h-4 w-4" /> {t("AI ახსნა — შეიძლება შეიცავდეს შეცდომებს")}</>}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <p dir="rtl" data-testid="root-letters" className="font-read text-6xl font-bold text-gold">{rootLabel(letters)}</p>
        <p className="text-lg">{t("ფესვის აზრი:")} <b>{meaning}</b></p>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {words.map((w) => (
          <li key={w.word} className="press grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border border-border/60 bg-background-alt/75 px-4 py-2.5">
            <span className="min-w-0">
              <span dir="rtl" className="block font-read text-2xl">
                {[...w.word].map((ch, i) => <span key={i} className={letters.includes(plainHebrew(ch)) && plainHebrew(ch) ? "text-primary" : undefined}>{ch}</span>)}
              </span>
              <span className="block truncate text-sm text-muted-foreground">{w.meaning}</span>
            </span>
            {canSpeak() && <Button size="icon" variant="ghost" className="rounded-full" aria-label={`${t("მოსმენა")}: ${w.meaning}`} onClick={() => speak(plainHebrew(w.word))}><Volume2 /></Button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
