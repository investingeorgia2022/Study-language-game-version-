// Language exchange: data access (Supabase), session timer, unread tracking,
// structured session plans, consent state, private notes/reports, and realtime sync.
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";

export type XLang = "ka" | "en" | "he";
export type XProfile = Tables<"exchange_profiles">;
export type XMatch = Tables<"exchange_matches">;
export type XMessage = Tables<"exchange_messages">;
export type XSession = Tables<"exchange_sessions">;
export type XSessionConsent = Tables<"exchange_session_consents">;
export type XSessionNote = Tables<"exchange_session_notes">;
export type XFeedbackReport = Tables<"exchange_feedback_reports">;
export type XSharedHighlight = Tables<"exchange_shared_highlights">;
export type XAuditEvent = Tables<"exchange_audit_events">;

export type Correction = { original: string; corrected: string; explanation: string; by: string };

export const LANGS: { id: XLang; label: string; flag: string }[] = [
  { id: "ka", label: "ქართული", flag: "🇬🇪" },
  { id: "en", label: "ინგლისური", flag: "🇬🇧" },
  { id: "he", label: "ებრაული", flag: "🇮🇱" },
];
export const langOf = (id: string) => LANGS.find((l) => l.id === id) ?? LANGS[0]!;
export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const INTERESTS: { id: string; label: string }[] = [
  { id: "travel", label: "მოგზაურობა" }, { id: "tech", label: "ტექნოლოგიები" }, { id: "books", label: "ლიტერატურა" },
  { id: "cooking", label: "კულინარია" }, { id: "music", label: "მუსიკა" }, { id: "sport", label: "სპორტი" },
  { id: "movies", label: "კინო" }, { id: "history", label: "ისტორია" }, { id: "nature", label: "ბუნება" },
  { id: "games", label: "თამაშები" }, { id: "art", label: "ხელოვნება" }, { id: "faith", label: "ტრადიციები" },
];
export const interestLabel = (id: string) => INTERESTS.find((i) => i.id === id)?.label ?? id;

/** Partners match when their languages mirror each other (KA→EN with EN→KA). */
export const mirrored = (a: Pick<XProfile, "native_language" | "target_language">, b: Pick<XProfile, "native_language" | "target_language">) =>
  a.native_language === b.target_language && a.target_language === b.native_language;

export const SESSION_MS = 20 * 60_000;
/** 50/50 timer: first half is user 1's native language, second half user 2's. */
export function sessionPhase(startedAt: string | null, now = Date.now(), total = SESSION_MS) {
  if (!startedAt) return { state: "idle" as const, half: 0 as 0 | 1, pct: 0, leftMs: total };
  const el = Math.max(0, now - new Date(startedAt).getTime());
  if (el >= total) return { state: "done" as const, half: 1 as 0 | 1, pct: 100, leftMs: 0 };
  return { state: "running" as const, half: (el < total / 2 ? 0 : 1) as 0 | 1, pct: (el / total) * 100, leftMs: total - el };
}
export const partnerId = (m: XMatch, me: string) => (m.user_1_id === me ? m.user_2_id : m.user_1_id);
export const asCorrection = (c: unknown): Correction | null =>
  c && typeof c === "object" && "corrected" in c ? (c as Correction) : null;

// Unread: the newest message time each chat was opened at, in this browser.
const SEEN = "lv.exchange.seen";
export function seenAt(matchId: string): string { try { return (JSON.parse(localStorage.getItem(SEEN) ?? "{}") as Record<string, string>)[matchId] ?? ""; } catch { return ""; } }
export function markSeen(matchId: string, at: string) {
  try { const all = JSON.parse(localStorage.getItem(SEEN) ?? "{}") as Record<string, string>; if ((all[matchId] ?? "") < at) { all[matchId] = at; localStorage.setItem(SEEN, JSON.stringify(all)); } } catch { /* storage blocked */ }
}

export const qk = {
  me: (uid: string) => ["exchange", "me", uid] as const,
  directory: (uid: string) => ["exchange", "directory", uid] as const,
  matches: (uid: string) => ["exchange", "matches", uid] as const,
  match: (id: string) => ["exchange", "match", id] as const,
  messages: (id: string) => ["exchange", "messages", id] as const,
  session: (matchId: string) => ["exchange", "session", matchId] as const,
  consents: (sessionId: string) => ["exchange", "consents", sessionId] as const,
  notes: (sessionId: string) => ["exchange", "notes", sessionId] as const,
  report: (sessionId: string) => ["exchange", "report", sessionId] as const,
  highlights: (matchId: string) => ["exchange", "highlights", matchId] as const,
};

