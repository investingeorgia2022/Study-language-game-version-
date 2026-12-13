// Real-Time Cinema 3D Adventure Viewport for WordQuest:
// WebGL Depth-Parallax Cinema Worlds + Flood-Matted Animated 3D Fox Characters +
// Volumetric VFX + Cinema Opening Swoop + Adaptive GPU Quality + Embedded Language Quests.
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  ArrowUp,
  Backpack,
  BookOpen,
  CheckCircle2,
  Clapperboard,
  Coins,
  Compass,
  Flame,
  Gem,
  Globe,
  Heart,
  KeyRound,
  Lightbulb,
  Lock,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT, useUiLang } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { getGoogleResult, requestGoogleWord, useTranslationVersion } from "@/lib/translation-service";
import type { Lang } from "@/lib/text";
import { cn } from "@/lib/utils";
import { sayWord } from "@/lib/voice";
import {
  getIsland,
  getMission,
  isIslandUnlocked,
  playWordQuestTone,
  WORDQUEST_ISLANDS,
  type IslandDefinition,
  type IslandId,
  type MissionDefinition,
} from "@/lib/wordquest";
import type { SubmitMissionClientPayload } from "@/lib/wordquest-client";
import {
  getAdaptiveWordProfile,
  getWeakWordKeys,
  isWordSolved,
  normWordKey,
  recordWordAttempt,
} from "@/lib/wordquest-mastery";
import {
  CINEMA_CHARACTERS,
  FOX_HERO_ROSTER,
  getCinemaIslandConfig,
  getFoxHeroMeta,
  loadSelectedFoxHero,
  saveSelectedFoxHero,
  type FoxHeroId,
} from "@/lib/wordquest3d/cinemaAssets";
import {
  buildCinemaWorld,
  createCinemaDisposableRegistry,
  createWordRuneBadgeTexture,
  updateCinemaLexiVisuals,
  type CinemaWorldHandles,
} from "@/lib/wordquest3d/cinemaEngine";
import {
  resolveQualityProfile,
  type QualityTier,
} from "@/lib/wordquest3d/materials";
import {
  computeCompassDirectionAngleDeg,
  loadPersistedWorldState,
  queryWaterSurfaceAt,
  savePersistedWorldState,
  wordLevelForDifficulty,
  WordQuestSimulation,
  type NearbyInteractable,
} from "@/lib/wordquest3d/physics";
import {
  groundHeightAt,
  type ChestSpec,
  type GateSpec,
  type NpcSpec,
  type WordRuneSpec,
} from "@/lib/wordquest3d/worldData";
import { SinglePlayerMission } from "./SinglePlayerMission";

type ActiveOverlay =
  | { kind: "npc_dialogue"; npc: NpcSpec; mission: MissionDefinition; portraitUrl: string }
  | {
      kind: "mission";
      mission: MissionDefinition;
      sourceChestId?: string;
      sourceGateId?: string;
      isBossBattle?: boolean;
    }
  | {
      kind: "word_rune";
      rune: WordRuneSpec;
      options: Array<{ text: string; isCorrect: boolean }>;
      selectedIdx: number | null;
      status: "choosing" | "correct" | "wrong";
      hintShown?: boolean;
      isWeakWord?: boolean;
      lastReward?: { score: number; xp: number; coins: number; combo: number };
    }
  | {
      kind: "victory_reward";
      stars: number;
      xpEarned: number;
      coinsEarned: number;
      crystalsEarned: number;
      headlineKey: string;
    }
  | null;

interface HudSnapshot {
  hearts: number;
  maxHearts: number;
  coins: number;
  crystals: number;
  keys: number;
  wordScore: number;
  wordCombo: number;
  solvedWordsCount: number;
  totalWordsCount: number;
  wordLevel: 1 | 2 | 3;
  animState: string;
  bossNameKey: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossDefeated: boolean;
  nearby: NearbyInteractable | null;
}

interface WordQuest3DAdventureProps {
  islandId: IslandId;
  learningLang: Lang;
  explanationLang: Lang;
  totalStars: number;
  playerLevel: number;
  playerXp: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onSelectIslandId: (islandId: IslandId) => void;
  heroId?: FoxHeroId | undefined;
  onSelectHeroId?: ((heroId: FoxHeroId) => void) | undefined;
  onCompleteMission: (
    payload: SubmitMissionClientPayload,
  ) => Promise<{ stars: number; totalXp?: number; coinsEarned?: number } | void>;
  onOpenMissionHub?: () => void;
}

const QUALITY_STORAGE_KEY = "lv.wordquest.3dquality";

function loadQualityPref(): QualityTier {
  if (typeof window === "undefined") return "auto";
  try {
    const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === "high" || raw === "eco" || raw === "auto") return raw;
  } catch {
    // Ignore storage issues
  }
  return "auto";
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererName = String(gl.getParameter(param) ?? "");
    return /SwiftShader|llvmpipe|softpipe|Software|WARP|Basic Render/i.test(rendererName);
  } catch {
    return false;
  }
}

function detectReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function localeForLang(lang: Lang): string {
  if (lang === "he") return "he-IL";
  if (lang === "en") return "en-US";
  return "ka-GE";
}

function getWordRunePromptData(
  rune: WordRuneSpec,
  learningLang: Lang,
  explanationLang: Lang,
): {
  promptWord: string;
  phonetic?: string | undefined;
  answerLang: Lang;
  options: Array<{ text: string; isCorrect: boolean }>;
} {
  const promptWord =
    learningLang === "he"
      ? rune.hePointed || rune.he
      : learningLang === "en"
        ? rune.en
        : rune.ka;
  const phonetic =
    learningLang === "en"
      ? rune.phoneticKa
      : learningLang === "ka"
        ? rune.phoneticEn
        : undefined;

  const answerLang: Lang =
    explanationLang === learningLang
      ? learningLang === "en"
        ? "ka"
        : "en"
      : explanationLang;

  const correctText =
    answerLang === "he"
      ? rune.hePointed || rune.he
      : answerLang === "en"
        ? rune.en
        : rune.ka;
  const distractors =
    answerLang === "he"
      ? rune.distractorsHe
      : answerLang === "en"
        ? rune.distractorsEn
        : rune.distractorsKa;

  const raw = [
    { text: correctText, isCorrect: true },
    ...distractors.slice(0, 3).map((text) => ({ text, isCorrect: false })),
  ];
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [raw[i], raw[j]] = [raw[j]!, raw[i]!];
  }
  return { promptWord, phonetic, answerLang, options: raw };
}

