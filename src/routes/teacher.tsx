// AI Tutor With Learning Memory (/teacher):
// Adaptive multi-mode conversational tutor, transparent user-controlled learning memory,
// resumable sessions, structured non-shaming corrections, grounded session summaries,
// explicit voice transcription (no acoustic pronunciation scoring), and safety protections.
import { useEffect, useMemo, useRef, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Brain,
  Briefcase,
  Camera,
  CheckCircle2,
  Cloud,
  Coffee,
  FileCheck2,
  GraduationCap,
  History,
  Loader2,
  MapPinned,
  Mic,
  Plane,
  Plus,
  RefreshCw,
  Send,
  ShoppingBasket,
  Square,
  Stethoscope,
  Trash2,
  UserCheck,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Dropdown } from "@/components/lv/Dropdown";
import { FeatureGate } from "@/components/lv/FeatureGate";
import { MemoryPanel } from "@/components/lv/tutor/MemoryPanel";
import { PronunciationStudio } from "@/components/lv/tutor/PronunciationStudio";
import { SessionSummaryCard } from "@/components/lv/tutor/SessionSummaryCard";
import { TutorMessageBubble } from "@/components/lv/tutor/TutorMessageBubble";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { getActiveCourse, useCourseState } from "@/lib/courses";
import { takeScene, takeSceneTargetLang } from "@/lib/handoff";
import { translate, useT, useUiLang } from "@/lib/i18n";
import {
  computeSkillProfile,
  recordLearningEvent,
  useIntelligencePrefs,
  useLearningEvents,
} from "@/lib/intelligence";
import { useLifeLessons } from "@/lib/life-lesson";
import { useActiveProfile } from "@/lib/profiles";
import { useProgress } from "@/lib/progress";
import { useSettings } from "@/lib/settings";
import { canListen, canSpeak, listenOnce } from "@/lib/speech";
import { detectLang, normalizeWord, type Lang } from "@/lib/text";
import {
  addTutorMemory,
  buildSummaryIdempotencyKey,
  clearTutorMemoriesForProfile,
  CORRECTION_PREF_LABEL,
  createTutorSession,
  deleteTutorMemory,
  deleteTutorSession,
  mergeTutorMemories,
  mergeTutorSessions,
  replaceTutorState,
  saveTutorSession,
  selectActiveMemoriesForPrompt,
  TUTOR_MODES,
  updateTutorMemory,
  updateTutorPrefs,
  useTutorMemories,
  useTutorPrefs,
  useTutorSessions,
  type CefrLevel,
  type CorrectionPreference,
  type FeedbackReason,
  type RoleplayScenarioId,
  type TutorMemoryCategory,
  type TutorMessage,
  type TutorMode,
  type TutorObservedPattern,
  type TutorSession,
  type TutorVocabSuggestion,
} from "@/lib/tutor";
import {
  deleteCloudTutorData,
  listCloudTutorState,
  submitTutorFeedback,
  syncTutorState,
  tutorSummarizeSession,
  tutorTranscribeVoice,
} from "@/lib/tutor.functions";
import { buildRouteSeoHead } from "@/lib/seo";
import type { TutorTurnServiceResult } from "@/lib/tutor.server";
import { cn } from "@/lib/utils";
import { addWord, useMyVocab } from "@/lib/vocab";

export const Route = createFileRoute("/teacher")({
  head: ({ match }) =>
    buildRouteSeoHead({
      title: translate(match.context.uiLang, "AI მასწავლებელი — LinguaVision"),
      description:
        "Adaptive AI language tutor across Georgian, English, and Hebrew with transparent learning memory, roleplay scenarios, and structured corrections.",
      path: "/teacher",
      siteOrigin: match.context.siteOrigin,
    }),
  component: GatedTeacher,
});

function GatedTeacher() {
  const t = useT();
  return (
    <FeatureGate perm="aiTeacher" title={t("AI მასწავლებელი")}>
      <ClientOnly
        fallback={
          <main className="mx-auto max-w-6xl px-4 py-10">
            <h1 className="font-display text-4xl font-bold">{t("AI მასწავლებელი")}</h1>
            <p className="mt-3 text-sm text-muted-foreground">{t("იტვირთება…")}</p>
          </main>
        }
      >
        <TeacherWorkspace />
      </ClientOnly>
    </FeatureGate>
  );
}

const LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
const TTS_RATES = [0.75, 0.9, 1.0, 1.15] as const;
const VOICE_LOCALE: Record<Lang, string> = { he: "he-IL", en: "en-US", ka: "ka-GE" };

function scenarioPlaceKey(id: RoleplayScenarioId, defaultPlace: string, learning: Lang): string {
  if (id === "cafe") {
    return learning === "en" ? "ქალაქის კაფე" : learning === "ka" ? "თბილისის კაფე" : "თელ-ავივი";
  }
  if (id === "market") {
    return learning === "en" ? "ადგილობრივი ბაზარი" : learning === "ka" ? "თბილისის ბაზარი" : "მახანე იეჰუდა (შუკი)";
  }
  return defaultPlace;
}

const SCENARIOS: {
  id: RoleplayScenarioId;
  titleKey: string;
  placeKey: string;
  icon: typeof Coffee;
}[] = [
  { id: "cafe", titleKey: "კაფეში შეკვეთა", placeKey: "თელ-ავივი", icon: Coffee },
  { id: "market", titleKey: "ბაზარში ვაჭრობა", placeKey: "მახანე იეჰუდა (შუკი)", icon: ShoppingBasket },
  { id: "directions", titleKey: "გზის კითხვა და ტრანსპორტი", placeKey: "ავტობუსი, ტრამვაი, მატარებელი", icon: MapPinned },
  { id: "doctor", titleKey: "ექიმთან ვიზიტი", placeKey: "კლინიკა", icon: Stethoscope },
  { id: "travel", titleKey: "მოგზაურობა და სასტუმრო", placeKey: "აეროპორტი და რეგისტრაცია", icon: Plane },
  { id: "work", titleKey: "სამსახურებრივი შეხვედრა", placeKey: "ოფისი და გუნდი", icon: Briefcase },
  { id: "interview", titleKey: "სამუშაო გასაუბრება", placeKey: "პროფესიული პრაქტიკა", icon: UserCheck },
  { id: "study", titleKey: "სწავლა და კურსი", placeKey: "უნივერსიტეტი", icon: BookOpen },
];

const STARTERS: Record<TutorMode, string> = {
  free_conversation: "გამარჯობა! დავიწყოთ მარტივი საუბარი.",
  guided: "დავიწყოთ ეტაპობრივი საუბარი ჩემი დონის მიხედვით.",
  roleplay: "წარმოვიდგინოთ, რომ კაფეში ვარ და ყავას ვუკვეთავ.",
  vocabulary: "მომეცი 3 სასარგებლო სიტყვა დღევანდელი თემისთვის და მავარჯიშე.",
  grammar: "ამიხსენი ზმნის აწმყო დრო მარტივი მაგალითებით.",
  exam_prep: "დამისვი პირველი სავარჯიშო კითხვა ჩემი დონისთვის.",
};

