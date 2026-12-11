// Human + AI Learning Loop panels inside /exchange/$matchId:
// 1. Before-session shared prep card + private learner notes & role-play warm-up
// 2. Consent-first AI privacy control bar (per-participant status, non-recording fallback)
// 3. Post-session self-reflection, grounded AI report (facts vs AI), explicit highlight sharing,
//    and learner-confirmed integration into Vocabulary, Practice, AI Teacher, and Language Intelligence.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  MessageSquareHeart,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  fetchMyFeedbackReport,
  fetchMySessionNotes,
  fetchSharedHighlights,
  langOf,
  qk,
  saveMySessionNotes,
  saveSessionConsent,
  upsertSessionPlan,
  type XLang,
  type XMatch,
  type XMessage,
  type XProfile,
  type XSession,
  type XSessionConsent,
} from "@/lib/exchange";
import {
  buildSelfReflectionReport,
  computeExchangeSkillProgress,
  detectBrowserTimeZone,
  evaluateSessionAiConsent,
  formatTimeInZone,
  RETENTION_DISCLOSURE_KA,
  SELF_REFLECTION_PROMPTS,
  suggestTopicsForPair,
  type ConsentEvaluation,
  type ConsentStatus,
  type PostSessionReportPayload,
  type VocabPreviewItem,
} from "@/lib/exchange-loop";
import { exchangeGenerateSessionFeedback, exchangePrepRoleplay } from "@/lib/exchange.functions";
import { sendScene } from "@/lib/handoff";
import { useT } from "@/lib/i18n";
import { recordLearningEvent, useLearningEvents } from "@/lib/intelligence";
import { cn } from "@/lib/utils";
import { keyOf } from "@/lib/translation-service";
import { addWord, hasWord } from "@/lib/vocab";

export function useMatchConsentState(match: XMatch, session: XSession | null, consents: XSessionConsent[]) {
  return useMemo<ConsentEvaluation>(() => {
    if (!session) {
      return {
        allowed: false,
        reason: "awaiting_partner",
        consentedUserIds: [],
        missingUserIds: [match.user_1_id, match.user_2_id],
        declinedUserIds: [],
      };
    }
    return evaluateSessionAiConsent({
      participantIds: [match.user_1_id, match.user_2_id],
      consents: consents.map((c) => ({
        session_id: c.session_id,
        user_id: c.user_id,
        consent_status: c.consent_status as ConsentStatus,
        process_text: c.process_text,
        process_voice: c.process_voice,
      })),
      requireText: true,
      requireVoice: false,
    });
  }, [match.user_1_id, match.user_2_id, session, consents]);
}

