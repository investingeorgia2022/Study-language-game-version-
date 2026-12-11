import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Pencil, Radar, Star, Users, Zap } from "lucide-react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dropdown } from "@/components/lv/Dropdown";
import { ExchangeGate } from "@/components/lv/exchange/ExchangeGate";
import { supabase } from "@/integrations/supabase/client";
import { useT, useUiLang } from "@/lib/i18n";
import { detectBrowserTimeZone } from "@/lib/exchange-loop";
import { cn } from "@/lib/utils";
import {
  fetchChats, fetchDirectory, fetchMe, fetchRatings, INTERESTS, langOf, LANGS, LEVELS, mirrored, partnerId, qk,
  useExchangeRealtime, type XLang, type XProfile,
} from "@/lib/exchange";

const TABS = ["match", "browse", "chats"] as const;
export const Route = createFileRoute("/exchange/")({
  validateSearch: zodValidator(z.object({ tab: fallback(z.string(), "match").default("match") })),
  head: () => ({ meta: [{ title: "ენობრივი გაცვლა — LinguaVision" }, { name: "description", content: "იპოვე მეწყვილე ენის გასაცვლელად: ქართული, ინგლისური, ებრაული." }, { property: "og:title", content: "Language exchange — LinguaVision" }, { property: "og:description", content: "Find a partner to practise Hebrew, Georgian and English." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ExchangePage,
});

function ExchangePage() {
  return <ExchangeGate>{(user, minor) => <Hub user={user} minor={minor} />}</ExchangeGate>;
}

function Hub({ user, minor }: { user: User; minor: boolean }) {
  const t = useT();
  const { lang: ui } = useUiLang();
  const { tab: raw } = Route.useSearch();
  const tab = (TABS as readonly string[]).includes(raw) ? (raw as (typeof TABS)[number]) : "match";
  const nav = Route.useNavigate();
  const me = useQuery({ queryKey: qk.me(user.id), queryFn: () => fetchMe(user.id) });
  const [editing, setEditing] = useState(false);
  useExchangeRealtime([qk.matches(user.id)]);

  // Presence: online while this page is open.
  useEffect(() => {
    if (!me.data) return;
    void supabase.from("exchange_profiles").update({ is_online: true, last_active_at: new Date().toISOString() }).eq("user_id", user.id);
    return () => { void supabase.from("exchange_profiles").update({ is_online: false }).eq("user_id", user.id); };
  }, [me.data?.id, user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (me.isPending) return <main className="min-h-[60vh]" aria-busy="true" />;
  const profile = me.data;
  const tabs = [
    { id: "match", label: t("სწრაფი შერჩევა"), icon: Zap },
    { id: "browse", label: t("პარტნიორები"), icon: Users },
    { id: "chats", label: t("დიალოგები"), icon: MessageCircle },
  ] as const;

  return (
    <main className="mx-auto max-w-5xl px-4 pb-28 pt-8 md:pb-12">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{t("ტანდემი")}</p>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{ui === "ka" ? <>{t("ენობრივი")} <span className="text-gold">{t("გაცვლა")}</span></> : t("ენობრივი გაცვლა")}</h1>
        </div>
        {profile && !editing && <Button variant="outline" className="rounded-full" onClick={() => setEditing(true)}><Pencil /> <span className="hidden sm:inline">{t("პროფილი")}</span></Button>}
      </header>

      {!profile || editing ? (
        <ProfileEditor user={user} minor={minor} profile={profile ?? null} onDone={() => setEditing(false)} />
      ) : (
        <>
          <MyCard p={profile} />
          <div role="tablist" className="mt-6 grid grid-cols-3 gap-1 rounded-full glass p-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => void nav({ search: { tab: id }, replace: true })}
                className={cn("flex min-w-0 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-sm transition-all", tab === id ? "bg-gold text-primary-foreground shadow-glow" : "text-muted-foreground hover:text-foreground")}>
                <Icon className="h-4 w-4 shrink-0" /><span className="truncate">{label}</span>
              </button>
            ))}
          </div>
          <div className="mt-6">
            {tab === "match" && <QuickMatch />}
            {tab === "browse" && <Browse user={user} me={profile} />}
            {tab === "chats" && <Chats user={user} />}
          </div>
        </>
      )}
    </main>
  );
}

function MyCard({ p }: { p: XProfile }) {
  const t = useT();
  return (
    <section className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-3xl glass p-5">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gold font-display text-2xl font-bold text-primary-foreground shadow-glow">{p.display_name.slice(0, 1)}</span>
      <div className="min-w-0">
        <p className="truncate font-display text-lg font-semibold">{p.display_name}</p>
        <p className="text-sm text-muted-foreground">{langOf(p.native_language).flag} {t(langOf(p.native_language).label)} <span className="inline-block rtl:rotate-180">→</span> {langOf(p.target_language).flag} {t(langOf(p.target_language).label)} · {p.level}{p.timezone ? ` · ${p.timezone}` : ""}</p>
        {(p.availability_note || !p.accepts_unsolicited) && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {p.availability_note ? p.availability_note : ""}{p.availability_note && !p.accepts_unsolicited ? " · " : ""}{!p.accepts_unsolicited ? t("ახალ მოთხოვნებს არ იღებს") : ""}
          </p>
        )}
      </div>
    </section>
  );
}

function ProfileEditor({ user, minor, profile, onDone }: { user: User; minor: boolean; profile: XProfile | null; onDone: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [name, setName] = useState(profile?.display_name ?? (user.user_metadata["full_name"] as string | undefined)?.slice(0, 40) ?? "");
  const [native, setNative] = useState<XLang>((profile?.native_language as XLang) ?? "ka");
  const [target, setTarget] = useState<XLang>((profile?.target_language as XLang) ?? "en");
  const [lvl, setLvl] = useState(profile?.level ?? "A1");
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [timezone, setTimezone] = useState(profile?.timezone ?? detectBrowserTimeZone());
  const [availabilityNote, setAvailabilityNote] = useState(profile?.availability_note ?? "");
  const [acceptsUnsolicited, setAcceptsUnsolicited] = useState(profile?.accepts_unsolicited ?? true);
  const save = useMutation({
    mutationFn: async () => {
      const row = {
        display_name: name.trim(),
        native_language: native,
        target_language: target,
        level: lvl,
        interests,
        bio: bio.trim(),
        timezone: timezone.trim() || detectBrowserTimeZone(),
        availability_note: availabilityNote.trim(),
        accepts_unsolicited: acceptsUnsolicited,
      };
      const r = profile
        ? await supabase.from("exchange_profiles").update(row).eq("user_id", user.id)
        : await supabase.from("exchange_profiles").insert({ ...row, user_id: user.id, is_minor: minor });
      if (r.error) throw r.error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: qk.me(user.id) }); toast.success(t("პროფილი შენახულია")); onDone(); },
    onError: () => toast.error(t("შენახვა ვერ მოხერხდა. სცადე ხელახლა.")),
  });
  const valid = name.trim().length > 0 && native !== target;
  const Pick = ({ value, set, label }: { value: XLang; set: (l: XLang) => void; label: string }) => (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-3 gap-2">
        {LANGS.map((l) => (
          <button key={l.id} type="button" aria-pressed={value === l.id} onClick={() => set(l.id)}
            className={cn("min-h-11 rounded-2xl border px-2 py-2.5 text-sm transition-all", value === l.id ? "border-transparent bg-gold text-primary-foreground shadow-glow" : "border-border bg-secondary/60 hover:bg-secondary")}>
            <span className="mr-1">{l.flag}</span>{t(l.label)}
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <form className="mt-6 space-y-6 rounded-3xl glass p-6" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
      <h2 className="font-display text-2xl font-semibold">{profile ? t("პროფილის რედაქტირება") : t("შექმენი გაცვლის პროფილი")}</h2>
      <label className="block"><span className="mb-2 block text-sm font-medium">{t("სახელი")}</span>
        <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="rounded-2xl" /></label>
      <Pick value={native} set={setNative} label={t("მშობლიური ენა")} />
      <Pick value={target} set={setTarget} label={t("ენა, რომელსაც ვსწავლობ")} />
      {native === target && <p className="text-sm text-destructive">{t("ენები განსხვავებული უნდა იყოს.")}</p>}
      <fieldset><legend className="mb-2 text-sm font-medium">{t("ცოდნის დონე")}</legend>
        <div className="grid grid-cols-6 gap-2">{LEVELS.map((l) => (
          <button key={l} type="button" aria-pressed={lvl === l} onClick={() => setLvl(l)} className={cn("min-h-11 rounded-xl py-2 text-sm font-semibold", lvl === l ? "bg-gold text-primary-foreground shadow-glow" : "bg-secondary/60 hover:bg-secondary")}>{l}</button>
        ))}</div>
      </fieldset>
      <fieldset><legend className="mb-2 text-sm font-medium">{t("ინტერესები")}</legend>
        <div className="flex flex-wrap gap-2">{INTERESTS.map((i) => {
          const on = interests.includes(i.id);
          return <button key={i.id} type="button" aria-pressed={on} onClick={() => setInterests(on ? interests.filter((x) => x !== i.id) : [...interests, i.id])}
            className={cn("min-h-11 rounded-full border px-3 py-1.5 text-sm", on ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>{t(i.label)}</button>;
        })}</div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="mb-2 block text-sm font-medium">{t("დროის სარტყელი")}</span>
          <Input value={timezone} maxLength={64} onChange={(e) => setTimezone(e.target.value)} className="rounded-2xl" /></label>
        <label className="block"><span className="mb-2 block text-sm font-medium">{t("ხელმისაწვდომობის შენიშვნა")}</span>
          <Input value={availabilityNote} maxLength={120} onChange={(e) => setAvailabilityNote(e.target.value)} placeholder={t("მაგ.: საღამოობით 19:00–21:00")} className="rounded-2xl" /></label>
      </div>
      <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-secondary/40 p-3 text-sm">
        <span>{t("ახალი პარტნიორების მოთხოვნების მიღება")}</span>
        <Switch checked={acceptsUnsolicited} onCheckedChange={setAcceptsUnsolicited} />
      </label>
      <label className="block"><span className="mb-2 block text-sm font-medium">{t("მოკლე ბიო")}</span>
        <Textarea value={bio} maxLength={300} onChange={(e) => setBio(e.target.value)} className="rounded-2xl" placeholder={t("რამდენიმე სიტყვა შენ შესახებ")} />
        <span className="mt-1 block text-end text-xs text-muted-foreground tabular-nums">{bio.length}/300</span></label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!valid || save.isPending} className="min-h-11 rounded-full bg-gold px-6 text-primary-foreground shadow-glow">{t("შენახვა")}</Button>
        {profile && <Button type="button" variant="ghost" className="min-h-11 rounded-full" onClick={onDone}>{t("გაუქმება")}</Button>}
      </div>
    </form>
  );
}

function QuickMatch() {
  const t = useT();
  const navigate = useNavigate();
  const [state, setState] = useState<"idle" | "search" | "none">("idle");
  const go = async () => {
    setState("search");
    const [r] = await Promise.all([supabase.rpc("exchange_quick_match"), new Promise((ok) => setTimeout(ok, 1800))]);
    if (r.error) { toast.error(t("ძიება ვერ მოხერხდა. სცადე ხელახლა.")); setState("idle"); return; }
    if (!r.data) { setState("none"); return; }
    void navigate({ to: "/exchange/$matchId", params: { matchId: r.data } });
  };
  const searching = state === "search";
  return (
    <section className="grid place-items-center rounded-[2rem] glass px-6 py-10 text-center">
      <div className="relative grid h-56 w-56 place-items-center" aria-hidden>
        {[0, 1, 2].map((i) => <span key={i} className={cn("absolute inset-0 rounded-full border border-primary/40", searching && "animate-radar")} style={{ animationDelay: `${i * 0.6}s`, transform: searching ? undefined : `scale(${0.45 + i * 0.27})` }} />)}
        {searching && <span className="absolute inset-0 animate-spin rounded-full [animation-duration:2.4s] [background:conic-gradient(from_0deg,transparent_70%,color-mix(in_oklab,var(--primary)_45%,transparent))]" />}
        <span className="relative grid h-20 w-20 place-items-center rounded-full bg-gold text-primary-foreground shadow-glow"><Radar className="h-9 w-9" /></span>
      </div>
      <h2 className="mt-4 font-display text-2xl font-semibold">{searching ? t("ვეძებთ მეწყვილეს…") : t("იპოვე მეწყვილე ახლავე")}</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{state === "none" ? t("ახლა შესაფერისი მეწყვილე ვერ მოიძებნა. სცადე მოგვიანებით ან დაათვალიერე კატალოგი.") : t("ვეძებთ ადამიანს, რომელიც შენს ენას სწავლობს და შენ მისას ისწავლი.")}</p>
      <Button size="lg" disabled={searching} onClick={() => void go()} className="mt-6 rounded-full bg-gold px-8 text-primary-foreground shadow-glow"><Zap /> {t("დაწყება")}</Button>
    </section>
  );
}

function Browse({ user, me }: { user: User; me: XProfile }) {
  const t = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const dir = useQuery({ queryKey: qk.directory(user.id), queryFn: () => fetchDirectory(user.id) });
  const ids = (dir.data ?? []).map((p) => p.user_id);
  const ratings = useQuery({ queryKey: ["exchange", "ratings", ids], queryFn: () => fetchRatings(ids), enabled: ids.length > 0 });
  const chats = useQuery({ queryKey: qk.matches(user.id), queryFn: () => fetchChats(user.id) });
  const [lang, setLang] = useState<string>("mine");
  const [lvl, setLvl] = useState<string>("all");
  const [shared, setShared] = useState(false);
  const list = useMemo(() => (dir.data ?? []).filter((p) =>
    (lang === "mine" ? mirrored(me, p) : lang === "all" || p.native_language === lang) &&
    (lvl === "all" || p.level === lvl) &&
    (!shared || p.interests.some((i) => me.interests.includes(i)))), [dir.data, lang, lvl, shared, me]);
  const write = useMutation({
    mutationFn: async (p: XProfile) => {
      const existing = chats.data?.find((c) => partnerId(c.match, user.id) === p.user_id && c.match.status !== "completed");
      if (existing) return existing.match.id;
      const { data, error } = await supabase.from("exchange_matches").insert({ user_1_id: user.id, user_2_id: p.user_id, status: "pending" }).select("id").single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (id) => { void qc.invalidateQueries({ queryKey: qk.matches(user.id) }); void navigate({ to: "/exchange/$matchId", params: { matchId: id } }); },
    onError: () => toast.error(t("ამ პარტნიორთან დაკავშირება ახლა ვერ ხერხდება.")),
  });
  const sel = "h-10 rounded-full border border-border bg-secondary/60 px-3.5 text-sm";
  return (
    <section>
      <div className="flex flex-wrap items-center gap-2">
        <Dropdown
          label={t("სამიზნე ენა")}
          value={lang}
          onChange={setLang}
          className={sel}
          options={[
            { value: "mine", label: t("სარკისებური ენები") },
            { value: "all", label: t("ყველა ენა") },
            ...LANGS.map((l) => ({ value: l.id, label: `${l.flag} ${t(l.label)}` })),
          ]}
        />
        <Dropdown
          label={t("დონე")}
          value={lvl}
          onChange={setLvl}
          className={sel}
          options={[
            { value: "all", label: t("ყველა დონე") },
            ...LEVELS.map((l) => ({ value: l, label: l })),
          ]}
        />
        <button type="button" aria-pressed={shared} onClick={() => setShared(!shared)} className={cn(sel, shared && "border-primary bg-primary/15")}>{t("საერთო ინტერესები")}</button>
      </div>
      {dir.isPending ? <p className="mt-6 text-sm text-muted-foreground">{t("იტვირთება…")}</p> : list.length === 0 ? (
        <p className="mt-6 rounded-3xl glass p-6 text-center text-muted-foreground">{t("ამ ფილტრებით პარტნიორი ვერ მოიძებნა.")}</p>
      ) : (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => {
            const r = ratings.data?.get(p.user_id);
            const hasActiveChat = Boolean(chats.data?.some((c) => partnerId(c.match, user.id) === p.user_id && c.match.status !== "completed"));
            const contactBlockedByPref = p.accepts_unsolicited === false && !hasActiveChat;
            return (
              <li key={p.id} className="flex flex-col rounded-3xl glass p-5">
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                  <span className="relative grid h-11 w-11 place-items-center rounded-2xl bg-secondary font-display text-lg font-bold">{p.display_name.slice(0, 1)}
                    {p.is_online && <span title={t("ონლაინ")} className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-background bg-verified" />}</span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p.is_online ? t("ონლაინ") : t("არ არის ონლაინ")}
                      {p.timezone ? ` · ${p.timezone}` : ""}
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 text-sm"><Star className="h-4 w-4 fill-primary text-primary" />{r ? `${r.avg.toFixed(1)} (${r.n})` : "—"}</span>
                </div>
                <p className="mt-3 text-sm">{langOf(p.native_language).flag} {t(langOf(p.native_language).label)} <span className="inline-block rtl:rotate-180">→</span> {langOf(p.target_language).flag} {t(langOf(p.target_language).label)} <span className="ms-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">{p.level}</span></p>
                {p.availability_note && <p className="mt-1 text-xs text-muted-foreground">{p.availability_note}</p>}
                {p.bio && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{p.bio}</p>}
                <div className="mt-3 flex flex-wrap gap-1.5">{p.interests.map((i) => (
                  <span key={i} className={cn("rounded-full px-2.5 py-0.5 text-xs", me.interests.includes(i) ? "bg-primary/20 text-foreground" : "bg-secondary text-muted-foreground")}>{t(INTERESTS.find((x) => x.id === i)?.label ?? i)}</span>
                ))}</div>
                <Button disabled={write.isPending || contactBlockedByPref} onClick={() => write.mutate(p)} className="mt-4 min-h-11 w-full rounded-full bg-gold text-primary-foreground">
                  <MessageCircle /> {contactBlockedByPref ? t("ახალ მოთხოვნებს არ იღებს") : t("მიწერე")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Chats({ user }: { user: User }) {
  const t = useT();
  const q = useQuery({ queryKey: qk.matches(user.id), queryFn: () => fetchChats(user.id) });
  if (q.isPending) return <p className="text-sm text-muted-foreground">{t("იტვირთება…")}</p>;
  if (!q.data?.length) return <p className="rounded-3xl glass p-6 text-center text-muted-foreground">{t("ჯერ დიალოგები არ გაქვს. დაიწყე სწრაფი შერჩევით.")}</p>;
  const status: Record<string, string> = { pending: t("მოლოდინში"), active: t("აქტიური"), completed: t("დასრულებული") };
  return (
    <ul className="space-y-2">
      {q.data.map(({ match, partner, last, unread }) => (
        <li key={match.id}>
          <Link to="/exchange/$matchId" params={{ matchId: match.id }} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-3xl glass p-4 transition-colors hover:bg-secondary/40">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-secondary font-display text-lg font-bold">{partner?.display_name.slice(0, 1)}</span>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{partner?.display_name}</span>
              <span className={cn("block truncate text-sm", unread ? "text-foreground" : "text-muted-foreground")}>{last ? (last.audio_url && !last.content ? `🎤 ${t("ხმოვანი შეტყობინება")}` : last.content) : status[match.status]}</span>
            </span>
            {unread > 0 ? <span className="grid h-6 min-w-6 place-items-center rounded-full bg-gold px-1.5 text-xs font-bold text-primary-foreground tabular-nums" aria-label={t("წაუკითხავი: {n}", { n: unread })}>{unread}</span>
              : <span className="text-xs text-muted-foreground">{status[match.status]}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
