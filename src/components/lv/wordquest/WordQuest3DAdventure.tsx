// Real-Time Cinema 3D Adventure Viewport for WordQuest:
// WebGL Depth-Parallax Cinema Worlds + Flood-Matted Animated 3D Fox Characters +
// Volumetric VFX + Cinema Opening Swoop + Adaptive GPU Quality + Embedded Language Quests.
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { VignetteShader } from "three/addons/shaders/VignetteShader.js";
import {
  ArrowUp,
  Backpack,
  Clapperboard,
  Coins,
  Compass,
  Flame,
  Gem,
  Heart,
  KeyRound,
  Lock,
  MapPin,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT, useUiLang } from "@/lib/i18n";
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
  CINEMA_CHARACTERS,
  getCinemaIslandConfig,
} from "@/lib/wordquest3d/cinemaAssets";
import {
  buildCinemaWorld,
  createCinemaDisposableRegistry,
  updateCinemaLexiVisuals,
  type CinemaWorldHandles,
} from "@/lib/wordquest3d/cinemaEngine";
import {
  resolveQualityProfile,
  type QualityTier,
} from "@/lib/wordquest3d/materials";
import {
  loadPersistedWorldState,
  savePersistedWorldState,
  WordQuestSimulation,
  type NearbyInteractable,
} from "@/lib/wordquest3d/physics";
import {
  groundHeightAt,
  type ChestSpec,
  type GateSpec,
  type NpcSpec,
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

function LexiCinemaMedallion() {
  return (
    <img
      src={CINEMA_CHARACTERS.lexiExplorer}
      alt="Lexi"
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
  onCompleteMission,
  onOpenMissionHub,
}: WordQuest3DAdventureProps) {
  const t = useT();
  const { lang: uiLang } = useUiLang();
  const islandDef = getIsland(islandId);
  const cinemaCfg = getCinemaIslandConfig(islandId);

  const mountRef = useRef<HTMLDivElement>(null);
  const simRef = useRef<WordQuestSimulation | null>(null);
  const worldRefsRef = useRef<CinemaWorldHandles | null>(null);
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  const [qualityTier, setQualityTier] = useState<QualityTier>(loadQualityPref);
  const [webglFailed, setWebglFailed] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [islandDrawerOpen, setIslandDrawerOpen] = useState(false);
  const [overlay, setOverlay] = useState<ActiveOverlay>(null);
  const [worldBanner, setWorldBanner] = useState<string | null>(null);
  const [cutsceneVisible, setCutsceneVisible] = useState(true);
  const cutsceneTimerRef = useRef(3.6);
  const pausedRef = useRef(false);
  pausedRef.current = overlay !== null || islandDrawerOpen;

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    hearts: 3,
    maxHearts: 3,
    coins: 0,
    crystals: 0,
    keys: 0,
    animState: "idle",
    bossNameKey: null,
    bossHp: 0,
    bossMaxHp: 0,
    bossDefeated: false,
    nearby: null,
  }));

  const keysRef = useRef<Record<string, boolean>>({});
  const joystickVecRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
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

  const showBanner = useCallback((msg: string) => {
    setWorldBanner(msg);
    window.setTimeout(() => {
      setWorldBanner((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const replayCinemaIntro = useCallback(() => {
    cutsceneTimerRef.current = 3.6;
    setCutsceneVisible(true);
  }, []);

  const persistCurrentWorld = useCallback(() => {
    if (!simRef.current) return;
    savePersistedWorldState(islandId, simRef.current.toPersistedState());
  }, [islandId]);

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
    }
  }, [cinemaCfg.npcPortraitUrls, onSelectIslandId, persistCurrentWorld, showBanner, t, totalStars]);

  // Keyboard Listeners (Desktop: WASD + Arrows + Space + E + F + Q/R + Shift)
  useEffect(() => {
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

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [triggerInteract]);

  // Main Cinema 3D WebGL Mount & 60fps Loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setSceneReady(false);
    setOverlay(null);
    setIslandDrawerOpen(false);
    keysRef.current = {};

    const isReduced = detectReducedMotion();
    cutsceneTimerRef.current = isReduced ? 0 : 3.6;
    setCutsceneVisible(!isReduced);

    const persisted = loadPersistedWorldState(islandId);
    const sim = new WordQuestSimulation(islandId, persisted);
    simRef.current = sim;

    setHud({
      hearts: sim.player.hearts,
      maxHearts: sim.player.maxHearts,
      coins: sim.coinsCollected,
      crystals: sim.crystalsCollected,
      keys: sim.keysOwned,
      animState: sim.player.animState,
      bossNameKey: sim.boss ? sim.boss.spec.nameKey : null,
      bossHp: sim.boss ? sim.boss.hp : 0,
      bossMaxHp: sim.boss ? sim.boss.maxHp : 0,
      bossDefeated: sim.boss ? sim.boss.defeated : false,
      nearby: sim.getNearbyInteractable(),
    });

    let renderer: THREE.WebGLRenderer;
    try {
      const probeCanvas = document.createElement("canvas");
      const probeCtx = probeCanvas.getContext("webgl2") ?? probeCanvas.getContext("webgl");
      if (!probeCtx) {
        setWebglFailed(true);
        return;
      }
      const isSoftwareGl = detectSoftwareWebGL(probeCtx);
      probeCtx.getExtension("WEBGL_lose_context")?.loseContext();

      const compact = typeof window !== "undefined" && window.innerWidth < 640;

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: compact ? "default" : "high-performance",
      });
      const quality = resolveQualityProfile(
        qualityTier,
        isSoftwareGl,
        compact,
        renderer.capabilities.getMaxAnisotropy(),
      );

      renderer.setPixelRatio(quality.dpr);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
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

      const reg = createCinemaDisposableRegistry();
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(cfg.skyHorizon);
      scene.fog = new THREE.Fog(cfg.skyHorizon, 70, 220);

      const camera = new THREE.PerspectiveCamera(46, width / height, 0.2, 260);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.68;
      roomEnv.dispose();
      pmrem.dispose();

      // Cinema Post-Processing Pipeline (Bloom, DOF, Vignette, FXAA for GPUs)
      let composer: EffectComposer | null = null;
      let bloomPass: UnrealBloomPass | null = null;
      let bokehPass: BokehPass | null = null;
      let fxaaPass: ShaderPass | null = null;
      if (!isSoftwareGl) {
        try {
          composer = new EffectComposer(renderer);
          const renderPass = new RenderPass(scene, camera);
          composer.addPass(renderPass);

          bloomPass = new UnrealBloomPass(
            new THREE.Vector2(width, height),
            0.62,
            0.42,
            0.82,
          );
          composer.addPass(bloomPass);

          bokehPass = new BokehPass(scene, camera, {
            focus: 10.0,
            aperture: 0.00015,
            maxblur: 0.012,
          });
          composer.addPass(bokehPass);

          const vignettePass = new ShaderPass(VignetteShader);
          vignettePass.uniforms["offset"].value = 1.15;
          vignettePass.uniforms["darkness"].value = 0.35;
          composer.addPass(vignettePass);

          fxaaPass = new ShaderPass(FXAAShader);
          fxaaPass.material.uniforms["resolution"].value.set(
            1 / (width * quality.dpr),
            1 / (height * quality.dpr),
          );
          composer.addPass(fxaaPass);
        } catch {
          composer = null;
        }
      }

      // Build Cinema 3D World Stage + Animated Lexi Fox + Guardian NPCs + Bosses + VFX
      const bp = sim.blueprint;
      const worldHandles = buildCinemaWorld(
        scene,
        bp,
        reg,
        quality,
        renderer.capabilities.getMaxAnisotropy(),
      );
      worldRefsRef.current = worldHandles;

      // Mouse/Touch Camera Orbit directly on WebGL canvas
      let camDragPointerId: number | null = null;
      let camLastX = 0;
      let camLastY = 0;

      const onCanvasPointerDown = (e: PointerEvent) => {
        if (cutsceneTimerRef.current > 0) {
          cutsceneTimerRef.current = 0;
          setCutsceneVisible(false);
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
        if (camDragPointerId !== e.pointerId) return;
        const dx = e.clientX - camLastX;
        const dy = e.clientY - camLastY;
        camLastX = e.clientX;
        camLastY = e.clientY;
        camYawRef.current -= dx * 0.0068;
        camPitchRef.current = THREE.MathUtils.clamp(camPitchRef.current + dy * 0.005, 0.12, 0.85);
      };

      const onCanvasPointerUp = (e: PointerEvent) => {
        if (camDragPointerId === e.pointerId) {
          camDragPointerId = null;
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        camDistRef.current = THREE.MathUtils.clamp(camDistRef.current + e.deltaY * 0.008, 4.2, 16.5);
      };

      renderer.domElement.addEventListener("pointerdown", onCanvasPointerDown);
      renderer.domElement.addEventListener("pointermove", onCanvasPointerMove);
      renderer.domElement.addEventListener("pointerup", onCanvasPointerUp);
      renderer.domElement.addEventListener("pointercancel", onCanvasPointerUp);
      renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglFailed(true);
      };
      renderer.domElement.addEventListener("webglcontextlost", onContextLost);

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
              if (composer) {
                composer.setSize(nw, nh);
                if (bloomPass) {
                  bloomPass.resolution.set(nw, nh);
                }
                if (fxaaPass) {
                  fxaaPass.material.uniforms["resolution"].value.set(
                    1 / (nw * quality.dpr),
                    1 / (nh * quality.dpr),
                  );
                }
              }
            })
          : null;
      resizeObserver?.observe(container);

      const camPos = new THREE.Vector3(sim.player.x, sim.player.y + 4.8, sim.player.z + 11.5);
      const camTarget = new THREE.Vector3(sim.player.x, sim.player.y + 1.4, sim.player.z);
      const desiredCamPos = new THREE.Vector3();
      const desiredLookAt = new THREE.Vector3();

      let hudSyncAccum = 0;
      let footstepAccum = 0;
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

        let moveX = joystickVecRef.current.x;
        let moveZ = joystickVecRef.current.z;
        if (k["KeyA"] || k["ArrowLeft"]) moveX -= 1;
        if (k["KeyD"] || k["ArrowRight"]) moveX += 1;
        if (k["KeyW"] || k["ArrowUp"]) moveZ += 1;
        if (k["KeyS"] || k["ArrowDown"]) moveZ -= 1;

        const jumpPressed = jumpQueuedRef.current;
        jumpQueuedRef.current = false;
        const strikePressed = strikeQueuedRef.current;
        strikeQueuedRef.current = false;

        if (!pausedRef.current) {
          const joyMag = Math.hypot(joystickVecRef.current.x, joystickVecRef.current.z);
          const events = sim.step(dt, {
            moveX,
            moveZ,
            camYaw: camYawRef.current,
            sprint: Boolean(k["ShiftLeft"] || k["ShiftRight"]) || joyMag > 0.85,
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

        // Update Cinema 3D Backdrop Parallax & Living Shaders
        worldHandles.backdropUniforms.uTime.value = sim.elapsed;
        worldHandles.backdropUniforms.uParallax.value.set(
          THREE.MathUtils.clamp(sim.player.x * 0.045 + Math.sin(camYawRef.current) * 0.35, -1, 1),
          THREE.MathUtils.clamp((sim.player.y - 1) * 0.04 + camPitchRef.current * 0.25, -1, 1),
        );

        // Sync Hero Lexi Articulated Cinema 3D Fox & Footstep Puffs
        const groundY = groundHeightAt(
          bp.islandId,
          sim.player.x,
          sim.player.z,
          sim.unlockedBridgeSet,
        );
        const speedHoriz = Math.hypot(sim.player.vx, sim.player.vz);
        const speedNorm = THREE.MathUtils.clamp(speedHoriz / 8.5, 0, 1);

        if (speedNorm > 0.18 && sim.player.grounded && !isReduced) {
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

        worldHandles.lexiRig.root.position.set(sim.player.x, sim.player.y, sim.player.z);
        updateCinemaLexiVisuals(
          worldHandles,
          dt,
          sim.elapsed,
          sim.player.animState,
          speedNorm,
          sim.player.y,
          groundY,
          sim.player.yaw,
          sim.player.invulnTimer,
          sim.player.strikeCooldown > 0.14,
        );

        // Keep directional key light & shadow frustum centered around Lexi
        worldHandles.keyLight.position.set(sim.player.x + 14, sim.player.y + 22, sim.player.z + 12);
        worldHandles.keyLight.target.position.set(sim.player.x, sim.player.y, sim.player.z);

        // Subtle wind sway on 3D trees & pines
        if (!isReduced) {
          for (const prop of worldHandles.sceneryProps) {
            if (prop.swayAmp > 0) {
              prop.group.rotation.z = Math.sin(sim.elapsed * 1.2 + prop.phase) * prop.swayAmp;
            }
          }
          for (const wm of worldHandles.waterMeshes) {
            wm.texture.offset.x = (sim.elapsed * (wm.isLava ? 0.04 : 0.07)) % 1;
            wm.texture.offset.y = (sim.elapsed * (wm.isLava ? 0.03 : 0.05)) % 1;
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
            na.bodyPivot.position.y = 0.92 + Math.sin(sim.elapsed * 2.4 + npc.x) * 0.025;
            na.tailPivot.rotation.y = Math.sin(sim.elapsed * 3.5 + npc.z) * 0.22;
            na.haloMesh.rotation.z = sim.elapsed * 0.8;
            na.markerMesh.position.y = 2.45 + Math.sin(sim.elapsed * 3.2) * 0.14;
            na.markerMesh.rotation.y = sim.elapsed * 1.8;
            if (na.weaponGlow) {
              na.weaponGlow.rotation.y = sim.elapsed * 2.5;
            }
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
            sim.player.y + sweepHeight,
            sim.player.z + Math.cos(sweepYaw) * sweepDist,
          );
          desiredLookAt.set(sim.player.x, sim.player.y + 1.4 - p * 0.4, sim.player.z - 4 * (1 - p));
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

          desiredCamPos.set(
            sim.player.x + Math.sin(yaw) * horizDist,
            sim.player.y + 1.2 + Math.sin(pitch) * dist + camBob,
            sim.player.z + Math.cos(yaw) * horizDist,
          );
          desiredLookAt.set(sim.player.x, sim.player.y + 0.95 + (sim.player.animState === "jumping" ? 0.35 : 0), sim.player.z);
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

        if (bokehPass) {
          bokehPass.uniforms["focus"].value = camera.position.distanceTo(camTarget);
        }

        // Sync HUD at ~10Hz
        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.1) {
          hudSyncAccum = 0;
          const nearby = sim.getNearbyInteractable();
          setHud({
            hearts: sim.player.hearts,
            maxHearts: sim.player.maxHearts,
            coins: sim.coinsCollected,
            crystals: sim.crystalsCollected,
            keys: sim.keysOwned,
            animState: sim.player.animState,
            bossNameKey: sim.boss ? sim.boss.spec.nameKey : null,
            bossHp: sim.boss ? sim.boss.hp : 0,
            bossMaxHp: sim.boss ? sim.boss.maxHp : 0,
            bossDefeated: sim.boss ? sim.boss.defeated : false,
            nearby,
          });
        }
      };

      stepAndSyncScene(0.016);
      if (composer && !isSoftwareGl) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      setSceneReady(true);

      const loop = () => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
        if (document.visibilityState !== "hidden") {
          stepAndSyncScene(dt);
          if (composer && !isSoftwareGl) {
            composer.render();
          } else {
            renderer.render(scene, camera);
          }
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
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObserver?.disconnect();
        renderer.domElement.removeEventListener("pointerdown", onCanvasPointerDown);
        renderer.domElement.removeEventListener("pointermove", onCanvasPointerMove);
        renderer.domElement.removeEventListener("pointerup", onCanvasPointerUp);
        renderer.domElement.removeEventListener("pointercancel", onCanvasPointerUp);
        renderer.domElement.removeEventListener("wheel", onWheel);
        renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
        worldHandles.disposeExtraTextures();
        reg.disposeAll();
        envRT.dispose();
        composer?.dispose();
        renderer.dispose();
      };
    } catch {
      setWebglFailed(true);
      return;
    }
  }, [islandId, qualityTier]);

  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const maxRadius = 42;
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;

    joystickVecRef.current = {
      x: kx / maxRadius,
      z: -ky / maxRadius,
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
    joystickVecRef.current = { x: 0, z: 0 };
    setJoyKnob({ x: 0, y: 0, active: false });
  };

  const handleOverlayMissionFinish = async (payload: SubmitMissionClientPayload) => {
    const currentOverlay = overlay;
    const res = await onCompleteMission(payload);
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
    }
  };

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
      data-testid="wordquest-3d-adventure"
      aria-label={t("WordQuest 3D სათავგადასავლო სამყარო")}
      className="relative h-[78dvh] min-h-[520px] w-full overflow-hidden rounded-3xl border border-amber-400/40 bg-slate-950 shadow-2xl select-none"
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
            {onOpenMissionHub ? (
              <Button type="button" onClick={onOpenMissionHub} className="bg-gold text-primary-foreground">
                {t("მისიების გახსნა")}
              </Button>
            ) : null}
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

      {/* Initial Loading Curtain */}
      {!sceneReady && !webglFailed ? (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-slate-950/90 text-amber-200">
          <div className="space-y-2 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-amber-400" />
            <p className="font-display text-lg font-bold">{t("Cinema 3D სამყარო იტვირთება...")}</p>
          </div>
        </div>
      ) : null}

      {/* CINEMA 3D INTRO SWOOP LETTERBOX SUBTITLE (Non-blocking — lets controls stay clickable) */}
      {cutsceneVisible && sceneReady && !webglFailed ? (
        <div className="pointer-events-none absolute inset-x-4 bottom-32 z-20 mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-slate-950/88 px-4 py-2.5 text-slate-100 shadow-2xl">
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

      {/* TOP FANTASY GAMEPLAY HUD — Ultra-compact single-tier symmetrical luxury layout */}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex items-center justify-between gap-1 sm:inset-x-3 sm:top-2.5">
        {/* Left Wing: Hero Avatar + Hearts + Level (Compact Capsule) */}
        <div className="pointer-events-auto flex h-7 items-center gap-1.5 rounded-full border border-amber-400/40 bg-slate-950/85 px-1.5 shadow-md backdrop-blur-md">
          <div className="h-5 w-5 shrink-0 overflow-hidden rounded-full border border-amber-400/80 shadow-inner">
            <LexiCinemaMedallion />
          </div>
          <div
            aria-label={t("მოთამაშის სიცოცხლე")}
            className="flex items-center gap-0.5"
          >
            {Array.from({ length: hud.maxHearts }).map((_, idx) => (
              <Heart
                key={idx}
                className={cn(
                  "h-2.5 w-2.5 drop-shadow",
                  idx < hud.hearts
                    ? "fill-rose-500 text-rose-300"
                    : "fill-slate-800 text-slate-600",
                )}
              />
            ))}
          </div>
          <span className="text-[10px] font-bold tracking-wide text-amber-200 tabular-nums">
            Lv.{playerLevel}
          </span>
        </div>

        {/* Center: Slim Island Indicator & Switcher */}
        <button
          type="button"
          data-testid="wq3d-island-switcher-btn"
          onClick={() => setIslandDrawerOpen((v) => !v)}
          className="press pointer-events-auto flex h-7 items-center gap-1 rounded-full border border-amber-400/40 bg-slate-950/85 px-2 text-[10px] sm:text-[11px] font-bold text-slate-100 shadow-md backdrop-blur-md hover:border-amber-300"
        >
          <span className="text-xs">{islandDef.emblem}</span>
          <span className="max-w-[80px] truncate sm:max-w-[160px]">{t(islandDef.nameKey)}</span>
          <MapPin className="h-2.5 w-2.5 text-amber-400 shrink-0" />
        </button>

        {/* Right Wing: Treasures + Quality + Sound + Quick Tools */}
        <div className="pointer-events-auto flex items-center gap-1">
          {/* Treasure Counters Capsule */}
          <div className="flex h-7 items-center gap-1.5 rounded-full border border-amber-400/35 bg-slate-950/85 px-2 text-[10px] font-bold text-slate-100 shadow-md backdrop-blur-md tabular-nums">
            <span className="inline-flex items-center gap-0.5 text-amber-300">
              <Coins className="h-2.5 w-2.5 text-amber-400" />
              {hud.coins}
            </span>
            <span className="inline-flex items-center gap-0.5 text-yellow-200">
              <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
              {totalStars}
            </span>
            {hud.crystals > 0 ? (
              <span className="hidden xs:inline-flex items-center gap-0.5 text-sky-300">
                <Gem className="h-2.5 w-2.5" />
                {hud.crystals}
              </span>
            ) : null}
          </div>

          {/* Quality Preset Toggle */}
          <button
            type="button"
            data-testid="wq3d-quality-btn"
            onClick={cycleQualityTier}
            title={t("3D გრაფიკის ხარისხი")}
            aria-label={`${t("3D გრაფიკის ხარისხი")}: ${qualityLabel}`}
            className="press flex h-7 items-center gap-1 rounded-full border border-amber-400/30 bg-slate-950/85 px-2 text-[9px] font-bold text-amber-200 shadow-md backdrop-blur-md hover:border-amber-400/60"
          >
            <SlidersHorizontal className="h-2.5 w-2.5 text-amber-400" />
            <span>{qualityLabel}</span>
          </button>

          {/* Quick Sound Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={t("ხმოვანი ეფექტები")}
            className="grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-slate-950/85 text-slate-200 shadow-md backdrop-blur-md hover:border-amber-400/50"
          >
            {soundEnabled ? (
              <Volume2 className="h-3 w-3 text-emerald-400" />
            ) : (
              <VolumeX className="h-3 w-3 text-slate-400" />
            )}
          </button>

          {/* Replay Cinematic Intro (Icon only on larger screens) */}
          <button
            type="button"
            onClick={replayCinemaIntro}
            title={t("კინო შესავალი")}
            aria-label={t("კინო შესავალი")}
            className="hidden sm:grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-slate-950/85 text-amber-300 shadow-md backdrop-blur-md hover:border-amber-400/50"
          >
            <Clapperboard className="h-3 w-3" />
          </button>

          {/* Reset Camera & Position (Icon only on larger screens) */}
          <button
            type="button"
            onClick={resetCameraAndPlayer}
            title={t("კამერის და პოზიციის განულება")}
            aria-label={t("კამერის და პოზიციის განულება")}
            className="hidden sm:grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-slate-950/85 text-slate-200 shadow-md backdrop-blur-md hover:border-amber-400/50"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Ornate Fantasy Boss Crest & Segmented Health Bar */}
      {hud.bossNameKey && !hud.bossDefeated ? (
        <div className="pointer-events-none absolute left-1/2 top-16 z-20 flex w-[min(390px,90%)] -translate-x-1/2 items-center gap-2.5 rounded-2xl border-2 border-rose-500/55 bg-slate-950/92 px-3 py-2 text-slate-100 shadow-2xl">
          <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-amber-400 bg-slate-950 text-amber-300 shadow">
            {cinemaCfg.bossPortraitUrl ? (
              <img
                src={cinemaCfg.bossPortraitUrl}
                alt={t(hud.bossNameKey)}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : islandId === "dragons_challenge" ? (
              <Flame className="h-5 w-5" />
            ) : (
              <Swords className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center justify-between text-xs font-extrabold">
              <span className="truncate text-rose-200">{t(hud.bossNameKey)}</span>
              <span className="tabular-nums text-amber-300">
                {hud.bossHp}/{hud.bossMaxHp} HP
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full border border-rose-900/80 bg-slate-900">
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
          className="pointer-events-none absolute left-1/2 top-28 z-30 -translate-x-1/2 rounded-2xl border border-amber-400/55 bg-slate-950/95 px-4 py-2 text-center text-xs font-bold text-amber-200 shadow-2xl sm:text-sm"
        >
          {worldBanner}
        </div>
      ) : null}

      {/* Contextual Interact Prompt + Compact Desktop Hint */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
        {nearbyPrompt ? (
          <button
            type="button"
            data-testid="wq3d-nearby-prompt"
            onClick={triggerInteract}
            className="pointer-events-auto press flex min-h-11 items-center gap-2 rounded-2xl border-2 border-amber-400 bg-slate-950/95 px-4 py-2 text-xs font-bold text-amber-200 shadow-xl sm:text-sm"
          >
            <span className="grid h-6 w-6 place-items-center rounded-lg bg-amber-400 text-xs font-black text-slate-950">
              E
            </span>
            <span>{nearbyPrompt}</span>
          </button>
        ) : null}

        <div className="hidden rounded-xl border border-white/10 bg-slate-950/82 px-3 py-1 text-[11px] font-medium text-slate-300 md:block">
          WASD / Arrows · Space {t("ახტომა")} · E {t("ინტერაქცია")} · F {t("დარტყმა")} · Mouse {t("კამერა")}
        </div>
      </div>

      {/* SLEEK TRANSLUCENT MOBILE VIRTUAL JOYSTICK (Bottom Left) */}
      <div
        data-testid="wq3d-joystick"
        onPointerDown={handleJoystickPointerDown}
        onPointerMove={handleJoystickPointerMove}
        onPointerUp={handleJoystickPointerEnd}
        onPointerCancel={handleJoystickPointerEnd}
        aria-label={t("მოძრაობის ჯოისტიკი")}
        style={{ touchAction: "none" }}
        className="absolute bottom-5 left-5 z-20 grid h-28 w-28 place-items-center rounded-full border-2 border-white/35 bg-slate-950/45 shadow-xl sm:h-32 sm:w-32"
      >
        <div
          style={{
            transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
          }}
          className={cn(
            "h-12 w-12 rounded-full border-2 shadow-lg transition-colors",
            joyKnob.active
              ? "border-amber-200 bg-white/65"
              : "border-white/70 bg-white/35",
          )}
        />
      </div>

      {/* SLEEK FANTASY MOBILE ACTION PAD: STRIKE, INTERACT & JUMP (Bottom Right) */}
      <div
        data-testid="wq3d-mobile-actions"
        className="absolute bottom-5 right-5 z-20 flex items-end gap-3"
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
          className="press grid h-12 w-12 place-items-center rounded-full border-2 border-white/40 bg-slate-950/65 text-slate-100 shadow-lg active:scale-95"
        >
          <Swords className="h-5 w-5" />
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
            "press relative grid h-14 w-14 place-items-center rounded-full border-2 shadow-xl active:scale-95",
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
          className="press grid h-16 w-16 place-items-center rounded-full border-2 border-white/65 bg-slate-950/75 text-white shadow-xl active:scale-95"
        >
          <ArrowUp className="h-7 w-7 stroke-[2.75]" />
          <span className="sr-only">{t("ხტომა")}</span>
        </button>
      </div>

      {/* 7-Island Cinema Travel Switcher Drawer */}
      {islandDrawerOpen ? (
        <div
          data-testid="wq3d-island-drawer"
          className="absolute inset-x-3 top-16 z-30 mx-auto max-w-2xl rounded-3xl border border-amber-400/40 bg-slate-950/95 p-4 text-slate-100 shadow-2xl"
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

      {/* CINEMA VICTORY REWARD OVERLAY INSIDE 3D ADVENTURE */}
      {overlay?.kind === "victory_reward" ? (
        <div
          data-testid="wq3d-victory-modal"
          className="absolute inset-0 z-40 grid place-items-center bg-slate-950/80 p-4"
        >
          <div className="animate-pop relative w-full max-w-md overflow-hidden rounded-3xl border-2 border-amber-400/65 bg-slate-950 p-6 text-center text-slate-100 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
            <img
              src={cinemaCfg.backdropUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover opacity-30"
            />
            <div className="relative z-10">
              <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-700 px-5 py-1.5 text-sm font-extrabold tracking-wide text-amber-200 shadow-lg">
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>{t(overlay.headlineKey)}</span>
              </div>

              <div className="mt-4 flex justify-center gap-2">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={cn(
                      "h-8 w-8",
                      s <= overlay.stars
                        ? "fill-amber-400 text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]"
                        : "text-slate-700",
                    )}
                  />
                ))}
              </div>

              <div className="mt-4 flex justify-center">
                <div className="h-24 w-24 overflow-hidden rounded-full border-2 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.55)]">
                  <img
                    src={CINEMA_CHARACTERS.lexiExplorer}
                    alt="Lexi"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm font-extrabold tabular-nums">
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-slate-900/90 px-3 py-1.5 text-amber-300">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />+{overlay.xpEarned} XP
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-yellow-400/40 bg-slate-900/90 px-3 py-1.5 text-yellow-300">
                  <Coins className="h-4 w-4 text-amber-400" />+{overlay.coinsEarned}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/40 bg-slate-900/90 px-3 py-1.5 text-purple-300">
                  <Gem className="h-4 w-4 text-purple-400" />+{overlay.crystalsEarned}
                </span>
              </div>

              <div className="mt-5">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setOverlay(null)}
                  className="min-h-11 w-full rounded-2xl bg-gold text-base font-extrabold text-primary-foreground shadow-glow"
                >
                  {t("გაგრძელება 3D-ში")}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* CINEMA NPC DIALOGUE MODAL OVER 3D WORLD */}
      {overlay?.kind === "npc_dialogue" ? (
        <div
          data-testid="wq3d-npc-modal"
          className="absolute inset-0 z-40 grid place-items-center bg-slate-950/75 p-4"
        >
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-amber-400/45 bg-slate-900 p-5 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-400/70 shadow-lg">
                  <img
                    src={overlay.portraitUrl}
                    alt={t(overlay.npc.nameKey)}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    {t(overlay.npc.roleKey)}
                  </span>
                  <h3 className="font-display text-xl font-bold">{t(overlay.npc.nameKey)}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOverlay(null)}
                aria-label={t("დახურვა")}
                className="grid h-9 w-9 place-items-center rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="rounded-2xl border border-white/10 bg-slate-950/80 p-3.5 text-sm leading-relaxed text-slate-200">
              {uiLang === "he"
                ? overlay.npc.greetingHe
                : uiLang === "en"
                  ? overlay.npc.greetingEn
                  : overlay.npc.greetingKa}
            </p>

            <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-sky-200">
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
                className="shrink-0 gap-1 rounded-xl border-sky-400/40"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{t("მოსმენა")}</span>
              </Button>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-1">
              <Button type="button" variant="outline" onClick={() => setOverlay(null)} className="min-h-11 rounded-xl">
                {t("გაგრძელება")}
              </Button>
              <Button
                type="button"
                onClick={() => setOverlay({ kind: "mission", mission: overlay.mission })}
                className="min-h-11 rounded-xl bg-gold px-5 font-bold text-primary-foreground shadow-glow"
              >
                {t("დაწყება")}: {t(overlay.mission.titleKey)}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* EMBEDDED LANGUAGE CHALLENGE MODAL */}
      {overlay?.kind === "mission" ? (
        <div
          data-testid="wq3d-mission-modal"
          className="absolute inset-0 z-40 overflow-y-auto bg-slate-950/88 p-3 sm:p-6"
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
          />
        </div>
      ) : null}
    </section>
  );
}