export function SessionPrepCard({
  match,
  me,
  partner,
  session,
}: {
  match: XMatch;
  me: XProfile;
  partner: XProfile;
  session: XSession | null;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(!session || session.status === "planned");
  const [prepOpen, setPrepOpen] = useState(false);

  const suggestions = useMemo(
    () =>
      suggestTopicsForPair({
        myNative: me.native_language as XLang,
        myTarget: me.target_language as XLang,
        myInterests: me.interests,
        partnerInterests: partner.interests,
        level: me.level,
      }),
    [me.native_language, me.target_language, me.interests, partner.interests, me.level],
  );

  const defaultTopic = suggestions[0]!;
  const [topicKey, setTopicKey] = useState(session?.topic_key || defaultTopic.key);
  const [topicTitle, setTopicTitle] = useState(session?.topic_title || t(defaultTopic.titleKey));
  const [goal, setGoal] = useState(session?.goal || t(defaultTopic.goalKey));
  const [challenge, setChallenge] = useState(session?.challenge_prompt || t(defaultTopic.challengeKey));
  const [scheduledFor, setScheduledFor] = useState(
    session?.scheduled_for ? session.scheduled_for.slice(0, 16) : "",
  );
  const [savedVocabKeys, setSavedVocabKeys] = useState<string[]>([]);

  useEffect(() => {
    if (!session) return;
    setTopicKey(session.topic_key);
    setTopicTitle(session.topic_title);
    setGoal(session.goal);
    setChallenge(session.challenge_prompt);
    setScheduledFor(session.scheduled_for ? session.scheduled_for.slice(0, 16) : "");
  }, [session?.id, session?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const myTz = me.timezone || detectBrowserTimeZone();
  const partnerTz = partner.timezone || "UTC";

  const activeSuggestion = useMemo(
    () => suggestions.find((s) => s.key === topicKey) ?? defaultTopic,
    [suggestions, topicKey, defaultTopic],
  );

  const vocabPreview: VocabPreviewItem[] = useMemo(() => {
    if (Array.isArray(session?.vocab_preview) && session.vocab_preview.length > 0) {
      return session.vocab_preview as unknown as VocabPreviewItem[];
    }
    return activeSuggestion.vocab;
  }, [session?.vocab_preview, activeSuggestion.vocab]);

  const starters = useMemo(() => {
    if (Array.isArray(session?.starter_questions) && session.starter_questions.length > 0) {
      return session.starter_questions as unknown as string[];
    }
    return activeSuggestion.starters[me.target_language as XLang] ?? [];
  }, [session?.starter_questions, activeSuggestion.starters, me.target_language]);

  const agenda = useMemo(() => {
    if (Array.isArray(session?.agenda) && session.agenda.length > 0) {
      return session.agenda as unknown as { id: string; label: string; minutes: number }[];
    }
    return activeSuggestion.agenda.map((a) => ({ ...a, label: t(a.label) }));
  }, [session?.agenda, activeSuggestion.agenda, t]);

  const savePlan = useMutation({
    mutationFn: async (nextStatus?: "planned" | "active" | "completed" | "cancelled") => {
      const scheduledIso = scheduledFor ? new Date(scheduledFor).toISOString() : null;
      return upsertSessionPlan({
        id: session?.id,
        matchId: match.id,
        createdBy: me.user_id,
        topicKey,
        topicTitle: topicTitle.trim() || t("თავისუფალი საუბარი"),
        goal: goal.trim(),
        agenda: agenda as unknown as Json,
        challengePrompt: challenge.trim(),
        starterQuestions: starters as unknown as Json,
        vocabPreview: vocabPreview as unknown as Json,
        scheduledFor: scheduledIso,
        creatorTimezone: myTz,
        partnerTimezone: partnerTz,
        status: nextStatus ?? ((session?.status as "planned" | "active" | "completed" | "cancelled") || "planned"),
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.session(match.id) });
      toast.success(t("სესიის გეგმა შენახულია"));
    },
    onError: () => toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")),
  });

  const optOutStructured = () => {
    setTopicKey("free");
    setTopicTitle(t("თავისუფალი საუბარი (სავალდებულო თემის გარეშე)"));
    setGoal("");
    setChallenge("");
  };

  const handleSavePreviewWord = (v: VocabPreviewItem) => {
    const native = me.native_language as XLang;
    const id = keyOf(v.word, v.lang, native);
    if (hasWord(id)) {
      toast.info(t("ეს სიტყვა უკვე გაქვს ლექსიკონში"));
      return;
    }
    const added = addWord({
      id,
      word: v.word,
      meaning: t(v.meaning),
      src: v.lang,
      target: native,
      source: "dictionary",
      note: v.note ?? "",
    });
    if (added) {
      setSavedVocabKeys((prev) => [...prev, v.word]);
      toast.success(t("სიტყვა შენახულია პირად ლექსიკონში"));
    }
  };

  // Private prep notes & AI Role-play warm-up (STRICTLY PRIVATE TO THIS USER)
  const notesQ = useQuery({
    queryKey: qk.notes(session?.id ?? "none"),
    enabled: Boolean(session?.id),
    queryFn: () => fetchMySessionNotes(session!.id, me.user_id),
  });
  const [prepNote, setPrepNote] = useState("");
  useEffect(() => {
    if (notesQ.data) setPrepNote(notesQ.data.prep_notes);
  }, [notesQ.data?.prep_notes]); // eslint-disable-line react-hooks/exhaustive-deps

  const savePrepNote = useMutation({
    mutationFn: async () => {
      if (!session?.id) return;
      return saveMySessionNotes({
        sessionId: session.id,
        userId: me.user_id,
        prepNotes: prepNote,
        wentWell: notesQ.data?.reflection_what_went_well ?? "",
        wasHard: notesQ.data?.reflection_was_hard ?? "",
        nextGoal: notesQ.data?.reflection_next_goal ?? "",
        selfRating: notesQ.data?.self_rating ?? null,
      });
    },
    onSuccess: () => {
      if (session?.id) void qc.invalidateQueries({ queryKey: qk.notes(session.id) });
      toast.success(t("პირადი ჩანიშვნა შენახულია"));
    },
    onError: () => toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")),
  });

  const roleplayFn = useServerFn(exchangePrepRoleplay);
  const [draftLine, setDraftLine] = useState("");
  const roleplay = useMutation({
    mutationFn: () =>
      roleplayFn({
        data: {
          topicTitle: topicTitle || t("ყოველდღიური საუბარი"),
          goal: goal || t("დიალოგი"),
          nativeLang: me.native_language as XLang,
          targetLang: me.target_language as XLang,
          level: (me.level as "A1" | "A2" | "B1" | "B2" | "C1" | "C2") || "A1",
          userDraft: draftLine.trim(),
        },
      }),
  });

  const statusLabels: Record<string, string> = {
    planned: t("დაგეგმილი"),
    active: t("აქტიური"),
    completed: t("დასრულებული"),
    cancelled: t("გაუქმებული"),
  };

  return (
    <section className="mt-4 rounded-3xl glass p-4" aria-label={t("სესიის მომზადება და თემა")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-medium text-primary">
              <BookOpen className="h-3.5 w-3.5" /> {t("საერთო გეგმა · ორივე ხედავს")}
            </span>
            <span>·</span>
            <span>{statusLabels[session?.status ?? "planned"]}</span>
            {partner.availability_note && (
              <>
                <span>·</span>
                <span>{partner.availability_note}</span>
              </>
            )}
          </div>
          <h2 className="mt-1 truncate font-display text-lg font-semibold" dir="auto">
            {session?.topic_title || topicTitle}
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 rounded-full px-3"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          <span className="ms-1">{open ? t("დამალვა") : t("გეგმის ნახვა")}</span>
        </Button>
      </div>

      {open && (
        <div className="mt-4 space-y-4 border-t border-border/60 pt-4">
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={topicKey === s.key}
                onClick={() => {
                  setTopicKey(s.key);
                  setTopicTitle(t(s.titleKey));
                  setGoal(t(s.goalKey));
                  setChallenge(t(s.challengeKey));
                }}
                className={cn(
                  "min-h-11 rounded-2xl border px-3 py-1.5 text-start text-xs font-medium transition-colors",
                  topicKey === s.key
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground",
                )}
              >
                {t(s.titleKey)}
              </button>
            ))}
            <button
              type="button"
              onClick={optOutStructured}
              className={cn(
                "min-h-11 rounded-2xl border px-3 py-1.5 text-xs",
                topicKey === "free" ? "border-primary bg-primary/15" : "border-border text-muted-foreground",
              )}
            >
              {t("თემის შეცვლა / თავისუფალი საუბარი")}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium">
              {t("შეთანხმებული თემა")}
              <Input
                dir="auto"
                value={topicTitle}
                maxLength={160}
                onChange={(e) => setTopicTitle(e.target.value)}
                className="mt-1 rounded-2xl"
              />
            </label>
            <label className="block text-xs font-medium">
              {t("სესიის მიზანი")}
              <Input
                dir="auto"
                value={goal}
                maxLength={240}
                onChange={(e) => setGoal(e.target.value)}
                className="mt-1 rounded-2xl"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium">
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" /> {t("დაგეგმილი დრო (არასავალდებულო)")}
              </span>
              <Input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="mt-1 rounded-2xl"
              />
            </label>
            <div className="rounded-2xl bg-secondary/40 p-3 text-xs text-muted-foreground">
              <p className="flex items-center gap-1 font-medium text-foreground">
                <Clock className="h-3.5 w-3.5" /> {t("დროის სარტყლები")}
              </p>
              <p className="mt-1">
                {t("შენი დრო")} ({myTz}): {scheduledFor ? formatTimeInZone(scheduledFor, myTz) : formatTimeInZone(new Date(), myTz)}
              </p>
              <p>
                {partner.display_name} ({partnerTz}):{" "}
                {scheduledFor ? formatTimeInZone(scheduledFor, partnerTz) : formatTimeInZone(new Date(), partnerTz)}
              </p>
            </div>
          </div>

          {challenge && (
            <p className="rounded-2xl bg-primary/10 px-3 py-2 text-xs">
              <span className="font-semibold">{t("დონის შესაფერისი გამოწვევა:")}</span>{" "}
              <span dir="auto">{challenge}</span>
            </p>
          )}

          {agenda.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t("საერთო დღის წესრიგი")}</p>
              <ol className="mt-1.5 grid gap-2 sm:grid-cols-3">
                {agenda.map((step, i) => (
                  <li key={step.id} className="rounded-2xl bg-secondary/40 p-2.5 text-xs">
                    <span className="font-semibold tabular-nums">{i + 1}. {step.minutes} {t("წთ")}</span>
                    <p className="mt-0.5 text-muted-foreground" dir="auto">{step.label}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {starters.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t("საწყისი კითხვები")}</p>
              <ul className="mt-1 space-y-1 text-sm">
                {starters.map((q) => (
                  <li key={q} dir="auto" className="rounded-xl bg-secondary/30 px-3 py-1.5">
                    “{q}”
                  </li>
                ))}
              </ul>
            </div>
          )}

          {vocabPreview.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t("სასარგებლო ლექსიკის გადახედვა")}</p>
              <ul className="mt-1.5 grid gap-2 sm:grid-cols-2">
                {vocabPreview.map((v) => {
                  const saved = savedVocabKeys.includes(v.word) || hasWord(keyOf(v.word, v.lang, me.native_language as XLang));
                  return (
                    <li
                      key={`${v.lang}-${v.word}`}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-secondary/40 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold" dir="auto">
                          {v.word} {v.note ? `(${v.note})` : ""}
                        </p>
                        <p className="truncate text-muted-foreground" dir="auto">{t(v.meaning)}</p>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={saved}
                        aria-label={saved ? t("შენახულია") : t("შენახვა ლექსიკონში")}
                        onClick={() => handleSavePreviewWord(v)}
                        className="h-10 w-10 shrink-0 rounded-full"
                      >
                        {saved ? <BookmarkCheck className="h-4 w-4 text-verified" /> : <BookmarkPlus className="h-4 w-4" />}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={savePlan.isPending}
              onClick={() => savePlan.mutate("planned")}
              className="min-h-11 rounded-full bg-gold px-4 text-primary-foreground"
            >
              {t("გეგმის შენახვა")}
            </Button>
            {session?.status !== "active" && match.status === "active" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savePlan.isPending}
                onClick={() => savePlan.mutate("active")}
                className="min-h-11 rounded-full"
              >
                {t("სესიის გააქტიურება")}
              </Button>
            )}
            {session && session.status !== "cancelled" && session.status !== "completed" && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={savePlan.isPending}
                onClick={() => savePlan.mutate("cancelled")}
                className="min-h-11 rounded-full text-muted-foreground"
              >
                {t("გეგმის გაუქმება")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPrepOpen((v) => !v)}
              className="ms-auto min-h-11 rounded-full border-ai/40 text-ai"
            >
              <Lock className="h-3.5 w-3.5" /> {t("პირადი AI მომზადება")}
            </Button>
          </div>

          {prepOpen && (
            <div className="space-y-3 rounded-2xl border border-ai/30 bg-background/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ai">
                  <Lock className="h-3.5 w-3.5" /> {t("პირადი მომზადება · პარტნიორი ვერ ხედავს")}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("აქ შეგიძლია ივარჯიშო როლურ თამაშში პარტნიორთან შეხვედრამდე. შენი ჩანიშვნები და AI რჩევები მხოლოდ შენთვის ჩანს.")}
              </p>

              <div className="space-y-2">
                <Textarea
                  dir="auto"
                  rows={2}
                  value={draftLine}
                  maxLength={600}
                  onChange={(e) => setDraftLine(e.target.value)}
                  placeholder={t("დაწერე სავარჯიშო რეპლიკა ან დატოვე ცარიელი გამათბობელი კითხვისთვის…")}
                  className="rounded-2xl"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={roleplay.isPending}
                  onClick={() => roleplay.mutate()}
                  className="min-h-11 rounded-full bg-gold text-primary-foreground"
                >
                  <Sparkles className="h-4 w-4" />{" "}
                  {roleplay.isPending ? t("ემზადება…") : t("AI როლური პრაქტიკა (პირადი)")}
                </Button>
                {roleplay.data?.error && (
                  <p className="text-xs text-destructive" role="status">
                    {t("AI მომზადება ახლა მიუწვდომელია — შეამოწმე პროვაიდერის კონფიგურაცია.")}
                  </p>
                )}
                {roleplay.data && !roleplay.data.error && (
                  <div className="space-y-2 rounded-2xl bg-secondary/50 p-3 text-sm">
                    <p dir="auto" className="font-medium">{roleplay.data.partnerLine}</p>
                    <p dir="auto" className="text-xs text-muted-foreground">{roleplay.data.translationHint}</p>
                    {roleplay.data.coachingNote && (
                      <p dir="auto" className="text-xs text-ai">{roleplay.data.coachingNote}</p>
                    )}
                    {roleplay.data.usefulPhrases.length > 0 && (
                      <ul className="space-y-1 text-xs">
                        {roleplay.data.usefulPhrases.map((p) => (
                          <li key={p.phrase} dir="auto">
                            <b>{p.phrase}</b> — {p.meaning}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {session?.id ? (
                <div className="border-t border-border/50 pt-3">
                  <label className="block text-xs font-medium">
                    {t("ჩემი პირადი ჩანიშვნები სესიის წინ")}
                    <Textarea
                      dir="auto"
                      rows={2}
                      value={prepNote}
                      maxLength={2000}
                      onChange={(e) => setPrepNote(e.target.value)}
                      placeholder={t("რა სიტყვების ან კითხვების გამოყენება მინდა…")}
                      className="mt-1 rounded-2xl"
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={savePrepNote.isPending}
                    onClick={() => savePrepNote.mutate()}
                    className="mt-2 min-h-11 rounded-full"
                  >
                    {t("პირადი ჩანიშვნის შენახვა")}
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t("პირადი ჩანიშვნების შესანახად ჯერ შეინახე სესიის გეგმა ზემოთ.")}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function ConsentControlBar({
  match,
  me,
  partner,
  session,
  consents,
  consentEval,
  onOpenSelfReflection,
}: {
  match: XMatch;
  me: XProfile;
  partner: XProfile;
  session: XSession | null;
  consents: XSessionConsent[];
  consentEval: ConsentEvaluation;
  onOpenSelfReflection: () => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [detailsOpen, setDetailsOpen] = useState(false);

  const myConsent = consents.find((c) => c.user_id === me.user_id);
  const partnerConsent = consents.find((c) => c.user_id === partner.user_id);

  const [allowText, setAllowText] = useState(myConsent?.process_text ?? true);
  const [allowVoice, setAllowVoice] = useState(myConsent?.process_voice ?? false);

  useEffect(() => {
    if (myConsent) {
      setAllowText(myConsent.process_text);
      setAllowVoice(myConsent.process_voice);
    }
  }, [myConsent?.consent_status, myConsent?.process_text, myConsent?.process_voice]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateConsent = useMutation({
    mutationFn: async (nextStatus: "granted" | "declined" | "revoked") => {
      let sid = session?.id;
      if (!sid) {
        const created = await upsertSessionPlan({
          matchId: match.id,
          createdBy: me.user_id,
          topicKey: "general",
          topicTitle: t("სასაუბრო სესია"),
          goal: t("ენობრივი პრაქტიკა"),
          agenda: [],
          challengePrompt: "",
          starterQuestions: [],
          vocabPreview: [],
          creatorTimezone: me.timezone || detectBrowserTimeZone(),
          partnerTimezone: partner.timezone || "UTC",
          status: match.status === "active" ? "active" : "planned",
        });
        sid = created.id;
      }
      return saveSessionConsent({
        sessionId: sid,
        userId: me.user_id,
        consentStatus: nextStatus,
        processText: nextStatus === "granted" ? allowText : false,
        processVoice: nextStatus === "granted" ? allowVoice : false,
      });
    },
    onSuccess: async (_res, status) => {
      await qc.invalidateQueries({ queryKey: qk.session(match.id) });
      if (session?.id) await qc.invalidateQueries({ queryKey: qk.consents(session.id) });
      toast.success(
        status === "granted"
          ? t("AI თანხმობა დაფიქსირდა")
          : t("AI დამუშავება გამორთულია — შეგიძლია გამოიყენო თვითრეფლექსია"),
      );
    },
    onError: () => toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")),
  });

  const statusText = (c: XSessionConsent | undefined) => {
    if (!c || c.consent_status === "pending") return t("მოლოდინში");
    if (c.consent_status === "granted") return t("თანხმობა გაცემულია");
    if (c.consent_status === "declined") return t("უარი განაცხადა");
    return t("გაუქმებულია");
  };

  const declined = consentEval.reason === "declined_or_revoked";

  return (
    <section
      className={cn(
        "mt-3 rounded-3xl border p-4",
        consentEval.allowed
          ? "border-verified/40 bg-verified/5"
          : declined
            ? "border-amber-500/40 bg-amber-500/5"
            : "border-border glass",
      )}
      aria-label={t("AI კონფიდენციალურობა და თანხმობა")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          {consentEval.allowed ? (
            <ShieldCheck className="h-4 w-4 text-verified" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-primary" />
          )}
          <span>
            {consentEval.allowed
              ? t("AI უკუკავშირი ნებადართულია (ორივე მონაწილე დათანხმდა)")
              : declined
                ? t("AI დამუშავება დაბლოკილია — ერთ-ერთმა მონაწილემ უარი განაცხადა")
                : t("AI ანალიზი გამორთულია სანამ ორივე პარტნიორი არ დაეთანხმება")}
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-h-11 rounded-full text-xs"
          onClick={() => setDetailsOpen((v) => !v)}
        >
          {detailsOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span className="ms-1">{t("რა მუშავდება?")}</span>
        </Button>
      </div>

      <p className="mt-1 text-xs text-muted-foreground">
        {t("შენ:")} <b>{statusText(myConsent)}</b> · {partner.display_name}: <b>{statusText(partnerConsent)}</b> ·{" "}
        {t("მხოლოდ ტექსტური ჩათი და ატვირთული ხმოვანი ჩანაწერები მხარდაჭერილია (ვიდეო ზარი არ არის).")}
      </p>

      {detailsOpen && (
        <div className="mt-3 rounded-2xl bg-background/70 p-3 text-xs text-muted-foreground space-y-1">
          <p>
            <b>{t("პროვაიდერი:")}</b> Google Gemini ({t("სერვერული API")})
          </p>
          <p>
            <b>{t("შენახვა და წვდომა:")}</b> {t(RETENTION_DISCLOSURE_KA)}
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        <label className="inline-flex min-h-11 items-center gap-2">
          <Switch checked={allowText} onCheckedChange={setAllowText} />
          <span>{t("ტექსტური შეტყობინებები")}</span>
        </label>
        <label className="inline-flex min-h-11 items-center gap-2">
          <Switch checked={allowVoice} onCheckedChange={setAllowVoice} />
          <span>{t("ხმოვანი ჩანაწერების მეტამონაცემები")}</span>
        </label>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        {myConsent?.consent_status === "granted" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={updateConsent.isPending}
            onClick={() => updateConsent.mutate("revoked")}
            className="min-h-11 rounded-full text-destructive"
          >
            {t("თანხმობის გაუქმება")}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={updateConsent.isPending || !allowText}
            onClick={() => updateConsent.mutate("granted")}
            className="min-h-11 rounded-full bg-gold text-primary-foreground"
          >
            {t("თანხმობა AI უკუკავშირზე")}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={updateConsent.isPending}
          onClick={() => {
            updateConsent.mutate("declined");
            onOpenSelfReflection();
          }}
          className="min-h-11 rounded-full"
        >
          {t("უარი — ჩაწერის გარეშე რეფლექსია")}
        </Button>
      </div>
    </section>
  );
}

export function PostSessionReflectionAndReport({
  match,
  me,
  partner,
  session,
  messages,
  consentEval,
  profileId,
  forceReflectionOpen,
}: {
  match: XMatch;
  me: XProfile;
  partner: XProfile;
  session: XSession | null;
  messages: XMessage[];
  consentEval: ConsentEvaluation;
  profileId: string;
  forceReflectionOpen: boolean;
}) {
  const t = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const intelEvents = useLearningEvents(profileId);
  const genFeedback = useServerFn(exchangeGenerateSessionFeedback);

  const [tab, setTab] = useState<"reflect" | "ai">("reflect");
  useEffect(() => {
    if (forceReflectionOpen) setTab("reflect");
  }, [forceReflectionOpen]);

  const notesQ = useQuery({
    queryKey: qk.notes(session?.id ?? "none"),
    enabled: Boolean(session?.id),
    queryFn: () => fetchMySessionNotes(session!.id, me.user_id),
  });
  const reportQ = useQuery({
    queryKey: qk.report(session?.id ?? "none"),
    enabled: Boolean(session?.id),
    queryFn: () => fetchMyFeedbackReport(session!.id, me.user_id),
  });
  const highlightsQ = useQuery({
    queryKey: qk.highlights(match.id),
    queryFn: () => fetchSharedHighlights(match.id),
  });

  const [wentWell, setWentWell] = useState("");
  const [wasHard, setWasHard] = useState("");
  const [nextGoal, setNextGoal] = useState("");
  const [selfRating, setSelfRating] = useState<number>(4);

  useEffect(() => {
    if (!notesQ.data) return;
    setWentWell(notesQ.data.reflection_what_went_well);
    setWasHard(notesQ.data.reflection_was_hard);
    setNextGoal(notesQ.data.reflection_next_goal);
    if (notesQ.data.self_rating) setSelfRating(notesQ.data.self_rating);
  }, [notesQ.data]);

  const [localReflectionReport, setLocalReflectionReport] = useState<PostSessionReportPayload | null>(null);

  const activeReport: PostSessionReportPayload | null = useMemo(() => {
    if (reportQ.data?.report_payload) {
      return reportQ.data.report_payload as unknown as PostSessionReportPayload;
    }
    return localReflectionReport;
  }, [reportQ.data, localReflectionReport]);

  const saveReflection = useMutation({
    mutationFn: async () => {
      let sid = session?.id;
      if (!sid) {
        const created = await upsertSessionPlan({
          matchId: match.id,
          createdBy: me.user_id,
          topicKey: "reflection",
          topicTitle: t("სასაუბრო სესია"),
          goal: "",
          agenda: [],
          challengePrompt: "",
          starterQuestions: [],
          vocabPreview: [],
          creatorTimezone: me.timezone || detectBrowserTimeZone(),
          partnerTimezone: partner.timezone || "UTC",
          status: match.status === "completed" ? "completed" : "active",
        });
        sid = created.id;
      }

      await saveMySessionNotes({
        sessionId: sid,
        userId: me.user_id,
        prepNotes: notesQ.data?.prep_notes ?? "",
        wentWell,
        wasHard,
        nextGoal,
        selfRating,
      });

      const fallbackReport = buildSelfReflectionReport({
        messages: messages.map((m) => ({
          sender_id: m.sender_id,
          content: m.content,
          audio_url: m.audio_url,
          correction: m.correction,
          created_at: m.created_at,
        })),
        learnerId: me.user_id,
        sessionStartIso: session?.started_at,
        sessionEndIso: session?.ended_at,
      });
      setLocalReflectionReport(fallbackReport);

      if (!reportQ.data) {
        await supabase.from("exchange_feedback_reports").upsert(
          {
            session_id: sid,
            match_id: match.id,
            owner_id: me.user_id,
            mode: "self_reflection",
            report_payload: fallbackReport as unknown as Json,
          },
          { onConflict: "session_id,owner_id" },
        );
      }
      return sid;
    },
    onSuccess: async (sid) => {
      await qc.invalidateQueries({ queryKey: qk.session(match.id) });
      await qc.invalidateQueries({ queryKey: qk.notes(sid) });
      await qc.invalidateQueries({ queryKey: qk.report(sid) });
      toast.success(t("პირადი რეფლექსია შენახულია"));
    },
    onError: () => toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")),
  });

  const runAiReport = useMutation({
    mutationFn: async () => {
      if (!session?.id) throw new Error("no_session");
      return genFeedback({ data: { matchId: match.id, sessionId: session.id } });
    },
    onSuccess: async (res) => {
      if (res.error || !res.report) {
        const msg =
          res.error === "no_source_data"
            ? t("ანგარიშისთვის საჭიროა მინიმუმ ერთი შეტყობინება ამ სესიაში.")
            : res.error?.includes("consent") || res.error === "declined_or_revoked" || res.error === "awaiting_partner"
              ? t("AI ანგარიშისთვის საჭიროა ორივე მონაწილის აქტიური თანხმობა.")
              : t("AI ანგარიში ახლა მიუწვდომელია — შეამოწმე პროვაიდერის კონფიგურაცია.");
        toast.error(msg);
        return;
      }
      if (session?.id) await qc.invalidateQueries({ queryKey: qk.report(session.id) });
      toast.success(t("პირადი AI ანგარიში მზადაა"));
    },
    onError: () => toast.error(t("AI ანგარიში ახლა მიუწვდომელია.")),
  });

  // Learner-confirmed Vocabulary selection & Intelligence integration
  const [selectedWords, setSelectedWords] = useState<string[]>([]);
  const aiVocab = activeReport?.aiInterpretation?.vocabularyAttempted ?? [];

  const toggleWord = (word: string) =>
    setSelectedWords((prev) => (prev.includes(word) ? prev.filter((x) => x !== word) : [...prev, word]));

  const confirmSaveVocabulary = () => {
    const picked = aiVocab.filter((v) => selectedWords.includes(v.word));
    if (!picked.length) return;
    let added = 0;
    const addedWords: string[] = [];
    const native = me.native_language as XLang;
    for (const v of picked) {
      const id = keyOf(v.word, v.sourceLang, native);
      if (
        addWord({
          id,
          word: v.word,
          meaning: v.meaning,
          src: v.sourceLang,
          target: native,
          source: "ai",
          example: v.contextSnippet.slice(0, 200),
        })
      ) {
        added++;
        addedWords.push(v.word);
      }
    }
    if (added > 0) {
      const eventSuffix = addedWords.sort().join(",").slice(0, 48);
      recordLearningEvent({
        id: `xchg_vocab_${session?.id ?? match.id}_${eventSuffix}`,
        profileId,
        targetLang: me.target_language as XLang,
        skill: "vocabulary",
        eventKind: "transfer",
        source: "exchange",
        score: 82,
        passed: true,
        itemId: session?.id ?? match.id,
        conditions: { mode: "conversation", novelContext: true },
        summary: `${added} ახალი სიტყვა გაცვლის სესიიდან`,
      });
    }
    toast.success(t("დაემატა {n} ახალი სიტყვა", { n: added }));
  };

  const confirmRecordPracticeTransfer = () => {
    recordLearningEvent({
      id: `xchg_transfer_${session?.id ?? match.id}`,
      profileId,
      targetLang: me.target_language as XLang,
      skill: "pragmatic",
      eventKind: "transfer",
      source: "exchange",
      score: Math.max(55, Math.min(100, selfRating * 20)),
      passed: selfRating >= 3,
      itemId: session?.id ?? match.id,
      conditions: { mode: "conversation", novelContext: true, confidenceRated: selfRating >= 4 ? "high" : selfRating >= 3 ? "medium" : "low" },
      summary: session?.topic_title || "ენის გაცვლის პრაქტიკა",
    });
    toast.success(t("სწავლის მტკიცებულება დაემატა ენის ინტელექტში"));
  };

  // Explicit sharing with partner (opt-in only, separate table)
  const myHighlight = highlightsQ.data?.find(
    (h) => h.author_id === me.user_id && (!session?.id || h.session_id === session.id),
  );
  const partnerHighlight = highlightsQ.data?.find((h) => h.author_id === partner.user_id);

  const shareHighlight = useMutation({
    mutationFn: async () => {
      if (!session?.id || !activeReport?.aiInterpretation) return;
      const summaryText = activeReport.aiInterpretation.topicsSummary.slice(0, 800);
      const sharedPhrases = activeReport.aiInterpretation.vocabularyAttempted.slice(0, 3).map((v) => v.word);
      const { error } = await supabase.from("exchange_shared_highlights").upsert(
        {
          session_id: session.id,
          match_id: match.id,
          author_id: me.user_id,
          summary_text: summaryText || t("კარგი სესია გვქონდა!"),
          shared_phrases: sharedPhrases as unknown as Json,
        },
        { onConflict: "session_id,author_id" },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.highlights(match.id) });
      toast.success(t("შერჩეული შეჯამება გაზიარდა პარტნიორთან"));
    },
    onError: () => toast.error(t("ვერ მოხერხდა. სცადე ხელახლა.")),
  });

  const unshareHighlight = useMutation({
    mutationFn: async () => {
      if (!myHighlight) return;
      const { error } = await supabase.from("exchange_shared_highlights").delete().eq("id", myHighlight.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.highlights(match.id) });
      toast.success(t("გაზიარება გაუქმდა"));
    },
  });

  const skillProgress = useMemo(
    () => computeExchangeSkillProgress(intelEvents, profileId, "pragmatic"),
    [intelEvents, profileId],
  );

  const launchTargetedTutor = () => {
    const firstCorrection = activeReport?.aiInterpretation?.corrections[0];
    const focus = firstCorrection
      ? `${firstCorrection.original} -> ${firstCorrection.corrected}`
      : nextGoal || session?.topic_title || "";
    sendScene(
      `Practice follow-up from partner exchange (${langOf(me.target_language).label}, level ${me.level}). Topic: ${session?.topic_title || "Conversation"}. Focus area: ${focus}`,
      me.target_language as XLang,
    );
    void navigate({ to: "/teacher" });
  };

  return (
    <section className="mt-6 rounded-3xl glass p-5 space-y-4" aria-label={t("სესიის შეჯამება და რეფლექსია")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">
            <Lock className="h-3.5 w-3.5 text-primary" /> {t("პირადი სივრცე · მხოლოდ შენთვის")}
          </p>
          <h2 className="font-display text-xl font-semibold">{t("რეფლექსია და სასწავლო ანგარიში")}</h2>
        </div>
        <div role="tablist" className="inline-flex rounded-full bg-secondary/70 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "reflect"}
            onClick={() => setTab("reflect")}
            className={cn(
              "min-h-10 rounded-full px-3 text-xs font-medium",
              tab === "reflect" ? "bg-gold text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {t("თვითრეფლექსია (AI გარეშე)")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "ai"}
            onClick={() => setTab("ai")}
            className={cn(
              "min-h-10 rounded-full px-3 text-xs font-medium",
              tab === "ai" ? "bg-gold text-primary-foreground" : "text-muted-foreground",
            )}
          >
            {t("AI ანგარიში")}
          </button>
        </div>
      </div>

      {tab === "reflect" && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveReflection.mutate();
          }}
        >
          <p className="text-xs text-muted-foreground">
            {t("ეს რეჟიმი არ იყენებს ჩანაწერს ან AI-ს და მუშაობს მაშინაც, როცა AI თანხმობა გამორთულია.")}
          </p>
          <label className="block text-xs font-medium">
            {t(SELF_REFLECTION_PROMPTS[0]!)}
            <Textarea
              dir="auto"
              rows={2}
              maxLength={1000}
              value={wentWell}
              onChange={(e) => setWentWell(e.target.value)}
              className="mt-1 rounded-2xl"
            />
          </label>
          <label className="block text-xs font-medium">
            {t(SELF_REFLECTION_PROMPTS[1]!)}
            <Textarea
              dir="auto"
              rows={2}
              maxLength={1000}
              value={wasHard}
              onChange={(e) => setWasHard(e.target.value)}
              className="mt-1 rounded-2xl"
            />
          </label>
          <label className="block text-xs font-medium">
            {t(SELF_REFLECTION_PROMPTS[2]!)}
            <Input
              dir="auto"
              maxLength={500}
              value={nextGoal}
              onChange={(e) => setNextGoal(e.target.value)}
              className="mt-1 rounded-2xl"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium">{t("თავდაჯერებულობა სესიაში:")}</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={selfRating === n}
                onClick={() => setSelfRating(n)}
                className={cn(
                  "h-10 w-10 rounded-full text-xs font-semibold tabular-nums",
                  selfRating === n ? "bg-gold text-primary-foreground" : "bg-secondary text-muted-foreground",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={saveReflection.isPending}
              className="min-h-11 rounded-full bg-gold px-5 text-primary-foreground"
            >
              {t("რეფლექსიის შენახვა")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={confirmRecordPracticeTransfer}
              className="min-h-11 rounded-full"
            >
              <CheckCircle2 className="h-4 w-4" /> {t("ჩაწერე ენის ინტელექტში")}
            </Button>
          </div>
        </form>
      )}

      {tab === "ai" && (
        <div className="space-y-4">
          {!consentEval.allowed ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm space-y-2">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                {t("AI ანგარიში დაბლოკილია თანხმობის გარეშე.")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("როცა ორივე მონაწილე მისცემს თანხმობას ზედა პანელში, შეძლებთ პერსონალური ანგარიშის გენერაციას. მანამდე გამოიყენე თვითრეფლექსიის ტაბი.")}
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                disabled={runAiReport.isPending || !session?.id || messages.length === 0}
                onClick={() => runAiReport.mutate()}
                className="min-h-11 rounded-full bg-gold px-5 text-primary-foreground"
              >
                <Sparkles className="h-4 w-4" />
                {runAiReport.isPending ? t("მუშავდება…") : t("პირადი AI ანგარიშის შექმნა")}
              </Button>
              {messages.length === 0 && (
                <span className="text-xs text-muted-foreground">{t("ანგარიშისთვის საჭიროა მინიმუმ ერთი შეტყობინება ამ სესიაში.")}</span>
              )}
            </div>
          )}

          {activeReport && (
            <div className="space-y-4">
              {/* Factually grounded observations — separated from AI */}
              <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("ობიექტური დაკვირვება (მონაცემებზე დაყრდნობილი)")}
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-xl bg-secondary/50 p-2">
                    <span className="block text-muted-foreground">{t("ჩემი შეტყობინებები")}</span>
                    <b className="text-sm tabular-nums">{activeReport.objectiveObservations.learnerMessageCount}</b>
                  </div>
                  <div className="rounded-xl bg-secondary/50 p-2">
                    <span className="block text-muted-foreground">{t("პარტნიორის")}</span>
                    <b className="text-sm tabular-nums">{activeReport.objectiveObservations.partnerMessageCount}</b>
                  </div>
                  <div className="rounded-xl bg-secondary/50 p-2">
                    <span className="block text-muted-foreground">{t("ხმოვანი ჩანაწერები")}</span>
                    <b className="text-sm tabular-nums">{activeReport.objectiveObservations.voiceNoteCount}</b>
                  </div>
                  <div className="rounded-xl bg-secondary/50 p-2">
                    <span className="block text-muted-foreground">{t("შესწორებები")}</span>
                    <b className="text-sm tabular-nums">{activeReport.objectiveObservations.peerCorrectionCount}</b>
                  </div>
                </div>
              </div>

              {/* AI Interpretation — only when consented & generated */}
              {activeReport.aiInterpretation && (
                <div className="rounded-2xl border border-ai/30 bg-background/60 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-ai">
                      <Sparkles className="h-3.5 w-3.5" /> {t("AI ინტერპრეტაცია")} · {activeReport.providerLabel}
                    </p>
                    <span className="text-[11px] text-muted-foreground">{t("პირადი · არ გაზიარებულა")}</span>
                  </div>

                  {activeReport.aiInterpretation.uncertaintyNotices.length > 0 && (
                    <ul className="rounded-xl bg-amber-500/10 p-3 text-xs text-muted-foreground space-y-1">
                      {activeReport.aiInterpretation.uncertaintyNotices.map((u) => (
                        <li key={u} dir="auto">⚠ {u}</li>
                      ))}
                    </ul>
                  )}

                  <div>
                    <h3 className="text-xs font-semibold text-muted-foreground">{t("განხილული თემები")}</h3>
                    <p dir="auto" className="mt-1 text-sm">{activeReport.aiInterpretation.topicsSummary}</p>
                  </div>

                  {activeReport.aiInterpretation.corrections.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-muted-foreground">{t("მთავარი შესწორებები")}</h3>
                      <ul className="mt-1.5 space-y-2">
                        {activeReport.aiInterpretation.corrections.map((c, idx) => (
                          <li key={idx} className="rounded-xl bg-secondary/40 p-3 text-xs space-y-1">
                            <p dir="auto" className="text-destructive line-through">{c.original}</p>
                            <p dir="auto" className="font-medium text-verified">{c.corrected}</p>
                            <p dir="auto" className="text-muted-foreground">{c.explanation}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeReport.aiInterpretation.improvedPhrasing.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-muted-foreground">{t("უფრო ბუნებრივი ფორმულირება")}</h3>
                      <ul className="mt-1.5 space-y-2">
                        {activeReport.aiInterpretation.improvedPhrasing.map((p, idx) => (
                          <li key={idx} className="rounded-xl bg-secondary/40 p-3 text-xs space-y-1">
                            <p dir="auto" className="text-muted-foreground">{p.before}</p>
                            <p dir="auto" className="font-medium">→ {p.after}</p>
                            <p dir="auto" className="text-muted-foreground">{p.why}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {aiVocab.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-muted-foreground">{t("გამოყენებული ლექსიკა (დაადასტურე შესანახად)")}</h3>
                      <ul className="mt-1.5 space-y-1.5">
                        {aiVocab.map((v) => {
                          const checked = selectedWords.includes(v.word);
                          return (
                            <li key={v.word} className="flex items-center justify-between gap-2 rounded-xl bg-secondary/40 px-3 py-2 text-xs">
                              <label className="flex min-h-10 flex-1 cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleWord(v.word)}
                                  className="h-4 w-4 rounded"
                                />
                                <span dir="auto">
                                  <b>{v.word}</b> — {v.meaning}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                      <Button
                        type="button"
                        size="sm"
                        disabled={selectedWords.length === 0}
                        onClick={confirmSaveVocabulary}
                        className="mt-2 min-h-11 rounded-full bg-gold text-primary-foreground"
                      >
                        <BookmarkPlus className="h-4 w-4" /> {t("არჩეული სიტყვების შენახვა და SM-2 ჩანიშვნა")}
                      </Button>
                    </div>
                  )}

                  {/* Explicit Opt-In Sharing */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
                    {myHighlight ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={unshareHighlight.isPending}
                        onClick={() => unshareHighlight.mutate()}
                        className="min-h-11 rounded-full"
                      >
                        {t("გაზიარების გაუქმება")}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={shareHighlight.isPending}
                        onClick={() => shareHighlight.mutate()}
                        className="min-h-11 rounded-full"
                      >
                        <Share2 className="h-4 w-4" /> {t("შეჯამების გაზიარება პარტნიორთან")}
                      </Button>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {t("იზიარება მხოლოდ მოკლე შეჯამება — არა შენი შეცდომები ან პირადი ჩანიშვნები.")}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Partner shared highlight (only if partner explicitly shared) */}
      {partnerHighlight && (
        <div className="rounded-2xl border border-border/70 bg-secondary/30 p-3 text-xs space-y-1">
          <p className="font-semibold flex items-center gap-1">
            <MessageSquareHeart className="h-3.5 w-3.5 text-primary" />
            {t("{name}-მა გაგიზიარა შეჯამება:", { name: partner.display_name })}
          </p>
          <p dir="auto" className="text-muted-foreground">{partnerHighlight.summary_text}</p>
        </div>
      )}

      {/* Learning Integration & Skill Improvement in New Context */}
      <div className="border-t border-border/60 pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-verified" /> {t("შემდეგი პრაქტიკა და პროგრესი ახალ კონტექსტში")}
          </p>
          <span className="text-xs text-muted-foreground">
            {skillProgress.status === "improved" && skillProgress.delta !== null
              ? t("ახალ კონტექსტში +{n}% გაუმჯობესება", { n: skillProgress.delta })
              : skillProgress.status === "steady"
                ? t("სტაბილური შედეგი ({n} კონტექსტი)", { n: skillProgress.novelContextCount })
                : t("მონაცემი გროვდება შემდეგი სესიებიდან")}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={launchTargetedTutor}
            className="min-h-11 rounded-full"
          >
            <GraduationCap className="h-4 w-4" /> {t("შეცდომების ვარჯიში AI მასწავლებელთან")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void navigate({ to: "/practice", search: { tab: "cloze" } })}
            className="min-h-11 rounded-full"
          >
            {t("კონტექსტური პრაქტიკა")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void navigate({ to: "/intelligence" })}
            className="min-h-11 rounded-full"
          >
            {t("ენის ინტელექტი")}
          </Button>
        </div>
      </div>
    </section>
  );
}
