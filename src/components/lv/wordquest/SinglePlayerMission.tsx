// Interactive runner for all 6 WordQuest Single-Player mini-games:
// Word Hunt, Listening Quest, Sentence Builder (Drag & Drop + Tap), 3D Memory Match, Speaking Quest, and Boss Battle.
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Heart,
  HelpCircle,
  Mic,
  MicOff,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Timer,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { similarity } from "@/lib/practice";
import { canListen, canSpeak, listenOnce } from "@/lib/speech";
import type { Lang } from "@/lib/text";
import { sayWord } from "@/lib/voice";
import {
  buildListeningQuestions,
  buildMemoryPairs,
  buildSentenceTasks,
  buildSpeakingTasks,
  buildWordHuntQuestions,
  playWordQuestTone,
  type IslandDefinition,
  type LexiMood,
  type MissionDefinition,
  type WordHuntQuestion,
} from "@/lib/wordquest";
import type { SubmitMissionClientPayload } from "@/lib/wordquest-client";
import { cn } from "@/lib/utils";
import { LexiFox } from "./LexiFox";

type SinglePlayerMissionProps = {
  island: IslandDefinition;
  mission: MissionDefinition;
  learningLang: Lang;
  explanationLang: Lang;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (payload: SubmitMissionClientPayload) => Promise<void> | void;
};

function localeForLang(lang: Lang): string {
  if (lang === "he") return "he-IL";
  if (lang === "en") return "en-US";
  return "ka-GE";
}

type MemoryCard = {
  uid: string;
  pairId: string;
  text: string;
  kind: "word" | "meaning";
  matched: boolean;
};