function LexiCinemaMedallion({ portraitUrl, alt }: { portraitUrl: string; alt: string }) {
  return (
    <img
      src={portraitUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover object-top"
    />
  );
}

export function WordQuest3DAdventure({
  islandId,
  learningLang,
  explanationLang,
  totalStars,
  playerLevel,
  playerXp,
  soundEnabled,
  onToggleSound,
  onSelectIslandId,
  heroId: controlledHeroId,
  onSelectHeroId,
  onCompleteMission,
  onOpenMissionHub,
}: WordQuest3DAdventureProps) {
  const t = useT();
  const { lang: uiLang } = useUiLang();
  const { googleTranslateEnabled } = useSettings();
  useTranslationVersion();
  const islandDef = getIsland(islandId);
  const cinemaCfg = getCinemaIslandConfig(islandId);

  const [internalHeroId, setInternalHeroId] = useState<FoxHeroId>(loadSelectedFoxHero);
  const activeHeroId = controlledHeroId ?? internalHeroId;
  const activeHeroMeta = getFoxHeroMeta(activeHeroId);
  const activeHeroRef = useRef<FoxHeroId>(activeHeroId);
  activeHeroRef.current = activeHeroId;

  const mountRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const simRef = useRef<WordQuestSimulation | null>(null);
  const worldRefsRef = useRef<CinemaWorldHandles | null>(null);
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  const [qualityTier, setQualityTier] = useState<QualityTier>(loadQualityPref);
  const [webglFailed, setWebglFailed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [webglRetryKey, setWebglRetryKey] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const prevHtml = document.documentElement.style.overscrollBehavior;
    const prevBody = document.body.style.overscrollBehavior;
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overscrollBehavior = "none";
    return () => {
      document.documentElement.style.overscrollBehavior = prevHtml;
      document.body.style.overscrollBehavior = prevBody;
    };
  }, []);
  const [islandDrawerOpen, setIslandDrawerOpen] = useState(false);
  const [heroDrawerOpen, setHeroDrawerOpen] = useState(false);
  const [wordPouchOpen, setWordPouchOpen] = useState(false);
  const [closeUpCam, setCloseUpCam] = useState(false);
  const [isBrowserFs, setIsBrowserFs] = useState(false);
  const [isImmersiveFs, setIsImmersiveFs] = useState(true);
  const [wanderHint, setWanderHint] = useState<{
    angleDeg: number;
    targetKind: string;
    labelKey: string;
    distance: number;
  } | null>(null);
  const wanderSnoozeUntilRef = useRef(0);
  const forceCompassUntilRef = useRef(0);
  const [adaptiveProfile, setAdaptiveProfile] = useState(() =>
    getAdaptiveWordProfile(learningLang, explanationLang),
  );
  const runePromptStartRef = useRef<number>(Date.now());
  const [overlay, setOverlay] = useState<ActiveOverlay>(null);
  const overlayRef = useRef<ActiveOverlay>(null);
  overlayRef.current = overlay;
  const [worldBanner, setWorldBanner] = useState<string | null>(null);
  const [cutsceneVisible, setCutsceneVisible] = useState(true);
  const cutsceneTimerRef = useRef(3.6);
  const autoTriggeredRuneCooldownRef = useRef<Record<string, number>>({});
  const pausedRef = useRef(false);
  pausedRef.current =
    (overlay !== null && overlay.kind !== "word_rune") ||
    islandDrawerOpen ||
    heroDrawerOpen ||
    wordPouchOpen;

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    hearts: 3,
    maxHearts: 3,
    coins: 0,
    crystals: 0,
    keys: 0,
    wordScore: 0,
    wordCombo: 0,
    solvedWordsCount: 0,
    totalWordsCount: 0,
    wordLevel: 1,
    animState: "idle",
    bossNameKey: null,
    bossHp: 0,
    bossMaxHp: 0,
    bossDefeated: false,
    nearby: null,
  }));

  const keysRef = useRef<Record<string, boolean>>({});
  const joystickVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const smoothedJoystickRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const joyRawMagRef = useRef(0);
  const jumpQueuedRef = useRef(false);
  const strikeQueuedRef = useRef(false);
  const camYawRef = useRef(0);
  const camPitchRef = useRef(0.24);
  const camDistRef = useRef(7.6);

  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const joyPointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const cycleQualityTier = () => {
    setQualityTier((prev) => {
      const next: QualityTier = prev === "auto" ? "high" : prev === "high" ? "eco" : "auto";
      try {
        window.localStorage.setItem(QUALITY_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const bannerTimerRef = useRef<number | null>(null);
  const runeCloseTimerRef = useRef<number | null>(null);
  const autoRecoveredLossCountRef = useRef(0);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      if (runeCloseTimerRef.current !== null) window.clearTimeout(runeCloseTimerRef.current);
    };
  }, []);

  const showBanner = useCallback((msg: string) => {
    setWorldBanner(msg);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      bannerTimerRef.current = null;
      setWorldBanner((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const replayCinemaIntro = useCallback(() => {
    cutsceneTimerRef.current = 3.6;
    setCutsceneVisible(true);
  }, []);

  const getFullscreenElement = useCallback((): Element | null => {
    if (typeof document === "undefined") return null;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
  }, []);

  const exitNativeFullscreen = useCallback(() => {
    if (typeof document === "undefined") return;
    const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> | void };
    if (typeof doc.exitFullscreen === "function") {
      void doc.exitFullscreen().catch(() => {});
    } else if (typeof doc.webkitExitFullscreen === "function") {
      void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
    }
  }, []);

  const requestNativeFullscreen = useCallback(() => {
    const el = sectionRef.current as (HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    if (!el) return;
    if (typeof el.requestFullscreen === "function") {
      void el.requestFullscreen().catch(() => {});
    } else if (typeof el.webkitRequestFullscreen === "function") {
      void Promise.resolve(el.webkitRequestFullscreen()).catch(() => {});
    }
  }, []);

  const toggleBrowserFullscreen = useCallback(() => {
    try {
      if (typeof document === "undefined") return;
      if (getFullscreenElement()) {
        exitNativeFullscreen();
      } else {
        setIsImmersiveFs(true);
        requestNativeFullscreen();
      }
    } catch {
      // Ignore unsupported fullscreen API
    }
  }, [exitNativeFullscreen, getFullscreenElement, requestNativeFullscreen]);

  const handleFloatingExitFullscreen = useCallback(() => {
    try {
      if (getFullscreenElement()) {
        exitNativeFullscreen();
        return;
      }
      setIsImmersiveFs(false);
    } catch {
      setIsImmersiveFs(false);
    }
  }, [exitNativeFullscreen, getFullscreenElement]);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(getFullscreenElement());
      setIsBrowserFs(active);
      if (active) {
        setIsImmersiveFs(true);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [getFullscreenElement]);

  const toggleCloseUpCam = useCallback(() => {
    setCloseUpCam((prev) => {
      const next = !prev;
      camDistRef.current = next ? 2.85 : 7.6;
      camPitchRef.current = next ? 0.12 : 0.24;
      return next;
    });
  }, []);

  const persistCurrentWorld = useCallback(() => {
    if (!simRef.current) return;
    savePersistedWorldState(islandId, simRef.current.toPersistedState());
  }, [islandId]);

  const openWordRuneEncounter = useCallback(
    (rune: WordRuneSpec) => {
      const sim = simRef.current;
      if (sim?.solvedWordRuneSet.has(rune.id)) return;
      const promptData = getWordRunePromptData(rune, learningLang, explanationLang);
      if (isWordSolved(learningLang, explanationLang, promptData.promptWord)) {
        sim?.syncExternallySolvedRunes((r) => {
          const w = learningLang === "he" ? r.hePointed || r.he : learningLang === "en" ? r.en : r.ka;
          return isWordSolved(learningLang, explanationLang, w);
        });
        return;
      }
      runePromptStartRef.current = Date.now();
      const weakKeys = getWeakWordKeys(learningLang, explanationLang);
      const isWeakWord = weakKeys.has(normWordKey(promptData.promptWord));
      setOverlay({
        kind: "word_rune",
        rune,
        options: promptData.options,
        selectedIdx: null,
        status: "choosing",
        hintShown: false,
        isWeakWord,
      });
      if (soundRef.current) {
        void sayWord(promptData.promptWord, localeForLang(learningLang));
      }
    },
    [explanationLang, learningLang],
  );

  const openWordRuneRef = useRef(openWordRuneEncounter);
  openWordRuneRef.current = openWordRuneEncounter;

  const triggerInteract = useCallback(() => {
    const sim = simRef.current;
    if (!sim || pausedRef.current) return;
    const nearby = sim.getNearbyInteractable();
    if (!nearby) {
      sim.triggerInteraction();
      return;
    }

    sim.triggerInteraction();
    playWordQuestTone("flip", soundRef.current);

    if (nearby.kind === "npc") {
      const { mission } = getMission(nearby.npc.missionId);
      const npcIdx = Math.max(
        0,
        sim.blueprint.npcs.findIndex((n) => n.id === nearby.npc.id),
      );
      const portraitUrl =
        cinemaCfg.npcPortraitUrls[npcIdx % cinemaCfg.npcPortraitUrls.length] ??
        CINEMA_CHARACTERS.mageFox;
      setOverlay({ kind: "npc_dialogue", npc: nearby.npc, mission, portraitUrl });
      return;
    }

    if (nearby.kind === "chest") {
      const chest: ChestSpec = nearby.chest;
      if (chest.requiresChallenge && chest.missionId) {
        const { mission } = getMission(chest.missionId);
        setOverlay({ kind: "mission", mission, sourceChestId: chest.id });
        return;
      }
      if (sim.openChest(chest.id)) {
        sim.coinsCollected += chest.rewardCoins;
        sim.triggerVictory();
        worldRefsRef.current?.burstSystem.spawnBurst(chest.x, sim.player.y + 1.2, chest.z, 24);
        playWordQuestTone("win", soundRef.current);
        persistCurrentWorld();
        setOverlay({
          kind: "victory_reward",
          stars: 3,
          xpEarned: 35,
          coinsEarned: chest.rewardCoins,
          crystalsEarned: 1,
          headlineKey: "საგანძურის სკივრი გაიხსნა!",
        });
      }
      return;
    }

    if (nearby.kind === "gate") {
      const gate: GateSpec = nearby.gate;
      if (gate.unlockType === "key") {
        if (sim.keysOwned > 0) {
          sim.keysOwned -= 1;
          sim.unlockGate(gate.id);
          sim.triggerVictory();
          worldRefsRef.current?.burstSystem.spawnBurst(gate.x, sim.player.y + 1.6, gate.z, 24);
          playWordQuestTone("win", soundRef.current);
          persistCurrentWorld();
          showBanner(t("კარიბჭე გასაღებით გაიხსნა!"));
        } else {
          showBanner(t("საჭიროა ოქროს გასაღები — მოძებნე გამოქვაბულში ან ბილიკზე!"));
        }
        return;
      }
      if (gate.missionId) {
        const { mission } = getMission(gate.missionId);
        setOverlay({ kind: "mission", mission, sourceGateId: gate.id });
      }
      return;
    }

    if (nearby.kind === "boss") {
      const { mission } = getMission(nearby.boss.missionId);
      setOverlay({ kind: "mission", mission, isBossBattle: true });
      return;
    }

    if (nearby.kind === "portal") {
      const targetDef: IslandDefinition = getIsland(nearby.targetIslandId);
      if (isIslandUnlocked(targetDef, totalStars) || targetDef.id === "welcome_island") {
        playWordQuestTone("win", soundRef.current);
        onSelectIslandId(targetDef.id);
      } else {
        showBanner(`${t("გასახსნელად საჭიროა")} ${targetDef.starsRequired} ⭐ (${t(targetDef.nameKey)})`);
      }
      return;
    }

    if (nearby.kind === "word_rune") {
      if (!nearby.unlocked) {
        showBanner(
          `${t("დონე")} ${nearby.level} ${t("ჩაკეტილია — ჯერ დაასრულე დონე")} ${nearby.level - 1} ${t("სიტყვები!")}`,
        );
        return;
      }
      openWordRuneEncounter(nearby.rune);
    }
  }, [cinemaCfg.npcPortraitUrls, onSelectIslandId, openWordRuneEncounter, persistCurrentWorld, showBanner, t, totalStars]);

  // Keyboard + Focus/Blur Reset Listeners (prevents stuck movement keys or joystick on tab switch)
  useEffect(() => {
    const resetActiveInputs = () => {
      keysRef.current = {};
      joystickVecRef.current = { x: 0, z: 0 };
      joyRawMagRef.current = 0;
      joyPointerIdRef.current = null;
      setJoyKnob((prev) => (prev.active || prev.x !== 0 || prev.y !== 0 ? { x: 0, y: 0, active: false } : prev));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      keysRef.current[e.code] = true;

      if (cutsceneTimerRef.current > 0) {
        cutsceneTimerRef.current = 0;
        setCutsceneVisible(false);
      }

      if (pausedRef.current) {
        if (e.code === "Escape") setOverlay(null);
        return;
      }

      if (overlayRef.current?.kind === "word_rune") {
        if (e.code === "Escape") {
          e.preventDefault();
          autoTriggeredRuneCooldownRef.current[overlayRef.current.rune.id] = Date.now() + 7000;
          setOverlay(null);
          return;
        }
        const digitMap: Record<string, number> = {
          Digit1: 0,
          Numpad1: 0,
          Digit2: 1,
          Numpad2: 1,
          Digit3: 2,
          Numpad3: 2,
          Digit4: 3,
          Numpad4: 3,
        };
        const choiceIdx = digitMap[e.code];
        if (choiceIdx !== undefined && choiceIdx < overlayRef.current.options.length) {
          e.preventDefault();
          handleAnswerWordRuneRef.current(choiceIdx);
          return;
        }
      }

      if (e.code === "Space") {
        e.preventDefault();
        jumpQueuedRef.current = true;
      } else if (e.code === "KeyE") {
        e.preventDefault();
        triggerInteract();
      } else if (e.code === "KeyF") {
        e.preventDefault();
        strikeQueuedRef.current = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") resetActiveInputs();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", resetActiveInputs);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", resetActiveInputs);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [triggerInteract]);

  useEffect(() => {
    if (pausedRef.current) {
      keysRef.current = {};
      joystickVecRef.current = { x: 0, z: 0 };
      joyRawMagRef.current = 0;
      joyPointerIdRef.current = null;
      setJoyKnob((prev) => (prev.active ? { x: 0, y: 0, active: false } : prev));
    }
  }, [overlay, islandDrawerOpen, heroDrawerOpen, wordPouchOpen]);

  // Main Cinema 3D WebGL Mount & 60fps Loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setSceneReady(false);
    setOverlay(null);
    setIslandDrawerOpen(false);
    setWordPouchOpen(false);
    keysRef.current = {};

    const isReduced = detectReducedMotion();
    cutsceneTimerRef.current = isReduced ? 0 : 3.6;
    setCutsceneVisible(!isReduced);

    const persisted = loadPersistedWorldState(islandId);
    const sim = new WordQuestSimulation(islandId, persisted);
    sim.syncExternallySolvedRunes((rune) => {
      const w = learningLang === "he" ? rune.hePointed || rune.he : learningLang === "en" ? rune.en : rune.ka;
      return isWordSolved(learningLang, explanationLang, w);
    });
    simRef.current = sim;

    setHud({
      hearts: sim.player.hearts,
      maxHearts: sim.player.maxHearts,
      coins: sim.coinsCollected,
      crystals: sim.crystalsCollected,
      keys: sim.keysOwned,
      wordScore: sim.wordScore,
      wordCombo: sim.wordCombo,
      solvedWordsCount: sim.solvedWordRuneSet.size,
      totalWordsCount: sim.blueprint.wordRunes.length,
      wordLevel: sim.getCurrentWordLevel(),
      animState: sim.player.animState,
      bossNameKey: sim.boss ? sim.boss.spec.nameKey : null,
      bossHp: sim.boss ? sim.boss.hp : 0,
      bossMaxHp: sim.boss ? sim.boss.maxHp : 0,
      bossDefeated: sim.boss ? sim.boss.defeated : false,
      nearby: sim.getNearbyInteractable(),
    });

    let renderer: THREE.WebGLRenderer;
    try {
      const compact = typeof window !== "undefined" && window.innerWidth < 640;

      renderer = new THREE.WebGLRenderer({
        antialias: !compact,
        powerPreference: compact ? "default" : "high-performance",
      });
      const glCtx = renderer.getContext();
      const isSoftwareGl = detectSoftwareWebGL(glCtx);
      const quality = resolveQualityProfile(
        qualityTier,
        isSoftwareGl,
        compact,
        renderer.capabilities.getMaxAnisotropy(),
      );

      const effectiveDpr = compact ? Math.min(quality.dpr, 1.35) : quality.dpr;
      renderer.setPixelRatio(effectiveDpr);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = quality.shadowsEnabled;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.style.touchAction = "none";
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const bp = sim.blueprint;
      const cfg = getCinemaIslandConfig(islandId);
      const reg = createCinemaDisposableRegistry();
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(cfg.skyTop);
      scene.fog = null;

      const camera = new THREE.PerspectiveCamera(46, width / height, 0.2, 260);

      let envRT: THREE.WebGLRenderTarget | null = null;
      if (!isSoftwareGl) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        envRT = pmrem.fromScene(roomEnv, compact ? 0.06 : 0.04);
        scene.environment = envRT.texture;
        scene.environmentIntensity = compact ? 0.34 : 0.44;
        roomEnv.dispose();
        pmrem.dispose();
      }

      // Build Cinema 3D World Stage + Selectable 3D Fox Hero + Guardian NPCs + Bosses + VFX
      const worldHandles = buildCinemaWorld(
        scene,
        bp,
        reg,
        quality,
        renderer.capabilities.getMaxAnisotropy(),
        activeHeroRef.current,
      );
      worldRefsRef.current = worldHandles;

      // Pre-allocated 3D steering & raycast helpers (zero per-frame heap allocations)
      const raycaster = new THREE.Raycaster();
      const ndcVec = new THREE.Vector2();
      const tmpFoxWorld = new THREE.Vector3();
      const tmpFoxProj = new THREE.Vector3();
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const tmpRayHit = new THREE.Vector3();

      // Subtle 3D ground steering feedback ring under fox + target waypoint dot
      const steerRingMat = reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: "#fbbf24",
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const steerRingGeo = reg.trackGeometry(new THREE.RingGeometry(0.56, 0.7, 32));
      steerRingGeo.rotateX(-Math.PI / 2);
      const foxSteerRing = new THREE.Mesh(steerRingGeo, steerRingMat);
      foxSteerRing.visible = false;
      scene.add(foxSteerRing);

      const steerTargetGeo = reg.trackGeometry(new THREE.RingGeometry(0.14, 0.24, 24));
      steerTargetGeo.rotateX(-Math.PI / 2);
      const foxSteerTarget = new THREE.Mesh(steerTargetGeo, steerRingMat);
      foxSteerTarget.visible = false;
      scene.add(foxSteerTarget);

      // Smart Finger-On-Fox Touch Steering + Camera Orbit directly on WebGL canvas
      let camDragPointerId: number | null = null;
      let camLastX = 0;
      let camLastY = 0;

      let foxTouchPointerId: number | null = null;
      let foxFingerX = 0;
      let foxFingerY = 0;
      let grabBiasX = 0;
      let grabBiasY = 0;
      let foxTouchMoved = false;
      let foxSteerDeadzoneActive = true;
      let smoothedTouchSteerX = 0;
      let smoothedTouchSteerZ = 0;
      let foxTouchSprint = false;
      let steerTargetWorldX = sim.player.x;
      let steerTargetWorldZ = sim.player.z;

      const onCanvasPointerDown = (e: PointerEvent) => {
        if (cutsceneTimerRef.current > 0) {
          cutsceneTimerRef.current = 0;
          setCutsceneVisible(false);
        }

        // Check if pointer landed on or immediately around the 3D Fox Hero
        const rect = renderer.domElement.getBoundingClientRect();
        if (foxTouchPointerId === null && rect.width > 1 && rect.height > 1 && !pausedRef.current) {
          ndcVec.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1,
          );
          raycaster.setFromCamera(ndcVec, camera);
          const foxHits = raycaster.intersectObject(worldHandles.lexiRig.root, true);

          tmpFoxWorld.set(sim.player.x, sim.player.y + 0.52, sim.player.z);
          tmpFoxProj.copy(tmpFoxWorld).project(camera);
          const foxScreenX = rect.left + (tmpFoxProj.x * 0.5 + 0.5) * rect.width;
          const foxScreenY = rect.top + (-tmpFoxProj.y * 0.5 + 0.5) * rect.height;
          const screenDist = Math.hypot(e.clientX - foxScreenX, e.clientY - foxScreenY);
          const touchHitRadius = e.pointerType === "touch" ? 94 : 74;

          if (foxHits.length > 0 || (tmpFoxProj.z < 1 && screenDist <= touchHitRadius)) {
            foxTouchPointerId = e.pointerId;
            foxFingerX = e.clientX;
            foxFingerY = e.clientY;
            grabBiasX = tmpFoxProj.z < 1 ? e.clientX - foxScreenX : 0;
            grabBiasY = tmpFoxProj.z < 1 ? e.clientY - foxScreenY : 0;
            foxTouchMoved = false;
            foxSteerDeadzoneActive = true;
            foxTouchSprint = false;
            try {
              renderer.domElement.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic events in tests
            }
            return;
          }
        }

        if (camDragPointerId !== null) return;
        camDragPointerId = e.pointerId;
        camLastX = e.clientX;
        camLastY = e.clientY;
        try {
          renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic events in tests
        }
      };

      const onCanvasPointerMove = (e: PointerEvent) => {
        if (foxTouchPointerId === e.pointerId) {
          if (Math.hypot(e.clientX - foxFingerX, e.clientY - foxFingerY) > 2) {
            foxTouchMoved = true;
          }
          foxFingerX = e.clientX;
          foxFingerY = e.clientY;
          return;
        }
        if (camDragPointerId !== e.pointerId) return;
        const dx = e.clientX - camLastX;
        const dy = e.clientY - camLastY;
        camLastX = e.clientX;
        camLastY = e.clientY;
        camYawRef.current -= dx * 0.0068;
        camPitchRef.current = THREE.MathUtils.clamp(camPitchRef.current + dy * 0.005, 0.12, 0.85);
      };

      const onCanvasPointerUp = (e: PointerEvent) => {
        if (foxTouchPointerId === e.pointerId) {
          foxTouchPointerId = null;
          foxTouchMoved = false;
          foxSteerDeadzoneActive = true;
          foxTouchSprint = false;
          foxSteerRing.visible = false;
          foxSteerTarget.visible = false;
        }
        if (camDragPointerId === e.pointerId) {
          camDragPointerId = null;
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        camDistRef.current = THREE.MathUtils.clamp(camDistRef.current + e.deltaY * 0.008, 2.3, 16.5);
      };

      const clearCanvasPointers = () => {
        foxTouchPointerId = null;
        foxTouchMoved = false;
        foxSteerDeadzoneActive = true;
        foxTouchSprint = false;
        foxSteerRing.visible = false;
        foxSteerTarget.visible = false;
        camDragPointerId = null;
      };

      renderer.domElement.addEventListener("pointerdown", onCanvasPointerDown);
      renderer.domElement.addEventListener("pointermove", onCanvasPointerMove);
      renderer.domElement.addEventListener("pointerup", onCanvasPointerUp);
      renderer.domElement.addEventListener("pointercancel", onCanvasPointerUp);
      renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("blur", clearCanvasPointers);

      let isContextLost = false;
      let lostTimer: number | null = null;
      const onContextLost = (e: Event) => {
        e.preventDefault();
        isContextLost = true;
        clearCanvasPointers();
        setContextLost(true);
        if (lostTimer !== null) window.clearTimeout(lostTimer);
        lostTimer = window.setTimeout(() => {
          if (disposed || !isContextLost) return;
          if (autoRecoveredLossCountRef.current < 2) {
            autoRecoveredLossCountRef.current += 1;
            setContextLost(false);
            if (qualityTier !== "eco") {
              setQualityTier("eco");
              try {
                window.localStorage.setItem(QUALITY_STORAGE_KEY, "eco");
              } catch {
                // Ignore storage errors
              }
            }
            setWebglRetryKey((k) => k + 1);
            return;
          }
          setWebglFailed(true);
        }, 2400);
      };
      const onContextRestored = () => {
        isContextLost = false;
        autoRecoveredLossCountRef.current = 0;
        if (lostTimer !== null) {
          window.clearTimeout(lostTimer);
          lostTimer = null;
        }
        setContextLost(false);
        const nw = Math.max(1, container.clientWidth);
        const nh = Math.max(1, container.clientHeight);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh, false);
      };
      renderer.domElement.addEventListener("webglcontextlost", onContextLost);
      renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

      const resizeObserver =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver((entries) => {
              const entry = entries[0];
              if (!entry) return;
              const nw = Math.max(1, Math.round(entry.contentRect.width));
              const nh = Math.max(1, Math.round(entry.contentRect.height));
              camera.aspect = nw / nh;
              camera.updateProjectionMatrix();
              renderer.setSize(nw, nh, false);
            })
          : null;
      resizeObserver?.observe(container);

      const camPos = new THREE.Vector3(sim.player.x, sim.player.y + 4.8, sim.player.z + 11.5);
      const camTarget = new THREE.Vector3(sim.player.x, sim.player.y + 1.4, sim.player.z);
      const desiredCamPos = new THREE.Vector3();
      const desiredLookAt = new THREE.Vector3();

      let hudSyncAccum = 0;
      let footstepAccum = 0;
      let swimSplashAccum = 0;
      let visualSwimFactor = 0;
      let wanderSeconds = 0;
      let lastProgressSnapshot = `${sim.solvedWordRuneSet.size}:${sim.openedChestSet.size}:${sim.unlockedGateSet.size}:${sim.coinsCollected}:${sim.crystalsCollected}`;
      let minTargetDist = Number.POSITIVE_INFINITY;
      let prevTargetId = "";
      let disposed = false;
      let frameId = 0;
      const clock = new THREE.Clock();

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === "function") {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (status === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 45);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 50);
        }
      };

      const stepAndSyncScene = (dt: number) => {
        const k = keysRef.current;
        if (k["KeyQ"]) camYawRef.current += 1.9 * dt;
        if (k["KeyR"]) camYawRef.current -= 1.9 * dt;

        // Smart Finger-On-Fox Hybrid Steering (Screen-space relative vector + 3D Ground-plane raycast)
        let rawTouchMoveX = 0;
        let rawTouchMoveZ = 0;
        if (foxTouchPointerId !== null && !pausedRef.current && cutsceneTimerRef.current <= 0) {
          const rect = renderer.domElement.getBoundingClientRect();
          if (rect.width > 1 && rect.height > 1) {
            if (foxTouchMoved) {
              const decay = Math.exp(-5.5 * dt);
              grabBiasX *= decay;
              grabBiasY *= decay;
            }

            tmpFoxWorld.set(sim.player.x, sim.player.y + 0.5, sim.player.z);
            tmpFoxProj.copy(tmpFoxWorld).project(camera);
            const foxCurX = rect.left + (tmpFoxProj.x * 0.5 + 0.5) * rect.width;
            const foxCurY = rect.top + (-tmpFoxProj.y * 0.5 + 0.5) * rect.height;

            const adjX = foxFingerX - grabBiasX;
            const adjY = foxFingerY - grabBiasY;
            const sx = adjX - foxCurX;
            const sy = adjY - foxCurY;
            const pullDist = Math.hypot(sx, sy);

            if (foxSteerDeadzoneActive) {
              if (pullDist > 16) foxSteerDeadzoneActive = false;
            } else if (pullDist < 11) {
              foxSteerDeadzoneActive = true;
            }

            const foxGy = groundHeightAt(
              bp.islandId,
              sim.player.x,
              sim.player.z,
              sim.unlockedBridgeSet,
            );
            foxSteerRing.visible = true;
            foxSteerRing.position.set(sim.player.x, foxGy + 0.06, sim.player.z);
            const ringPulse = 1 + Math.sin(sim.elapsed * 7.5) * 0.045;
            foxSteerRing.scale.setScalar(ringPulse);

            if (!foxSteerDeadzoneActive && pullDist > 1) {
              const scrMoveX = sx / pullDist;
              const scrMoveZ = -sy / pullDist;
              let dirMoveX = scrMoveX;
              let dirMoveZ = scrMoveZ;

              const cosY = Math.cos(camYawRef.current);
              const sinY = Math.sin(camYawRef.current);

              // Intersect ray with fox ground plane for true terrain-accurate steering
              groundPlane.constant = -(sim.player.y + 0.12);
              ndcVec.set(
                ((adjX - rect.left) / rect.width) * 2 - 1,
                -((adjY - rect.top) / rect.height) * 2 + 1,
              );
              raycaster.setFromCamera(ndcVec, camera);
              let hasGroundTarget = false;
              if (raycaster.ray.intersectPlane(groundPlane, tmpRayHit)) {
                const wx = tmpRayHit.x - sim.player.x;
                const wz = tmpRayHit.z - sim.player.z;
                const wDist = Math.hypot(wx, wz);
                if (wDist >= 0.35 && wDist <= 22) {
                  const uwx = wx / wDist;
                  const uwz = wz / wDist;
                  // Orthogonal inverse of physics.ts camera-relative forward transform
                  const rayMoveX = uwx * cosY - uwz * sinY;
                  const rayMoveZ = -uwx * sinY - uwz * cosY;
                  if (rayMoveX * scrMoveX + rayMoveZ * scrMoveZ > 0.15) {
                    dirMoveX = rayMoveX * 0.65 + scrMoveX * 0.35;
                    dirMoveZ = rayMoveZ * 0.65 + scrMoveZ * 0.35;
                    const blendLen = Math.hypot(dirMoveX, dirMoveZ);
                    if (blendLen > 0.001) {
                      dirMoveX /= blendLen;
                      dirMoveZ /= blendLen;
                    }
                    steerTargetWorldX = tmpRayHit.x;
                    steerTargetWorldZ = tmpRayHit.z;
                    hasGroundTarget = true;
                  }
                }
              }

              // Gentle obstacle-slide tangent assist so the fox curves gracefully around trees/rocks
              let desiredWX = dirMoveX * cosY - dirMoveZ * sinY;
              let desiredWZ = -dirMoveX * sinY - dirMoveZ * cosY;
              const currSpeed = Math.hypot(sim.player.vx, sim.player.vz);
              if (currSpeed < 1.35) {
                for (const obs of sim.blueprint.obstacles) {
                  const ox = obs.x - sim.player.x;
                  const oz = obs.z - sim.player.z;
                  const oDist = Math.hypot(ox, oz);
                  if (oDist > 0.05 && oDist < obs.radius + 0.95) {
                    const ux = ox / oDist;
                    const uz = oz / oDist;
                    const headOn = desiredWX * ux + desiredWZ * uz;
                    if (headOn > 0.48) {
                      const tx1 = -uz;
                      const tz1 = ux;
                      const sideSign = desiredWX * tx1 + desiredWZ * tz1 >= 0 ? 1 : -1;
                      desiredWX = desiredWX * 0.6 + tx1 * sideSign * 0.4;
                      desiredWZ = desiredWZ * 0.6 + tz1 * sideSign * 0.4;
                      const dLen = Math.hypot(desiredWX, desiredWZ);
                      if (dLen > 0.001) {
                        desiredWX /= dLen;
                        desiredWZ /= dLen;
                      }
                      dirMoveX = desiredWX * cosY - desiredWZ * sinY;
                      dirMoveZ = -desiredWX * sinY - desiredWZ * cosY;
                      break;
                    }
                  }
                }
              }

              if (!hasGroundTarget) {
                steerTargetWorldX = sim.player.x + desiredWX * 1.9;
                steerTargetWorldZ = sim.player.z + desiredWZ * 1.9;
              }
              const targetGy = groundHeightAt(
                bp.islandId,
                steerTargetWorldX,
                steerTargetWorldZ,
                sim.unlockedBridgeSet,
              );
              foxSteerTarget.visible = true;
              foxSteerTarget.position.set(steerTargetWorldX, targetGy + 0.07, steerTargetWorldZ);

              // Progressive speed curve: gentle walk -> brisk trot -> sprint when pulled further
              const speedMag =
                pullDist < 55
                  ? THREE.MathUtils.lerp(0.36, 0.78, (pullDist - 16) / 39)
                  : THREE.MathUtils.lerp(0.78, 1.0, Math.min(1, (pullDist - 55) / 52));
              rawTouchMoveX = dirMoveX * speedMag;
              rawTouchMoveZ = dirMoveZ * speedMag;
              foxTouchSprint = pullDist > 106;
            } else {
              foxTouchSprint = false;
              foxSteerTarget.visible = false;
            }
          }
        } else {
          foxTouchSprint = false;
          foxSteerRing.visible = false;
          foxSteerTarget.visible = false;
        }

        smoothedTouchSteerX = THREE.MathUtils.damp(smoothedTouchSteerX, rawTouchMoveX, 11.5, dt);
        smoothedTouchSteerZ = THREE.MathUtils.damp(smoothedTouchSteerZ, rawTouchMoveZ, 11.5, dt);

        smoothedJoystickRef.current.x = THREE.MathUtils.damp(
          smoothedJoystickRef.current.x,
          joystickVecRef.current.x,
          7.5,
          dt,
        );
        smoothedJoystickRef.current.z = THREE.MathUtils.damp(
          smoothedJoystickRef.current.z,
          joystickVecRef.current.z,
          7.5,
          dt,
        );

        let moveX = Math.abs(smoothedJoystickRef.current.x) < 0.008 ? 0 : smoothedJoystickRef.current.x;
        let moveZ = Math.abs(smoothedJoystickRef.current.z) < 0.008 ? 0 : smoothedJoystickRef.current.z;
        if (Math.abs(smoothedTouchSteerX) > 0.01) moveX += smoothedTouchSteerX;
        if (Math.abs(smoothedTouchSteerZ) > 0.01) moveZ += smoothedTouchSteerZ;
        if (k["KeyA"] || k["ArrowLeft"]) moveX -= 1;
        if (k["KeyD"] || k["ArrowRight"]) moveX += 1;
        if (k["KeyW"] || k["ArrowUp"]) moveZ += 1;
        if (k["KeyS"] || k["ArrowDown"]) moveZ -= 1;

        const jumpPressed = jumpQueuedRef.current;
        jumpQueuedRef.current = false;
        const strikePressed = strikeQueuedRef.current;
        strikeQueuedRef.current = false;

        if (!pausedRef.current) {
          const events = sim.step(dt, {
            moveX,
            moveZ,
            camYaw: camYawRef.current,
            sprint:
              Boolean(k["ShiftLeft"] || k["ShiftRight"]) ||
              joyRawMagRef.current > 0.94 ||
              foxTouchSprint,
            jumpPressed,
            strikePressed,
          });

          if (events.jumped) {
            worldHandles.burstSystem.spawnBurst(sim.player.x, sim.player.y + 0.1, sim.player.z, 8);
            playWordQuestTone("flip", soundRef.current);
          }
          if (events.landed) {
            worldHandles.burstSystem.spawnBurst(sim.player.x, sim.player.y + 0.1, sim.player.z, 6);
          }
          for (const pk of events.pickedUp) {
            worldHandles.burstSystem.spawnBurst(pk.x, pk.y, pk.z, 18);
            playWordQuestTone("hit", soundRef.current);
            savePersistedWorldState(islandId, sim.toPersistedState());
          }
          if (events.enemyDefeated) {
            playWordQuestTone("win", soundRef.current);
          } else if (events.enemyHit) {
            playWordQuestTone("hit", soundRef.current);
          }
          if (events.playerDamaged) {
            playWordQuestTone("miss", soundRef.current);
          }
        }

        // Advance Cinema Intro Swoop if active
        if (cutsceneTimerRef.current > 0) {
          cutsceneTimerRef.current = Math.max(0, cutsceneTimerRef.current - dt);
          if (cutsceneTimerRef.current === 0) {
            setCutsceneVisible(false);
          }
        }

        // Keep Cinema 3D Sky Dome centered around player & animate Parallax + Living Cloud Sea
        worldHandles.backdropMesh.position.set(sim.player.x, 4, sim.player.z);
        worldHandles.backdropUniforms.uTime.value = sim.elapsed;
        worldHandles.backdropUniforms.uParallax.value.set(
          THREE.MathUtils.clamp(sim.player.x * 0.045 + Math.sin(camYawRef.current) * 0.35, -1, 1),
          THREE.MathUtils.clamp((sim.player.y - 1) * 0.04 + camPitchRef.current * 0.25, -1, 1),
        );
        if (!isReduced) {
          for (const cm of worldHandles.cloudDriftMeshes) {
            cm.obj.position.x = cm.baseX + Math.sin(sim.elapsed * cm.speed + cm.phase) * 2.2;
            cm.obj.position.z = cm.baseZ + Math.cos(sim.elapsed * cm.speed * 0.8 + cm.phase) * 1.8;
          }
        }

        // Sync Hero Lexi Articulated Cinema 3D Fox & Footstep Puffs
        const groundY = groundHeightAt(
          bp.islandId,
          sim.player.x,
          sim.player.z,
          sim.unlockedBridgeSet,
        );
        const speedHoriz = Math.hypot(sim.player.vx, sim.player.vz);
        const speedNorm = THREE.MathUtils.clamp(speedHoriz / 8.5, 0, 1);

        const currentSnapshot = `${sim.solvedWordRuneSet.size}:${sim.openedChestSet.size}:${sim.unlockedGateSet.size}:${sim.coinsCollected}:${sim.crystalsCollected}`;
        const navTarget = sim.getNextObjectiveTarget(nextIslandReadyRef.current);
        if (currentSnapshot !== lastProgressSnapshot) {
          lastProgressSnapshot = currentSnapshot;
          wanderSeconds = 0;
          minTargetDist = Number.POSITIVE_INFINITY;
        } else if (pausedRef.current || overlayRef.current !== null || cutsceneTimerRef.current > 0) {
          wanderSeconds = Math.max(0, wanderSeconds - dt * 0.5);
        } else if (navTarget) {
          if (navTarget.id !== prevTargetId) {
            prevTargetId = navTarget.id;
            minTargetDist = navTarget.distance;
          }
          if (navTarget.distance < 3.8) {
            wanderSeconds = 0;
            minTargetDist = navTarget.distance;
          } else if (speedHoriz > 0.35) {
            if (navTarget.distance < minTargetDist - 2.2) {
              minTargetDist = navTarget.distance;
              wanderSeconds = Math.max(0, wanderSeconds - dt * 1.2);
            } else if (navTarget.distance > minTargetDist + 1.5) {
              wanderSeconds += dt * 1.3;
            } else {
              wanderSeconds += dt;
            }
          }
        }

        const waterInfo = queryWaterSurfaceAt(
          bp.islandId,
          sim.player.x,
          sim.player.z,
          sim.unlockedBridgeSet,
        );
        const inSwimWater =
          !waterInfo.isLava &&
          waterInfo.inWater &&
          waterInfo.depth > 0.22 &&
          sim.player.y <= waterInfo.waterY + 0.16;
        const targetSwim = inSwimWater
          ? THREE.MathUtils.clamp((waterInfo.depth - 0.16) / 0.22, 0.65, 1)
          : 0;
        visualSwimFactor = THREE.MathUtils.damp(visualSwimFactor, targetSwim, 10, dt);

        // Keep head, snout, eyes and ears cleanly above water surface while chest & torso submerge naturally
        const swimDraft = activeHeroRef.current === "explorer" ? 0.74 : 0.98;
        const swimBodyY = waterInfo.waterY - swimDraft;
        const visualPlayerY =
          visualSwimFactor > 0.01
            ? THREE.MathUtils.lerp(sim.player.y, swimBodyY, visualSwimFactor)
            : sim.player.y;

        if (!isReduced) {
          if (inSwimWater && (speedNorm > 0.08 || sim.player.vy < -0.4)) {
            swimSplashAccum += dt * (1.2 + speedNorm * 2.6);
            if (swimSplashAccum >= 0.22) {
              swimSplashAccum = 0;
              worldHandles.burstSystem.spawnBurst(
                sim.player.x,
                waterInfo.waterY + 0.04,
                sim.player.z,
                speedNorm > 0.35 ? 6 : 3,
              );
            }
          } else if (speedNorm > 0.18 && sim.player.grounded && !inSwimWater) {
            footstepAccum += dt * (0.8 + speedNorm * 1.4);
            if (footstepAccum >= 0.28) {
              footstepAccum = 0;
              worldHandles.burstSystem.spawnBurst(
                sim.player.x,
                sim.player.y + 0.08,
                sim.player.z,
                3,
              );
            }
          }
        }

        worldHandles.lexiRig.root.position.set(sim.player.x, visualPlayerY, sim.player.z);
        updateCinemaLexiVisuals(
          worldHandles,
          dt,
          sim.elapsed,
          sim.player.animState,
          speedNorm,
          visualPlayerY,
          groundY,
          sim.player.yaw,
          sim.player.invulnTimer,
          sim.player.strikeCooldown > 0.14,
          visualSwimFactor,
        );

        // Keep directional key light & shadow frustum centered around Lexi
        worldHandles.keyLight.position.set(sim.player.x + 14, visualPlayerY + 22, sim.player.z + 12);
        worldHandles.keyLight.target.position.set(sim.player.x, visualPlayerY, sim.player.z);

        // Live wind ripple & fox proximity parting across tall grasses, ferns, reeds & tree crowns
        worldHandles.updateEnvironment(
          isReduced ? 0 : sim.elapsed,
          sim.player.x,
          visualPlayerY,
          sim.player.z,
          visualSwimFactor,
        );

        // Subtle wind sway on 3D trees & pines
        if (!isReduced) {
          for (const prop of worldHandles.sceneryProps) {
            if (prop.swayAmp > 0) {
              prop.group.rotation.z = Math.sin(sim.elapsed * 1.2 + prop.phase) * prop.swayAmp;
            }
          }
          for (const wm of worldHandles.waterMeshes) {
            if (!wm.usesShader) {
              wm.texture.offset.x = (sim.elapsed * (wm.isLava ? 0.04 : 0.07)) % 1;
              wm.texture.offset.y = (sim.elapsed * (wm.isLava ? 0.03 : 0.05)) % 1;
            }
          }
        }

        // Sync Unlockable Bridges
        for (const br of bp.bridges) {
          const bg = worldHandles.bridgeGroups.get(br.id);
          if (bg && br.requiresUnlock) {
            bg.group.visible = sim.unlockedBridgeSet.has(br.id);
          }
        }

        // Sync Volumetric Sunbeams
        for (let bi = 0; bi < worldHandles.sunbeams.length; bi++) {
          const beam = worldHandles.sunbeams[bi]!;
          beam.quaternion.copy(camera.quaternion);
          beam.rotateZ(-0.22 + (isReduced ? 0 : Math.sin(sim.elapsed * 0.45 + bi) * 0.04));
        }

        // Sync 3D Collectibles (spin + gentle float)
        for (const col of bp.collectibles) {
          const entry = worldHandles.collectibleSprites.get(col.id);
          if (!entry) continue;
          const hidden = sim.collectedSet.has(col.id);
          entry.group.visible = !hidden;
          if (!hidden && !isReduced) {
            entry.group.rotation.y = sim.elapsed * entry.spinSpeed + col.x;
            entry.group.position.y = entry.baseY + Math.sin(sim.elapsed * 3.0 + col.x) * 0.14;
          }
        }

        // Sync 3D Hinged Treasure Chests
        for (const ch of bp.chests) {
          const ca = worldHandles.chestActors.get(ch.id);
          if (!ca) continue;
          const opened = sim.openedChestSet.has(ch.id);
          ca.openAmount = THREE.MathUtils.damp(ca.openAmount, opened ? 1 : 0, 8, dt);
          ca.lidPivot.rotation.x = -ca.openAmount * 1.25;
          ca.innerGlow.visible = ca.openAmount > 0.25;
          (ca.beamMesh.material as THREE.MeshBasicMaterial).opacity = ca.openAmount * 0.34;
        }

        // Sync 3D Carved Stone Rune Gates
        for (const gate of bp.gates) {
          const ga = worldHandles.gateActors.get(gate.id);
          if (!ga) continue;
          const unlocked = sim.unlockedGateSet.has(gate.id);
          ga.barrierMesh.visible = !unlocked;
          ga.keystoneMat.color.set(unlocked ? "#34d399" : "#fbbf24");
          ga.keystoneMat.emissive.set(unlocked ? "#10b981" : "#f59e0b");
        }

        // Sync 3D Guardian Fox NPCs (breathing, tail wag, turn smoothly toward Lexi)
        for (const npc of bp.npcs) {
          const na = worldHandles.npcActors.get(npc.id);
          if (!na) continue;
          const dx = sim.player.x - npc.x;
          const dz = sim.player.z - npc.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 8.5) {
            const targetYaw = Math.atan2(dx, dz);
            let yDiff = targetYaw - na.root.rotation.y;
            while (yDiff > Math.PI) yDiff -= Math.PI * 2;
            while (yDiff < -Math.PI) yDiff += Math.PI * 2;
            na.root.rotation.y += yDiff * Math.min(1, dt * 5);
          }
          if (!isReduced) {
            const breath = Math.sin(sim.elapsed * 2.2 + npc.x);
            if (na.isSeated) {
              na.bodyPivot.position.y = 0.54;
              na.bodyPivot.scale.y = 1 + breath * 0.015;
              na.headPivot.position.y = 0.51 + breath * 0.012;
              na.headPivot.rotation.x = 0.03 + breath * 0.025;
              na.tailPivot.rotation.y = Math.sin(sim.elapsed * 2.6 + npc.z) * 0.14;
              na.markerMesh.position.y = 1.62 + Math.sin(sim.elapsed * 3.0) * 0.09;
            } else {
              na.bodyPivot.position.y = 0.88 + breath * 0.02;
              na.tailPivot.rotation.y = Math.sin(sim.elapsed * 3.5 + npc.z) * 0.22;
              na.markerMesh.position.y = 2.18 + Math.sin(sim.elapsed * 3.2) * 0.12;
            }
            na.haloMesh.rotation.z = sim.elapsed * 0.8;
            na.markerMesh.rotation.y = sim.elapsed * 1.8;
            if (na.weaponGlow) {
              na.weaponGlow.rotation.y = sim.elapsed * 2.5;
            }
          }
        }

        // Sync 3D On-Path Word Runes (spin, hover bob, billboard badge, level unlock & gold upgrade)
        for (const rune of bp.wordRunes ?? []) {
          const wa = worldHandles.wordRuneActors.get(rune.id);
          if (!wa) continue;
          const isSolved = sim.solvedWordRuneSet.has(rune.id);
          const isLocked = !sim.isWordRuneUnlocked(rune.id);
          if (isSolved !== wa.badgeSolved || isLocked !== wa.badgeLocked) {
            wa.badgeSolved = isSolved;
            wa.badgeLocked = isLocked;
            const activeColor = isSolved
              ? "#fbbf24"
              : isLocked
                ? "#64748b"
                : rune.difficulty === "hard"
                  ? "#a855f7"
                  : rune.difficulty === "medium"
                    ? "#f59e0b"
                    : "#10b981";
            const stoneTint = isSolved ? "#d8cbb0" : isLocked ? "#858d96" : "#a8b2ba";
            wa.runeMat.color.set(stoneTint);
            wa.runeMat.emissive.set(isSolved ? "#d97706" : isLocked ? "#334155" : activeColor);
            wa.runeMat.emissiveIntensity = isSolved ? 0.14 : isLocked ? 0.04 : 0.12;
            const haloMat = wa.haloMesh.material as THREE.MeshBasicMaterial;
            haloMat.color.set(activeColor);
            haloMat.opacity = isLocked ? 0.2 : 0.45;
            wa.auraSprite.material.color.set(activeColor);
            wa.auraSprite.material.opacity = isSolved ? 0.08 : isLocked ? 0.02 : 0.07;
            const mat = wa.badgeMesh.material as THREE.MeshBasicMaterial;
            mat.map = createWordRuneBadgeTexture(reg, rune, isSolved, isLocked);
            mat.needsUpdate = true;
          }
          wa.badgeMesh.quaternion.copy(camera.quaternion);
          if (!isReduced) {
            wa.runeStone.rotation.y = sim.elapsed * (isSolved ? 0.7 : isLocked ? 0.35 : 1.15) + rune.x;
            wa.runeStone.position.y = 1.06 + Math.sin(sim.elapsed * 2.4 + rune.x) * 0.07;
            wa.haloMesh.rotation.z = sim.elapsed * (isLocked ? 0.25 : 0.7);
          }
        }

        // Sync 3D Elemental Creatures
        for (const en of sim.enemies) {
          const ea = worldHandles.enemyActors.get(en.id);
          if (!ea) continue;
          ea.root.visible = !en.defeated;
          if (!en.defeated) {
            ea.root.position.set(en.x, en.y, en.z);
            ea.root.rotation.y = en.yaw;
            ea.coreMesh.position.y = 0.72 + Math.sin(sim.elapsed * 4.2 + en.x) * 0.16;
            ea.ringGroup.rotation.y = sim.elapsed * 2.6;
            ea.coreMesh.scale.setScalar(en.hitTimer > 0 ? 1.25 : 1.0);
            ea.coreMat.emissiveIntensity = en.hitTimer > 0 ? 1.8 : 0.55;
          }
        }

        // Sync 3D Articulated Winged Boss
        if (sim.boss && worldHandles.bossActor) {
          const b = sim.boss;
          const ba = worldHandles.bossActor;
          ba.root.visible = !b.defeated;
          if (!b.defeated) {
            ba.root.position.set(b.x, b.y, b.z);
            const lookYaw = Math.atan2(sim.player.x - b.x, sim.player.z - b.z);
            ba.root.rotation.y = lookYaw;
            const wingSpeed = b.phase === "telegraph" ? 9.5 : 4.2;
            ba.bodyPivot.position.y = 2.1 + Math.sin(sim.elapsed * 2.6) * 0.18;
            ba.wingL.rotation.y = Math.sin(sim.elapsed * wingSpeed) * 0.45;
            ba.wingR.rotation.y = -Math.sin(sim.elapsed * wingSpeed) * 0.45;
            ba.tailPivot.rotation.y = Math.sin(sim.elapsed * 3.2) * 0.25;
            ba.bodyPivot.scale.setScalar(b.hitTimer > 0 ? 1.08 : 1.0);
            ba.bodyMat.emissiveIntensity = b.hitTimer > 0 ? 1.6 : b.phase === "telegraph" ? 0.85 : 0.32;
            const tMat = ba.telegraphRing.material as THREE.MeshBasicMaterial;
            tMat.opacity = b.phase === "telegraph" ? 0.55 + 0.35 * Math.sin(sim.elapsed * 18) : 0;
          }
        }

        // Sync 3D Stone Portal Vortex & Atmospheric Biome VFX
        if (!isReduced) {
          worldHandles.portalVortex.rotation.z = sim.elapsed * 1.1;
          const vfxAttr = worldHandles.vfxPoints.geometry.attributes["position"] as
            | THREE.BufferAttribute
            | undefined;
          if (vfxAttr) {
            const arr = vfxAttr.array as Float32Array;
            const baseArr = worldHandles.vfxBasePositions;
            const count = Math.floor(baseArr.length / 3);
            const isEmbers = worldHandles.vfxMode === "lava_embers";
            const isSnow = worldHandles.vfxMode === "aurora_snow";
            for (let i = 0; i < count; i++) {
              const bx = baseArr[i * 3]!;
              const by = baseArr[i * 3 + 1]!;
              const bz = baseArr[i * 3 + 2]!;
              arr[i * 3] = bx + Math.sin(sim.elapsed * 0.7 + i) * 0.65;
              if (isEmbers) {
                arr[i * 3 + 1] = ((by + sim.elapsed * 1.9) % 13) + 0.5;
              } else if (isSnow) {
                arr[i * 3 + 1] = 14.5 - ((sim.elapsed * 1.2 + by) % 13.5);
              } else {
                arr[i * 3 + 1] = by + Math.sin(sim.elapsed * 1.5 + i * 0.7) * 0.55;
              }
              arr[i * 3 + 2] = bz + Math.cos(sim.elapsed * 0.6 + i) * 0.45;
            }
            vfxAttr.needsUpdate = true;
          }
        }

        worldHandles.burstSystem.update(dt);

        // Cinema 3D Camera (Intro Opening Swoop -> Smooth Damped Follow Camera)
        if (cutsceneTimerRef.current > 0) {
          const p = 1 - cutsceneTimerRef.current / 3.6;
          const sweepYaw = (1 - p) * 0.65 - 0.25;
          const sweepDist = THREE.MathUtils.lerp(13.5, camDistRef.current, p);
          const sweepHeight = THREE.MathUtils.lerp(5.8, 3.0, p);
          desiredCamPos.set(
            sim.player.x + Math.sin(sweepYaw) * sweepDist,
            visualPlayerY + sweepHeight,
            sim.player.z + Math.cos(sweepYaw) * sweepDist,
          );
          desiredLookAt.set(sim.player.x, visualPlayerY + 1.4 - p * 0.4, sim.player.z - 4 * (1 - p));
        } else {
          const dist = camDistRef.current;
          const pitch = camPitchRef.current;
          const yaw = camYawRef.current;
          const horizDist = Math.cos(pitch) * dist;

          // Cinematic camera breathing & subtle sprint acceleration FOV
          const camBob = speedNorm > 0.1 ? Math.sin(sim.elapsed * 9.5) * 0.04 * speedNorm : Math.sin(sim.elapsed * 2.2) * 0.025;
          const targetFov = THREE.MathUtils.lerp(46, 52, speedNorm);
          if (Math.abs(camera.fov - targetFov) > 0.05) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4.5, dt);
            camera.updateProjectionMatrix();
          }

          const closeBlend = THREE.MathUtils.clamp((4.1 - dist) / 1.8, 0, 1);
          desiredCamPos.set(
            sim.player.x + Math.sin(yaw) * horizDist,
            visualPlayerY + THREE.MathUtils.lerp(1.2, 0.92, closeBlend) + Math.sin(pitch) * dist + camBob,
            sim.player.z + Math.cos(yaw) * horizDist,
          );
          desiredLookAt.set(
            sim.player.x,
            visualPlayerY + THREE.MathUtils.lerp(0.95, 0.84, closeBlend) + (sim.player.animState === "jumping" ? 0.35 : 0),
            sim.player.z,
          );
        }

        const dampRate = 9.2;
        camPos.x = THREE.MathUtils.damp(camPos.x, desiredCamPos.x, dampRate, dt);
        camPos.y = THREE.MathUtils.damp(camPos.y, desiredCamPos.y, dampRate, dt);
        camPos.z = THREE.MathUtils.damp(camPos.z, desiredCamPos.z, dampRate, dt);
        camTarget.x = THREE.MathUtils.damp(camTarget.x, desiredLookAt.x, 11, dt);
        camTarget.y = THREE.MathUtils.damp(camTarget.y, desiredLookAt.y, 11, dt);
        camTarget.z = THREE.MathUtils.damp(camTarget.z, desiredLookAt.z, 11, dt);

        camera.position.copy(camPos);
        camera.lookAt(camTarget);

        // Sync HUD at ~10Hz + Auto-trigger On-Path Unlocked Unsolved Word Runes when Lexi steps close
        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.1) {
          hudSyncAccum = 0;
          const nearby = sim.getNearbyInteractable();
          const currentOverlay = overlayRef.current;
          if (currentOverlay?.kind === "word_rune") {
            const runeDist = Math.hypot(
              sim.player.x - currentOverlay.rune.x,
              sim.player.z - currentOverlay.rune.z,
            );
            if (runeDist > 4.0) {
              setOverlay(null);
            }
          } else if (
            !pausedRef.current &&
            cutsceneTimerRef.current <= 0 &&
            nearby?.kind === "word_rune" &&
            !nearby.solved &&
            nearby.distance <= 1.85 &&
            Date.now() > (autoTriggeredRuneCooldownRef.current[nearby.id] ?? 0)
          ) {
            autoTriggeredRuneCooldownRef.current[nearby.id] = Date.now() + 7000;
            if (nearby.unlocked) {
              openWordRuneRef.current(nearby.rune);
            } else {
              showBanner(
                `${t("დონე")} ${nearby.level} ${t("ჩაკეტილია — ჯერ დაასრულე დონე")} ${nearby.level - 1} ${t("სიტყვები!")}`,
              );
            }
          }
          setHud((prev) => {
            const nextCoins = sim.coinsCollected;
            const nextCrystals = sim.crystalsCollected;
            const nextKeys = sim.keysOwned;
            const nextWordScore = sim.wordScore;
            const nextWordCombo = sim.wordCombo;
            const nextSolved = sim.solvedWordRuneSet.size;
            const nextTotal = sim.blueprint.wordRunes.length;
            const nextWordLevel = sim.getCurrentWordLevel();
            const nextBossHp = sim.boss ? sim.boss.hp : 0;
            const nextBossDefeated = sim.boss ? sim.boss.defeated : false;
            const sameNearby =
              prev.nearby?.id === nearby?.id &&
              prev.nearby?.kind === nearby?.kind &&
              prev.nearby?.solved === nearby?.solved &&
              prev.nearby?.unlocked === nearby?.unlocked;
            if (
              sameNearby &&
              prev.hearts === sim.player.hearts &&
              prev.maxHearts === sim.player.maxHearts &&
              prev.coins === nextCoins &&
              prev.crystals === nextCrystals &&
              prev.keys === nextKeys &&
              prev.wordScore === nextWordScore &&
              prev.wordCombo === nextWordCombo &&
              prev.solvedWordsCount === nextSolved &&
              prev.totalWordsCount === nextTotal &&
              prev.wordLevel === nextWordLevel &&
              prev.animState === sim.player.animState &&
              prev.bossHp === nextBossHp &&
              prev.bossDefeated === nextBossDefeated
            ) {
              return prev;
            }
            return {
              hearts: sim.player.hearts,
              maxHearts: sim.player.maxHearts,
              coins: nextCoins,
              crystals: nextCrystals,
              keys: nextKeys,
              wordScore: nextWordScore,
              wordCombo: nextWordCombo,
              solvedWordsCount: nextSolved,
              totalWordsCount: nextTotal,
              wordLevel: nextWordLevel,
              animState: sim.player.animState,
              bossNameKey: sim.boss ? sim.boss.spec.nameKey : null,
              bossHp: nextBossHp,
              bossMaxHp: sim.boss ? sim.boss.maxHp : 0,
              bossDefeated: nextBossDefeated,
              nearby,
            };
          });

          const compassForced = Date.now() < forceCompassUntilRef.current;
          if (
            !pausedRef.current &&
            overlayRef.current === null &&
            cutsceneTimerRef.current <= 0 &&
            navTarget &&
            (compassForced || (navTarget.distance >= 4.0 && wanderSeconds >= 6.8)) &&
            Date.now() > wanderSnoozeUntilRef.current
          ) {
            const angleDeg = computeCompassDirectionAngleDeg(
              sim.player.x,
              sim.player.z,
              navTarget.x,
              navTarget.z,
              camYawRef.current,
            );
            setWanderHint((prev) => {
              const roundedDist = Math.round(navTarget.distance);
              if (
                prev &&
                prev.targetKind === navTarget.kind &&
                prev.labelKey === navTarget.labelKey &&
                Math.abs(prev.angleDeg - angleDeg) < 2 &&
                Math.round(prev.distance) === roundedDist
              ) {
                return prev;
              }
              return {
                angleDeg,
                targetKind: navTarget.kind,
                labelKey: navTarget.labelKey,
                distance: navTarget.distance,
              };
            });
          } else {
            setWanderHint((prev) => (prev ? null : prev));
          }
        }
      };

      stepAndSyncScene(0.016);
      renderer.render(scene, camera);
      setSceneReady(true);

      const loop = () => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
        if (document.visibilityState !== "hidden" && !isContextLost) {
          stepAndSyncScene(dt);
          renderer.render(scene, camera);
        }
        if (isSoftwareGl) {
          afterDraw(loop);
        } else {
          frameId = window.requestAnimationFrame(loop);
        }
      };

      if (isSoftwareGl) {
        afterDraw(loop);
      } else {
        frameId = window.requestAnimationFrame(loop);
      }

      return () => {
        disposed = true;
        if (lostTimer !== null) window.clearTimeout(lostTimer);
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObserver?.disconnect();
        window.removeEventListener("blur", clearCanvasPointers);
        renderer.domElement.removeEventListener("pointerdown", onCanvasPointerDown);
        renderer.domElement.removeEventListener("pointermove", onCanvasPointerMove);
        renderer.domElement.removeEventListener("pointerup", onCanvasPointerUp);
        renderer.domElement.removeEventListener("pointercancel", onCanvasPointerUp);
        renderer.domElement.removeEventListener("wheel", onWheel);
        renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
        renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
        worldHandles.disposeExtraTextures();
        reg.disposeAll();
        envRT?.dispose();
        renderer.dispose();
      };
    } catch (err) {
      console.error("[WordQuest3D] WebGL initialization failed:", err);
      setWebglFailed(true);
      return;
    }
  }, [islandId, qualityTier, webglRetryKey]);

  useEffect(() => {
    worldRefsRef.current?.swapHeroFox(activeHeroId);
  }, [activeHeroId]);

  const handleSelectHero = (nextId: FoxHeroId) => {
    saveSelectedFoxHero(nextId);
    setInternalHeroId(nextId);
    onSelectHeroId?.(nextId);
    worldRefsRef.current?.swapHeroFox(nextId);
    playWordQuestTone("flip", soundRef.current);
    setHeroDrawerOpen(false);
    const meta = getFoxHeroMeta(nextId);
    showBanner(`${t("მელა არჩეულია:")} ${t(meta.nameKey)}`);
  };

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const maxRadius = typeof window !== "undefined" && window.innerWidth < 640 ? 40 : 50;
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;

    const rawNorm = clamped / maxRadius;
    joyRawMagRef.current = rawNorm;

    const deadzone = 0.14;
    let shapedMag = 0;
    if (rawNorm > deadzone) {
      const normalized = (rawNorm - deadzone) / (1 - deadzone);
      shapedMag = Math.pow(normalized, 1.65) * 0.88;
    }

    joystickVecRef.current = {
      x: Math.cos(ang) * shapedMag,
      z: -Math.sin(ang) * shapedMag,
    };
    setJoyKnob({ x: kx, y: ky, active: true });
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (cutsceneTimerRef.current > 0) {
      cutsceneTimerRef.current = 0;
      setCutsceneVisible(false);
    }
    const rect = e.currentTarget.getBoundingClientRect();
    joyPointerIdRef.current = e.pointerId;
    joyOriginRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events in tests
    }
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    joyPointerIdRef.current = null;
    joyRawMagRef.current = 0;
    joystickVecRef.current = { x: 0, z: 0 };
    setJoyKnob({ x: 0, y: 0, active: false });
  };

  const handleOverlayMissionFinish = async (payload: SubmitMissionClientPayload) => {
    const currentOverlay = overlay;
    let res: { stars: number; totalXp?: number; coinsEarned?: number } | void;
    try {
      res = await onCompleteMission(payload);
    } catch {
      res = undefined;
    }
    const stars = res?.stars ?? (payload.localSummaryFallback.correctCount > 0 ? 2 : 0);
    const xpEarned = res?.totalXp ?? payload.localSummaryFallback.correctCount * 15;
    let coinsEarned = res?.coinsEarned ?? payload.localSummaryFallback.correctCount * 12;
    const sim = simRef.current;

    if (sim && stars > 0) {
      const unlockedBridges = sim.unlockBridgeByMission(payload.missionId);
      const unlockedGates = sim.unlockGateByMission(payload.missionId);
      if (currentOverlay?.kind === "mission" && currentOverlay.sourceGateId) {
        sim.unlockGate(currentOverlay.sourceGateId);
      }
      if (currentOverlay?.kind === "mission" && currentOverlay.sourceChestId) {
        if (sim.openChest(currentOverlay.sourceChestId)) {
          const chestSpec = sim.blueprint.chests.find((c) => c.id === currentOverlay.sourceChestId);
          const bonus = chestSpec?.rewardCoins ?? 30;
          sim.coinsCollected += bonus;
          coinsEarned += bonus;
        }
      }

      let headlineKey = "მისია შესრულდა!";
      if (currentOverlay?.kind === "mission" && currentOverlay.isBossBattle) {
        const dmg = stars >= 2 ? 999 : Math.round(sim.boss ? sim.boss.maxHp * 0.45 : 40);
        const { defeated } = sim.applyBossWordStrike(dmg);
        if (defeated) {
          headlineKey = "ბოსი დამარცხდა!";
        } else {
          setOverlay(null);
          showBanner(t("ძლიერი დარტყმა ბოსზე! სცადე 2+ ვარსკვლავი გამარჯვებისთვის."));
          persistCurrentWorld();
          return;
        }
      } else if (unlockedBridges.length > 0) {
        headlineKey = "ხიდი გაიშალა — გზა თავისუფალია!";
      } else if (unlockedGates.length > 0 || (currentOverlay?.kind === "mission" && currentOverlay.sourceGateId)) {
        headlineKey = "კარიბჭე გაიღო!";
      }

      sim.triggerVictory();
      worldRefsRef.current?.burstSystem.spawnBurst(sim.player.x, sim.player.y + 1.5, sim.player.z, 28);
      persistCurrentWorld();
      setOverlay({
        kind: "victory_reward",
        stars,
        xpEarned,
        coinsEarned,
        crystalsEarned: stars >= 3 ? 2 : 1,
        headlineKey,
      });
      return;
    }

    setOverlay(null);
  };

  const resetCameraAndPlayer = () => {
    const sim = simRef.current;
    if (!sim) return;
    setCloseUpCam(false);
    camYawRef.current = 0;
    camPitchRef.current = 0.24;
    camDistRef.current = 7.6;
    sim.player.x = sim.blueprint.spawn.x;
    sim.player.z = sim.blueprint.spawn.z;
    sim.player.y = sim.blueprint.spawn.y + 1;
    sim.player.vx = 0;
    sim.player.vz = 0;
    sim.player.vy = 0;
  };

  const handleAnswerWordRune = (idx: number) => {
    if (overlay?.kind !== "word_rune" || overlay.status === "correct") return;
    const sim = simRef.current;
    if (!sim) return;
    const choice = overlay.options[idx];
    if (!choice) return;

    const promptWord =
      learningLang === "he"
        ? overlay.rune.hePointed || overlay.rune.he
        : learningLang === "en"
          ? overlay.rune.en
          : overlay.rune.ka;
    const responseMs = Math.max(250, Date.now() - runePromptStartRef.current);
    const masteryRes = recordWordAttempt({
      learningLang,
      explanationLang,
      word: promptWord,
      correct: choice.isCorrect,
      responseMs,
      usedHint: overlay.hintShown === true,
      itemDifficulty: overlay.rune.difficulty,
    });
    setAdaptiveProfile(getAdaptiveWordProfile(learningLang, explanationLang));

    const result = sim.solveWordRune(overlay.rune.id, choice.isCorrect);
    if (result.success) {
      playWordQuestTone("win", soundRef.current);
      worldRefsRef.current?.burstSystem.spawnBurst(
        overlay.rune.x,
        sim.player.y + 1.5,
        overlay.rune.z,
        26,
      );
      persistCurrentWorld();
      setHud((prev) => ({
        ...prev,
        coins: sim.coinsCollected,
        wordScore: sim.wordScore,
        wordCombo: sim.wordCombo,
        solvedWordsCount: sim.solvedWordRuneSet.size,
        wordLevel: sim.getCurrentWordLevel(),
      }));
      if (result.unlockedNextLevel) {
        showBanner(`${t("გილოცავ! გაიხსნა სიტყვების დონე")} ${result.unlockedNextLevel}!`);
      } else if (masteryRes.leveledUp) {
        showBanner(`${t("სიტყვების ოსტატობის დონე გაიზარდა!")} Lv.${masteryRes.courseLevel}`);
      }
      setOverlay({
        ...overlay,
        selectedIdx: idx,
        status: "correct",
        lastReward: {
          score: result.scoreEarned,
          xp: result.xpEarned,
          coins: result.coinsEarned,
          combo: result.combo,
        },
      });
      if (runeCloseTimerRef.current !== null) window.clearTimeout(runeCloseTimerRef.current);
      const solvedId = overlay.rune.id;
      runeCloseTimerRef.current = window.setTimeout(() => {
        runeCloseTimerRef.current = null;
        setOverlay((curr) =>
          curr?.kind === "word_rune" && curr.rune.id === solvedId ? null : curr,
        );
      }, 1150);
    } else {
      playWordQuestTone("miss", soundRef.current);
      setHud((prev) => ({ ...prev, wordCombo: 0 }));
      setOverlay({
        ...overlay,
        selectedIdx: idx,
        status: "wrong",
      });
    }
  };

  const handleAnswerWordRuneRef = useRef(handleAnswerWordRune);
  handleAnswerWordRuneRef.current = handleAnswerWordRune;

  const focusNextObjective = () => {
    const sim = simRef.current;
    if (!sim) return;
    const target = sim.getNextObjectiveTarget(nextIslandReadyRef.current);
    if (!target) return;
    const dx = target.x - sim.player.x;
    const dz = target.z - sim.player.z;
    if (Math.hypot(dx, dz) > 0.25) {
      // Face camera behind Lexi toward the objective (-sin(camYaw), -cos(camYaw))
      camYawRef.current = Math.atan2(-dx, -dz);
    }
    wanderSnoozeUntilRef.current = 0;
    forceCompassUntilRef.current = Date.now() + 8000;
    setWanderHint({
      angleDeg: computeCompassDirectionAngleDeg(
        sim.player.x,
        sim.player.z,
        target.x,
        target.z,
        camYawRef.current,
      ),
      targetKind: target.kind,
      labelKey: target.labelKey,
      distance: target.distance,
    });
    playWordQuestTone("flip", soundRef.current);
  };

  const nearbyActionText = (item: NearbyInteractable | null): string | null => {
    if (!item) return null;
    switch (item.kind) {
      case "npc":
        return `${t("საუბარი:")} ${t(item.labelKey)}`;
      case "chest":
        return `${t("სკივრის გახსნა:")} ${t(item.labelKey)}`;
      case "gate":
        return `${t("კარიბჭის გახსნა:")} ${t(item.labelKey)}`;
      case "boss":
        return `${t("ბოსთან შერკინება:")} ${t(item.labelKey)}`;
      case "portal": {
        const nextIsl = getIsland(item.targetIslandId);
        return `${t("პორტალი →")} ${t(nextIsl.nameKey)}`;
      }
      case "word_rune":
        if (!item.unlocked) {
          return `🔒 ${t("დონე")} ${item.level} · ${t("დაასრულე წინა დონე")}`;
        }
        return item.solved
          ? `${t("გამეორება")} (${t("დონე")} ${item.level}): ${t(item.labelKey)}`
          : `${t("სიტყვის ამოცნობა")} (${t("დონე")} ${item.level}): ${t(item.labelKey)}`;
    }
  };

  const nextIsland = WORDQUEST_ISLANDS.find((isl) => isl.order === islandDef.order + 1) ?? null;
  const nextIslandReady = nextIsland ? isIslandUnlocked(nextIsland, totalStars) : false;
  const nextIslandReadyRef = useRef(nextIslandReady);
  nextIslandReadyRef.current = nextIslandReady;

  const nearbyPrompt = nearbyActionText(hud.nearby);
  const qualityLabel =
    qualityTier === "high" ? t("მაღალი") : qualityTier === "eco" ? t("ეკო") : t("ავტო");
  const cutsceneText =
    uiLang === "he"
      ? cinemaCfg.cutsceneHe
      : uiLang === "en"
        ? cinemaCfg.cutsceneEn
        : cinemaCfg.cutsceneKa;

  return (
    <section
      ref={sectionRef}
      data-testid="wordquest-3d-adventure"
      aria-label={t("WordQuest 3D სათავგადასავლო სამყარო")}
      className={
        isBrowserFs || isImmersiveFs
          ? "fixed inset-0 z-50 h-dvh w-screen overflow-hidden overscroll-none bg-slate-950 select-none"
          : "relative z-20 mx-auto h-[calc(100dvh-11.5rem)] min-h-[440px] max-h-[780px] w-full overflow-hidden overscroll-none rounded-3xl border border-amber-400/35 bg-slate-950 shadow-2xl select-none"
      }
    >
      {/* WebGL Cinema 3D Canvas Host OR Graceful Cinema-Artwork Fallback */}
      {webglFailed ? (
        <div
          data-testid="wq3d-webgl-fallback"
          className="relative grid h-full w-full place-items-center overflow-hidden bg-slate-900 p-6 text-center text-slate-100"
        >
          <img
            src={cinemaCfg.backdropUrl}
            alt={t(islandDef.nameKey)}
            referrerPolicy="no-referrer"
            className="wq-cinema-kenburns absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="relative z-10 max-w-md space-y-3 rounded-3xl border border-amber-400/40 bg-slate-950/85 p-6 shadow-2xl">
            <Compass className="mx-auto h-12 w-12 text-amber-400" />
            <h2 className="font-display text-2xl font-bold">{t(islandDef.nameKey)}</h2>
            <p className="text-sm text-slate-300">
              {t("ამ მოწყობილობაზე 3D WebGL კონტექსტი დროებით მიუწვდომელია — შეგიძლია გააგრძელო მისიების და კუნძულების რეჟიმით.")}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setWebglFailed(false);
                  setContextLost(false);
                  setWebglRetryKey((k) => k + 1);
                }}
                className="border-amber-400/45 bg-slate-900/90 text-amber-200 hover:bg-slate-800"
              >
                <RotateCcw className="mr-1.5 h-4 w-4" />
                {t("3D სცენის აღდგენა")}
              </Button>
              {onOpenMissionHub ? (
                <Button type="button" onClick={onOpenMissionHub} className="bg-gold text-primary-foreground">
                  {t("მისიების გახსნა")}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={mountRef}
          data-testid="wq3d-canvas-host"
          className="h-full w-full cursor-grab active:cursor-grabbing"
          style={{ touchAction: "none" }}
        />
      )}

      {/* Initial Loading Curtain or Temporary Context-Lost Recovery Banner */}
      {!sceneReady && !webglFailed ? (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-slate-950/90 text-amber-200">
          <div className="space-y-2 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-amber-400" />
            <p className="font-display text-lg font-bold">{t("Cinema 3D სამყარო იტვირთება...")}</p>
          </div>
        </div>
      ) : contextLost && !webglFailed ? (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-slate-950/75 text-amber-200">
          <div className="space-y-2 rounded-2xl border border-amber-400/40 bg-slate-950/90 px-5 py-4 text-center shadow-2xl">
            <Sparkles className="mx-auto h-7 w-7 animate-spin text-amber-400" />
            <p className="font-display text-sm font-bold">{t("3D გრაფიკა აღდგება...")}</p>
          </div>
        </div>
      ) : null}

      {/* CINEMA 3D INTRO SWOOP LETTERBOX SUBTITLE (Non-blocking — lets controls stay clickable) */}
      {cutsceneVisible && sceneReady && !webglFailed && overlay === null ? (
        <div className="pointer-events-none absolute inset-x-4 bottom-36 z-20 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-slate-950/88 px-4 py-2.5 text-slate-100 shadow-2xl md:bottom-20">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <Clapperboard className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="font-semibold text-amber-100">{cutsceneText}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              cutsceneTimerRef.current = 0;
              setCutsceneVisible(false);
            }}
            className="pointer-events-auto shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            {t("გამოტოვება")}
          </button>
        </div>
      ) : null}

      {/* TOP FANTASY GAMEPLAY HUD — Symmetrical 2-Row Non-Wrapping Bar */}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex flex-col gap-1.5 sm:inset-x-3 sm:top-2.5">
        {/* Row 1: Left Hero/HP | Center Island | Right Treasures/Quality/Audio */}
        <div className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5">
          {/* Left Capsule: Hero Switcher + Hearts + Level */}
          <div className="pointer-events-auto flex h-8 shrink-0 items-center gap-1 rounded-full border border-amber-400/45 bg-slate-950/94 px-1.5 shadow-md">
            <button
              type="button"
              data-testid="wq3d-hero-switcher-btn"
              onClick={() => {
                setHeroDrawerOpen((v) => !v);
                setIslandDrawerOpen(false);
                setWordPouchOpen(false);
              }}
              title={t("მელას არჩევა")}
              aria-label={t("მელას არჩევა")}
              className="press flex items-center gap-1 rounded-full pr-0.5 hover:opacity-90"
            >
              <div className="h-5 w-5 shrink-0 overflow-hidden rounded-full border border-amber-400/80 shadow-inner">
                <LexiCinemaMedallion portraitUrl={activeHeroMeta.portraitUrl} alt={t(activeHeroMeta.nameKey)} />
              </div>
              <span className="hidden sm:inline max-w-[74px] truncate text-[10px] font-bold text-amber-200">
                {t("მელები")}
              </span>
            </button>
            <div aria-label={t("მოთამაშის სიცოცხლე")} className="flex items-center gap-0.5">
              {Array.from({ length: hud.maxHearts }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={cn(
                    "h-2.5 w-2.5 drop-shadow",
                    idx < hud.hearts ? "fill-rose-500 text-rose-300" : "fill-slate-800 text-slate-600",
                  )}
                />
              ))}
            </div>
            <span className="text-[10px] font-bold tracking-wide text-amber-200 tabular-nums">
              Lv.{playerLevel}
            </span>
          </div>

          {/* Center Symmetrical Island Selector */}
          <button
            type="button"
            data-testid="wq3d-island-switcher-btn"
            onClick={() => {
              setIslandDrawerOpen((v) => !v);
              setHeroDrawerOpen(false);
              setWordPouchOpen(false);
            }}
            className="press pointer-events-auto flex h-8 w-full max-w-[154px] justify-self-center items-center justify-center gap-1 rounded-full border border-amber-400/45 bg-slate-950/94 px-2 text-[10px] sm:max-w-[220px] sm:text-[11px] font-bold text-slate-100 shadow-md hover:border-amber-300"
          >
            <span className="shrink-0 text-xs">{islandDef.emblem}</span>
            <span className="truncate">{t(islandDef.nameKey)}</span>
            <MapPin className="h-2.5 w-2.5 shrink-0 text-amber-400" />
          </button>

          {/* Right Capsule: Treasures + Quality + Sound (+ Desktop Quick Tools) */}
          <div className="pointer-events-auto flex h-8 shrink-0 items-center gap-1 rounded-full border border-amber-400/45 bg-slate-950/94 px-1.5 shadow-md">
            <div className="flex items-center gap-1 px-0.5 text-[10px] font-bold text-slate-100 tabular-nums">
              <span className="inline-flex items-center gap-0.5 text-amber-300">
                <Coins className="h-2.5 w-2.5 text-amber-400" />
                {hud.coins}
              </span>
              <span className="inline-flex items-center gap-0.5 text-yellow-200">
                <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                {totalStars}
              </span>
              {hud.crystals > 0 ? (
                <span className="hidden sm:inline-flex items-center gap-0.5 text-sky-300">
                  <Gem className="h-2.5 w-2.5" />
                  {hud.crystals}
                </span>
              ) : null}
            </div>

            <span aria-hidden="true" className="h-3.5 w-px bg-white/15" />

            <button
              type="button"
              data-testid="wq3d-quality-btn"
              onClick={cycleQualityTier}
              title={t("3D გრაფიკის ხარისხი")}
              aria-label={`${t("3D გრაფიკის ხარისხი")}: ${qualityLabel}`}
              className="press flex h-6 items-center gap-1 rounded-full bg-slate-900/90 px-1.5 text-[9.5px] font-bold text-amber-200 hover:bg-slate-800 sm:px-2"
            >
              <SlidersHorizontal className="h-2.5 w-2.5 text-amber-400" />
              <span>{qualityLabel}</span>
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={t("ხმოვანი ეფექტები")}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900/90 text-slate-200 hover:bg-slate-800"
            >
              {soundEnabled ? (
                <Volume2 className="h-3 w-3 text-emerald-400" />
              ) : (
                <VolumeX className="h-3 w-3 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              data-testid="wq3d-fullscreen-btn"
              onClick={toggleBrowserFullscreen}
              title={isBrowserFs ? t("სრული ეკრანიდან გამოსვლა") : t("მთელი ეკრანი")}
              aria-label={isBrowserFs ? t("სრული ეკრანიდან გამოსვლა") : t("მთელი ეკრანი")}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900/90 text-slate-200 hover:bg-slate-800"
            >
              {isBrowserFs ? <Minimize2 className="h-3 w-3 text-amber-300" /> : <Maximize2 className="h-3 w-3" />}
            </button>

            <button
              type="button"
              onClick={replayCinemaIntro}
              title={t("კინო შესავალი")}
              aria-label={t("კინო შესავალი")}
              className="hidden md:grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900/90 text-amber-300 hover:bg-slate-800"
            >
              <Clapperboard className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={resetCameraAndPlayer}
              title={t("კამერის და პოზიციის განულება")}
              aria-label={t("კამერის და პოზიციის განულება")}
              className="hidden sm:grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900/90 text-slate-200 hover:bg-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
            </button>

            {onOpenMissionHub ? (
              <button
                type="button"
                data-testid="wq3d-exit-btn"
                onClick={onOpenMissionHub}
                title={t("თამაშიდან გამოსვლა")}
                aria-label={t("თამაშიდან გამოსვლა")}
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
              >
                <LogOut className="h-3 w-3" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Row 2: Symmetrical Single-Line Bar — Word Pouch + Next Island + Icon-Only Utility Pair */}
        <div className="flex w-full flex-nowrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="wq3d-word-pouch-btn"
              onClick={() => {
                setWordPouchOpen((v) => !v);
                setHeroDrawerOpen(false);
                setIslandDrawerOpen(false);
              }}
              className="press pointer-events-auto flex h-7 shrink-0 items-center gap-1 rounded-full border border-emerald-400/45 bg-slate-950/94 px-2 text-[9.5px] sm:text-[10px] font-bold text-slate-100 shadow-md hover:border-emerald-300 tabular-nums"
            >
              <BookOpen className="h-3 w-3 shrink-0 text-emerald-400" />
              <span className="shrink-0 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                {t("დონე")} {hud.wordLevel}/3
              </span>
              <span className="hidden sm:inline text-sky-300">
                Lv.{adaptiveProfile.courseLevel}/5
              </span>
              <span className="hidden sm:inline">{t("გზის სიტყვები:")}</span>
              <span className="shrink-0">
                {hud.solvedWordsCount}/{hud.totalWordsCount}
              </span>
              <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-300">
                <Trophy className="h-2.5 w-2.5 text-amber-400" />
                {hud.wordScore}
              </span>
              {hud.wordCombo >= 2 ? (
                <span className="hidden sm:inline-flex shrink-0 items-center gap-0.5 rounded-full bg-orange-500/25 px-1.5 py-0.5 text-[9px] text-orange-300">
                  <Flame className="h-2.5 w-2.5 text-orange-400" />x{hud.wordCombo}
                </span>
              ) : null}
            </button>

            {nextIsland ? (
              nextIslandReady ? (
                <button
                  type="button"
                  data-testid="wq3d-next-island-pill"
                  onClick={() => onSelectIslandId(nextIsland.id)}
                  title={t("ჩრდილოეთის ცის პორტალით ან აქ დაჭერით გადახვალ შემდეგ კუნძულზე")}
                  className="press pointer-events-auto flex h-7 min-w-0 max-w-[116px] sm:max-w-[180px] items-center gap-1 rounded-full border border-emerald-400/55 bg-emerald-950/90 px-2 text-[9.5px] sm:text-[10px] font-extrabold text-emerald-200 shadow-md hover:border-emerald-300"
                >
                  <span className="shrink-0">{nextIsland.emblem}</span>
                  <span className="truncate">{t(nextIsland.nameKey)}</span>
                  <span className="shrink-0">→</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="wq3d-next-island-pill"
                  onClick={() =>
                    showBanner(
                      `${t("შემდეგი კუნძული")} (${t(nextIsland.nameKey)}) ${t("გაიხსნება")} ${nextIsland.starsRequired} ⭐-ზე — ${t("შეასრულე მისიები და გაემართე ჩრდილოეთის პორტალთან!")}`,
                    )
                  }
                  className="press pointer-events-auto flex h-7 shrink-0 items-center gap-1 rounded-full border border-amber-400/35 bg-slate-950/94 px-2 text-[9.5px] sm:text-[10px] font-bold text-slate-300 shadow-md tabular-nums"
                >
                  <Lock className="h-2.5 w-2.5 text-amber-400" />
                  <span>
                    {nextIsland.emblem} {totalStars}/{nextIsland.starsRequired} ⭐
                  </span>
                </button>
              )
            ) : null}
          </div>

          {/* Right Utility Cluster: Active Compass + Close-Up Camera + Textless Icon-Only Exit Fullscreen */}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="wq3d-compass-btn"
              onClick={focusNextObjective}
              title={t("შემდეგი მიზნის ჩვენება")}
              aria-label={t("შემდეგი მიზნის ჩვენება")}
              className="press grid h-7 w-7 shrink-0 place-items-center rounded-full border border-emerald-400/50 bg-slate-950/94 text-emerald-300 shadow-md hover:border-emerald-300 hover:bg-slate-900"
            >
              <Compass className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              data-testid="wq3d-closeup-btn"
              onClick={toggleCloseUpCam}
              title={closeUpCam ? t("შორი კამერა") : t("ახლო ხედი მელაზე")}
              aria-label={closeUpCam ? t("შორი კამერა") : t("ახლო ხედი მელაზე")}
              className={cn(
                "grid h-7 w-7 shrink-0 place-items-center rounded-full border shadow-md",
                closeUpCam
                  ? "border-amber-400 bg-amber-500/25 text-amber-200"
                  : "border-white/20 bg-slate-950/94 text-slate-200 hover:border-amber-400/50",
              )}
            >
              {closeUpCam ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
            </button>

            {isBrowserFs || isImmersiveFs ? (
              <button
                type="button"
                data-testid="wq3d-floating-exit-fs"
                onClick={handleFloatingExitFullscreen}
                title={t("სრული ეკრანიდან გამოსვლა")}
                aria-label={t("სრული ეკრანიდან გამოსვლა")}
                className="press grid h-7 w-7 shrink-0 place-items-center rounded-full border border-amber-400/65 bg-slate-950/92 text-amber-300 shadow-lg hover:border-amber-300 hover:bg-slate-900"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Wandering Directional Arrow Hint (triggers after aimless wandering without approaching next objective) */}
        {wanderHint && overlay === null ? (
          <div
            data-testid="wq3d-guide-arrow"
            className="pointer-events-auto mt-0.5 flex items-center gap-2 self-center rounded-full border border-amber-400/75 bg-slate-950/92 py-1 pl-1.5 pr-2 text-[11px] font-bold text-amber-100 shadow-[0_8px_24px_rgba(245,158,11,0.35)]"
          >
            <span
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold text-slate-950 shadow-sm transition-transform duration-150"
              style={{ transform: `rotate(${Math.round(wanderHint.angleDeg)}deg)` }}
            >
              <ArrowUp className="h-3.5 w-3.5 stroke-[2.75]" />
            </span>
            <span className="max-w-[200px] truncate tabular-nums">
              {t("მიდი აქეთ:")} {t(wanderHint.labelKey)} · {Math.round(wanderHint.distance)}{t("მ")}
            </span>
            <button
              type="button"
              aria-label={t("დახურვა")}
              onClick={() => {
                wanderSnoozeUntilRef.current = Date.now() + 15000;
                setWanderHint(null);
              }}
              className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-800 text-slate-300 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : null}

        {/* Ultra-Slim Symmetrical Boss Crest & Health Bar */}
        {hud.bossNameKey && !hud.bossDefeated && overlay === null ? (
          <div className="pointer-events-none flex w-[min(290px,82%)] self-center items-center gap-2 rounded-full border border-rose-500/55 bg-slate-950/88 px-2.5 py-1 text-slate-100 shadow-lg">
            <div className="grid h-6 w-6 shrink-0 place-items-center overflow-hidden rounded-full border border-amber-400 bg-slate-950 text-amber-300">
              {cinemaCfg.bossPortraitUrl ? (
                <img
                  src={cinemaCfg.bossPortraitUrl}
                  alt={t(hud.bossNameKey)}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : islandId === "dragons_challenge" ? (
                <Flame className="h-3 w-3" />
              ) : (
                <Swords className="h-3 w-3" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-0.5 flex items-center justify-between text-[10.5px] font-extrabold leading-tight">
                <span className="truncate text-rose-200">{t(hud.bossNameKey)}</span>
                <span className="shrink-0 tabular-nums text-amber-300">
                  {hud.bossHp}/{hud.bossMaxHp} HP
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full border border-rose-900/80 bg-slate-900">
                <div
                  style={{ width: `${Math.max(0, Math.round((hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100))}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 transition-all duration-200"
                />
              </div>
            </div>
          </div>
        ) : null}

        {/* World Event Toast Banner */}
        {worldBanner ? (
          <div
            role="status"
            className="pointer-events-none self-center rounded-2xl border border-amber-400/55 bg-slate-950/95 px-4 py-1.5 text-center text-xs font-bold text-amber-200 shadow-2xl sm:text-sm"
          >
            {worldBanner}
          </div>
        ) : null}
      </div>

      {/* Contextual Interact Prompt (hidden whenever a modal/challenge overlay is active) + Desktop Hint */}
      {overlay === null ? (
        <div className="pointer-events-none absolute inset-x-3 bottom-32 z-20 flex flex-col items-center gap-2 md:inset-x-auto md:bottom-4 md:left-1/2 md:-translate-x-1/2">
          {nearbyPrompt ? (
            <button
              type="button"
              data-testid="wq3d-nearby-prompt"
              onClick={triggerInteract}
              className="pointer-events-auto press flex min-h-10 max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl border-2 border-amber-400 bg-slate-950/95 px-3.5 py-1.5 text-xs font-bold text-amber-200 shadow-xl sm:min-h-11 sm:px-4 sm:py-2 sm:text-sm"
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-amber-400 text-xs font-black text-slate-950">
                E
              </span>
              <span className="truncate">{nearbyPrompt}</span>
            </button>
          ) : null}

          <div className="hidden rounded-xl border border-white/10 bg-slate-950/82 px-3 py-1 text-[11px] font-medium text-slate-300 md:block">
            WASD / Arrows · Space {t("ახტომა")} · E {t("ინტერაქცია")} · F {t("დარტყმა")} · Mouse {t("კამერა")}
          </div>
        </div>
      ) : null}

      {/* SLEEK TRANSLUCENT MOBILE VIRTUAL JOYSTICK (Bottom Left) */}
      <div
        data-testid="wq3d-joystick"
        onPointerDown={handleJoystickPointerDown}
        onPointerMove={handleJoystickPointerMove}
        onPointerUp={handleJoystickPointerEnd}
        onPointerCancel={handleJoystickPointerEnd}
        aria-label={t("მოძრაობის ჯოისტიკი")}
        style={{ touchAction: "none" }}
        className={cn(
          "absolute bottom-3 left-3 z-20 grid h-28 w-28 place-items-center rounded-full border-2 border-white/35 bg-slate-950/45 shadow-xl sm:bottom-5 sm:left-5 sm:h-32 sm:w-32",
          overlay !== null && "hidden",
        )}
      >
        <div className="pointer-events-none absolute inset-4 rounded-full border border-white/15" />
        <div
          style={{
            transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
          }}
          className={cn(
            "h-11 w-11 rounded-full border-2 shadow-lg transition-colors sm:h-12 sm:w-12",
            joyKnob.active
              ? "border-amber-200 bg-white/65"
              : "border-white/70 bg-white/35",
          )}
        />
      </div>

      {/* SLEEK FANTASY MOBILE ACTION PAD: STRIKE, INTERACT & JUMP (Bottom Right) */}
      <div
        data-testid="wq3d-mobile-actions"
        className={cn(
          "absolute bottom-3 right-3 z-20 flex items-end gap-2 sm:bottom-5 sm:right-5 sm:gap-3",
          overlay !== null && "hidden",
        )}
        style={{ touchAction: "none" }}
      >
        <button
          type="button"
          data-testid="wq3d-btn-strike"
          onPointerDown={(e) => {
            e.stopPropagation();
            strikeQueuedRef.current = true;
          }}
          onClick={() => {
            strikeQueuedRef.current = true;
          }}
          aria-label={t("დარტყმა")}
          style={{ touchAction: "none" }}
          className="press grid h-11 w-11 place-items-center rounded-full border-2 border-white/40 bg-slate-950/65 text-slate-100 shadow-lg active:scale-95 sm:h-12 sm:w-12"
        >
          <Swords className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>

        <button
          type="button"
          data-testid="wq3d-btn-interact"
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={triggerInteract}
          aria-label={t("ინტერაქცია")}
          style={{ touchAction: "none" }}
          className={cn(
            "press relative grid h-12 w-12 place-items-center rounded-full border-2 shadow-xl active:scale-95 sm:h-14 sm:w-14",
            nearbyPrompt
              ? "border-amber-300 bg-amber-400 text-slate-950"
              : "border-white/45 bg-slate-950/65 text-slate-100",
          )}
        >
          <Backpack className="h-5 w-5" />
          <span className="sr-only">E</span>
        </button>

        <button
          type="button"
          data-testid="wq3d-btn-jump"
          onPointerDown={(e) => {
            e.stopPropagation();
            jumpQueuedRef.current = true;
          }}
          onClick={() => {
            jumpQueuedRef.current = true;
          }}
          aria-label={t("ახტომა")}
          style={{ touchAction: "none" }}
          className="press grid h-14 w-14 place-items-center rounded-full border-2 border-white/65 bg-slate-950/75 text-white shadow-xl active:scale-95 sm:h-16 sm:w-16"
        >
          <ArrowUp className="h-6 w-6 stroke-[2.75] sm:h-7 sm:w-7" />
          <span className="sr-only">{t("ხტომა")}</span>
        </button>
      </div>

      {/* 5-FOX HERO CHARACTER SELECTOR DRAWER */}
      {heroDrawerOpen ? (
        <div
          data-testid="wq3d-hero-drawer"
          className="absolute inset-x-3 top-16 z-30 mx-auto max-h-[68dvh] max-w-2xl overflow-y-auto rounded-3xl border border-amber-400/45 bg-slate-950/95 p-4 text-slate-100 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold">{t("აირჩიე 3D მელა გმირი")}</h3>
              <p className="text-[11px] text-slate-400">{t("თითოეულ მელას უნიკალური 3D აღჭურვილობა და სტილი აქვს")}</p>
            </div>
            <button
              type="button"
              onClick={() => setHeroDrawerOpen(false)}
              aria-label={t("დახურვა")}
              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-800 text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {FOX_HERO_ROSTER.map((hero) => {
              const selected = hero.id === activeHeroId;
              return (
                <button
                  key={hero.id}
                  type="button"
                  data-testid={`wq3d-hero-option-${hero.id}`}
                  onClick={() => handleSelectHero(hero.id)}
                  className={cn(
                    "press flex items-center gap-3 rounded-2xl border p-2.5 text-start transition-all",
                    selected
                      ? "border-amber-400 bg-amber-500/20 shadow-[0_0_16px_rgba(251,191,36,0.28)]"
                      : "border-white/15 bg-slate-900 hover:border-amber-400/50",
                  )}
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-300/60 bg-slate-950">
                    <img
                      src={hero.portraitUrl}
                      alt={t(hero.nameKey)}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-extrabold text-white">{t(hero.nameKey)}</span>
                      {selected ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-300">{t(hero.roleKey)}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 10-Island Cinema Travel Switcher Drawer */}
      {islandDrawerOpen ? (
        <div
          data-testid="wq3d-island-drawer"
          className="absolute inset-x-3 top-16 z-30 mx-auto max-h-[68dvh] max-w-2xl overflow-y-auto rounded-3xl border border-amber-400/40 bg-slate-950/95 p-4 text-slate-100 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-bold">{t("მცურავი კუნძულების არქიპელაგი")}</h3>
            <button
              type="button"
              onClick={() => setIslandDrawerOpen(false)}
              aria-label={t("დახურვა")}
              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-800 text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {WORDQUEST_ISLANDS.map((isl) => {
              const unlocked = isIslandUnlocked(isl, totalStars);
              const active = isl.id === islandId;
              const thumb = getCinemaIslandConfig(isl.id).backdropUrl;
              return (
                <button
                  key={isl.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    onSelectIslandId(isl.id);
                    setIslandDrawerOpen(false);
                  }}
                  className={cn(
                    "press relative flex min-h-14 items-center justify-between overflow-hidden rounded-2xl border px-3 py-2 text-start text-xs font-bold",
                    active
                      ? "border-amber-400 bg-amber-500/20 text-amber-200"
                      : unlocked
                        ? "border-white/15 bg-slate-900 text-slate-100 hover:border-amber-400/50"
                        : "border-white/10 bg-slate-900/50 text-slate-500",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <img
                      src={thumb}
                      alt={t(isl.nameKey)}
                      referrerPolicy="no-referrer"
                      className={cn(
                        "h-9 w-12 shrink-0 rounded-lg object-cover border border-white/20",
                        !unlocked && "grayscale opacity-60",
                      )}
                    />
                    <span>{t(isl.nameKey)}</span>
                  </span>
                  {unlocked ? (
                    <span className="text-[11px] text-amber-300">{active ? t("აქ ხარ") : t("გადაფრენა")}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px]">
                      <Lock className="h-3 w-3" />
                      {isl.starsRequired} ⭐
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* COMPACT IN-SCENE VICTORY REWARD CARD (3D World Stays Visible) */}
      {overlay?.kind === "victory_reward" ? (
        <div
          data-testid="wq3d-victory-modal"
          className="pointer-events-none absolute inset-x-3 bottom-4 z-30 flex justify-center"
        >
          <div className="pointer-events-auto animate-pop relative w-full max-w-md overflow-hidden rounded-2xl border-2 border-amber-400/65 bg-slate-950/92 p-4 text-center text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.78)]">
            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-indigo-800/80 px-3 py-1 text-xs font-extrabold text-amber-200">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>{t(overlay.headlineKey)}</span>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={cn(
                        "h-5 w-5",
                        s <= overlay.stars ? "fill-amber-400 text-amber-300" : "text-slate-700",
                      )}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold tabular-nums">
                <span className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-slate-900/90 px-2.5 py-1 text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />+{overlay.xpEarned} XP
                </span>
                <span className="inline-flex items-center gap-1 rounded-xl border border-yellow-400/40 bg-slate-900/90 px-2.5 py-1 text-yellow-300">
                  <Coins className="h-3.5 w-3.5 text-amber-400" />+{overlay.coinsEarned}
                </span>
                <span className="inline-flex items-center gap-1 rounded-xl border border-purple-400/40 bg-slate-900/90 px-2.5 py-1 text-purple-300">
                  <Gem className="h-3.5 w-3.5 text-purple-400" />+{overlay.crystalsEarned}
                </span>
              </div>

              <Button
                type="button"
                onClick={() => setOverlay(null)}
                className="min-h-10 w-full rounded-xl bg-gold text-sm font-extrabold text-primary-foreground shadow-glow"
              >
                {t("გაგრძელება 3D-ში")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* COMPACT IN-SCENE NPC DIALOGUE DOCK OVER 3D WORLD */}
      {overlay?.kind === "npc_dialogue" ? (
        <div
          data-testid="wq3d-npc-modal"
          className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex justify-center sm:bottom-4"
        >
          <div className="pointer-events-auto w-full max-w-lg space-y-2.5 rounded-2xl border border-amber-400/50 bg-slate-950/92 p-3.5 text-slate-100 shadow-[0_18px_46px_rgba(0,0,0,0.78)]">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-amber-400/70 shadow">
                  <img
                    src={overlay.portraitUrl}
                    alt={t(overlay.npc.nameKey)}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <span className="block truncate text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    {t(overlay.npc.roleKey)}
                  </span>
                  <h3 className="truncate font-display text-base font-bold">{t(overlay.npc.nameKey)}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOverlay(null)}
                aria-label={t("დახურვა")}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="rounded-xl border border-white/10 bg-slate-900/90 px-3 py-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
              {uiLang === "he"
                ? overlay.npc.greetingHe
                : uiLang === "en"
                  ? overlay.npc.greetingEn
                  : overlay.npc.greetingKa}
            </p>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-1.5 text-xs">
              <span className="truncate font-semibold text-sky-200">
                {learningLang === "he"
                  ? overlay.npc.greetingHe
                  : learningLang === "en"
                    ? overlay.npc.greetingEn
                    : overlay.npc.greetingKa}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  void sayWord(
                    learningLang === "he"
                      ? overlay.npc.greetingHe
                      : learningLang === "en"
                        ? overlay.npc.greetingEn
                        : overlay.npc.greetingKa,
                    localeForLang(learningLang),
                  )
                }
                className="h-7 shrink-0 gap-1 rounded-lg border-sky-400/40 px-2 text-[11px]"
              >
                <Volume2 className="h-3 w-3" />
                <span>{t("მოსმენა")}</span>
              </Button>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setOverlay(null)} className="h-9 rounded-xl text-xs">
                {t("გაგრძელება")}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setOverlay({ kind: "mission", mission: overlay.mission })}
                className="h-9 rounded-xl bg-gold px-4 text-xs font-bold text-primary-foreground shadow-glow"
              >
                {t("დაწყება")}: {t(overlay.mission.titleKey)}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* COMPACT IN-SCENE LANGUAGE CHALLENGE OVERLAY (3D World & Fox Stay Visible Above) */}
      {overlay?.kind === "mission" ? (
        <div
          data-testid="wq3d-mission-modal"
          className="pointer-events-none absolute inset-x-2 bottom-2 z-30 flex justify-center sm:inset-x-4 sm:bottom-4"
        >
          <SinglePlayerMission
            island={islandDef}
            mission={overlay.mission}
            learningLang={learningLang}
            explanationLang={explanationLang}
            soundEnabled={soundEnabled}
            onToggleSound={onToggleSound}
            onBack={() => setOverlay(null)}
            onFinish={handleOverlayMissionFinish}
            compactInScene
          />
        </div>
      ) : null}

      {/* COMPACT IN-SCENE CASCADING WORD RECOGNITION DROPDOWN (Non-blocking — 3D world & fox stay live) */}
      {overlay?.kind === "word_rune" ? (() => {
        const rune = overlay.rune;
        const promptWord =
          learningLang === "he"
            ? rune.hePointed || rune.he
            : learningLang === "en"
              ? rune.en
              : rune.ka;
        const phonetic =
          learningLang === "en"
            ? rune.phoneticKa
            : learningLang === "ka"
              ? rune.phoneticEn
              : undefined;
        const levelNum = wordLevelForDifficulty(rune.difficulty);
        const diffMeta =
          rune.difficulty === "hard"
            ? { label: `${t("დონე")} ${levelNum} · ${t("რთული სიტყვა")}`, cls: "text-purple-300" }
            : rune.difficulty === "medium"
              ? { label: `${t("დონე")} ${levelNum} · ${t("საშუალო სიტყვა")}`, cls: "text-amber-300" }
              : { label: `${t("დონე")} ${levelNum} · ${t("მარტივი სიტყვა")}`, cls: "text-emerald-300" };
        return (
          <div
            data-testid="wq3d-word-rune-modal"
            className="pointer-events-none absolute inset-x-3 top-24 z-30 flex justify-center md:top-16"
          >
            <div className="pointer-events-auto animate-in slide-in-from-top-3 fade-in duration-200 w-full max-w-[332px] space-y-2 rounded-2xl border border-amber-300/45 bg-slate-950/92 p-2.5 text-slate-100 shadow-[0_14px_38px_rgba(0,0,0,0.68)] sm:max-w-[360px]">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold">
                  <span className={cn("truncate font-extrabold", diffMeta.cls)}>
                    {diffMeta.label}
                  </span>
                  <span className="shrink-0 text-amber-300/90 tabular-nums">
                    +{rune.rewardXp} XP · +{rune.rewardCoins} 🪙
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    autoTriggeredRuneCooldownRef.current[rune.id] = Date.now() + 7000;
                    setOverlay(null);
                  }}
                  aria-label={t("დახურვა")}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/90 px-3 py-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span
                      dir={learningLang === "he" ? "rtl" : "ltr"}
                      className="font-display text-lg font-black tracking-tight text-white sm:text-xl"
                    >
                      {promptWord}
                    </span>
                    {phonetic ? (
                      <span className="text-[11px] font-medium text-amber-300/85">[{phonetic}]</span>
                    ) : null}
                  </div>
                  <p className="truncate text-[10px] font-medium text-slate-400">
                    {t(rune.labelKey)} — {t("აირჩიე სწორი მნიშვნელობა")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {overlay.isWeakWord ? (
                    <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300">
                      {t("გამეორება სუსტ სიტყვაზე")}
                    </span>
                  ) : null}
                  {overlay.status !== "correct" ? (
                    <button
                      type="button"
                      data-testid="wq3d-rune-hint-btn"
                      onClick={() =>
                        setOverlay((curr) =>
                          curr?.kind === "word_rune" ? { ...curr, hintShown: !curr.hintShown } : curr,
                        )
                      }
                      title={t("მინიშნება")}
                      aria-label={t("მინიშნება")}
                      className={cn(
                        "grid h-8 w-8 shrink-0 place-items-center rounded-xl border transition-colors",
                        overlay.hintShown
                          ? "border-amber-400 bg-amber-500/25 text-amber-200"
                          : "border-white/15 bg-slate-800/80 text-amber-300 hover:border-amber-400/50",
                      )}
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void sayWord(promptWord, localeForLang(learningLang))}
                    aria-label={t("მოსმენა")}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {overlay.hintShown ? (() => {
                const answerText = overlay.options.find((o) => o.isCorrect)?.text ?? "";
                const chars = Array.from(answerText.trim());
                const firstChar = chars[0] ?? "";
                return (
                  <div
                    data-testid="wq3d-rune-hint-box"
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-200"
                  >
                    <span>
                      {t("მინიშნება: პირველი ასო")}{" "}
                      <strong className="font-extrabold text-amber-100">{firstChar}</strong>
                    </span>
                    <span className="tabular-nums text-amber-300/90">
                      {chars.length} {t("ასო")}
                    </span>
                  </div>
                );
              })() : null}

              <div className="grid grid-cols-2 gap-1.5">
                {overlay.options.map((opt, idx) => {
                  const chosen = overlay.selectedIdx === idx;
                  const showCorrect = overlay.status === "correct" && opt.isCorrect;
                  const showWrong = overlay.status === "wrong" && chosen && !opt.isCorrect;
                  return (
                    <button
                      key={`${opt.text}-${idx}`}
                      type="button"
                      disabled={overlay.status === "correct"}
                      onClick={() => handleAnswerWordRune(idx)}
                      className={cn(
                        "press relative flex min-h-9 items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-center text-xs font-bold leading-tight transition-all sm:text-[13px]",
                        showCorrect
                          ? "border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.4)]"
                          : showWrong
                            ? "border-rose-400 bg-rose-500/25 text-rose-100"
                            : "border-white/15 bg-slate-800/85 text-slate-100 hover:border-amber-400/60 hover:bg-slate-800",
                      )}
                    >
                      <span className="hidden sm:inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-white/10 text-[9px] font-bold text-slate-300 tabular-nums">
                        {idx + 1}
                      </span>
                      {showCorrect ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" /> : null}
                      {showWrong ? <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-300" /> : null}
                      <span className="line-clamp-2">{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              {overlay.status === "correct" && overlay.lastReward ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-1 text-[11px] font-extrabold text-emerald-200 tabular-nums">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>
                    +{overlay.lastReward.score} {t("ქულა")} · +{overlay.lastReward.xp} XP · +{overlay.lastReward.coins} 🪙
                    {overlay.lastReward.combo >= 2 ? ` · 🔥 x${overlay.lastReward.combo}` : ""}
                  </span>
                </div>
              ) : overlay.status === "wrong" ? (
                <p className="text-center text-[11px] font-bold text-rose-300">
                  {t("სცადე კიდევ ერთხელ — მოუსმინე სიტყვას და დააგროვე ქულები!")}
                </p>
              ) : null}
            </div>
          </div>
        );
      })() : null}

      {/* ADVENTURE WORD POUCH DRAWER (Grouped by Level 1 -> Level 2 -> Level 3) */}
      {wordPouchOpen ? (
        <div
          data-testid="wq3d-word-pouch-drawer"
          className="absolute inset-x-3 top-20 z-30 mx-auto max-w-xl rounded-3xl border border-emerald-400/40 bg-slate-950/95 p-4 text-slate-100 shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-emerald-400" />
              <h3 className="font-display text-base font-bold">
                {t("გზაზე ამოცნობილი სიტყვები")} ({hud.solvedWordsCount}/{hud.totalWordsCount})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setWordPouchOpen(false)}
              aria-label={t("დახურვა")}
              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-800 text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-[54dvh] space-y-3 overflow-y-auto pr-1">
            {(
              [
                { diff: "easy" as const, level: 1, title: `${t("დონე")} 1 · ${t("მარტივი სიტყვები")}`, badge: "text-emerald-300 border-emerald-400/35 bg-emerald-500/15" },
                { diff: "medium" as const, level: 2, title: `${t("დონე")} 2 · ${t("საშუალო სიტყვები")}`, badge: "text-amber-300 border-amber-400/35 bg-amber-500/15" },
                { diff: "hard" as const, level: 3, title: `${t("დონე")} 3 · ${t("რთული სიტყვები")}`, badge: "text-purple-300 border-purple-400/35 bg-purple-500/15" },
              ] as const
            ).map((tier) => {
              const tierRunes = (simRef.current?.blueprint.wordRunes ?? []).filter(
                (r) => r.difficulty === tier.diff,
              );
              if (tierRunes.length === 0) return null;
              const tierSolved = tierRunes.filter(
                (r) => simRef.current?.solvedWordRuneSet.has(r.id),
              ).length;
              return (
                <div key={tier.diff} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className={cn("rounded-full border px-2.5 py-0.5", tier.badge)}>
                      {tier.title}
                    </span>
                    <span className="tabular-nums text-slate-400">
                      {tierSolved}/{tierRunes.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {tierRunes.map((rune) => {
                      const solved = simRef.current?.solvedWordRuneSet.has(rune.id) ?? false;
                      const unlocked = simRef.current?.isWordRuneUnlocked(rune.id) ?? false;
                      const targetWord =
                        learningLang === "he" ? rune.hePointed : learningLang === "en" ? rune.en : rune.ka;
                      const meaning =
                        explanationLang === "he" ? rune.hePointed : explanationLang === "en" ? rune.en : rune.ka;
                      const gRes =
                        solved && googleTranslateEnabled && learningLang !== explanationLang
                          ? getGoogleResult(targetWord, learningLang, explanationLang)
                          : undefined;
                      return (
                        <div
                          key={rune.id}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-xs",
                            solved
                              ? "border-emerald-400/40 bg-emerald-500/10"
                              : unlocked
                                ? "border-amber-400/25 bg-slate-900/90"
                                : "border-white/10 bg-slate-900/55 opacity-60",
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  "h-2 w-2 rounded-full",
                                  rune.difficulty === "hard"
                                    ? "bg-purple-400"
                                    : rune.difficulty === "medium"
                                      ? "bg-amber-400"
                                      : "bg-emerald-400",
                                )}
                              />
                              <span className="font-bold text-white">
                                {solved ? targetWord : unlocked ? targetWord : "???"}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-slate-300">
                              {solved ? meaning : unlocked ? t(rune.labelKey) : `${t("გაიხსნება დონეზე")} ${tier.level}`}
                            </p>
                            {gRes?.status === "ok" && (
                              <p className="mt-0.5 truncate text-[10px] text-sky-300">
                                Google: {gRes.t}
                              </p>
                            )}
                          </div>
                          {solved ? (
                            <div className="flex shrink-0 items-center gap-1">
                              {googleTranslateEnabled && learningLang !== explanationLang && (
                                <button
                                  type="button"
                                  onClick={() => requestGoogleWord(targetWord, learningLang, explanationLang)}
                                  title="Google Translate"
                                  aria-label={`Google Translate: ${targetWord}`}
                                  className="grid h-8 w-8 place-items-center rounded-xl border border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                                >
                                  <Globe className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void sayWord(targetWord, localeForLang(learningLang))}
                                aria-label={t("მოსმენა")}
                                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-sky-400/35 bg-sky-500/15 text-sky-200"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <Lock className={cn("h-3.5 w-3.5 shrink-0", unlocked ? "text-amber-400" : "text-slate-500")} />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
