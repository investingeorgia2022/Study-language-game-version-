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
import {
  getAdaptiveWordProfile,
  getSolvedWordKeys,
  recordWordAttempt,
  resetCourseWordMastery,
} from "@/lib/wordquest-mastery";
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
  compactInScene?: boolean | undefined;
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
  compactInScene = false,
}: SinglePlayerMissionProps) {
  const t = useT();
  const [resetEpoch, setResetEpoch] = useState(0);
  const [seed, setSeed] = useState(
    () => `${mission.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );
  const [submitting, setSubmitting] = useState(false);
  const mountedRef = useRef(true);
  const pendingTimersRef = useRef<number[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    const timers = pendingTimersRef.current;
    return () => {
      mountedRef.current = false;
      for (const tid of timers) window.clearTimeout(tid);
      timers.length = 0;
    };
  }, []);

  const scheduleSafeTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      pendingTimersRef.current = pendingTimersRef.current.filter((tId) => tId !== id);
      if (mountedRef.current) fn();
    }, ms);
    pendingTimersRef.current.push(id);
    return id;
  }, []);

  // Adaptive word-level progression snapshot (computed per mission seed so indices stay stable mid-run)
  const [masteryProfile, setMasteryProfile] = useState(() =>
    getAdaptiveWordProfile(learningLang, explanationLang),
  );
  const [levelUpToast, setLevelUpToast] = useState<string | null>(null);
  const solvedSnapshot = useMemo(
    () => getSolvedWordKeys(learningLang, explanationLang),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [learningLang, explanationLang, seed, resetEpoch],
  );
  const initialDifficulty = useMemo(
    () => getAdaptiveWordProfile(learningLang, explanationLang).preferredDifficulty,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [learningLang, explanationLang, seed, resetEpoch],
  );

  // Shared HUD state
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [lexiMood, setLexiMood] = useState<LexiMood>("idle");
  const [lexiLine, setLexiLine] = useState(() => t("მზად ხარ? ერთად გავიმარჯვოთ!"));

  // Questions / tasks derived deterministically from seed, excluding already-solved words
  const choiceQuestions = useMemo<WordHuntQuestion[]>(() => {
    if (mission.mode === "listening") {
      return buildListeningQuestions({
        islandId: island.id,
        learningLang,
        explanationLang,
        count: mission.questionCount,
        seed,
        excludeSolvedWords: solvedSnapshot,
        preferredDifficulty: initialDifficulty,
      });
    }
    if (mission.mode === "word_hunt" || mission.mode === "boss") {
      return buildWordHuntQuestions({
        islandId: island.id,
        learningLang,
        explanationLang,
        count: mission.questionCount,
        seed,
        excludeSolvedWords: solvedSnapshot,
        preferredDifficulty: initialDifficulty,
      });
    }
    return [];
  }, [
    island.id,
    learningLang,
    explanationLang,
    mission.mode,
    mission.questionCount,
    seed,
    solvedSnapshot,
    initialDifficulty,
  ]);

  const sentenceTasks = useMemo(() => {
    if (mission.mode !== "sentence_builder") return [];
    return buildSentenceTasks({
      islandId: island.id,
      learningLang,
      explanationLang,
      count: mission.questionCount,
      seed,
      excludeSolvedWords: solvedSnapshot,
      preferredDifficulty: initialDifficulty,
    });
  }, [
    island.id,
    learningLang,
    explanationLang,
    mission.mode,
    mission.questionCount,
    seed,
    solvedSnapshot,
    initialDifficulty,
  ]);

  const memoryPairs = useMemo(() => {
    if (mission.mode !== "memory") return [];
    return buildMemoryPairs({
      islandId: island.id,
      learningLang,
      explanationLang,
      count: mission.questionCount,
      seed,
      excludeSolvedWords: solvedSnapshot,
      preferredDifficulty: initialDifficulty,
    });
  }, [
    island.id,
    learningLang,
    explanationLang,
    mission.mode,
    mission.questionCount,
    seed,
    solvedSnapshot,
    initialDifficulty,
  ]);

  const speakingTasks = useMemo(() => {
    if (mission.mode !== "speaking") return [];
    return buildSpeakingTasks({
      islandId: island.id,
      learningLang,
      explanationLang,
      count: mission.questionCount,
      seed,
      excludeSolvedWords: solvedSnapshot,
      preferredDifficulty: initialDifficulty,
    });
  }, [
    island.id,
    learningLang,
    explanationLang,
    mission.mode,
    mission.questionCount,
    seed,
    solvedSnapshot,
    initialDifficulty,
  ]);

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
    try {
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
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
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

    const masteryRes = recordWordAttempt({
      learningLang,
      explanationLang,
      word: q.prompt,
      correct: isCorrect,
      responseMs,
      itemDifficulty: q.difficulty ?? mission.difficulty,
    });
    setMasteryProfile(getAdaptiveWordProfile(learningLang, explanationLang));
    if (masteryRes.leveledUp) {
      setLevelUpToast(`${t("სიტყვების დონე გაიზარდა!")} Lv.${masteryRes.courseLevel}`);
      scheduleSafeTimeout(() => setLevelUpToast(null), 2600);
    }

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
        scheduleSafeTimeout(() => setBossHitAnim(false), 450);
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
    const sentMastery = recordWordAttempt({
      learningLang,
      explanationLang,
      word: task.targetSentence,
      correct: isCorrect,
      responseMs,
      itemDifficulty: task.difficulty ?? mission.difficulty,
    });
    setMasteryProfile(getAdaptiveWordProfile(learningLang, explanationLang));
    if (sentMastery.leveledUp) {
      setLevelUpToast(`${t("სიტყვების დონე გაიზარდა!")} Lv.${sentMastery.courseLevel}`);
      scheduleSafeTimeout(() => setLevelUpToast(null), 2600);
    }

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
    try {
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
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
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

        const matchedPair = memoryPairs.find((mp) => mp.id === a.pairId);
        if (matchedPair) {
          recordWordAttempt({
            learningLang,
            explanationLang,
            word: matchedPair.word,
            correct: true,
            responseMs: 3200,
            itemDifficulty: matchedPair.difficulty ?? mission.difficulty,
          });
          setMasteryProfile(getAdaptiveWordProfile(learningLang, explanationLang));
        }

        if (nextCards.every((c) => c.matched) && !memoryCompleteSentRef.current) {
          memoryCompleteSentRef.current = true;
          const elapsedMs = Math.max(1000, Date.now() - memoryStartRef.current);
          scheduleSafeTimeout(() => {
            setSubmitting(true);
            playWordQuestTone("win", soundEnabled);
            void Promise.resolve(
              onFinish({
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
              }),
            ).finally(() => {
              if (mountedRef.current) setSubmitting(false);
            });
          }, 420);
        }
      } else {
        setCombo(0);
        setLexiMood("thinking");
        playWordQuestTone("miss", soundEnabled);
        scheduleSafeTimeout(() => {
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

  const startSpeakingCapture = async () => {
    const task = speakingTasks[spIdx];
    if (!task || listeningNow || speakResult) return;
    if (!speechSupported) {
      setSpeechError(t("ხმის ამოცნობა ამ მოწყობილობაზე მიუწვდომელია"));
      return;
    }
    setSpeechError(null);
    setHeardText(null);
    setListeningNow(true);
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch {
        setListeningNow(false);
        setSpeechError(
          t("მიკროფონის ნებართვა დაბლოკილია — ჩართე ბრაუზერის პარამეტრებში ან გამოიყენე თვითშემოწმება."),
        );
        setLexiMood("thinking");
        setLexiLine(t("მიკროფონზე წვდომა საჭიროა — ან წაიკითხე ხმამაღლა და მონიშნე ქვემოთ."));
        return;
      }
    }
    stopListenRef.current = listenOnce(localeForLang(learningLang), (res) => {
      setListeningNow(false);
      if ("error" in res) {
        const mapped =
          res.error === "not-allowed" || res.error === "service-not-allowed"
            ? t("მიკროფონის ნებართვა დაბლოკილია — ჩართე ბრაუზერის პარამეტრებში ან გამოიყენე თვითშემოწმება.")
            : res.error === "audio-capture"
              ? t("მიკროფონი ვერ მოიძებნა ამ მოწყობილობაზე — გამოიყენე თვითშემოწმება ქვემოთ.")
              : res.error === "no-speech"
                ? t("ხმა ვერ დაფიქსირდა — ილაპარაკე უფრო ახლოს მიკროფონთან ან გამოიყენე თვითშემოწმება.")
                : t("მიკროფონი ვერ დაფიქსირდა — შეგიძლია თავიდან სცადო ან წაკითხვა დაადასტურო.");
        setSpeechError(mapped);
        setLexiMood("thinking");
        setLexiLine(t("მიკროფონი ვერ დაფიქსირდა — შეგიძლია თავიდან სცადო ან წაკითხვა დაადასტურო."));
        return;
      }
      const bestHeard = res.heard[0] ?? "";
      const bestScore = Math.max(...res.heard.map((h) => similarity(h, task.speechText)), 0);
      setHeardText(bestHeard);
      const passed = bestScore >= 60;
      setSpeakResult({ passed, scorePct: bestScore });
      recordWordAttempt({
        learningLang,
        explanationLang,
        word: task.targetText,
        correct: passed,
        responseMs: 4200,
        itemDifficulty: mission.difficulty,
      });
      setMasteryProfile(getAdaptiveWordProfile(learningLang, explanationLang));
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
    const task = speakingTasks[spIdx];
    if (speakResult) return;
    if (task) {
      recordWordAttempt({
        learningLang,
        explanationLang,
        word: task.targetText,
        correct: true,
        responseMs: 4200,
        usedHint: true,
        itemDifficulty: mission.difficulty,
      });
      setMasteryProfile(getAdaptiveWordProfile(learningLang, explanationLang));
    }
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
    try {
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
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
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

  const pct = totalSteps > 0 ? Math.min(100, Math.round((currentStep / totalSteps) * 100)) : 100;

  if (totalSteps === 0) {
    return (
      <div
        data-testid="wordquest-active-mission"
        className={cn(
          "mx-auto space-y-3 text-center",
          compactInScene
            ? "pointer-events-auto w-full max-w-md rounded-2xl border border-emerald-400/50 bg-slate-950/92 p-4 text-slate-100 shadow-2xl"
            : "max-w-xl rounded-3xl border border-emerald-500/40 bg-card p-6 shadow-xl",
        )}
      >
        <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-400" />
        <h3 className="font-display text-lg font-bold">
          {t("ამ კურსის ყველა სიტყვა უკვე გამოცნობილი გაქვს!")}
        </h3>
        <p className="text-xs text-muted-foreground">
          {t("გამოცნობილი სიტყვები აღარ მეორდება. შენი დონე:")}{" "}
          <strong className="text-amber-300">
            Lv.{masteryProfile.courseLevel}/5 ({masteryProfile.levelLabelKa})
          </strong>
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Button type="button" onClick={onBack} className="min-h-10 rounded-xl bg-gold px-4 text-primary-foreground">
            {t("კუნძულზე დაბრუნება")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              resetCourseWordMastery(learningLang, explanationLang);
              setMasteryProfile(getAdaptiveWordProfile(learningLang, explanationLang));
              setResetEpoch((n) => n + 1);
              setSeed(`${mission.id}-reset-${Date.now()}`);
            }}
            className="min-h-10 rounded-xl"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            {t("ხელახალი ვარჯიში")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="wordquest-active-mission"
      className={cn(
        "mx-auto",
        compactInScene
          ? "pointer-events-auto w-full max-w-md max-h-[70dvh] overflow-y-auto space-y-1.5 rounded-2xl border border-amber-400/50 bg-slate-950/96 p-2.5 text-slate-100 shadow-[0_18px_46px_rgba(0,0,0,0.85)]"
          : "max-w-3xl space-y-5",
      )}
    >
      {/* Top Mission Bar */}
      <div
        className={cn(
          "flex items-center justify-between gap-1.5",
          compactInScene
            ? "flex-nowrap border-b border-white/10 pb-1.5"
            : "flex-wrap gap-2 rounded-2xl border border-border bg-card/85 px-4 py-3 backdrop-blur-md",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          className={cn(
            "gap-1 rounded-xl",
            compactInScene ? "h-7 max-w-[140px] px-1.5 text-[11px] text-slate-200 hover:bg-slate-800 sm:max-w-none" : "min-h-11 gap-1.5",
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t("კუნძულზე დაბრუნება")}</span>
        </Button>

        <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold tabular-nums">
          <span className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
            Lv.{masteryProfile.courseLevel}/5
            <span className={compactInScene ? "hidden sm:inline" : "inline"}>
              {" "}· {masteryProfile.levelLabelKa}
            </span>
          </span>

          {combo >= 2 ? (
            <span className="inline-flex items-center gap-0.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-400">
              <Flame className="h-3 w-3" />
              {combo}x
            </span>
          ) : null}

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={t("ხმოვანი ეფექტები")}
            className={cn(
              "grid place-items-center rounded-xl border border-border bg-secondary/70 text-foreground transition-colors hover:bg-secondary",
              compactInScene ? "h-7 w-7 border-white/15 bg-slate-900" : "h-10 w-10",
            )}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-primary" /> : <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />}
          </button>
        </div>
      </div>

      {levelUpToast ? (
        <div className="rounded-xl border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-center text-[11px] font-extrabold text-amber-200">
          ✨ {levelUpToast}
        </div>
      ) : null}

      {/* Progress & Lexi Companion (Compact strip inside 3D scene; full card in hub mode) */}
      {compactInScene ? (
        <div className="space-y-0.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-slate-300">
            <span className="truncate">
              {island.emblem} {t(mission.titleKey)}
            </span>
            <span className="shrink-0 tabular-nums text-amber-300">
              {currentStep}/{totalSteps} · {pct}%
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
            <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-gold transition-all duration-300" />
          </div>
        </div>
      ) : (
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
      )}

      {/* BOSS HUD (for boss mode) */}
      {mission.mode === "boss" ? (
        <div
          className={cn(
            "border border-rose-500/35 bg-gradient-to-br from-rose-950/75 via-slate-900 to-amber-950/60 text-slate-100 shadow-2xl",
            compactInScene ? "rounded-xl px-2.5 py-1.5" : "rounded-3xl p-4 md:p-5",
            bossHitAnim && "animate-shake",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  "grid place-items-center rounded-xl border border-rose-400/40 bg-rose-500/20 shadow-inner",
                  compactInScene ? "h-7 w-7 text-base" : "h-14 w-14 rounded-2xl text-3xl",
                )}
              >
                {island.id === "crystal_mountain" ? "🗿" : island.id === "dragons_challenge" ? "🐉" : "⚔️"}
              </div>
              <div>
                {!compactInScene ? (
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-300">
                    <Swords className="h-3 w-3" />
                    {t("ბოსთან ბრძოლა")}
                  </div>
                ) : null}
                <h3 className={cn("font-bold", compactInScene ? "text-xs" : "text-lg")}>
                  {t(mission.bossNameKey ?? "კუნძულის მცველი")}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-1" aria-label={t("მოთამაშის სიცოცხლე")}>
              {[0, 1, 2].map((h) => (
                <Heart
                  key={h}
                  className={cn(
                    "transition-transform",
                    compactInScene ? "h-3.5 w-3.5" : "h-4 w-4",
                    h < playerHearts ? "fill-rose-500 text-rose-400 scale-100" : "text-slate-600 scale-90",
                  )}
                />
              ))}
            </div>
          </div>

          <div className={compactInScene ? "mt-1" : "mt-2"}>
            <div className="mb-0.5 flex justify-between text-[10px] font-semibold text-rose-200 tabular-nums">
              <span>{t("ბოსის სიცოცხლე")}</span>
              <span>
                {bossHp} / {mission.bossMaxHp ?? 100} HP
              </span>
            </div>
            <div className={cn("w-full overflow-hidden rounded-full bg-slate-950/80", compactInScene ? "h-1.5" : "h-2")}>
              <div
                style={{ width: `${Math.round((bossHp / (mission.bossMaxHp ?? 100)) * 100)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 transition-all duration-300"
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* MODE 1, 2, 6: WORD HUNT / LISTENING QUEST / BOSS BATTLE */}
      {(mission.mode === "word_hunt" || mission.mode === "listening" || mission.mode === "boss") && choiceQuestions[qIdx] ? (
        <div className={cn(compactInScene ? "space-y-1.5" : "rounded-3xl luxury-card p-5 md:p-7")}>
          {(() => {
            const q = choiceQuestions[qIdx]!;
            const isListening = mission.mode === "listening";
            return (
              <div className={cn(compactInScene ? "space-y-1.5" : "space-y-5")}>
                <div
                  className={cn(
                    "flex items-center text-center",
                    compactInScene
                      ? "justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/95 px-2.5 py-1.5 text-start"
                      : "flex-col gap-3 rounded-2xl border border-border bg-secondary/45 p-6",
                  )}
                >
                  {compactInScene ? (
                    <>
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="text-lg shrink-0" aria-hidden="true">
                          {q.emoji}
                        </span>
                        <div className="min-w-0">
                          {isListening ? (
                            <p className="truncate text-xs font-semibold text-slate-200">
                              {!ttsAvailable ? q.prompt : t("მოუსმინე სიტყვას და აირჩიე სწორი მნიშვნელობა")}
                            </p>
                          ) : (
                            <h2 className="truncate font-display text-lg font-black text-white sm:text-xl">
                              {q.prompt}
                            </h2>
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void sayWord(q.speechText, localeForLang(learningLang))}
                        className="h-7 shrink-0 gap-1 rounded-lg border-sky-400/40 bg-sky-500/15 px-2 text-sky-200 hover:bg-sky-500/25"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span className="text-[11px]">{isListening ? t("მოსმენა") : t("გახმოვანება")}</span>
                      </Button>
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
                </div>

                {/* 4 Options */}
                <div className={cn("grid", compactInScene ? "grid-cols-2 gap-1.5" : "grid-cols-1 gap-3 sm:grid-cols-2")}>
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
                          "press border font-semibold transition-all",
                          compactInScene
                            ? "min-h-9 rounded-lg px-2 py-1.5 text-center text-xs leading-tight"
                            : "min-h-[56px] rounded-2xl p-4 text-start text-base",
                          !choiceFeedback &&
                            (compactInScene
                              ? "border-white/15 bg-slate-800/90 text-slate-100 hover:border-amber-400/60"
                              : "border-border bg-secondary/50 hover:border-primary/60 hover:bg-secondary"),
                          choiceFeedback && isRight &&
                            "border-emerald-500 bg-emerald-500/20 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.2)]",
                          choiceFeedback && isPicked && !isRight &&
                            "animate-shake border-rose-500 bg-rose-500/20 text-rose-200",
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
                      "animate-rise border",
                      compactInScene ? "rounded-xl px-2.5 py-2" : "rounded-2xl p-4",
                      choiceFeedback.correct
                        ? "border-emerald-500/40 bg-emerald-500/15"
                        : "border-rose-500/40 bg-rose-500/15",
                    )}
                  >
                    <div className={cn("flex items-start", compactInScene ? "gap-2" : "gap-3")}>
                      {choiceFeedback.correct ? (
                        <CheckCircle2 className={cn("shrink-0 text-emerald-400", compactInScene ? "mt-0.5 h-4 w-4" : "mt-0.5 h-5 w-5")} />
                      ) : (
                        <XCircle className={cn("shrink-0 text-rose-400", compactInScene ? "mt-0.5 h-4 w-4" : "mt-0.5 h-5 w-5")} />
                      )}
                      <div className={cn("min-w-0 flex-1", compactInScene ? "space-y-0.5 text-xs" : "space-y-1 text-sm")}>
                        <p className="font-bold leading-tight">
                          {choiceFeedback.correct
                            ? t("სწორია!")
                            : `${t("სწორი პასუხი:")} ${choiceFeedback.correctAnswer}`}
                        </p>
                        <p className={cn("text-slate-300", compactInScene ? "line-clamp-1 text-[11px]" : "text-muted-foreground")}>
                          <strong>{q.prompt}</strong> — {choiceFeedback.explanation}
                        </p>
                      </div>
                    </div>

                    <div className={cn("flex items-center justify-between gap-2", compactInScene ? "mt-1.5" : "mt-4 flex-wrap gap-3")}>
                      <span className={cn("font-medium text-slate-300", compactInScene ? "truncate text-[10px]" : "text-xs text-muted-foreground")}>
                        {mission.mode === "boss" && playerHearts <= 0
                          ? t("ბრძოლა დასრულდა — შეგიძლია ხელახლა სცადო")
                          : t("შემდეგი კითხვა ავტომატურად იტვირთება...")}
                      </span>
                      <Button
                        type="button"
                        disabled={submitting}
                        onClick={() => void advanceChoiceQuestion()}
                        className={cn(
                          "shrink-0 bg-gold text-primary-foreground shadow-glow",
                          compactInScene ? "h-8 rounded-lg px-3 text-xs font-bold" : "min-h-11 rounded-xl px-5",
                        )}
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
        <div className={cn(compactInScene ? "space-y-1.5" : "rounded-3xl luxury-card p-5 md:p-7")}>
          {(() => {
            const task = sentenceTasks[sIdx]!;
            return (
              <div className={cn(compactInScene ? "space-y-1.5" : "space-y-5")}>
                <div
                  className={cn(
                    "border text-center",
                    compactInScene ? "rounded-xl border-white/10 bg-slate-900/95 p-2" : "rounded-2xl border-border bg-secondary/45 p-4",
                  )}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("ააწყვე წინადადება")}
                  </p>
                  <h2 className={cn("mt-0.5 font-display font-bold", compactInScene ? "text-base" : "mt-1 text-xl md:text-2xl")}>
                    {task.meaningPrompt}
                  </h2>
                  {!compactInScene ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("გადმოიტანე ან დააწკაპუნე სიტყვებს სწორი თანმიმდევრობით")}
                    </p>
                  ) : null}
                </div>

                {/* Dropzone / Built Answer Tray */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDropToAnswer}
                  data-testid="sentence-dropzone"
                  className={cn(
                    "rounded-xl border-2 border-dashed border-primary/40 bg-secondary/35",
                    compactInScene ? "min-h-[48px] p-2" : "min-h-[82px] rounded-2xl p-3.5",
                  )}
                >
                  {builtTokens.length === 0 ? (
                    <p className={cn("text-center text-muted-foreground", compactInScene ? "py-1 text-xs" : "py-3 text-sm")}>
                      {t("აქ ჩაალაგე არჩეული სიტყვები...")}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {builtTokens.map((tok) => (
                        <button
                          key={tok.id}
                          type="button"
                          draggable={!sentenceChecked}
                          onDragStart={(e) => handleDragStart(e, tok.id)}
                          disabled={Boolean(sentenceChecked)}
                          onClick={() => moveTokenToBank(tok.id)}
                          className={cn(
                            "press cursor-grab border border-primary/50 bg-primary/15 font-semibold text-foreground active:cursor-grabbing",
                            compactInScene ? "min-h-8 rounded-lg px-2.5 py-1 text-xs" : "min-h-11 rounded-xl px-3.5 py-2 text-sm",
                          )}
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
                  className={cn(
                    "flex flex-wrap rounded-xl border border-border/50 bg-secondary/15",
                    compactInScene ? "min-h-[40px] gap-1.5 p-1.5" : "min-h-[54px] gap-2.5 rounded-2xl p-2.5",
                  )}
                >
                  {bankTokens.map((tok) => (
                    <button
                      key={tok.id}
                      type="button"
                      draggable={!sentenceChecked}
                      onDragStart={(e) => handleDragStart(e, tok.id)}
                      disabled={Boolean(sentenceChecked)}
                      onClick={() => moveTokenToAnswer(tok.id)}
                      className={cn(
                        "press cursor-grab border border-border bg-card font-semibold shadow-sm hover:border-primary/60 active:cursor-grabbing",
                        compactInScene ? "min-h-8 rounded-lg px-2.5 py-1 text-xs text-slate-100 bg-slate-800/90 border-white/15" : "min-h-11 rounded-xl px-4 py-2 text-sm",
                      )}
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
                      className={cn("gap-1.5 rounded-xl", compactInScene ? "h-8 px-2.5 text-xs" : "min-h-11")}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t("თავიდან")}</span>
                    </Button>
                    <Button
                      type="button"
                      disabled={builtTokens.length === 0}
                      onClick={checkSentence}
                      className={cn("rounded-xl bg-gold text-primary-foreground shadow-glow", compactInScene ? "h-8 px-4 text-xs" : "min-h-11 px-6")}
                    >
                      {t("შემოწმება")}
                    </Button>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "animate-rise border",
                      compactInScene ? "rounded-xl p-2 text-xs" : "rounded-2xl p-4",
                      sentenceChecked.correct
                        ? "border-emerald-500/40 bg-emerald-500/15"
                        : "border-rose-500/40 bg-rose-500/15",
                    )}
                  >
                    <p className="font-bold">
                      {sentenceChecked.correct
                        ? t("ბრწყინვალეა! წინადადება სწორია.")
                        : `${t("სწორი ვარიანტი:")} ${sentenceChecked.targetSentence}`}
                    </p>
                    <p className={cn("mt-0.5", compactInScene ? "line-clamp-1 text-[11px] text-slate-300" : "mt-1 text-sm text-muted-foreground")}>
                      {sentenceChecked.explanation}
                    </p>
                    <div className={cn("flex justify-end", compactInScene ? "mt-1.5" : "mt-4")}>
                      <Button
                        type="button"
                        disabled={submitting}
                        onClick={() => void nextSentence()}
                        className={cn("bg-gold text-primary-foreground shadow-glow", compactInScene ? "h-8 rounded-lg px-3 text-xs" : "min-h-11 rounded-xl px-5")}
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
        <div className={cn(compactInScene ? "space-y-1.5" : "rounded-3xl luxury-card p-5 md:p-6")}>
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 rounded-xl border text-xs font-semibold tabular-nums",
              compactInScene ? "border-white/10 bg-slate-900/95 px-2.5 py-1 text-[11px]" : "mb-4 rounded-2xl border-border bg-secondary/50 px-4 py-2.5 sm:text-sm",
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {t("ნაპოვნი წყვილები")}: {matchedPairsCount}/{memoryPairs.length}
            </span>
            <span className="inline-flex items-center gap-3 text-muted-foreground">
              <span>
                {t("სვლები")}: {moves}
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer className="h-3.5 w-3.5" />
                {elapsedSec}s
              </span>
            </span>
          </div>

          <div className={cn("wq-perspective grid", compactInScene ? "grid-cols-4 gap-1.5" : "grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4")}>
            {cards.map((card) => {
              const revealed = card.matched || flippedIds.includes(card.uid);
              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => flipCard(card.uid)}
                  aria-label={revealed ? card.text : t("დაფარული ბარათი")}
                  className={cn("group w-full focus:outline-none", compactInScene ? "h-14 sm:h-16" : "h-24 sm:h-28")}
                >
                  <div
                    className={cn(
                      "preserve-3d relative h-full w-full transition-transform duration-500",
                      revealed && "rotate-y-180",
                    )}
                  >
                    {/* Front (Hidden Back of Card) */}
                    <div className="backface-hidden absolute inset-0 grid place-items-center rounded-xl border border-amber-400/35 bg-gradient-to-br from-slate-800 to-slate-900 text-amber-300 shadow-md group-hover:border-amber-300/70">
                      <HelpCircle className={cn("opacity-80", compactInScene ? "h-4 w-4" : "h-6 w-6")} />
                    </div>

                    {/* Back (Revealed Word/Meaning) */}
                    <div
                      className={cn(
                        "backface-hidden rotate-y-180 absolute inset-0 flex items-center justify-center rounded-xl border p-1.5 text-center font-bold shadow-md",
                        compactInScene ? "text-[11px] leading-tight" : "rounded-2xl p-2.5 text-sm",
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
        <div className={cn(compactInScene ? "space-y-1.5" : "rounded-3xl luxury-card p-5 md:p-7")}>
          {(() => {
            const task = speakingTasks[spIdx]!;
            return (
              <div className={cn(compactInScene ? "space-y-1.5" : "space-y-5")}>
                <div
                  className={cn(
                    "border text-center",
                    compactInScene ? "rounded-xl border-white/10 bg-slate-900/95 p-2.5" : "rounded-2xl border-border bg-secondary/45 p-6",
                  )}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("წარმოთქვი ხმამაღლა")}
                  </p>
                  <h2 className={cn("font-display font-bold", compactInScene ? "mt-0.5 text-xl" : "mt-2 text-3xl md:text-4xl")}>
                    {task.targetText}
                  </h2>
                  <p className={cn("font-medium text-primary", compactInScene ? "mt-0.5 text-xs" : "mt-2 text-base")}>
                    {task.translationHint}
                  </p>
                  {!compactInScene ? (
                    <p className="mt-1 text-xs text-muted-foreground">{task.explanation}</p>
                  ) : null}

                  <div className={cn("flex flex-wrap justify-center gap-2", compactInScene ? "mt-2" : "mt-4 gap-3")}>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void sayWord(task.speechText, localeForLang(learningLang))}
                      className={cn("gap-1.5 rounded-xl", compactInScene ? "h-8 px-2.5 text-xs" : "min-h-11 gap-2")}
                    >
                      <Volume2 className="h-3.5 w-3.5 text-primary" />
                      <span>{t("მაგალითის მოსმენა")}</span>
                    </Button>

                    {speechSupported ? (
                      <Button
                        type="button"
                        disabled={listeningNow || Boolean(speakResult)}
                        onClick={() => void startSpeakingCapture()}
                        className={cn(
                          "gap-1.5 rounded-xl shadow-glow",
                          compactInScene ? "h-8 px-3 text-xs" : "min-h-11 gap-2 px-5",
                          listeningNow
                            ? "animate-pulse bg-rose-600 text-white"
                            : "bg-gold text-primary-foreground",
                        )}
                      >
                        <Mic className="h-3.5 w-3.5" />
                        <span>{listeningNow ? t("გისმენ...") : t("ჩაწერა მიკროფონით")}</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Explicit Honest Fallback when browser STT is unavailable or denied */}
                {(!speechSupported || speechError) && !speakResult ? (
                  <div className={cn("rounded-xl border border-amber-400/35 bg-amber-500/10", compactInScene ? "p-2.5 text-xs" : "rounded-2xl p-4 text-sm")}>
                    <div className="flex items-start gap-2">
                      {!speechSupported ? (
                        <MicOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      ) : (
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      )}
                      <div className="space-y-1.5">
                        <p className="font-semibold text-foreground">
                          {!speechSupported
                            ? t("ხმის ამოცნობა ამ მოწყობილობაზე მიუწვდომელია")
                            : `${t("მიკროფონის სტატუსი:")} ${speechError}`}
                        </p>
                        {!compactInScene ? (
                          <p className="text-xs text-muted-foreground">
                            {t("მოუსმინე გამოთქმას, გაიმეორე ხმამაღლა და მონიშნე წაკითხულად ან გადადი შემდეგზე.")}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            onClick={confirmHonestSelfPractice}
                            className={cn("rounded-lg bg-gold text-primary-foreground", compactInScene ? "h-8 px-2.5 text-xs" : "min-h-10 rounded-xl")}
                          >
                            {t("წავიკითხე ხმამაღლა")}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void advanceSpeaking(true)}
                            className={cn("rounded-lg", compactInScene ? "h-8 px-2.5 text-xs" : "min-h-10 rounded-xl")}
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
                      "animate-rise border",
                      compactInScene ? "rounded-xl p-2 text-xs" : "rounded-2xl p-4",
                      speakResult.passed
                        ? "border-emerald-500/40 bg-emerald-500/15"
                        : "border-rose-500/40 bg-rose-500/15",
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
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {t("დაფიქსირდა:")} &ldquo;{heardText}&rdquo;
                      </p>
                    ) : null}

                    <div className={cn("flex flex-wrap justify-end gap-2", compactInScene ? "mt-1.5" : "mt-4")}>
                      {!speakResult.passed ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setSpeakResult(null);
                            setHeardText(null);
                          }}
                          className={cn("rounded-lg", compactInScene ? "h-8 px-2.5 text-xs" : "min-h-11 rounded-xl")}
                        >
                          {t("თავიდან ცდა")}
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        disabled={submitting}
                        onClick={() => void advanceSpeaking(false)}
                        className={cn("bg-gold text-primary-foreground shadow-glow", compactInScene ? "h-8 rounded-lg px-3 text-xs" : "min-h-11 rounded-xl px-5")}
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
