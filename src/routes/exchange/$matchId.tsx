import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Ban, Check, Flag, Languages, Lightbulb, LogOut, Mic, MoreVertical, PenLine, Play, Send, Square, Star, Timer, X } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ExchangeGate } from "@/components/lv/exchange/ExchangeGate";
import { ConsentControlBar, PostSessionReflectionAndReport, SessionPrepCard, useMatchConsentState } from "@/components/lv/exchange/SessionLoopPanels";
import { PolishButton, StoryMode } from "@/components/lv/exchange/Wingman";
import { supabase } from "@/integrations/supabase/client";
import { checkClientMessageRate, CONSTRUCTIVE_BADGES, moderateExchangeText } from "@/lib/exchange-loop";
import { exchangeSendMessage, exchangeTopic, exchangeTranslate } from "@/lib/exchange.functions";
import { lookupLocal } from "@/lib/dictionary";
import { normalizeWord } from "@/lib/text";
import { useT } from "@/lib/i18n";
import { recordLearningEvent } from "@/lib/intelligence";
import { useActiveProfile } from "@/lib/profiles";
import { earn } from "@/lib/progress";
import { cn } from "@/lib/utils";
import {
  activeLang, asCorrection, fetchLatestSession, fetchSessionConsents, langOf, markSeen, MESSAGES_POLL_MS, partnerId, qk,
  sessionPhase, useExchangeRealtime, wordDiff,
  type XLang, type XMatch, type XMessage, type XProfile,
} from "@/lib/exchange";