export async function fetchMe(uid: string) {
  const { data, error } = await supabase.from("exchange_profiles").select("*").eq("user_id", uid).maybeSingle();
  if (error) throw error;
  return data;
}
export async function fetchDirectory(uid: string) {
  const { data, error } = await supabase.from("exchange_profiles").select("*").neq("user_id", uid).order("is_online", { ascending: false }).order("last_active_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data;
}
export type ChatRow = { match: XMatch; partner: XProfile | null; last: XMessage | null; unread: number };
export async function fetchChats(uid: string): Promise<ChatRow[]> {
  const { data: ms, error } = await supabase.from("exchange_matches").select("*").neq("status", "declined").order("last_interaction_at", { ascending: false }).limit(50);
  if (error) throw error;
  if (!ms.length) return [];
  const ids = ms.map((m) => partnerId(m, uid));
  const [{ data: ps }, { data: msgs }] = await Promise.all([
    supabase.from("exchange_profiles").select("*").in("user_id", ids),
    supabase.from("exchange_messages").select("*").in("match_id", ms.map((m) => m.id)).order("created_at", { ascending: false }).limit(500),
  ]);
  return ms
    .map((m) => {
      const partner = ps?.find((p) => p.user_id === partnerId(m, uid)) ?? null;
      const mine = (msgs ?? []).filter((x) => x.match_id === m.id);
      const seen = seenAt(m.id);
      return { match: m, partner, last: mine[0] ?? null, unread: mine.filter((x) => x.sender_id !== uid && x.created_at > seen).length };
    })
    .filter((r) => r.partner); // hidden partner = blocked or out of the age group
}

export async function fetchLatestSession(matchId: string): Promise<XSession | null> {
  const { data, error } = await supabase
    .from("exchange_sessions")
    .select("*")
    .eq("match_id", matchId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchSessionConsents(sessionId: string): Promise<XSessionConsent[]> {
  const { data, error } = await supabase
    .from("exchange_session_consents")
    .select("*")
    .eq("session_id", sessionId);
  if (error) throw error;
  return data ?? [];
}

export async function fetchMySessionNotes(sessionId: string, uid: string): Promise<XSessionNote | null> {
  const { data, error } = await supabase
    .from("exchange_session_notes")
    .select("*")
    .eq("session_id", sessionId)
    .eq("user_id", uid)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchMyFeedbackReport(sessionId: string, uid: string): Promise<XFeedbackReport | null> {
  const { data, error } = await supabase
    .from("exchange_feedback_reports")
    .select("*")
    .eq("session_id", sessionId)
    .eq("owner_id", uid)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchSharedHighlights(matchId: string): Promise<XSharedHighlight[]> {
  const { data, error } = await supabase
    .from("exchange_shared_highlights")
    .select("*")
    .eq("match_id", matchId)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return data ?? [];
}

export async function upsertSessionPlan(input: {
  id?: string | undefined;
  matchId: string;
  createdBy: string;
  topicKey: string;
  topicTitle: string;
  goal: string;
  agenda: Json;
  challengePrompt: string;
  starterQuestions: Json;
  vocabPreview: Json;
  scheduledFor?: string | null | undefined;
  creatorTimezone: string;
  partnerTimezone: string;
  status?: "planned" | "active" | "completed" | "cancelled";
}) {
  if (input.id) {
    const { data, error } = await supabase
      .from("exchange_sessions")
      .update({
        topic_key: input.topicKey,
        topic_title: input.topicTitle,
        goal: input.goal,
        agenda: input.agenda,
        challenge_prompt: input.challengePrompt,
        starter_questions: input.starterQuestions,
        vocab_preview: input.vocabPreview,
        scheduled_for: input.scheduledFor ?? null,
        creator_timezone: input.creatorTimezone,
        partner_timezone: input.partnerTimezone,
        ...(input.status ? { status: input.status } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase
    .from("exchange_sessions")
    .insert({
      match_id: input.matchId,
      created_by: input.createdBy,
      topic_key: input.topicKey,
      topic_title: input.topicTitle,
      goal: input.goal,
      agenda: input.agenda,
      challenge_prompt: input.challengePrompt,
      starter_questions: input.starterQuestions,
      vocab_preview: input.vocabPreview,
      scheduled_for: input.scheduledFor ?? null,
      creator_timezone: input.creatorTimezone,
      partner_timezone: input.partnerTimezone,
      status: input.status ?? "planned",
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function saveSessionConsent(input: {
  sessionId: string;
  userId: string;
  consentStatus: "pending" | "granted" | "declined" | "revoked";
  processText: boolean;
  processVoice: boolean;
}) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("exchange_session_consents")
    .upsert(
      {
        session_id: input.sessionId,
        user_id: input.userId,
        consent_status: input.consentStatus,
        process_text: input.consentStatus === "granted" ? input.processText : false,
        process_voice: input.consentStatus === "granted" ? input.processVoice : false,
        responded_at: now,
        updated_at: now,
      },
      { onConflict: "session_id,user_id" },
    )
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function saveMySessionNotes(input: {
  sessionId: string;
  userId: string;
  prepNotes: string;
  wentWell: string;
  wasHard: string;
  nextGoal: string;
  selfRating: number | null;
}) {
  const { data, error } = await supabase
    .from("exchange_session_notes")
    .upsert(
      {
        session_id: input.sessionId,
        user_id: input.userId,
        prep_notes: input.prepNotes.slice(0, 2000),
        reflection_what_went_well: input.wentWell.slice(0, 1000),
        reflection_was_hard: input.wasHard.slice(0, 1000),
        reflection_next_goal: input.nextGoal.slice(0, 500),
        self_rating: input.selfRating,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "session_id,user_id" },
    )
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/** How often an open chat re-reads its messages, so it stays in sync even when the live connection is down. */
export const MESSAGES_POLL_MS = 3000;
/** Wait before reconnecting a dropped live channel: 1s, 2s, 4s … capped at 30s. */
export const reconnectDelay = (attempt: number) => Math.min(30_000, 1000 * 2 ** Math.max(0, attempt));

type RtChannel = ReturnType<typeof supabase.channel>;
/**
 * Refetch exchange queries when rows change; RLS limits events to the user's own chats.
 * Messages, matches, sessions, and consents use separate isolated channels.
 */
export function useExchangeRealtime(keys: readonly (readonly unknown[])[], matchId?: string, sessionId?: string) {
  const qc = useQueryClient();
  const sig = JSON.stringify(keys);
  useEffect(() => {
    let disposed = false;
    let timer: number | undefined;
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        for (const k of JSON.parse(sig) as unknown[][]) void qc.invalidateQueries({ queryKey: k });
      }, 150);
    };
    const scope = matchId ?? "hub";
    const msgFilter = matchId ? { filter: `match_id=eq.${matchId}` } : {};
    const matchFilter = matchId ? { filter: `id=eq.${matchId}` } : {};
    const builders: Record<string, (ch: RtChannel) => RtChannel> = {
      msg: (ch) =>
        ch
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "exchange_messages", ...msgFilter }, bump)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "exchange_messages", ...msgFilter }, bump),
      match: (ch) => ch.on("postgres_changes", { event: "*", schema: "public", table: "exchange_matches", ...matchFilter }, bump),
    };
    if (matchId) {
      builders["session"] = (ch) =>
        ch.on("postgres_changes", { event: "*", schema: "public", table: "exchange_sessions", filter: `match_id=eq.${matchId}` }, bump);
    }
    if (sessionId) {
      builders["consent"] = (ch) =>
        ch.on("postgres_changes", { event: "*", schema: "public", table: "exchange_session_consents", filter: `session_id=eq.${sessionId}` }, bump);
    }
    const live = new Map<string, RtChannel>();
    const retry = new Map<string, number>();
    const open = (kind: string, attempt: number, joinedBefore: boolean) => {
      if (disposed) return;
      const build = builders[kind];
      if (!build) return;
      let dead = false;
      let joined = joinedBefore;
      const ch = build(supabase.channel(`xchg-${kind}-${scope}-${Math.random().toString(36).slice(2)}`));
      live.set(kind, ch);
      ch.subscribe((status) => {
        if (disposed || dead) return;
        if (status === "SUBSCRIBED") {
          attempt = 0;
          if (joined) bump();
          joined = true;
          return;
        }
        dead = true;
        live.delete(kind);
        void supabase.removeChannel(ch);
        retry.set(kind, window.setTimeout(() => open(kind, attempt + 1, joined), reconnectDelay(attempt)));
      });
    };
    for (const kind of Object.keys(builders)) open(kind, 0, false);
    const wake = () => { if (document.visibilityState === "visible") bump(); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      for (const id of retry.values()) window.clearTimeout(id);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      for (const ch of live.values()) void supabase.removeChannel(ch);
    };
  }, [qc, sig, matchId, sessionId]);
}

export type DiffPart = { text: string; kind: "same" | "del" | "add" };
/** Word-level diff (LCS) between an original message and its correction. */
export function wordDiff(a: string, b: string): DiffPart[] {
  const x = a.split(/(\s+)/).filter(Boolean), y = b.split(/(\s+)/).filter(Boolean);
  const L = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i]![j] = x[i] === y[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const out: DiffPart[] = [];
  const push = (text: string, kind: DiffPart["kind"]) => { const last = out[out.length - 1]; if (last?.kind === kind) last.text += text; else out.push({ text, kind }); };
  let i = 0, j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) { push(x[i]!, "same"); i++; j++; }
    else if (L[i + 1]![j]! >= L[i]![j + 1]!) push(x[i++]!, "del");
    else push(y[j++]!, "add");
  }
  while (i < x.length) push(x[i++]!, "del");
  while (j < y.length) push(y[j++]!, "add");
  return out;
}
/** Language spoken in the current half: user 1's native first, then user 2's. */
export const activeLang = (half: 0 | 1, p1: XLang, p2: XLang) => (half === 0 ? p1 : p2);

export async function fetchRatings(ids: string[]) {
  if (!ids.length) return new Map<string, { avg: number; n: number }>();
  const { data } = await supabase.rpc("exchange_ratings", { _ids: ids });
  return new Map((data ?? []).map((r) => [r.user_id, { avg: Number(r.avg_rating), n: Number(r.reviews) }]));
}