function canRecordAudio(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? (result.split(",")[1] ?? "") : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(blob);
  });
}

function makeMsgId(): string {
  return `tm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function TeacherWorkspace() {
  const t = useT();
  const { lang: uiLang } = useUiLang();
  const settings = useSettings();
  const profile = useActiveProfile();
  const auth = useAuth();
  useCourseState();
  const activeCourse = getActiveCourse(profile.id);

  const prefs = useTutorPrefs(profile.id);
  const memories = useTutorMemories(profile.id);
  const sessions = useTutorSessions(profile.id);
  const intelPrefs = useIntelligencePrefs(profile.id);
  const intelEvents = useLearningEvents(profile.id);
  const vocab = useMyVocab(profile.id);
  const lessons = useLifeLessons(profile.id);
  const progress = useProgress(profile.id);

  const callSummarize = useServerFn(tutorSummarizeSession);
  const callTranscribe = useServerFn(tutorTranscribeVoice);
  const callSyncCloud = useServerFn(syncTutorState);
  const callListCloud = useServerFn(listCloudTutorState);
  const callDeleteCloud = useServerFn(deleteCloudTutorData);
  const callSubmitFeedback = useServerFn(submitTutorFeedback);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const firstActive = sessions.find((s) => s.status === "active");
    return firstActive?.id ?? sessions[0]?.id ?? null;
  });

  const activeSession: TutorSession | null = useMemo(() => {
    if (activeSessionId) {
      const found = sessions.find((s) => s.id === activeSessionId);
      if (found) return found;
    }
    return sessions[0] ?? null;
  }, [activeSessionId, sessions]);

  const [learning, setLearning] = useState<Lang>(
    () => activeSession?.targetLang ?? activeCourse?.learningLang ?? "he",
  );
  const [level, setLevel] = useState<CefrLevel>(() => activeSession?.level ?? "A1");
  const [mode, setMode] = useState<TutorMode>(() => activeSession?.mode ?? "free_conversation");
  const [scenario, setScenario] = useState<RoleplayScenarioId | undefined>(
    () => activeSession?.scenario,
  );
  const [topic, setTopic] = useState(() => activeSession?.topic ?? "");
  const [goal, setGoal] = useState(() => activeSession?.goal ?? "");
  const prevCourseRef = useRef(activeCourse?.id ?? null);

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streamingTurn, setStreamingTurn] = useState<{
    id: string;
    content: string;
    mode: TutorMode;
  } | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retrySession, setRetrySession] = useState<TutorSession | null>(null);

  const [mobilePanel, setMobilePanel] = useState<"none" | "memory" | "history">("none");
  const [showHistoryDesktop, setShowHistoryDesktop] = useState(false);
  const [showPronunciationStudio, setShowPronunciationStudio] = useState(false);
  const [pronunciationTarget, setPronunciationTarget] = useState("");

  // Explicit voice transcription state (never records in background, no pronunciation score)
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const stopSpeechRef = useRef<(() => void) | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const stoppedByUserRef = useRef(false);
  const finalizedTurnsRef = useRef<Set<string>>(new Set());

  const endRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const prevProfileRef = useRef(profile.id);
  const hydratedCloudRef = useRef<Set<string>>(new Set());

  // Sync local controls when profile switches
  useEffect(() => {
    if (prevProfileRef.current !== profile.id) {
      prevProfileRef.current = profile.id;
      const nextFirst = sessions.find((s) => s.status === "active") ?? sessions[0] ?? null;
      setActiveSessionId(nextFirst?.id ?? null);
      if (nextFirst) {
        setLearning(nextFirst.targetLang);
        setLevel(nextFirst.level);
        setMode(nextFirst.mode);
        setScenario(nextFirst.scenario);
        setTopic(nextFirst.topic);
        setGoal(nextFirst.goal);
      }
      setError(null);
      setRetrySession(null);
    }
  }, [profile.id, sessions]);

  // Auto-hydrate cloud memories & sessions once per signed-in user + profile
  useEffect(() => {
    if (!auth.user) return;
    const key = `${auth.user.id}:${profile.id}`;
    if (hydratedCloudRef.current.has(key)) return;
    hydratedCloudRef.current.add(key);
    let cancelled = false;
    void callListCloud({ data: { profileId: profile.id } })
      .then((cloud) => {
        if (cancelled) return;
        const mergedMems = mergeTutorMemories(memories, cloud.memories);
        const mergedSess = mergeTutorSessions(sessions, cloud.sessions);
        replaceTutorState(mergedMems, mergedSess);
      })
      .catch(() => {
        // Silent background hydration when cloud persistence is unconfigured or offline
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate once per signed-in user & profile
  }, [auth.user?.id, profile.id]);

  useEffect(() => {
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    endRef.current?.scrollIntoView?.({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [activeSession?.messages.length, streamingTurn?.content, busy, summarizing]);

  // Cleanup any active mic stream or SSE request on unmount
  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      stopSpeechRef.current?.();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  // Sync learning language when active course changes and no conversation is in progress
  useEffect(() => {
    const nextCourseId = activeCourse?.id ?? null;
    if (prevCourseRef.current !== nextCourseId) {
      prevCourseRef.current = nextCourseId;
      if (activeCourse && (!activeSession || activeSession.messages.length === 0)) {
        setLearning(activeCourse.learningLang);
      }
    }
  }, [activeCourse, activeSession]);

  const nativeLang: Lang =
    activeCourse && activeCourse.learningLang === learning
      ? activeCourse.explanationLang
      : learning === uiLang
        ? learning === "ka"
          ? "en"
          : "ka"
        : uiLang;

  // Compact demonstrated-level note from Personal Language Intelligence (without leaking raw personal data)
  const demonstratedLevelNote = useMemo(() => {
    try {
      const skillProfile = computeSkillProfile({
        profile,
        events: intelEvents,
        vocab,
        lessons,
        progress,
      });
      const activeSkills = skillProfile.skills
        .filter((s) => s.band !== "insufficient_evidence")
        .map((s) => `${s.skill}:${s.band}`);
      return activeSkills.length > 0 ? activeSkills.slice(0, 4).join(", ") : "";
    } catch {
      return "";
    }
  }, [intelEvents, lessons, profile, progress, vocab]);

  const mapTutorError = (code: string): string => {
    switch (code) {
      case "unconfigured":
        return t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.");
      case "unauthorized":
        return t("ავტორიზაცია ვერ დადასტურდა.");
      case "credits":
        return t("AI კრედიტი ამოიწურა.");
      case "rate_limited":
        return t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.");
      case "quota_exceeded":
        return t("დღიური ლიმიტი ამოიწურა. შეგიძლია გააგრძელო ხვალ ან გადახედო შენახულ სესიებს.");
      case "timeout":
        return t("პასუხს ზედმეტად დიდი დრო დასჭირდა. შეგიძლია თავიდან სცადო.");
      case "invalid_output":
        return t("მიღებული პასუხის ფორმატი ვერ დამუშავდა. სცადე ხელახლა.");
      case "interrupted":
        return t("კავშირი შეწყდა პასუხის დასრულებამდე. სცადე თავიდან.");
      default:
        return t("მასწავლებელი დროებით მიუწვდომელია. სცადე ხელახლა.");
    }
  };

  const ensureSession = (overrides?: Partial<TutorSession>): TutorSession => {
    if (activeSession && !overrides?.photoScene) {
      const updated = saveTutorSession({
        ...activeSession,
        targetLang: overrides?.targetLang ?? learning,
        nativeLang,
        level: overrides?.level ?? level,
        mode: overrides?.mode ?? mode,
        ...(overrides?.scenario !== undefined
          ? { scenario: overrides.scenario }
          : scenario
            ? { scenario }
            : {}),
        topic: (overrides?.topic ?? topic).trim(),
        goal: (overrides?.goal ?? goal).trim(),
        correctionPref: prefs.correctionPref,
      });
      setActiveSessionId(updated.id);
      return updated;
    }

    const created = createTutorSession({
      profileId: profile.id,
      targetLang: overrides?.targetLang ?? learning,
      nativeLang,
      level: overrides?.level ?? level,
      mode: overrides?.mode ?? mode,
      ...(overrides?.scenario ? { scenario: overrides.scenario } : scenario ? { scenario } : {}),
      ...(overrides?.photoScene ? { photoScene: overrides.photoScene } : {}),
      topic: overrides?.topic ?? topic,
      goal: overrides?.goal ?? goal,
      correctionPref: prefs.correctionPref,
    });
    setActiveSessionId(created.id);
    return created;
  };

  const stopGeneration = () => {
    if (!busy) return;
    stoppedByUserRef.current = true;
    streamAbortRef.current?.abort();
  };

  const executeTurn = async (sessionSnapshot: TutorSession) => {
    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;
    stoppedByUserRef.current = false;

    const streamingId = makeMsgId();
    const lastUserMsg = [...sessionSnapshot.messages].reverse().find((m) => m.role === "user");
    const idempotencyKey = `turn:${sessionSnapshot.id}:${lastUserMsg?.id ?? sessionSnapshot.messages.length}`;

    setBusy(true);
    setError(null);
    setRetrySession(null);
    setStreamingTurn({ id: streamingId, content: "", mode: sessionSnapshot.mode });

    const activeMemories = selectActiveMemoriesForPrompt({
      profileId: profile.id,
      targetLang: sessionSnapshot.targetLang,
      memories,
      prefs,
    });

    const apiMessages = sessionSnapshot.messages
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        headers["Authorization"] = `Bearer ${data.session.access_token}`;
      }
    } catch {
      /* guest mode */
    }

    let streamedContent = "";
    let doneResult: TutorTurnServiceResult | null = null;
    let streamErrorCode: string | null = null;

    try {
      const response = await fetch("/api/tutor-stream", {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          profileId: profile.id,
          idempotencyKey,
          learning: sessionSnapshot.targetLang,
          native: sessionSnapshot.nativeLang,
          level: sessionSnapshot.level,
          mode: sessionSnapshot.mode,
          ...(sessionSnapshot.scenario ? { scenario: sessionSnapshot.scenario } : {}),
          ...(sessionSnapshot.photoScene ? { photoScene: sessionSnapshot.photoScene } : {}),
          ...(sessionSnapshot.topic ? { topic: sessionSnapshot.topic } : {}),
          ...(sessionSnapshot.goal ? { goal: sessionSnapshot.goal } : {}),
          correctionPref: prefs.correctionPref,
          hintsEnabled: prefs.hintsEnabled,
          nativeExplanations: prefs.nativeExplanations,
          childSafe: profile.kind === "child",
          ...(demonstratedLevelNote ? { demonstratedLevelNote } : {}),
          memories: activeMemories,
          messages: apiMessages,
        }),
      });

      if (!response.ok) {
        try {
          const errJson = (await response.json()) as { error?: string };
          streamErrorCode = errJson.error ?? (response.status === 401 ? "unauthorized" : "unavailable");
        } catch {
          streamErrorCode = response.status === 401 ? "unauthorized" : "unavailable";
        }
      } else if (!response.body) {
        streamErrorCode = "unavailable";
      } else {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const handleSseBlock = (rawBlock: string) => {
          const trimmed = rawBlock.trim();
          if (!trimmed || trimmed.startsWith(":")) return;
          let evName = "message";
          const dataLines: string[] = [];
          for (const line of trimmed.split("\n")) {
            if (line.startsWith("event:")) {
              evName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trimStart());
            }
          }
          if (dataLines.length === 0) return;
          const jsonStr = dataLines.join("\n");
          let payload: unknown;
          try {
            payload = JSON.parse(jsonStr);
          } catch {
            return;
          }
          if (evName === "delta" && payload && typeof payload === "object") {
            const delta = (payload as { delta?: unknown }).delta;
            if (typeof delta === "string" && delta.length > 0) {
              streamedContent += delta;
              setStreamingTurn((prev) =>
                prev ? { ...prev, content: streamedContent } : { id: streamingId, content: streamedContent, mode: sessionSnapshot.mode },
              );
            }
          } else if (evName === "done") {
            doneResult = payload as TutorTurnServiceResult;
          } else if (evName === "error" && payload && typeof payload === "object") {
            const err = (payload as { error?: unknown }).error;
            streamErrorCode = typeof err === "string" ? err : "unavailable";
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
          let sepIdx = buffer.indexOf("\n\n");
          while (sepIdx !== -1) {
            handleSseBlock(buffer.slice(0, sepIdx));
            buffer = buffer.slice(sepIdx + 2);
            sepIdx = buffer.indexOf("\n\n");
          }
        }
        buffer = (buffer + decoder.decode()).replace(/\r\n/g, "\n");
        if (buffer.trim()) handleSseBlock(buffer);
      }
    } catch (err) {
      if (stoppedByUserRef.current || (err instanceof Error && err.name === "AbortError")) {
        streamErrorCode = "cancelled";
      } else {
        streamErrorCode = streamedContent.trim() ? "interrupted" : "unavailable";
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
    }

    setBusy(false);
    setStreamingTurn(null);

    if (stoppedByUserRef.current || streamErrorCode === "cancelled") {
      if (streamedContent.trim() && !finalizedTurnsRef.current.has(idempotencyKey)) {
        finalizedTurnsRef.current.add(idempotencyKey);
        const partialMsg: TutorMessage = {
          id: streamingId,
          role: "assistant",
          content: streamedContent,
          timestamp: Date.now(),
          mode: sessionSnapshot.mode,
          incomplete: true,
        };
        const saved = saveTutorSession({
          ...sessionSnapshot,
          messages: [...sessionSnapshot.messages, partialMsg],
        });
        setActiveSessionId(saved.id);
      }
      return;
    }

    const resolvedDone = doneResult as TutorTurnServiceResult | null;
    const result: TutorTurnServiceResult =
      resolvedDone ??
      ({
        ok: false,
        error: (streamErrorCode ?? (streamedContent.trim() ? "interrupted" : "unavailable")) as never,
      });

    if (!result.ok) {
      const code = result.error || (streamedContent.trim() ? "interrupted" : "unavailable");
      setError(mapTutorError(code));
      setRetrySession(sessionSnapshot);
      return;
    }

    if (finalizedTurnsRef.current.has(idempotencyKey)) {
      return;
    }
    finalizedTurnsRef.current.add(idempotencyKey);

    const d = result.data;
    const assistantMsg: TutorMessage = {
      id: streamingId,
      role: "assistant",
      content: d.reply,
      timestamp: Date.now(),
      mode: sessionSnapshot.mode,
      ...(d.corrections.length > 0 ? { corrections: d.corrections } : {}),
      ...(d.tip ? { tip: d.tip } : {}),
      ...(d.nativeGloss ? { nativeGloss: d.nativeGloss } : {}),
      ...(d.selfCorrectionPrompt ? { selfCorrectionPrompt: d.selfCorrectionPrompt } : {}),
      ...(d.vocabSuggestions.length > 0 ? { vocabSuggestions: d.vocabSuggestions } : {}),
      ...(result.safetyNotice ? { safetyNotice: true } : {}),
    };

    const nextSession = saveTutorSession({
      ...sessionSnapshot,
      messages: [...sessionSnapshot.messages, assistantMsg],
    });
    setActiveSessionId(nextSession.id);

    // Record honest learning evidence into Personal Language Intelligence (deduplicated by turn id)
    if (sessionSnapshot.messages.some((m) => m.role === "user") && !result.safetyNotice) {
      const meaningfulCorrections = d.corrections.filter((c) => c.category !== "style").length;
      const skill =
        sessionSnapshot.mode === "grammar"
          ? "grammar"
          : sessionSnapshot.mode === "vocabulary"
            ? "vocabulary"
            : "pragmatic";
      recordLearningEvent({
        id: `ev:${idempotencyKey}`,
        profileId: profile.id,
        targetLang: sessionSnapshot.targetLang,
        skill,
        eventKind: "attempt",
        source: "teacher",
        score: meaningfulCorrections === 0 ? 82 : meaningfulCorrections === 1 ? 62 : 48,
        passed: meaningfulCorrections === 0,
        conditions: {
          difficulty: sessionSnapshot.level,
          mode: "conversation",
          aiAssisted: true,
          hintUsed: prefs.hintsEnabled,
          novelContext: sessionSnapshot.mode === "roleplay",
        },
        summary: sessionSnapshot.mode,
      });
    }
  };

  const send = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || busy) return;
    setInput("");
    setVoiceNote(null);

    const base = ensureSession();
    const userMsg: TutorMessage = {
      id: makeMsgId(),
      role: "user",
      content: clean,
      timestamp: Date.now(),
      mode: base.mode,
    };
    const withUser = saveTutorSession({
      ...base,
      status: "active",
      messages: [...base.messages, userMsg],
    });
    setActiveSessionId(withUser.id);
    await executeTurn(withUser);
  };

  // Mode switching preserves active session context without wiping conversation!
  const pickMode = (nextMode: TutorMode) => {
    setMode(nextMode);
    if (activeSession) {
      const updated = saveTutorSession({
        ...activeSession,
        mode: nextMode,
      });
      setActiveSessionId(updated.id);
    }
  };

  const startNewSession = (overrides?: Partial<TutorSession>) => {
    if (busy) return;
    const nextLang = overrides?.targetLang ?? learning;
    const nextMode = overrides?.mode ?? mode;
    const nextLevel = overrides?.level ?? level;
    const created = createTutorSession({
      profileId: profile.id,
      targetLang: nextLang,
      nativeLang: nextLang === uiLang ? (nextLang === "ka" ? "en" : "ka") : uiLang,
      level: nextLevel,
      mode: nextMode,
      ...(overrides?.scenario ? { scenario: overrides.scenario } : {}),
      ...(overrides?.photoScene ? { photoScene: overrides.photoScene } : {}),
      topic: overrides?.topic ?? topic,
      goal: overrides?.goal ?? goal,
      correctionPref: prefs.correctionPref,
    });
    setLearning(created.targetLang);
    setLevel(created.level);
    setMode(created.mode);
    setScenario(created.scenario);
    setTopic(created.topic);
    setGoal(created.goal);
    setActiveSessionId(created.id);
    setError(null);
    setRetrySession(null);
    return created;
  };

  const startScene = (id: RoleplayScenarioId) => {
    if (busy) return;
    setMode("roleplay");
    setScenario(id);
    const created =
      activeSession && activeSession.messages.length === 0 && activeSession.status === "active"
        ? saveTutorSession({ ...activeSession, mode: "roleplay", scenario: id })
        : startNewSession({ mode: "roleplay", scenario: id });
    if (created) {
      setActiveSessionId(created.id);
      void executeTurn(created);
    }
  };

  const resumeSession = (s: TutorSession) => {
    setActiveSessionId(s.id);
    setLearning(s.targetLang);
    setLevel(s.level);
    setMode(s.mode);
    setScenario(s.scenario);
    setTopic(s.topic);
    setGoal(s.goal);
    setError(null);
    setRetrySession(null);
    setMobilePanel("none");
  };

  const handleDeleteSession = (sessionId: string) => {
    deleteTutorSession(profile.id, sessionId);
    if (auth.user) {
      void callDeleteCloud({ data: { sessionId } }).catch(() => {});
    }
    if (activeSessionId === sessionId) {
      const remaining = sessions.filter((s) => s.id !== sessionId);
      setActiveSessionId(remaining[0]?.id ?? null);
    }
  };

  // Handle photo-scene handoff from /scan once on mount
  useEffect(() => {
    const text = takeScene();
    const explicitLang = takeSceneTargetLang();
    if (!text || !settings.aiConsent) return;
    const lang = explicitLang ?? detectLang(text) ?? "he";
    const created = createTutorSession({
      profileId: profile.id,
      targetLang: lang,
      nativeLang: lang === uiLang ? (lang === "ka" ? "en" : "ka") : uiLang,
      level,
      mode: "roleplay",
      photoScene: text,
      topic: t("სცენა ფოტოდან"),
      goal,
      correctionPref: prefs.correctionPref,
    });
    setLearning(lang);
    setMode("roleplay");
    setScenario(undefined);
    setActiveSessionId(created.id);
    void executeTurn(created);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once for handed-off scan scene
  }, []);

  const handleSummarize = async () => {
    if (!activeSession || activeSession.messages.length === 0 || summarizing || busy) return;
    setSummarizing(true);
    setError(null);

    const idempotencyKey = buildSummaryIdempotencyKey(activeSession);
    const res = await callSummarize({
      data: {
        profileId: profile.id,
        idempotencyKey,
        learning: activeSession.targetLang,
        native: activeSession.nativeLang,
        level: activeSession.level,
        mode: activeSession.mode,
        topic: activeSession.topic,
        goal: activeSession.goal,
        messages: activeSession.messages.slice(-40).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      },
    }).catch(() => ({ ok: false as const, error: "unavailable" as const }));

    setSummarizing(false);
    if (!res.ok) {
      setError(mapTutorError(res.error));
      return;
    }

    const completed = saveTutorSession({
      ...activeSession,
      status: "completed",
      endedAt: Date.now(),
      summary: res.summary,
    });
    setActiveSessionId(completed.id);

    recordLearningEvent({
      profileId: profile.id,
      targetLang: completed.targetLang,
      skill:
        completed.mode === "grammar"
          ? "grammar"
          : completed.mode === "vocabulary"
            ? "vocabulary"
            : "pragmatic",
      eventKind: "completion",
      source: "teacher",
      score: null,
      passed: null,
      conditions: {
        difficulty: completed.level,
        mode: "conversation",
        aiAssisted: true,
        novelContext: completed.mode === "roleplay",
      },
      summary: `session_complete:${completed.mode}`,
    });

    toast.success(t("სესიის შეჯამება მზადაა"));
  };

  const handleSaveVocab = (item: TutorVocabSuggestion): boolean => {
    const srcLang = activeSession?.targetLang ?? learning;
    const tgtLang = activeSession?.nativeLang ?? nativeLang;
    const id = `${srcLang}>${tgtLang}|${normalizeWord(item.word)}`;
    const added = addWord({
      id,
      word: item.word,
      meaning: item.meaning,
      src: srcLang,
      target: tgtLang,
      source: "ai",
      ...(item.note ? { note: item.note } : {}),
      ...(item.example ? { example: item.example } : {}),
    });
    if (added) toast.success(t("შენახულია ლექსიკონში"));
    return added;
  };

  const handleSaveObservedPatterns = (patterns: TutorObservedPattern[]) => {
    const lang = activeSession?.targetLang ?? learning;
    for (const p of patterns) {
      addTutorMemory({
        profileId: profile.id,
        category: p.category,
        origin: "inferred_observation",
        content: p.content,
        reason: p.reason,
        targetLang: lang,
      });
    }
    toast.success(t("არჩეული დაკვირვებები შეინახა მეხსიერებაში"));
  };

  const handleReportMessage = (msgId: string, reason: FeedbackReason, details: string) => {
    if (!activeSession) return;
    const updated = saveTutorSession({
      ...activeSession,
      messages: activeSession.messages.map((m) => (m.id === msgId ? { ...m, reported: true } : m)),
    });
    setActiveSessionId(updated.id);
    if (auth.user) {
      void callSubmitFeedback({
        data: {
          profileId: profile.id,
          sessionId: activeSession.id,
          messageId: msgId,
          reason,
          details,
        },
      }).catch(() => {});
    }
    toast.success(t("უკუკავშირი მიღებულია. მადლობა."));
  };

  const handleCloudSync = async () => {
    if (!auth.user || syncing) return;
    setSyncing(true);
    try {
      const cloud = await callListCloud({ data: { profileId: profile.id } });
      const mergedMems = mergeTutorMemories(memories, cloud.memories);
      const mergedSess = mergeTutorSessions(sessions, cloud.sessions);
      replaceTutorState(mergedMems, mergedSess);
      await callSyncCloud({
        data: {
          memories: mergedMems.filter((m) => m.profileId === profile.id).slice(0, 50),
          sessions: mergedSess.filter((s) => s.profileId === profile.id).slice(0, 15),
        },
      });
      toast.success(t("მეხსიერება და სესიები სინქრონიზდა"));
    } catch {
      toast.error(t("სინქრონიზაცია ვერ მოხერხდა"));
    } finally {
      setSyncing(false);
    }
  };

  // Explicit user-triggered voice transcription (Start / Stop). Never records in background.
  const voiceSupported = canListen() || canRecordAudio();

  const stopVoiceCapture = () => {
    stopSpeechRef.current?.();
    stopSpeechRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const startVoiceCapture = async () => {
    if (recording || transcribing || busy) return;
    setVoiceNote(null);

    if (canListen()) {
      setRecording(true);
      stopSpeechRef.current = listenOnce(VOICE_LOCALE[learning], (res) => {
        stopSpeechRef.current = null;
        setRecording(false);
        if ("heard" in res && res.heard[0]) {
          const text = res.heard[0].trim();
          setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
          setVoiceNote(t("ტრანსკრიპტი მზადაა — შეამოწმე და სურვილისამებრ ჩაასწორე გაგზავნამდე."));
        } else {
          setVoiceNote(t("ხმა ვერ ამოიცნო. სცადე ხელახლა ან აკრიფე ტექსტით."));
        }
      });
      return;
    }

    if (!canRecordAudio()) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
            ? "audio/ogg;codecs=opus"
            : MediaRecorder.isTypeSupported("audio/ogg")
              ? "audio/ogg"
              : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = rec;
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setRecording(false);
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 200) return;
        setTranscribing(true);
        try {
          const audio = await blobToBase64(blob);
          const safeMime =
            mimeType === "audio/webm;codecs=opus" ||
            mimeType === "audio/webm" ||
            mimeType === "audio/ogg;codecs=opus" ||
            mimeType === "audio/ogg" ||
            mimeType === "audio/mp4"
              ? mimeType
              : "audio/webm";
          const res = await callTranscribe({
            data: { profileId: profile.id, audio, mime: safeMime, language: learning },
          });
          if (res.transcript) {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${res.transcript}` : res.transcript));
            setVoiceNote(t("ტრანსკრიპტი მზადაა — შეამოწმე და სურვილისამებრ ჩაასწორე გაგზავნამდე."));
          } else if (
            res.error === "rate_limited" ||
            res.error === "quota_exceeded" ||
            res.error === "unconfigured" ||
            res.error === "credits"
          ) {
            setVoiceNote(mapTutorError(res.error));
          } else {
            setVoiceNote(t("ხმის გარდაქმნა ვერ მოხერხდა. აკრიფე ტექსტით."));
          }
        } catch {
          setVoiceNote(t("ხმის გარდაქმნა ვერ მოხერხდა. აკრიფე ტექსტით."));
        } finally {
          setTranscribing(false);
        }
      };
      setRecording(true);
      rec.start();
    } catch {
      setRecording(false);
      setVoiceNote(t("მიკროფონზე წვდომა არ არის დაშვებული. გააგრძელე ტექსტით."));
    }
  };

  if (!settings.aiConsent) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-display text-4xl font-bold">{t("AI მასწავლებელი")}</h1>
        <p className="mt-4 text-muted-foreground">
          {t("მასწავლებელს AI დამუშავება სჭირდება, რომელიც გამორთულია.")}
        </p>
        <Button asChild variant="outline" className="mt-3 rounded-full">
          <Link to="/settings">{t("ჩართვა")}</Link>
        </Button>
      </main>
    );
  }

  const msgs = activeSession?.messages ?? [];
  const activeModeMeta = TUTOR_MODES.find((m) => m.id === mode);

  return (
    <main
      dir={uiLang === "he" ? "rtl" : "ltr"}
      className="mx-auto max-w-6xl px-4 py-7 lg:px-8"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            AI <span className="text-gold">{t("მასწავლებელი")}</span>
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {t("ადაპტური დიალოგი გამჭვირვალე სასწავლო მეხსიერებით და სტრუქტურირებული უკუკავშირით.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-full"
            onClick={() => startNewSession()}
            disabled={busy}
          >
            <Plus className="h-4 w-4" />
            <span>{t("ახალი სესია")}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-full"
            onClick={() => {
              setShowHistoryDesktop((v) => !v);
              setMobilePanel((p) => (p === "history" ? "none" : "history"));
            }}
          >
            <History className="h-4 w-4" />
            <span>
              {t("სესიები")} ({sessions.length})
            </span>
          </Button>
          <Button
            type="button"
            variant={showPronunciationStudio ? "default" : "outline"}
            size="sm"
            className={cn("h-9 rounded-full", showPronunciationStudio && "bg-gold text-primary-foreground shadow-glow")}
            onClick={() => setShowPronunciationStudio((v) => !v)}
          >
            <Activity className="h-4 w-4" />
            <span>{t("გამოთქმის სტუდია")}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-full lg:hidden"
            onClick={() => setMobilePanel((p) => (p === "memory" ? "none" : "memory"))}
          >
            <Brain className="h-4 w-4 text-primary" />
            <span>
              {t("მეხსიერება")} ({memories.filter((m) => m.targetLang === learning).length})
            </span>
          </Button>
          {auth.user && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-full"
              disabled={syncing}
              onClick={() => void handleCloudSync()}
            >
              <Cloud className={cn("h-4 w-4", syncing && "animate-pulse")} />
              <span>{t("სინქრონიზაცია")}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Session controls bar */}
      <section className="mt-5 space-y-3 rounded-3xl luxury-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Dropdown
            label={t("სასწავლო ენა")}
            value={learning}
            onChange={(v) => {
              setLearning(v);
              if (activeSession && activeSession.messages.length === 0) {
                saveTutorSession({ ...activeSession, targetLang: v });
              } else {
                startNewSession({ targetLang: v });
              }
            }}
            options={[
              { value: "he" as Lang, label: t("ვსწავლობ: עברית") },
              { value: "en" as Lang, label: t("ვსწავლობ: English") },
              { value: "ka" as Lang, label: t("Learning: ქართული") },
            ]}
          />
          <Dropdown
            label={t("დონე")}
            value={level}
            onChange={(v) => {
              setLevel(v);
              if (activeSession) saveTutorSession({ ...activeSession, level: v });
            }}
            options={LEVELS.map((l) => ({ value: l, label: l }))}
          />
          <Dropdown
            label={t("შესწორების სტილი")}
            value={prefs.correctionPref}
            onChange={(v: CorrectionPreference) => {
              updateTutorPrefs(profile.id, { correctionPref: v });
              if (activeSession) saveTutorSession({ ...activeSession, correctionPref: v });
            }}
            options={[
              { value: "immediate" as CorrectionPreference, label: t(CORRECTION_PREF_LABEL.immediate) },
              {
                value: "after_response" as CorrectionPreference,
                label: t(CORRECTION_PREF_LABEL.after_response),
              },
              {
                value: "on_request" as CorrectionPreference,
                label: t(CORRECTION_PREF_LABEL.on_request),
              },
            ]}
          />
          {canSpeak() && (
            <div className="ms-auto flex items-center gap-1.5 rounded-full border border-border/70 bg-background/70 px-3 py-1 text-xs">
              <Volume2 className="h-3.5 w-3.5 text-primary" />
              <span className="text-muted-foreground">{t("სიჩქარე")}</span>
              {TTS_RATES.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => updateTutorPrefs(profile.id, { ttsRate: rate })}
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-medium transition-colors",
                    prefs.ttsRate === rate
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {rate}x
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 6 Supported Tutor Modes (switching preserves conversation context) */}
        <div role="tablist" aria-label={t("სწავლების რეჟიმი")} className="flex gap-1.5 overflow-x-auto pb-1">
          {TUTOR_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => pickMode(m.id)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all",
                mode === m.id
                  ? "border-primary bg-gold text-primary-foreground shadow-glow"
                  : "border-border/70 bg-card/80 text-muted-foreground hover:border-primary/35 hover:text-foreground",
              )}
            >
              {t(m.labelKey)}
            </button>
          ))}
        </div>

        {activeModeMeta && (
          <p className="text-xs text-muted-foreground">{t(activeModeMeta.descKey)}</p>
        )}

        {/* Topic, Goal & Toggles */}
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            dir="auto"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              if (activeSession) saveTutorSession({ ...activeSession, topic: e.target.value });
            }}
            placeholder={t("თემა (არასავალდებულო, მაგ: საყიდლები, სამსახური)")}
            aria-label={t("სესიის თემა")}
            className="h-9 text-xs"
          />
          <Input
            dir="auto"
            value={goal}
            onChange={(e) => {
              setGoal(e.target.value);
              if (activeSession) saveTutorSession({ ...activeSession, goal: e.target.value });
            }}
            placeholder={t("მიზანი (არასავალდებულო, მაგ: წარსული დროის ვარჯიში)")}
            aria-label={t("სესიის მიზანი")}
            className="h-9 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <label className="flex cursor-pointer items-center gap-2">
            <Switch
              checked={prefs.hintsEnabled}
              onCheckedChange={(v) => updateTutorPrefs(profile.id, { hintsEnabled: v })}
            />
            <span>{t("მინიშნებები")}</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <Switch
              checked={prefs.nativeExplanations}
              onCheckedChange={(v) => updateTutorPrefs(profile.id, { nativeExplanations: v })}
            />
            <span>{t("განმარტება მშობლიურ ენაზე")}</span>
          </label>
        </div>
      </section>

      {/* Exam Prep explicit practice-only disclosure */}
      {mode === "exam_prep" && (
        <div
          data-testid="exam-prep-disclaimer"
          className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-foreground"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <p>{t("მხოლოდ სავარჯიშო პრაქტიკა — ეს არ არის ოფიციალური გამოცდის ან სერტიფიკატის შედეგი.")}</p>
        </div>
      )}

      {/* Roleplay scenarios */}
      {mode === "roleplay" && (
        <section aria-label={t("სიტუაციები")} className="mt-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SCENARIOS.map(({ id, titleKey, placeKey, icon: Icon }) => (
              <button
                key={id}
                type="button"
                disabled={busy}
                aria-pressed={scenario === id}
                onClick={() => startScene(id)}
                className={cn(
                  "press rounded-2xl p-3 text-start transition-all disabled:opacity-60",
                  scenario === id
                    ? "bg-gold text-primary-foreground shadow-glow"
                    : "luxury-surface hover:border-primary/40",
                )}
              >
                <Icon className="h-4.5 w-4.5" />
                <span className="mt-2 block text-xs font-semibold leading-tight">
                  {t(titleKey)}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block text-[11px]",
                    scenario === id ? "opacity-85" : "text-muted-foreground",
                  )}
                >
                  {t(scenarioPlaceKey(id, placeKey, learning))}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Photo scene banner from /scan */}
      {activeSession?.photoScene && (
        <p
          data-testid="photo-scene"
          className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 rounded-2xl border border-primary/30 bg-primary/10 p-3.5 text-sm"
        >
          <Camera className="mt-0.5 h-4 w-4 text-primary" />
          <span className="min-w-0">
            <b className="block">{t("სცენა შენი ფოტოდან")}</b>
            <span dir="auto" className="line-clamp-2 text-muted-foreground">
              {activeSession.photoScene}
            </span>
          </span>
        </p>
      )}

      {/* Session history drawer (collapsible) */}
      {(showHistoryDesktop || mobilePanel === "history") && (
        <section
          aria-label={t("შენახული სესიები")}
          className="mt-4 rounded-3xl luxury-card p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">{t("შენახული სესიები")}</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => {
                setShowHistoryDesktop(false);
                if (mobilePanel === "history") setMobilePanel("none");
              }}
            >
              {t("დახურვა")}
            </Button>
          </div>
          {sessions.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">{t("შენახული სესიები ჯერ არ არის.")}</p>
          ) : (
            <ul className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sessions.map((s) => {
                const isCurrent = s.id === activeSession?.id;
                const modeLabel = TUTOR_MODES.find((m) => m.id === s.mode)?.labelKey ?? s.mode;
                return (
                  <li
                    key={s.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-xs",
                      isCurrent
                        ? "border-primary/50 bg-primary/10"
                        : "border-border/70 bg-background-alt/60",
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-start"
                      onClick={() => resumeSession(s)}
                    >
                      <span className="flex items-center gap-1.5 font-semibold text-foreground">
                        {s.status === "completed" && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-verified" />
                        )}
                        <span className="truncate">{s.topic || t(modeLabel)}</span>
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {s.targetLang.toUpperCase()} · {s.level} · {s.messages.length}{" "}
                        {t("შეტყობინება")}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={t("სესიის წაშლა")}
                      onClick={() => handleDeleteSession(s.id)}
                      className="rounded-md p-1 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Mobile collapsible Memory Panel */}
      {mobilePanel === "memory" && (
        <div className="mt-4 lg:hidden">
          <MemoryPanel
            targetLang={learning}
            level={level}
            prefs={prefs}
            intelPrefs={intelPrefs}
            memories={memories}
            onToggleGlobalPause={(paused) => updateTutorPrefs(profile.id, { memoryPaused: paused })}
            onAddMemory={(input) =>
              addTutorMemory({
                profileId: profile.id,
                category: input.category,
                origin: "explicit_saved",
                content: input.content,
                reason: input.reason,
                targetLang: learning,
              })
            }
            onUpdateMemory={(id, patch) => updateTutorMemory(profile.id, id, patch)}
            onDeleteMemory={(id) => {
              deleteTutorMemory(profile.id, id);
              if (auth.user) void callDeleteCloud({ data: { memoryId: id } }).catch(() => {});
            }}
            onClearAllMemories={() => {
              clearTutorMemoriesForProfile(profile.id);
              if (auth.user)
                void callDeleteCloud({ data: { profileId: profile.id } }).catch(() => {});
              toast.success(t("მეხსიერება გასუფთავდა"));
            }}
          />
        </div>
      )}

      {/* Main split workspace: Conversation primary + Visible Learning Memory sidebar on desktop */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0 space-y-4">
          {/* Conversation Stream */}
          <div className="min-h-[44vh] space-y-3.5 rounded-3xl luxury-card p-4 sm:p-6">
            {msgs.length === 0 && !streamingTurn ? (
              <div className="grid place-items-center py-10 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
                  <GraduationCap className="h-7 w-7" />
                </span>
                <p className="mt-4 max-w-md text-sm text-muted-foreground">
                  {mode === "roleplay"
                    ? t("აირჩიე სიტუაცია ზემოთ — მასწავლებელი სცენას თავად დაიწყებს — ან დაიწყე თავისუფალი როლური თამაში.")
                    : t("აირჩიე რეჟიმი და დაიწყე საუბარი.")}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-5 h-auto max-w-full rounded-3xl border border-border/70 px-5 py-2.5 text-center whitespace-normal break-words hover:border-primary/40"
                  onClick={() => void send(t(STARTERS[mode]))}
                >
                  {t(STARTERS[mode])}
                </Button>
              </div>
            ) : (
              <>
                {msgs.map((m) => (
                  <TutorMessageBubble
                    key={m.id}
                    msg={m}
                    targetLang={activeSession?.targetLang ?? learning}
                    nativeLang={activeSession?.nativeLang ?? nativeLang}
                    ttsRate={prefs.ttsRate}
                    showNativeByDefault={prefs.nativeExplanations}
                    onSaveVocab={handleSaveVocab}
                    onReportMessage={handleReportMessage}
                    onPracticePronunciation={(phrase) => {
                      setPronunciationTarget(phrase);
                      setShowPronunciationStudio(true);
                    }}
                  />
                ))}
                {streamingTurn && (
                  <TutorMessageBubble
                    key={streamingTurn.id}
                    msg={{
                      id: streamingTurn.id,
                      role: "assistant",
                      content: streamingTurn.content,
                      timestamp: Date.now(),
                      mode: streamingTurn.mode,
                    }}
                    targetLang={activeSession?.targetLang ?? learning}
                    nativeLang={activeSession?.nativeLang ?? nativeLang}
                    ttsRate={prefs.ttsRate}
                    showNativeByDefault={prefs.nativeExplanations}
                    isStreaming
                    onSaveVocab={handleSaveVocab}
                    onReportMessage={handleReportMessage}
                  />
                )}
              </>
            )}

            {busy && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <p className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span>{streamingTurn?.content ? t("პასუხობს…") : t("ფიქრობს…")}</span>
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-full text-xs"
                  onClick={stopGeneration}
                >
                  <Square className="h-3 w-3" />
                  <span>{t("გენერაციის შეჩერება")}</span>
                </Button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
              >
                <span>{error}</span>
                {retrySession && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-full border-destructive/40 text-xs"
                    onClick={() => void executeTurn(retrySession)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t("თავიდან ცდა")}</span>
                  </Button>
                )}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {showPronunciationStudio && (
            <PronunciationStudio
              profileId={profile.id}
              targetLang={activeSession?.targetLang ?? learning}
              uiLang={uiLang}
              ttsRate={prefs.ttsRate}
              targetText={pronunciationTarget}
              onTargetTextChange={setPronunciationTarget}
              memoryPaused={prefs.memoryPaused}
              onSaveObservation={(obs) => {
                addTutorMemory({
                  profileId: profile.id,
                  category: obs.category,
                  origin: "inferred_observation",
                  content: obs.content,
                  reason: obs.reason,
                  targetLang: activeSession?.targetLang ?? learning,
                });
              }}
            />
          )}

          {/* Grounded End-of-Session Summary */}
          {activeSession?.summary && (
            <SessionSummaryCard
              key={`${activeSession.id}:${activeSession.summary.idempotencyKey}`}
              summary={activeSession.summary}
              targetLang={activeSession.targetLang}
              nativeLang={activeSession.nativeLang}
              memoryPaused={prefs.memoryPaused}
              onSaveVocab={handleSaveVocab}
              onSaveObservedPatterns={handleSaveObservedPatterns}
              onStartTaskPrompt={(prompt) => {
                setInput(prompt);
                composerRef.current?.focus();
              }}
            />
          )}

          {/* Session end / summarize toolbar */}
          {msgs.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-xs text-muted-foreground">
                {activeSession?.status === "completed"
                  ? t("სესია შეჯამებულია — შეგიძლია გააგრძელო საუბარი ან დაიწყო ახალი.")
                  : t("როცა მზად იქნები, შეაჯამე სესია სიტყვებისა და შეცდომების შესანახად.")}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-full"
                disabled={summarizing || busy}
                onClick={() => void handleSummarize()}
              >
                {summarizing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileCheck2 className="h-4 w-4 text-primary" />
                )}
                <span>
                  {activeSession?.summary
                    ? t("შეჯამების განახლება")
                    : t("სესიის დასრულება და შეჯამება")}
                </span>
              </Button>
            </div>
          )}

          {/* Composer with explicit Voice Input (optional, editable transcript, honest disclosure) */}
          <form
            className="sticky bottom-3 space-y-2 rounded-2xl luxury-card p-2.5 shadow-glow"
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            {(recording || transcribing || voiceNote) && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-1.5 text-xs text-foreground"
              >
                {recording && (
                  <>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-destructive" />
                    <span>{t("მიკროფონი ჩართულია — დააჭირე გაჩერებას როცა დაასრულებ.")}</span>
                  </>
                )}
                {transcribing && (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>{t("ხმა გარდაიქმნება ტექსტად…")}</span>
                  </>
                )}
                {!recording && !transcribing && voiceNote && (
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span>{voiceNote}</span>
                    <div className="flex items-center gap-1.5">
                      {input.trim() && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 rounded-full px-2 text-[11px]"
                          aria-label={t("ტექსტის გასუფთავება")}
                          onClick={() => {
                            setInput("");
                            setVoiceNote(null);
                          }}
                        >
                          {t("გასუფთავება")}
                        </Button>
                      )}
                      <button
                        type="button"
                        aria-label={t("დახურვა")}
                        onClick={() => setVoiceNote(null)}
                        className="rounded-md p-0.5 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-end gap-2">
              {voiceSupported && (
                <Button
                  type="button"
                  size="icon"
                  variant={recording ? "destructive" : "outline"}
                  className="h-11 w-11 shrink-0 rounded-full"
                  disabled={busy || transcribing}
                  aria-label={recording ? t("ჩაწერის შეჩერება") : t("ხმოვანი შეყვანა")}
                  onClick={() => (recording ? stopVoiceCapture() : void startVoiceCapture())}
                >
                  {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </Button>
              )}

              <Textarea
                ref={composerRef}
                dir="auto"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send(input);
                  }
                }}
                placeholder={t("დაწერე პასუხი ან კითხვა…")}
                className="min-h-11 resize-none border-0 bg-transparent focus-visible:ring-0"
                rows={1}
              />

              <Button
                type="submit"
                size="icon"
                className="h-11 w-11 shrink-0 rounded-full bg-gold shadow-glow"
                disabled={busy || !input.trim()}
                aria-label={t("გაგზავნა")}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </form>

          <div className="space-y-1 text-center text-xs text-muted-foreground">
            <p>{t("AI-ის ახსნები შეიძლება შეიცავდეს შეცდომებს და არ არის ავტორიტეტული ლექსიკონი.")}</p>
            {voiceSupported && (
              <p>
                {t("ხმოვანი შეყვანა მხოლოდ ტექსტად გარდაიქმნება — აუდიო არ ინახება და გამოთქმის აკუსტიკური ქულა არ იზომება.")}{" "}
                <Link to="/coach" className="underline underline-offset-2 hover:text-primary">
                  {t("ხმამაღლა კითხვის მწვრთნელი")}
                </Link>
              </p>
            )}
          </div>
        </div>

        {/* Desktop visible Learning Memory sidebar */}
        <div className="hidden lg:sticky lg:top-20 lg:block">
          <MemoryPanel
            targetLang={learning}
            level={level}
            prefs={prefs}
            intelPrefs={intelPrefs}
            memories={memories}
            onToggleGlobalPause={(paused) => updateTutorPrefs(profile.id, { memoryPaused: paused })}
            onAddMemory={(input) =>
              addTutorMemory({
                profileId: profile.id,
                category: input.category,
                origin: "explicit_saved",
                content: input.content,
                reason: input.reason,
                targetLang: learning,
              })
            }
            onUpdateMemory={(id, patch) => updateTutorMemory(profile.id, id, patch)}
            onDeleteMemory={(id) => {
              deleteTutorMemory(profile.id, id);
              if (auth.user) void callDeleteCloud({ data: { memoryId: id } }).catch(() => {});
            }}
            onClearAllMemories={() => {
              clearTutorMemoriesForProfile(profile.id);
              if (auth.user)
                void callDeleteCloud({ data: { profileId: profile.id } }).catch(() => {});
              toast.success(t("მეხსიერება გასუფთავდა"));
            }}
          />
        </div>
      </div>
    </main>
  );
}