export const Route = createFileRoute("/exchange/$matchId")({
  head: () => ({ meta: [{ title: "გაცვლის ჩათი — LinguaVision" }, { name: "description", content: "Practise languages in your private LinguaVision partner chat." }, { property: "og:title", content: "Partner chat — LinguaVision" }, { property: "og:description", content: "A private language exchange conversation with translation support." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: ChatPage,
});

function ChatPage() {
  return <ExchangeGate>{(user) => <Chat user={user} />}</ExchangeGate>;
}

const REASONS = [
  { id: "spam", label: "სპამი" }, { id: "rude", label: "უხეში ქცევა" }, { id: "inappropriate", label: "შეუფერებელი შინაარსი" },
  { id: "unsafe", label: "საშიში ქცევა" }, { id: "other", label: "სხვა" },
] as const;

function Chat({ user }: { user: User }) {
  const t = useT();
  const { matchId } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const profile = useActiveProfile();
  const [forceReflectionOpen, setForceReflectionOpen] = useState(false);

  const match = useQuery({ queryKey: qk.match(matchId), queryFn: async () => {
    const { data, error } = await supabase.from("exchange_matches").select("*").eq("id", matchId).maybeSingle();
    if (error) throw error;
    return data;
  } });
  const pid = match.data ? partnerId(match.data, user.id) : null;
  const people = useQuery({ queryKey: ["exchange", "people", matchId], enabled: !!pid, queryFn: async () => {
    const { data } = await supabase.from("exchange_profiles").select("*").in("user_id", [user.id, pid!]);
    return { me: data?.find((p) => p.user_id === user.id) ?? null, partner: data?.find((p) => p.user_id === pid) ?? null };
  } });
  const msgs = useQuery({ queryKey: qk.messages(matchId), queryFn: async () => {
    const { data, error } = await supabase.from("exchange_messages").select("*").eq("match_id", matchId).order("created_at").limit(500);
    if (error) throw error;
    return data;
  }, refetchInterval: match.data?.status === "active" ? MESSAGES_POLL_MS : false });

  const sessionQ = useQuery({
    queryKey: qk.session(matchId),
    enabled: Boolean(match.data && match.data.status !== "declined"),
    queryFn: () => fetchLatestSession(matchId),
  });
  const consentsQ = useQuery({
    queryKey: qk.consents(sessionQ.data?.id ?? "none"),
    enabled: Boolean(sessionQ.data?.id),
    queryFn: () => fetchSessionConsents(sessionQ.data!.id),
  });

  useExchangeRealtime(
    [
      qk.match(matchId),
      qk.messages(matchId),
      qk.session(matchId),
      ...(sessionQ.data?.id ? [qk.consents(sessionQ.data.id)] : []),
      qk.highlights(matchId),
    ],
    matchId,
    sessionQ.data?.id,
  );

  const m = match.data ?? null;
  const fallbackMatch = m ?? ({ id: matchId, user_1_id: user.id, user_2_id: user.id, status: "pending", created_at: "", last_interaction_at: "", session_started_at: null } satisfies XMatch);
  const consentEval = useMatchConsentState(fallbackMatch, sessionQ.data ?? null, consentsQ.data ?? []);

  const bottom = useRef<HTMLDivElement>(null);
  const lastAt = msgs.data?.[msgs.data.length - 1]?.created_at;
  useEffect(() => { if (lastAt) markSeen(matchId, lastAt); bottom.current?.scrollIntoView({ block: "end" }); }, [lastAt, matchId]);

  if (match.isPending || (pid && people.isPending)) return <main className="min-h-[60vh]" aria-busy="true" />;
  const me = people.data?.me;
  const partner = people.data?.partner;
  if (!m || !me || !partner || m.status === "declined") {
    return (
      <main className="mx-auto grid min-h-[60vh] max-w-md place-items-center px-4 text-center">
        <div><p className="text-muted-foreground">{t("ეს დიალოგი მიუწვდომელია.")}</p>
          <Button asChild className="mt-4 rounded-full"><Link to="/exchange" search={{ tab: "chats" }}>{t("დიალოგებზე დაბრუნება")}</Link></Button></div>
      </main>
    );
  }
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: qk.match(matchId) });
    void qc.invalidateQueries({ queryKey: qk.matches(user.id) });
    void qc.invalidateQueries({ queryKey: qk.session(matchId) });
  };
  const setStatus = async (status: string) => {
    const { error } = await supabase.from("exchange_matches").update({ status }).eq("id", matchId);
    if (error) toast.error(t("ვერ მოხერხდა. სცადე ხელახლა."));
    if (status === "completed" && sessionQ.data?.id && sessionQ.data.status !== "completed") {
      await supabase
        .from("exchange_sessions")
        .update({ status: "completed", ended_at: new Date().toISOString() })
        .eq("id", sessionQ.data.id);
    }
    refresh();
  };
  const p1 = (m.user_1_id === me.user_id ? me : partner).native_language as XLang;
  const p2 = (m.user_1_id === me.user_id ? partner : me).native_language as XLang;

  return (
    <main className="mx-auto flex max-w-3xl flex-col px-3 pb-28 pt-4 sm:px-4 md:pb-8">
      <header className="sticky top-[calc(3.75rem+env(safe-area-inset-top))] z-30 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-3xl glass p-3 sm:top-[calc(3.25rem+env(safe-area-inset-top))] lg:top-3">
        <Button asChild size="icon" variant="ghost" className="min-h-11 min-w-11 rounded-full"><Link to="/exchange" search={{ tab: "chats" }} aria-label={t("უკან")}><ArrowLeft className="rtl:rotate-180" /></Link></Button>
        <div className="min-w-0">
          <p className="truncate font-semibold">{partner.display_name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {langOf(partner.native_language).flag} {t(langOf(partner.native_language).label)} <span className="inline-block rtl:rotate-180">→</span> {langOf(partner.target_language).flag} {t(langOf(partner.target_language).label)} · {partner.level}
            {partner.is_online ? ` · ${t("ონლაინ")}` : ""}
            {partner.timezone ? ` · ${partner.timezone}` : ""}
          </p>
        </div>
        <SafetyMenu
          me={user.id}
          partner={partner}
          matchId={matchId}
          canEndSession={m.status === "active"}
          onEndSession={() => void setStatus("completed")}
          onLeave={() => void setStatus("declined").then(() => navigate({ to: "/exchange", search: { tab: "chats" } }))}
          onBlocked={() => void navigate({ to: "/exchange", search: { tab: "chats" } })}
        />
      </header>

      {m.status === "pending" ? (
        <section className="mt-6 rounded-3xl glass p-6 text-center">
          {m.user_2_id === user.id ? (
            <>
              <p className="font-display text-xl font-semibold">{t("{name} გთავაზობს ენის გაცვლას", { name: partner.display_name })}</p>
              <div className="mt-4 flex justify-center gap-2">
                <Button className="min-h-11 rounded-full bg-gold text-primary-foreground" onClick={() => void setStatus("active")}><Check /> {t("მიღება")}</Button>
                <Button variant="ghost" className="min-h-11 rounded-full" onClick={() => void setStatus("declined")}><X /> {t("უარყოფა")}</Button>
              </div>
            </>
          ) : <p className="text-muted-foreground">{t("მოთხოვნა გაგზავნილია. ველოდებით, როდის მიიღებს {name}.", { name: partner.display_name })}</p>}
        </section>
      ) : (
        <>
          <SessionBar m={m} p1={p1} p2={p2} pid={profile.id} messageCount={msgs.data?.length ?? 0} onEnd={() => void (m.status === "active" && setStatus("completed"))} />
          <SessionPrepCard match={m} me={me} partner={partner} session={sessionQ.data ?? null} />
          <ConsentControlBar
            match={m}
            me={me}
            partner={partner}
            session={sessionQ.data ?? null}
            consents={consentsQ.data ?? []}
            consentEval={consentEval}
            onOpenSelfReflection={() => setForceReflectionOpen(true)}
          />
          <TopicStarter
            me={me}
            partner={partner}
            lastAt={lastAt}
            extra={
              <StoryMode
                matchId={matchId}
                sessionId={sessionQ.data?.id}
                me={me}
                partner={partner}
                msgs={msgs.data ?? []}
                active={m.status === "active"}
                aiConsentAllowed={consentEval.allowed}
              />
            }
          />
          <ol className="mt-4 flex-1 space-y-3" aria-live="polite">
            {msgs.data?.length === 0 && <li className="py-10 text-center text-sm text-muted-foreground">{t("თქვი გამარჯობა 👋")}</li>}
            {msgs.data?.map((x) => (
              <Bubble
                key={x.id}
                msg={x}
                mine={x.sender_id === user.id}
                myLang={me.native_language as XLang}
                pid={profile.id}
                matchId={matchId}
                sessionId={sessionQ.data?.id}
                aiConsentAllowed={consentEval.allowed}
              />
            ))}
          </ol>
          <div ref={bottom} />
          <Composer matchId={matchId} me={user.id} native={me.native_language as XLang} disabled={m.status !== "active"} />
          <PostSessionReflectionAndReport
            match={m}
            me={me}
            partner={partner}
            session={sessionQ.data ?? null}
            messages={msgs.data ?? []}
            consentEval={consentEval}
            profileId={profile.id}
            forceReflectionOpen={forceReflectionOpen}
          />
        </>
      )}
    </main>
  );
}

function SessionBar({ m, p1, p2, pid, messageCount, onEnd }: { m: XMatch; p1: XLang; p2: XLang; pid: string; messageCount: number; onEnd: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(i); }, []);
  const ph = sessionPhase(m.session_started_at, now);
  const done = ph.state === "done" || m.status === "completed";
  useEffect(() => {
    if (ph.state !== "done" || !m.session_started_at) return;
    const key = `lv.exchange.xp.${m.id}.${m.session_started_at}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    earn(pid, "exchange", 30);
    recordLearningEvent({
      id: `intel_${key}`,
      profileId: pid,
      targetLang: p2,
      skill: "pragmatic",
      eventKind: "transfer",
      source: "exchange",
      score: 85,
      passed: true,
      itemId: m.id,
      conditions: { mode: "conversation", novelContext: true },
      summary: "ენის გაცვლის სესია დასრულდა",
    });
    toast.success(t("სესია დასრულდა! +30 XP"));
    onEnd();
  }, [ph.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    const { error } = await supabase.from("exchange_matches").update({ session_started_at: new Date().toISOString(), status: "active" }).eq("id", m.id);
    if (error) toast.error(t("ვერ მოხერხდა. სცადე ხელახლა."));
    void qc.invalidateQueries({ queryKey: qk.match(m.id) });
  };
  const lang = langOf(activeLang(ph.half, p1, p2));
  const mm = Math.floor(ph.leftMs / 60000), ss = Math.floor((ph.leftMs % 60000) / 1000);
  return (
    <section className="mt-4 rounded-3xl glass p-4" aria-label={t("სესიის ტაიმერი")}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <p className="flex min-w-0 items-center gap-2 text-sm"><Timer className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">{ph.state === "running" && m.status === "active" ? <>{t("ახლა ვსაუბრობთ:")} <b>{lang.flag} {t(lang.label)}</b></> : done ? t("სესია დასრულდა") : t("20 წუთი: 10 წთ ერთ ენაზე, 10 წთ მეორეზე")}</span></p>
        <div className="flex items-center gap-2">
          {ph.state === "running" && m.status === "active" && (
            <>
              <span className="font-display text-lg font-semibold tabular-nums">{mm}:{String(ss).padStart(2, "0")}</span>
              <Button size="sm" variant="outline" className="min-h-10 rounded-full" onClick={onEnd}>{t("დასრულება")}</Button>
            </>
          )}
          {!(ph.state === "running" && m.status === "active") && (
            <Button size="sm" className="min-h-10 rounded-full bg-gold text-primary-foreground" onClick={() => void start()}>{done ? t("ახალი სესია") : t("სესიის დაწყება")}</Button>
          )}
        </div>
      </div>
      <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-secondary">
        <div className="h-full bg-gold transition-[width] duration-1000" style={{ width: `${ph.pct}%` }} />
        <span className="absolute inset-y-0 start-1/2 w-0.5 bg-background" aria-hidden />
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{langOf(p1).flag} {t(langOf(p1).label)}</span><span>{langOf(p2).flag} {t(langOf(p2).label)}</span></div>
      {done && <ReviewForm m={m} messageCount={messageCount} />}
    </section>
  );
}

function ReviewForm({ m, messageCount }: { m: XMatch; messageCount: number }) {
  const t = useT();
  const qc = useQueryClient();
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  const mine = useQuery({ queryKey: ["exchange", "review", m.id], enabled: !!uid, queryFn: async () => {
    const { data } = await supabase.from("exchange_reviews").select("id").eq("match_id", m.id).eq("reviewer_id", uid!).maybeSingle();
    return data;
  } });
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [badges, setBadges] = useState<string[]>([]);
  const send = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("exchange_reviews").insert({ match_id: m.id, reviewer_id: uid!, reviewee_id: partnerId(m, uid!), rating: stars, comment: comment.trim(), badges });
      if (error) throw error;
    },
    onSuccess: () => { toast.success(t("მადლობა შეფასებისთვის!")); void qc.invalidateQueries({ queryKey: ["exchange", "review", m.id] }); },
    onError: () => toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")),
  });
  if (!uid || mine.isPending) return null;
  if (mine.data) return <p className="mt-3 text-sm text-muted-foreground">{t("შენ უკვე შეაფასე ეს სესია.")}</p>;
  if (messageCount < 2) {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        {t("შეფასება ხელმისაწვდომია მინიმუმ 2 გაცვლილი შეტყობინების შემდეგ.")}
      </p>
    );
  }
  return (
    <form className="mt-4 space-y-3 rounded-2xl bg-secondary/50 p-4" onSubmit={(e) => { e.preventDefault(); if (stars) send.mutate(); }}>
      <p className="font-semibold">{t("შეაფასე სესია")}</p>
      <div className="flex gap-1" role="radiogroup" aria-label={t("შეფასება")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t("{n} ვარსკვლავი", { n })} onClick={() => setStars(n)} className="min-h-10 min-w-10 grid place-items-center">
            <Star className={cn("h-7 w-7 transition-transform hover:scale-110", n <= stars ? "fill-primary text-primary" : "text-muted-foreground")} />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">{CONSTRUCTIVE_BADGES.map((b) => { const on = badges.includes(b.id); return (
        <button key={b.id} type="button" aria-pressed={on} onClick={() => setBadges(on ? badges.filter((x) => x !== b.id) : [...badges, b.id])}
          className={cn("min-h-10 rounded-full border px-3 py-1 text-xs", on ? "border-primary bg-primary/15" : "border-border text-muted-foreground")}>{t(b.label)}</button>); })}</div>
      <Textarea value={comment} maxLength={300} onChange={(e) => setComment(e.target.value)} placeholder={t("კომენტარი (არასავალდებულო)")} className="rounded-2xl" />
      <Button type="submit" disabled={!stars || send.isPending} className="min-h-11 rounded-full bg-gold text-primary-foreground">{t("გაგზავნა")}</Button>
    </form>
  );
}

/** The chat counts as paused after this long without a new message. */
const QUIET_MS = 90_000;
function TopicStarter({ me, partner, lastAt, extra }: { me: XProfile; partner: XProfile; lastAt: string | undefined; extra: React.ReactNode }) {
  const t = useT();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = window.setInterval(() => setNow(Date.now()), 15_000); return () => window.clearInterval(i); }, []);
  const quiet = lastAt !== undefined && now - new Date(lastAt).getTime() > QUIET_MS;
  const fn = useServerFn(exchangeTopic);
  const shared = me.interests.filter((i) => partner.interests.includes(i));
  const q = useMutation({ mutationFn: () => fn({ data: { a: me.native_language as XLang, b: partner.native_language as XLang, interests: shared.length ? shared : me.interests } }) });
  return (
    <section className="mt-3">
      {quiet && !q.data && <p role="status" className="mb-2 text-sm text-muted-foreground">{t("სიჩუმეა? აიღე ახალი თემა — AI თქვენი საერთო ინტერესებიდან შემოგთავაზებთ.")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" className={cn("min-h-11 rounded-full", quiet && !q.data && "border-primary shadow-glow")} disabled={q.isPending} onClick={() => q.mutate()}><Lightbulb /> {q.isPending ? t("ვფიქრობთ…") : t("სასაუბრო თემა")}</Button>
        {extra}
      </div>
      {q.data && (q.data.error ? <p className="mt-2 text-sm text-muted-foreground">{t("თემის შექმნა ახლა ვერ მოხერხდა. სცადე ხელახლა.")}</p> : (
        <div className="mt-2 space-y-1 rounded-2xl border border-primary/30 bg-primary/10 p-3 text-sm">
          <p>{langOf(me.native_language).flag} {q.data.a}</p>
          <p>{langOf(partner.native_language).flag} {q.data.b}</p>
          <p className="text-[11px] text-muted-foreground">{t("AI-ს მიერ შექმნილი")}</p>
        </div>
      ))}
    </section>
  );
}

function Bubble({
  msg,
  mine,
  myLang,
  pid,
  matchId,
  sessionId,
  aiConsentAllowed,
}: {
  msg: XMessage;
  mine: boolean;
  myLang: XLang;
  pid: string;
  matchId: string;
  sessionId?: string | undefined;
  aiConsentAllowed: boolean;
}) {
  const t = useT();
  const qc = useQueryClient();
  const tr = useServerFn(exchangeTranslate);
  const corr = asCorrection(msg.correction);
  const [open, setOpen] = useState(false);
  const [fix, setFix] = useState(false);
  const [translation, setTranslation] = useState<{ text: string; src: "dictionary" | "ai" } | null>(null);
  const [busy, setBusy] = useState(false);
  const translate = async () => {
    setBusy(true);
    const one = msg.content.trim().split(/\s+/);
    if (one.length === 1) {
      for (const src of ["ka", "en", "he"] as XLang[]) {
        const hit = lookupLocal(normalizeWord(one[0]!), src, myLang);
        if (hit) { setTranslation({ text: hit.t, src: "dictionary" }); setBusy(false); return; }
      }
    }
    if (!aiConsentAllowed) {
      setBusy(false);
      toast.info(t("პარტნიორის ტექსტის AI თარგმანისთვის ჩართეთ თანხმობა ზედა პანელში."));
      return;
    }
    const r = await tr({ data: { text: msg.content, target: myLang, matchId, ...(sessionId ? { sessionId } : {}) } });
    setBusy(false);
    if (r.error) { toast.error(t("თარგმანი მიუწვდომელია")); return; }
    setTranslation({ text: r.text, src: "ai" });
  };
  return (
    <li className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className="max-w-[85%]">
        <button type="button" disabled={mine || !msg.content} onClick={() => setOpen(!open)}
          className={cn("block w-full rounded-3xl px-4 py-2.5 text-start text-[15px] leading-relaxed", mine ? "rounded-ee-md bg-gold text-primary-foreground" : "rounded-es-md glass hover:bg-secondary/60")}>
          {msg.audio_url && <VoiceNote path={msg.audio_url} />}
          {msg.content && <span dir="auto" className="whitespace-pre-wrap break-words">{msg.content}</span>}
        </button>
        {corr && (
          <div className="mt-1.5 rounded-2xl border border-verified/30 bg-secondary/60 p-3 text-sm" data-testid="correction">
            <p className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"><PenLine className="h-3 w-3" />{t("შესწორება")}</p>
            <p dir="auto">{wordDiff(corr.original, corr.corrected).map((d, i) => (
              <span key={i} className={d.kind === "del" ? "rounded bg-destructive/20 text-destructive line-through" : d.kind === "add" ? "rounded bg-verified/20 text-verified" : ""}>{d.text}</span>
            ))}</p>
            {corr.explanation && <p className="mt-1 text-xs text-muted-foreground" dir="auto">{corr.explanation}</p>}
          </div>
        )}
        {translation && <p className="mt-1 rounded-2xl bg-secondary/60 px-3 py-2 text-sm" dir="auto">{translation.text} <span className="ms-1 text-[11px] text-muted-foreground">{translation.src === "ai" ? t("AI თარგმანი") : t("ლექსიკონი")}</span></p>}
        {open && !mine && (
          <div className="mt-1 flex gap-1">
            <Button size="sm" variant="ghost" className="min-h-10 rounded-full" disabled={busy} onClick={() => void translate()}><Languages /> {t("თარგმნა")}</Button>
            {!corr && <Button size="sm" variant="ghost" className="min-h-10 rounded-full" onClick={() => setFix(true)}><PenLine /> {t("გასწორება")}</Button>}
          </div>
        )}
      </div>
      {fix && (
        <CorrectDialog
          msg={msg}
          onClose={() => setFix(false)}
          onDone={() => {
            earn(pid, "correct", 5);
            recordLearningEvent({
              profileId: pid,
              targetLang: myLang,
              skill: "pragmatic",
              eventKind: "attempt",
              source: "exchange",
              score: 80,
              passed: true,
              itemId: msg.id,
              conditions: { mode: "conversation" },
              summary: "პარტნიორის წინადადების შესწორება",
            });
            toast.success(t("შესწორება გაიგზავნა! +5 XP"));
            void qc.invalidateQueries({ queryKey: qk.messages(matchId) });
          }}
        />
      )}
    </li>
  );
}

function CorrectDialog({ msg, onClose, onDone }: { msg: XMessage; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [text, setText] = useState(msg.content);
  const [why, setWhy] = useState("");
  const send = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("correct_exchange_message", { _message: msg.id, _corrected: text.trim(), _explanation: why.trim() }); if (error) throw error; },
    onSuccess: () => { onDone(); onClose(); },
    onError: () => toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")),
  });
  const diff = useMemo(() => wordDiff(msg.content, text), [msg.content, text]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="glass">
        <DialogHeader><DialogTitle>{t("შეცდომის გასწორება")}</DialogTitle></DialogHeader>
        <p className="rounded-2xl bg-secondary/60 p-3 text-sm" dir="auto">{diff.map((d, i) => <span key={i} className={d.kind === "del" ? "bg-destructive/20 text-destructive line-through" : d.kind === "add" ? "bg-verified/20 text-verified" : ""}>{d.text}</span>)}</p>
        <label className="text-sm font-medium">{t("სწორი ვარიანტი")}<Textarea dir="auto" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} className="mt-1 rounded-2xl" /></label>
        <label className="text-sm font-medium">{t("ახსნა (არასავალდებულო)")}<Textarea value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} className="mt-1 rounded-2xl" /></label>
        <DialogFooter><Button disabled={!text.trim() || text.trim() === msg.content.trim() || send.isPending} onClick={() => send.mutate()} className="min-h-11 rounded-full bg-gold text-primary-foreground">{t("გაგზავნა")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function VoiceNote({ path }: { path: string }) {
  const t = useT();
  const url = useQuery({ queryKey: ["exchange", "audio", path], staleTime: 50 * 60_000, queryFn: async () => (await supabase.storage.from("exchange-audio").createSignedUrl(path, 3600)).data?.signedUrl ?? null });
  if (!url.data) return <span className="flex items-center gap-1 text-sm opacity-70"><Play className="h-4 w-4" />{t("ხმოვანი შეტყობინება")}</span>;
  return <audio controls src={url.data} className="h-9 max-w-full" onClick={(e) => e.stopPropagation()} />;
}

function Composer({ matchId, me, native, disabled }: { matchId: string; me: string; native: XLang; disabled: boolean }) {
  const t = useT();
  const qc = useQueryClient();
  const sendFn = useServerFn(exchangeSendMessage);
  const [text, setText] = useState("");
  const [rec, setRec] = useState(false);
  const r = useRef<MediaRecorder | null>(null);
  const sentTimes = useRef<number[]>([]);

  const send = useMutation({
    mutationFn: async (row: { content: string; audio_url?: string }) => {
      if (!row.audio_url) {
        const mod = moderateExchangeText(row.content);
        if (!mod.ok) throw new Error(`moderation:${mod.reason}`);
        if (!checkClientMessageRate(sentTimes.current)) throw new Error("moderation:rate_limit");
      }
      const res = await sendFn({
        data: {
          matchId,
          content: row.content,
          ...(row.audio_url ? { audioUrl: row.audio_url } : {}),
        },
      });
      if (!res.ok) throw new Error(`moderation:${res.error ?? "send_failed"}`);
      sentTimes.current.push(Date.now());
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.messages(matchId) }),
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("unsafe_link")) {
        toast.error(t("საეჭვო ან შემოკლებული ბმული დაიბლოკა უსაფრთხოების მიზნით."));
      } else if (msg.includes("scam_or_pii")) {
        toast.error(t("პირადი/ფინანსური მონაცემების გაზიარება ან თაღლითობის მსგავსი ტექსტი დაიბლოკა."));
      } else if (msg.includes("rate_limit")) {
        toast.error(t("ძალიან ბევრი შეტყობინება — ცოტა ხნით შეჩერდი."));
      } else if (msg.includes("harassment") || msg.includes("spam_flood")) {
        toast.error(t("შეტყობინება დაიბლოკა უსაფრთხოების წესებით."));
      } else {
        toast.error(t("შეტყობინება ვერ გაიგზავნა."));
      }
    },
  });
  const record = async () => {
    if (rec) { r.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((x) => x.stop());
        setRec(false);
        if (!chunks.length) return;
        const path = `${matchId}/${crypto.randomUUID()}.webm`;
        const uploadMime = (mr.mimeType || "audio/webm").split(";")[0]?.trim() || "audio/webm";
        const up = await supabase.storage.from("exchange-audio").upload(path, new Blob(chunks, { type: uploadMime }), { contentType: uploadMime });
        if (up.error) { toast.error(t("ხმოვანი შეტყობინება ვერ აიტვირთა.")); return; }
        send.mutate({ content: "", audio_url: path });
      };
      r.current = mr;
      mr.start();
      setRec(true);
      window.setTimeout(() => { if (mr.state === "recording") mr.stop(); }, 60_000);
    } catch { toast.error(t("მიკროფონზე წვდომა არ არის ნებადართული. ჩართე ბრაუზერის პარამეტრებში.")); }
  };
  const submit = () => {
    const c = text.trim();
    if (!c) return;
    const mod = moderateExchangeText(c);
    if (!mod.ok) {
      toast.error(
        mod.reason === "unsafe_link"
          ? t("საეჭვო ან შემოკლებული ბმული დაიბლოკა უსაფრთხოების მიზნით.")
          : mod.reason === "scam_or_pii"
            ? t("პირადი/ფინანსური მონაცემების გაზიარება ან თაღლითობის მსგავსი ტექსტი დაიბლოკა.")
            : t("შეტყობინება დაიბლოკა უსაფრთხოების წესებით."),
      );
      return;
    }
    setText("");
    send.mutate({ content: c });
  };
  if (disabled) return <p className="mt-4 rounded-2xl glass p-3 text-center text-sm text-muted-foreground">{t("ეს დიალოგი დასრულებულია. დაიწყე ახალი სესია გასაგრძელებლად.")}</p>;
  return (
    <form className="sticky bottom-24 z-30 mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-end gap-2 rounded-3xl glass p-2 md:bottom-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Button type="button" size="icon" variant={rec ? "destructive" : "ghost"} className={cn("min-h-11 min-w-11 rounded-full", rec && "animate-pulse-ring")} aria-label={rec ? t("ჩაწერის დასრულება") : t("ხმოვანი შეტყობინება")} onClick={() => void record()}>{rec ? <Square /> : <Mic />}</Button>
      <Textarea dir="auto" rows={1} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} placeholder={t("დაწერე შეტყობინება…")} className="max-h-32 min-h-10 resize-none rounded-2xl border-0 bg-transparent" />
      <PolishButton text={text} native={native} onUse={setText} />
      <Button type="submit" size="icon" disabled={!text.trim()} className="min-h-11 min-w-11 rounded-full bg-gold text-primary-foreground" aria-label={t("გაგზავნა")}><Send className="rtl:-scale-x-100" /></Button>
    </form>
  );
}

function SafetyMenu({
  me,
  partner,
  matchId,
  canEndSession,
  onEndSession,
  onLeave,
  onBlocked,
}: {
  me: string;
  partner: XProfile;
  matchId: string;
  canEndSession: boolean;
  onEndSession: () => void;
  onLeave: () => void;
  onBlocked: () => void;
}) {
  const t = useT();
  const [report, setReport] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [reason, setReason] = useState<string>("rude");
  const [details, setDetails] = useState("");
  const block = async () => {
    const { error } = await supabase.from("exchange_blocks").insert({ blocker_id: me, blocked_id: partner.user_id });
    if (error) { toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")); return; }
    await supabase.from("exchange_matches").update({ status: "declined" }).eq("id", matchId);
    toast.success(t("მომხმარებელი დაიბლოკა"));
    setConfirmBlock(false);
    onBlocked();
  };
  const sendReport = async () => {
    const { error } = await supabase.from("exchange_reports").insert({ reporter_id: me, reported_id: partner.user_id, match_id: matchId, reason, details: details.trim() });
    if (error) {
      toast.error(error.message.includes("rate_limit") ? t("ძალიან ბევრი საჩივარი ბოლო საათში.") : t("ვერ მოხერხდა. სცადე ხელახლა."));
      return;
    }
    toast.success(t("საჩივარი გაიგზავნა. მადლობა!"));
    setReport(false);
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="min-h-11 min-w-11 rounded-full" aria-label={t("უსაფრთხოება")}><MoreVertical /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canEndSession && <DropdownMenuItem onSelect={onEndSession}><Check /> {t("სესიის დასრულება")}</DropdownMenuItem>}
          <DropdownMenuItem onSelect={onLeave}><LogOut /> {t("დიალოგის დატოვება")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setReport(true)}><Flag /> {t("გასაჩივრება")}</DropdownMenuItem>
          <DropdownMenuItem className="text-destructive" onSelect={() => setConfirmBlock(true)}><Ban /> {t("დაბლოკვა")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirmBlock} onOpenChange={setConfirmBlock}>
        <DialogContent className="glass">
          <DialogHeader><DialogTitle>{t("დაბლოკო {name}? ის ვეღარ დაგიკავშირდება.", { name: partner.display_name })}</DialogTitle></DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" className="min-h-11 rounded-full" onClick={() => setConfirmBlock(false)}>{t("გაუქმება")}</Button>
            <Button variant="destructive" className="min-h-11 rounded-full" onClick={() => void block()}>{t("დაბლოკვა")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={report} onOpenChange={setReport}>
        <DialogContent className="glass">
          <DialogHeader><DialogTitle>{t("გასაჩივრება")}</DialogTitle></DialogHeader>
          <div className="flex flex-wrap gap-1.5">{REASONS.map((r) => (
            <button key={r.id} type="button" aria-pressed={reason === r.id} onClick={() => setReason(r.id)} className={cn("min-h-10 rounded-full border px-3 py-1 text-sm", reason === r.id ? "border-primary bg-primary/15" : "border-border text-muted-foreground")}>{t(r.label)}</button>
          ))}</div>
          <Textarea value={details} maxLength={500} onChange={(e) => setDetails(e.target.value)} placeholder={t("დეტალები (არასავალდებულო)")} className="rounded-2xl" />
          <DialogFooter><Button onClick={() => void sendReport()} className="min-h-11 rounded-full bg-gold text-primary-foreground">{t("გაგზავნა")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