export function SinglePlayerMission({
  island,
  mission,
  learningLang,
  explanationLang,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}: SinglePlayerMissionProps) {
  const t = useT();
  const [seed] = useState(() => `${mission.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const [submitting, setSubmitting] = useState(false);

  // Shared HUD state
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [lexiMood, setLexiMood] = useState<LexiMood>("idle");
  const [lexiLine, setLexiLine] = useState(() => t("მზად ხარ? ერთად გავიმარჯვოთ!"));

  // Questions / tasks derived deterministically from seed
  const choiceQuestions = useMemo<WordHuntQuestion[]>(() => {
    if (mission.mode === "listening") {
      return buildListeningQuestions({
        islandId: island.id,
        learningLang,
        explanationLang,
        count: mission.questionCount,
        seed,
      });
    }
    if (mission.mode === "word_hunt" || mission.mode === "boss") {
      return buildWordHuntQuestions({
        islandId: island.id,
        learningLang,
        explanationLang,
        count: mission.questionCount,
        seed,
      });
    }
    return [];
  }, [island.id, learningLang, explanationLang, mission.mode, mission.questionCount, seed]);

  const sentenceTasks = useMemo(() => {
    if (mission.mode !== "sentence_builder") return [];
    return buildSentenceTasks({
      islandId: island.id,
      learningLang,
      explanationLang,
      count: mission.questionCount,
      seed,
    });
  }, [island.id, learningLang, explanationLang, mission.mode, mission.questionCount, seed]);

  const memoryPairs = useMemo(() => {
    if (mission.mode !== "memory") return [];
    return buildMemoryPairs({
      islandId: island.id,
      learningLang,
      explanationLang,
      count: mission.questionCount,
      seed,
    });
  }, [island.id, learningLang, explanationLang, mission.mode, mission.questionCount, seed]);

  const speakingTasks = useMemo(() => {
    if (mission.mode !== "speaking") return [];
    return buildSpeakingTasks({
      islandId: island.id,
      learningLang,
      explanationLang,
      count: mission.questionCount,
      seed,
    });
  }, [island.id, learningLang, explanationLang, mission.mode, mission.questionCount, seed]);

  // ---- Choice & Boss state ----
  const [qIdx, setQIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [choiceFeedback, setChoiceFeedback] = useState<{
    correct: boolean;
    explanation: string;
    correctAnswer: string;
  } | null>(null);
  const [choiceAnswers, setChoiceAnswers] = useState<
    Array<{ index: number; choice: string; responseMs: number; isCorrect: boolean }>
  >([]);
  const questionStartRef = useRef<number>(Date.now());
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const choiceAnswersRef = useRef<
    Array<{ index: number; choice: string; responseMs: number; isCorrect: boolean }>
  >([]);
  const playerHeartsRef = useRef<number>(3);
  const maxComboRef = useRef<number>(0);
  const [bossHp, setBossHp] = useState<number>(mission.bossMaxHp ?? 100);
  const [playerHearts, setPlayerHearts] = useState(3);
  const [bossHitAnim, setBossHitAnim] = useState(false);
  const [ttsAvailable, setTtsAvailable] = useState(true);

  useEffect(() => {
    questionStartRef.current = Date.now();
  }, [qIdx]);

  useEffect(() => {
    setTtsAvailable(canSpeak());
    if (mission.mode === "listening" && choiceQuestions[qIdx]) {
      void sayWord(choiceQuestions[qIdx]!.speechText, localeForLang(learningLang));
    }
  }, [mission.mode, qIdx, choiceQuestions, learningLang]);

  const advanceChoiceQuestion = useCallback(async () => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (submitting) return;
    const isLast =
      qIdx + 1 >= choiceQuestions.length || (mission.mode === "boss" && playerHeartsRef.current <= 0);
    if (!isLast) {
      setQIdx((i) => i + 1);
      setSelectedChoice(null);
      setChoiceFeedback(null);
      setLexiMood("idle");
      return;
    }

    setSubmitting(true);
    const answersSnapshot = choiceAnswersRef.current;
    const correctCount = answersSnapshot.filter((a) => a.isCorrect).length;
    const fastCount = answersSnapshot.filter((a) => a.isCorrect && a.responseMs <= 5500).length;
    const defeatedBoss = mission.mode !== "boss" || playerHeartsRef.current > 0;
    playWordQuestTone(defeatedBoss ? "win" : "miss", soundEnabled);
    await onFinish({
      missionId: mission.id,
      courseLang: learningLang,
      explanationLang,
      seed,
      answers: answersSnapshot.map((a) => ({
        index: a.index,
        choice: a.choice,
        responseMs: a.responseMs,
      })),
      localSummaryFallback: {
        correctCount,
        totalCount: choiceQuestions.length,
        fastCount,
        maxCombo: maxComboRef.current,
      },
    });
  }, [
    choiceQuestions.length,
    explanationLang,
    learningLang,
    mission.id,
    mission.mode,
    onFinish,
    qIdx,
    seed,
    soundEnabled,
    submitting,
  ]);

  useEffect(() => {
    if (!choiceFeedback || submitting) return;
    const delayMs = mission.mode === "word_hunt" ? 1400 : 1900;
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      void advanceChoiceQuestion();
    }, delayMs);
    return () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
  }, [choiceFeedback, submitting, mission.mode, advanceChoiceQuestion]);

  const submitChoiceAnswer = (option: string) => {
    const q = choiceQuestions[qIdx];
    if (!q || choiceFeedback || submitting) return;
    const responseMs = Math.max(200, Date.now() - questionStartRef.current);
    const isCorrect = option === q.correctAnswer;

    const nextAnswers = [...choiceAnswersRef.current, { index: qIdx, choice: option, responseMs, isCorrect }];
    choiceAnswersRef.current = nextAnswers;
    setChoiceAnswers(nextAnswers);
    setSelectedChoice(option);
    setChoiceFeedback({
      correct: isCorrect,
      explanation: q.explanation,
      correctAnswer: q.correctAnswer,
    });

    if (isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      const nextMaxCombo = Math.max(maxComboRef.current, nextCombo);
      maxComboRef.current = nextMaxCombo;
      setMaxCombo(nextMaxCombo);
      setLexiMood("victory");
      setLexiLine(nextCombo >= 3 ? t("სუპერ სერია! ბრწყინვალედ მიდიხარ!") : t("ზუსტად! ყოჩაღ!"));
      playWordQuestTone("hit", soundEnabled);
      if (mission.mode === "boss") {
        const dmg = Math.ceil((mission.bossMaxHp ?? 100) / Math.max(1, choiceQuestions.length - 1));
        setBossHp((hp) => Math.max(0, hp - dmg));
        setBossHitAnim(true);
        window.setTimeout(() => setBossHitAnim(false), 450);
      }
    } else {
      setCombo(0);
      setLexiMood("thinking");
      playWordQuestTone("miss", soundEnabled);
      if (mission.mode === "boss") {
        const nextHearts = Math.max(0, playerHeartsRef.current - 1);
        playerHeartsRef.current = nextHearts;
        setPlayerHearts(nextHearts);
        setLexiLine(
          nextHearts === 0
            ? t("გული ამოიწურა — არ დანებდე, თავიდან სცადე!")
            : t("არა უშავს! ნახე განმარტება და გააგრძელე."),
        );
      } else {
        setLexiLine(t("არა უშავს! ნახე განმარტება და გააგრძელე."));
      }
    }
  };

  // ---- Sentence Builder state (Drag & Drop + Click/Tap) ----
  const [sIdx, setSIdx] = useState(0);
  const [bankTokens, setBankTokens] = useState<Array<{ id: string; text: string }>>([]);
  const [builtTokens, setBuiltTokens] = useState<Array<{ id: string; text: string }>>([]);
  const [sentenceChecked, setSentenceChecked] = useState<{
    correct: boolean;
    targetSentence: string;
    explanation: string;
  } | null>(null);
  const [sentenceAnswers, setSentenceAnswers] = useState<
    Array<{ index: number; choice: string; responseMs: number; isCorrect: boolean }>
  >([]);
  const sentenceStartRef = useRef<number>(Date.now());

  useEffect(() => {
    const task = sentenceTasks[sIdx];
    if (!task) return;
    setBankTokens(task.shuffledTokens.map((text, idx) => ({ id: `${sIdx}-${idx}`, text })));
    setBuiltTokens([]);
    setSentenceChecked(null);
    sentenceStartRef.current = Date.now();
  }, [sIdx, sentenceTasks]);

  const moveTokenToAnswer = (tokId: string) => {
    if (sentenceChecked) return;
    const found = bankTokens.find((x) => x.id === tokId);
    if (!found) return;
    setBankTokens((b) => b.filter((x) => x.id !== tokId));
    setBuiltTokens((prev) => [...prev, found]);
    playWordQuestTone("flip", soundEnabled);
  };

  const moveTokenToBank = (tokId: string) => {
    if (sentenceChecked) return;
    const found = builtTokens.find((x) => x.id === tokId);
    if (!found) return;
    setBuiltTokens((prev) => prev.filter((x) => x.id !== tokId));
    setBankTokens((b) => [...b, found]);
  };

  const handleDragStart = (e: DragEvent<HTMLButtonElement>, id: string) => {
    e.dataTransfer.setData("text/plain", id);
  };

  const handleDropToAnswer = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (id) moveTokenToAnswer(id);
  };

  const handleDropToBank = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (id) moveTokenToBank(id);
  };

  const checkSentence = () => {
    const task = sentenceTasks[sIdx];
    if (!task || sentenceChecked || builtTokens.length === 0) return;
    const joined = builtTokens.map((x) => x.text).join(" ").replace(/\s+/g, " ").trim();
    const expected = task.targetSentence.replace(/\s+/g, " ").trim();
    const isCorrect = joined === expected;
    const responseMs = Math.max(400, Date.now() - sentenceStartRef.current);

    setSentenceAnswers((prev) => [...prev, { index: sIdx, choice: joined, responseMs, isCorrect }]);
    setSentenceChecked({
      correct: isCorrect,
      targetSentence: task.targetSentence,
      explanation: task.explanation,
    });
    if (isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setLexiMood("victory");
      setLexiLine(t("მშვენიერი წინადადებაა!"));
      playWordQuestTone("hit", soundEnabled);
    } else {
      setCombo(0);
      setLexiMood("thinking");
      setLexiLine(t("შეამოწმე სიტყვათწყობა — თითქმის გამოვიდა!"));
      playWordQuestTone("miss", soundEnabled);
    }
  };

  const nextSentence = async () => {
    if (submitting) return;
    if (sIdx + 1 < sentenceTasks.length) {
      setSIdx((i) => i + 1);
      setLexiMood("idle");
      return;
    }
    setSubmitting(true);
    playWordQuestTone("win", soundEnabled);
    const correctCount = sentenceAnswers.filter((a) => a.isCorrect).length;
    const fastCount = sentenceAnswers.filter((a) => a.isCorrect && a.responseMs <= 12000).length;
    await onFinish({
      missionId: mission.id,
      courseLang: learningLang,
      explanationLang,
      seed,
      answers: sentenceAnswers.map((a) => ({
        index: a.index,
        choice: a.choice,
        responseMs: a.responseMs,
      })),
      localSummaryFallback: {
        correctCount,
        totalCount: sentenceTasks.length,
        fastCount,
        maxCombo,
      },
    });
  };

  // ---- Memory Match state ----
  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [flippedIds, setFlippedIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const memoryStartRef = useRef<number>(Date.now());
  const memoryCompleteSentRef = useRef(false);

  useEffect(() => {
    if (mission.mode !== "memory") return;
    const deck: MemoryCard[] = [];
    memoryPairs.forEach((p, idx) => {
      deck.push({ uid: `w-${idx}`, pairId: p.id, text: p.word, kind: "word", matched: false });
      deck.push({ uid: `m-${idx}`, pairId: p.id, text: p.meaning, kind: "meaning", matched: false });
    });
    // Deterministic Fisher-Yates using pair ids
    for (let i = deck.length - 1; i > 0; i--) {
      const j = (i * 7 + deck[i]!.pairId.length * 3) % (i + 1);
      const tmp = deck[i]!;
      deck[i] = deck[j]!;
      deck[j] = tmp;
    }
    setCards(deck);
    setFlippedIds([]);
    setMoves(0);
    setElapsedSec(0);
    memoryStartRef.current = Date.now();
    memoryCompleteSentRef.current = false;
  }, [mission.mode, memoryPairs]);

  useEffect(() => {
    if (mission.mode !== "memory") return;
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - memoryStartRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mission.mode]);

  const matchedPairsCount = cards.filter((c) => c.matched).length / 2;

  const flipCard = (cardUid: string) => {
    if (submitting || flippedIds.length >= 2) return;
    const target = cards.find((c) => c.uid === cardUid);
    if (!target || target.matched || flippedIds.includes(cardUid)) return;

    playWordQuestTone("flip", soundEnabled);
    const nextFlipped = [...flippedIds, cardUid];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [aUid, bUid] = nextFlipped;
      const a = cards.find((c) => c.uid === aUid)!;
      const b = cards.find((c) => c.uid === bUid)!;

      if (a.pairId === b.pairId && a.kind !== b.kind) {
        const nextCards = cards.map((c) =>
          c.pairId === a.pairId ? { ...c, matched: true } : c,
        );
        setCards(nextCards);
        setFlippedIds([]);
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        setMaxCombo((m) => Math.max(m, nextCombo));
        setLexiMood("victory");
        setLexiLine(t("ბრავო! სწორი წყვილი იპოვე!"));
        playWordQuestTone("hit", soundEnabled);

        if (nextCards.every((c) => c.matched) && !memoryCompleteSentRef.current) {
          memoryCompleteSentRef.current = true;
          const elapsedMs = Math.max(1000, Date.now() - memoryStartRef.current);
          window.setTimeout(async () => {
            setSubmitting(true);
            playWordQuestTone("win", soundEnabled);
            await onFinish({
              missionId: mission.id,
              courseLang: learningLang,
              explanationLang,
              seed,
              memoryResult: {
                pairsMatched: memoryPairs.length,
                moves: nextMoves,
                elapsedMs,
              },
              localSummaryFallback: {
                correctCount: memoryPairs.length,
                totalCount: memoryPairs.length,
                fastCount: elapsedMs <= memoryPairs.length * 7000 ? 3 : 1,
                maxCombo: Math.max(maxCombo, nextCombo),
              },
            });
          }, 420);
        }
      } else {
        setCombo(0);
        setLexiMood("thinking");
        playWordQuestTone("miss", soundEnabled);
        window.setTimeout(() => {
          setFlippedIds([]);
        }, 680);
      }
    }
  };

  // ---- Speaking Quest state (honest STT + explicit graceful fallback) ----
  const [spIdx, setSpIdx] = useState(0);
  const [speechSupported] = useState(() => canListen());
  const [listeningNow, setListeningNow] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [heardText, setHeardText] = useState<string | null>(null);
  const [speakResult, setSpeakResult] = useState<{ passed: boolean; scorePct: number | null; honestSelfCheck?: boolean } | null>(null);
  const [verifiedSpeakingCount, setVerifiedSpeakingCount] = useState(0);
  const stopListenRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopListenRef.current?.();
    };
  }, []);

  const startSpeakingCapture = () => {
    const task = speakingTasks[spIdx];
    if (!task || listeningNow || speakResult) return;
    if (!speechSupported) {
      setSpeechError("unsupported");
      return;
    }
    setSpeechError(null);
    setHeardText(null);
    setListeningNow(true);
    stopListenRef.current = listenOnce(localeForLang(learningLang), (res) => {
      setListeningNow(false);
      if ("error" in res) {
        setSpeechError(res.error);
        setLexiMood("thinking");
        setLexiLine(t("მიკროფონი ვერ დაფიქსირდა — შეგიძლია თავიდან სცადო ან წაკითხვა დაადასტურო."));
        return;
      }
      const bestHeard = res.heard[0] ?? "";
      const bestScore = Math.max(...res.heard.map((h) => similarity(h, task.speechText)), 0);
      setHeardText(bestHeard);
      const passed = bestScore >= 60;
      setSpeakResult({ passed, scorePct: bestScore });
      if (passed) {
        setVerifiedSpeakingCount((c) => c + 1);
        setCombo((c) => c + 1);
        setMaxCombo((m) => Math.max(m, combo + 1));
        setLexiMood("victory");
        setLexiLine(t("მშვენიერი გამოთქმაა!"));
        playWordQuestTone("hit", soundEnabled);
      } else {
        setCombo(0);
        setLexiMood("thinking");
        setLexiLine(t("თითქმის გამოვიდა — მოუსმინე კიდევ ერთხელ და სცადე!"));
        playWordQuestTone("miss", soundEnabled);
      }
    });
  };

  const confirmHonestSelfPractice = () => {
    if (speakResult) return;
    setVerifiedSpeakingCount((c) => c + 1);
    setSpeakResult({ passed: true, scorePct: null, honestSelfCheck: true });
    setLexiMood("victory");
    setLexiLine(t("ყოჩაღ! დამოუკიდებელი პრაქტიკაც ძალიან მნიშვნელოვანია."));
    playWordQuestTone("hit", soundEnabled);
  };

  const advanceSpeaking = async (skip = false) => {
    if (submitting) return;
    const totalCount = speakingTasks.length;
    const finalVerified = skip ? verifiedSpeakingCount : verifiedSpeakingCount;
    if (spIdx + 1 < totalCount) {
      setSpIdx((i) => i + 1);
      setSpeechError(null);
      setHeardText(null);
      setSpeakResult(null);
      setLexiMood("idle");
      return;
    }
    setSubmitting(true);
    playWordQuestTone("win", soundEnabled);
    await onFinish({
      missionId: mission.id,
      courseLang: learningLang,
      explanationLang,
      seed,
      speakingResult: {
        verifiedCount: finalVerified,
        totalCount,
      },
      localSummaryFallback: {
        correctCount: finalVerified,
        totalCount,
        fastCount: 0,
        maxCombo,
      },
    });
  };

  // Current step progress calculation
  const totalSteps =
    mission.mode === "memory"
      ? memoryPairs.length
      : mission.mode === "sentence_builder"
        ? sentenceTasks.length
        : mission.mode === "speaking"
          ? speakingTasks.length
          : choiceQuestions.length;

  const currentStep =
    mission.mode === "memory"
      ? matchedPairsCount
      : mission.mode === "sentence_builder"
        ? sIdx + (sentenceChecked ? 1 : 0)
        : mission.mode === "speaking"
          ? spIdx + (speakResult ? 1 : 0)
          : qIdx + (choiceFeedback ? 1 : 0);

  const pct = totalSteps > 0 ? Math.min(100, Math.round((currentStep / totalSteps) * 100)) : 0;

  return (
    <div data-testid="wordquest-active-mission" className="mx-auto max-w-3xl space-y-5">
      {/* Top Mission Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/85 px-4 py-3 backdrop-blur-md">
        <Button type="button" variant="ghost" size="sm" onClick={onBack} className="min-h-11 gap-1.5 rounded-xl">
          <ArrowLeft className="h-4 w-4" />
          <span>{t("კუნძულზე დაბრუნება")}</span>
        </Button>

        <div className="flex items-center gap-3 text-sm font-semibold tabular-nums">
          {combo >= 2 ? (
            <span className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-amber-400">
              <Flame className="h-4 w-4" />
              {combo}x
            </span>
          ) : null}

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={t("ხმოვანი ეფექტები")}
            className="grid h-10 w-10 place-items-center rounded-xl border border-border bg-secondary/70 text-foreground transition-colors hover:bg-secondary"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4 text-muted-foreground" />}
          </button>
        </div>
      </div>

      {/* Progress & Lexi Companion */}
      <div className="rounded-3xl border border-border bg-card/90 p-4 shadow-xl md:p-5">
        <div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
          <span>
            {t(island.nameKey)} · {t(mission.titleKey)}
          </span>
          <span className="tabular-nums">{pct}%</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
          <div
            style={{ width: `${pct}%` }}
            className="h-full rounded-full bg-gold transition-all duration-300"
          />
        </div>

        <div className="mt-4">
          <LexiFox mood={lexiMood} size="sm" speech={lexiLine} compactBubble />
        </div>
      </div>

      {/* BOSS HUD (for boss mode) */}
      {mission.mode === "boss" ? (
        <div
          className={cn(
            "rounded-3xl border border-rose-500/35 bg-gradient-to-br from-rose-950/75 via-slate-900 to-amber-950/60 p-4 text-slate-100 shadow-2xl md:p-5",
            bossHitAnim && "animate-shake",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-14 w-14 place-items-center rounded-2xl border border-rose-400/40 bg-rose-500/20 text-3xl shadow-inner">
                {island.id === "crystal_mountain" ? "🗿" : island.id === "dragons_challenge" ? "🐉" : "⚔️"}
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                  <Swords className="h-3.5 w-3.5" />
                  {t("ბოსთან ბრძოლა")}
                </div>
                <h3 className="text-lg font-bold">{t(mission.bossNameKey ?? "კუნძულის მცველი")}</h3>
              </div>
            </div>

            <div className="flex items-center gap-1.5" aria-label={t("მოთამაშის სიცოცხლე")}>
              {[0, 1, 2].map((h) => (
                <Heart
                  key={h}
                  className={cn(
                    "h-5 w-5 transition-transform",
                    h < playerHearts ? "fill-rose-500 text-rose-400 scale-100" : "text-slate-600 scale-90",
                  )}
                />
              ))}
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs font-semibold text-rose-200 tabular-nums">
              <span>{t("ბოსის სიცოცხლე")}</span>
              <span>
                {bossHp} / {mission.bossMaxHp ?? 100} HP
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-950/80">
              <div
                style={{ width: `${Math.round((bossHp / (mission.bossMaxHp ?? 100)) * 100)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-300"
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* MODE 1, 2, 6: WORD HUNT / LISTENING QUEST / BOSS BATTLE */}
      {(mission.mode === "word_hunt" || mission.mode === "listening" || mission.mode === "boss") && choiceQuestions[qIdx] ? (
        <div className="rounded-3xl luxury-card p-5 md:p-7">
          {(() => {
            const q = choiceQuestions[qIdx]!;
            const isListening = mission.mode === "listening";
            return (
              <div className="space-y-5">
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-secondary/45 p-6 text-center">
                  <span className="text-4xl" aria-hidden="true">
                    {q.emoji}
                  </span>

                  {isListening ? (
                    <>
                      <p className="text-sm font-medium text-muted-foreground">
                        {t("მოუსმინე სიტყვას და აირჩიე სწორი მნიშვნელობა")}
                      </p>
                      <Button
                        type="button"
                        size="lg"
                        onClick={() => void sayWord(q.speechText, localeForLang(learningLang))}
                        className="min-h-12 gap-2 rounded-2xl bg-gold px-6 text-primary-foreground shadow-glow"
                      >
                        <Volume2 className="h-5 w-5" />
                        <span>{t("მოსმენა თავიდან")}</span>
                      </Button>
                      {!ttsAvailable ? (
                        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                          {t("ბრაუზერის ხმა ამ მოწყობილობაზე მიუწვდომელია — სიტყვა:")} <strong>{q.prompt}</strong>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {t("მინიშნება: სიტყვის ნახვა შეგიძლია პასუხის შემდეგ")}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
                        {q.prompt}
                      </h2>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void sayWord(q.speechText, localeForLang(learningLang))}
                        className="min-h-10 gap-1.5 rounded-xl"
                      >
                        <Volume2 className="h-4 w-4 text-primary" />
                        <span>{t("გახმოვანება")}</span>
                      </Button>
                    </>
                  )}
                </div>

                {/* 4 Options */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const isPicked = selectedChoice === opt;
                    const isRight = opt === q.correctAnswer;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={Boolean(choiceFeedback)}
                        onClick={() => submitChoiceAnswer(opt)}
                        className={cn(
                          "press min-h-[56px] rounded-2xl border p-4 text-start text-base font-semibold transition-all",
                          !choiceFeedback &&
                            "border-border bg-secondary/50 hover:border-primary/60 hover:bg-secondary",
                          choiceFeedback && isRight &&
                            "border-emerald-500 bg-emerald-500/15 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]",
                          choiceFeedback && isPicked && !isRight &&
                            "animate-shake border-rose-500 bg-rose-500/15 text-rose-300",
                          choiceFeedback && !isPicked && !isRight && "opacity-55",
                        )}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {/* Feedback + Next */}
                {choiceFeedback ? (
                  <div
                    className={cn(
                      "animate-rise rounded-2xl border p-4",
                      choiceFeedback.correct
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "border-rose-500/40 bg-rose-500/10",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {choiceFeedback.correct ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                      )}
                      <div className="min-w-0 flex-1 space-y-1 text-sm">
                        <p className="font-bold">
                          {choiceFeedback.correct
                            ? t("სწორია!")
                            : `${t("სწორი პასუხი:")} ${choiceFeedback.correctAnswer}`}
                        </p>
                        <p className="text-muted-foreground">
                          <strong>{q.prompt}</strong> — {choiceFeedback.explanation}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium text-muted-foreground">
                        {mission.mode === "boss" && playerHearts <= 0
                          ? t("ბრძოლა დასრულდა — შეგიძლია ხელახლა სცადო")
                          : t("შემდეგი კითხვა ავტომატურად იტვირთება...")}
                      </span>
                      <Button
                        type="button"
                        disabled={submitting}
                        onClick={() => void advanceChoiceQuestion()}
                        className="min-h-11 rounded-xl bg-gold px-5 text-primary-foreground shadow-glow"
                      >
                        {submitting
                          ? t("ჯილდო ითვლება...")
                          : qIdx + 1 >= choiceQuestions.length || (mission.mode === "boss" && playerHearts <= 0)
                            ? t("მისიის დასრულება")
                            : t("შემდეგი კითხვა")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })()}
        </div>
      ) : null}

      {/* MODE 3: SENTENCE BUILDER (DRAG & DROP + TAP) */}
      {mission.mode === "sentence_builder" && sentenceTasks[sIdx] ? (
        <div className="rounded-3xl luxury-card p-5 md:p-7">
          {(() => {
            const task = sentenceTasks[sIdx]!;
            return (
              <div className="space-y-5">
                <div className="rounded-2xl border border-border bg-secondary/45 p-4 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("ააწყვე წინადადება")}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold md:text-2xl">
                    {task.meaningPrompt}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("გადმოიტანე ან დააწკაპუნე სიტყვებს სწორი თანმიმდევრობით")}
                  </p>
                </div>

                {/* Dropzone / Built Answer Tray */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDropToAnswer}
                  data-testid="sentence-dropzone"
                  className="min-h-[82px] rounded-2xl border-2 border-dashed border-primary/40 bg-secondary/35 p-3.5"
                >
                  {builtTokens.length === 0 ? (
                    <p className="py-3 text-center text-sm text-muted-foreground">
                      {t("აქ ჩაალაგე არჩეული სიტყვები...")}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {builtTokens.map((tok) => (
                        <button
                          key={tok.id}
                          type="button"
                          draggable={!sentenceChecked}
                          onDragStart={(e) => handleDragStart(e, tok.id)}
                          disabled={Boolean(sentenceChecked)}
                          onClick={() => moveTokenToBank(tok.id)}
                          className="press min-h-11 cursor-grab rounded-xl border border-primary/50 bg-primary/15 px-3.5 py-2 text-sm font-semibold text-foreground active:cursor-grabbing"
                        >
                          {tok.text}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Available Word Bank (supports drop back to bank) */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDropToBank}
                  data-testid="sentence-bank"
                  className="flex min-h-[54px] flex-wrap gap-2.5 rounded-2xl border border-border/50 bg-secondary/15 p-2.5"
                >
                  {bankTokens.map((tok) => (
                    <button
                      key={tok.id}
                      type="button"
                      draggable={!sentenceChecked}
                      onDragStart={(e) => handleDragStart(e, tok.id)}
                      disabled={Boolean(sentenceChecked)}
                      onClick={() => moveTokenToAnswer(tok.id)}
                      className="press min-h-11 cursor-grab rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold shadow-sm hover:border-primary/60 active:cursor-grabbing"
                    >
                      {tok.text}
                    </button>
                  ))}
                </div>

                {!sentenceChecked ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setBankTokens(task.shuffledTokens.map((text, idx) => ({ id: `${sIdx}-${idx}`, text })));
                        setBuiltTokens([]);
                      }}
                      className="min-h-11 gap-1.5 rounded-xl"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{t("თავიდან")}</span>
                    </Button>
                    <Button
                      type="button"
                      disabled={builtTokens.length === 0}
                      onClick={checkSentence}
                      className="min-h-11 rounded-xl bg-gold px-6 text-primary-foreground shadow-glow"
                    >
                      {t("შემოწმება")}
                    </Button>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "animate-rise rounded-2xl border p-4",
                      sentenceChecked.correct
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "border-rose-500/40 bg-rose-500/10",
                    )}
                  >
                    <p className="font-bold">
                      {sentenceChecked.correct
                        ? t("ბრწყინვალეა! წინადადება სწორია.")
                        : `${t("სწორი ვარიანტი:")} ${sentenceChecked.targetSentence}`}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{sentenceChecked.explanation}</p>
                    <div className="mt-4 flex justify-end">
                      <Button
                        type="button"
                        disabled={submitting}
                        onClick={() => void nextSentence()}
                        className="min-h-11 rounded-xl bg-gold px-5 text-primary-foreground shadow-glow"
                      >
                        {submitting
                          ? t("ჯილდო ითვლება...")
                          : sIdx + 1 >= sentenceTasks.length
                            ? t("მისიის დასრულება")
                            : t("შემდეგი წინადადება")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      ) : null}

      {/* MODE 4: 3D MEMORY MATCH */}
      {mission.mode === "memory" ? (
        <div className="rounded-3xl luxury-card p-5 md:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/50 px-4 py-2.5 text-sm font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-primary" />
              {t("ნაპოვნი წყვილები")}: {matchedPairsCount}/{memoryPairs.length}
            </span>
            <span className="inline-flex items-center gap-4 text-muted-foreground">
              <span>
                {t("სვლები")}: {moves}
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer className="h-4 w-4" />
                {elapsedSec}s
              </span>
            </span>
          </div>

          <div className="wq-perspective grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {cards.map((card) => {
              const revealed = card.matched || flippedIds.includes(card.uid);
              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => flipCard(card.uid)}
                  aria-label={revealed ? card.text : t("დაფარული ბარათი")}
                  className="group h-24 w-full focus:outline-none sm:h-28"
                >
                  <div
                    className={cn(
                      "preserve-3d relative h-full w-full transition-transform duration-500",
                      revealed && "rotate-y-180",
                    )}
                  >
                    {/* Front (Hidden Back of Card) */}
                    <div className="backface-hidden absolute inset-0 grid place-items-center rounded-2xl border border-amber-400/35 bg-gradient-to-br from-slate-800 to-slate-900 text-amber-300 shadow-md group-hover:border-amber-300/70">
                      <HelpCircle className="h-6 w-6 opacity-80" />
                    </div>

                    {/* Back (Revealed Word/Meaning) */}
                    <div
                      className={cn(
                        "backface-hidden rotate-y-180 absolute inset-0 flex items-center justify-center rounded-2xl border p-2.5 text-center text-sm font-bold shadow-md",
                        card.matched
                          ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                          : "border-primary/50 bg-card text-foreground",
                      )}
                    >
                      <span className="line-clamp-3">{card.text}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* MODE 5: SPEAKING QUEST (REAL MIC + HONEST FALLBACK) */}
      {mission.mode === "speaking" && speakingTasks[spIdx] ? (
        <div className="rounded-3xl luxury-card p-5 md:p-7">
          {(() => {
            const task = speakingTasks[spIdx]!;
            return (
              <div className="space-y-5">
                <div className="rounded-2xl border border-border bg-secondary/45 p-6 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("წარმოთქვი ხმამაღლა")}
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-bold md:text-4xl">
                    {task.targetText}
                  </h2>
                  <p className="mt-2 text-base font-medium text-primary">
                    {task.translationHint}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{task.explanation}</p>

                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void sayWord(task.speechText, localeForLang(learningLang))}
                      className="min-h-11 gap-2 rounded-xl"
                    >
                      <Volume2 className="h-4 w-4 text-primary" />
                      <span>{t("მაგალითის მოსმენა")}</span>
                    </Button>

                    {speechSupported ? (
                      <Button
                        type="button"
                        disabled={listeningNow || Boolean(speakResult)}
                        onClick={startSpeakingCapture}
                        className={cn(
                          "min-h-11 gap-2 rounded-xl px-5 shadow-glow",
                          listeningNow
                            ? "animate-pulse bg-rose-600 text-white"
                            : "bg-gold text-primary-foreground",
                        )}
                      >
                        <Mic className="h-4 w-4" />
                        <span>{listeningNow ? t("გისმენ...") : t("ჩაწერა მიკროფონით")}</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Explicit Honest Fallback when browser STT is unavailable or denied */}
                {(!speechSupported || speechError) && !speakResult ? (
                  <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-sm">
                    <div className="flex items-start gap-2.5">
                      {!speechSupported ? (
                        <MicOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                      ) : (
                        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                      )}
                      <div className="space-y-2">
                        <p className="font-semibold text-foreground">
                          {!speechSupported
                            ? t("ხმის ამოცნობა ამ მოწყობილობაზე მიუწვდომელია")
                            : `${t("მიკროფონის სტატუსი:")} ${speechError}`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t("მოუსმინე გამოთქმას, გაიმეორე ხმამაღლა და მონიშნე წაკითხულად ან გადადი შემდეგზე.")}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            onClick={confirmHonestSelfPractice}
                            className="min-h-10 rounded-xl bg-gold text-primary-foreground"
                          >
                            {t("წავიკითხე ხმამაღლა")}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void advanceSpeaking(true)}
                            className="min-h-10 rounded-xl"
                          >
                            {t("გამოტოვება")}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                {speakResult ? (
                  <div
                    className={cn(
                      "animate-rise rounded-2xl border p-4",
                      speakResult.passed
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "border-rose-500/40 bg-rose-500/10",
                    )}
                  >
                    <p className="font-bold">
                      {speakResult.honestSelfCheck
                        ? t("დამოუკიდებელი პრაქტიკა დაფიქსირდა")
                        : speakResult.passed
                          ? `${t("მშვენიერია!")} (${speakResult.scorePct}%)`
                          : `${t("სცადე კიდევ ერთხელ")} (${speakResult.scorePct}%)`}
                    </p>
                    {heardText ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("დაფიქსირდა:")} &ldquo;{heardText}&rdquo;
                      </p>
                    ) : null}

                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      {!speakResult.passed ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setSpeakResult(null);
                            setHeardText(null);
                          }}
                          className="min-h-11 rounded-xl"
                        >
                          {t("თავიდან ცდა")}
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        disabled={submitting}
                        onClick={() => void advanceSpeaking(false)}
                        className="min-h-11 rounded-xl bg-gold px-5 text-primary-foreground shadow-glow"
                      >
                        {submitting
                          ? t("ჯილდო ითვლება...")
                          : spIdx + 1 >= speakingTasks.length
                            ? t("მისიის დასრულება")
                            : t("შემდეგი ფრაზა")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })()}
        </div>
      ) : null}
    </div>
  );
}
