// Pure TypeScript 3D physics, collision detection, enemy/boss AI, and world persistence
// for WordQuest 3D Fantasy Adventure. Zero DOM/WebGL side effects -> 100% unit-testable.
import type { IslandId } from "@/lib/wordquest";
import {
  getIslandBlueprint,
  groundHeightAt,
  riverCutMeander,
  type BossSpec,
  type ChestSpec,
  type GateSpec,
  type Island3DBlueprint,
  type NpcSpec,
  type WordRuneSpec,
} from "./worldData";

export type LexiAnimState =
  | "idle"
  | "walking"
  | "running"
  | "jumping"
  | "landing"
  | "victory"
  | "damage"
  | "interaction";

export interface PlayerInputState {
  /** Desired horizontal move X in camera-relative screen space [-1..1] */
  moveX: number;
  /** Desired forward/back move Z in camera-relative screen space [-1..1], +1 = forward into scene */
  moveZ: number;
  /** Current camera yaw angle in radians */
  camYaw: number;
  sprint: boolean;
  jumpPressed: boolean;
  strikePressed: boolean;
}

export interface PlayerState3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  hearts: number;
  maxHearts: number;
  invulnTimer: number;
  landingTimer: number;
  victoryTimer: number;
  damageTimer: number;
  interactTimer: number;
  strikeCooldown: number;
  animState: LexiAnimState;
}

export interface EnemyRuntimeState {
  id: string;
  kind: "slime" | "wisp" | "crab" | "imp";
  nameKey: string;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  patrolRadius: number;
  speed: number;
  hp: number;
  maxHp: number;
  hitTimer: number;
  attackCooldown: number;
  defeated: boolean;
  color: string;
}

export interface BossRuntimeState {
  spec: BossSpec;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: "idle" | "chasing" | "telegraph" | "recover";
  phaseTimer: number;
  telegraphRadius: number;
  hitTimer: number;
  defeated: boolean;
}

export function wordLevelForDifficulty(difficulty: "easy" | "medium" | "hard"): 1 | 2 | 3 {
  if (difficulty === "hard") return 3;
  if (difficulty === "medium") return 2;
  return 1;
}

export type NearbyInteractable =
  | { kind: "npc"; id: string; labelKey: string; npc: NpcSpec; distance: number }
  | { kind: "chest"; id: string; labelKey: string; chest: ChestSpec; distance: number }
  | { kind: "gate"; id: string; labelKey: string; gate: GateSpec; distance: number }
  | { kind: "boss"; id: string; labelKey: string; boss: BossSpec; distance: number }
  | { kind: "portal"; id: string; labelKey: string; targetIslandId: IslandId; distance: number }
  | {
      kind: "word_rune";
      id: string;
      labelKey: string;
      rune: WordRuneSpec;
      distance: number;
      solved: boolean;
      unlocked: boolean;
      level: 1 | 2 | 3;
    };

export interface PersistedIslandWorldState {
  collectedIds: string[];
  openedChestIds: string[];
  unlockedGateIds: string[];
  unlockedBridgeIds: string[];
  defeatedBossIds: string[];
  solvedWordRuneIds?: string[];
  wordScore?: number;
  keysOwned: number;
  crystalsCollected: number;
  coinsCollected: number;
}

export interface StepEvents {
  pickedUp: Array<{ id: string; kind: "coin" | "crystal" | "key"; value: number; x: number; y: number; z: number }>;
  playerDamaged: boolean;
  enemyHit: string | null;
  enemyDefeated: string | null;
  bossTelegraphStrike: boolean;
  fellOutOfWorld: boolean;
  landed: boolean;
  jumped: boolean;
}

const WORLD_STORAGE_KEY = "lv.wordquest.3dworld.v1";

export function createEmptyWorldState(): PersistedIslandWorldState {
  return {
    collectedIds: [],
    openedChestIds: [],
    unlockedGateIds: [],
    unlockedBridgeIds: [],
    defeatedBossIds: [],
    solvedWordRuneIds: [],
    wordScore: 0,
    keysOwned: 0,
    crystalsCollected: 0,
    coinsCollected: 0,
  };
}

export function loadPersistedWorldState(islandId: IslandId): PersistedIslandWorldState {
  if (typeof window === "undefined") return createEmptyWorldState();
  try {
    const raw = window.localStorage.getItem(WORLD_STORAGE_KEY);
    if (!raw) return createEmptyWorldState();
    const parsed = JSON.parse(raw) as Record<string, Partial<PersistedIslandWorldState>>;
    const entry = parsed[islandId];
    if (!entry) return createEmptyWorldState();
    return {
      collectedIds: Array.isArray(entry.collectedIds) ? entry.collectedIds : [],
      openedChestIds: Array.isArray(entry.openedChestIds) ? entry.openedChestIds : [],
      unlockedGateIds: Array.isArray(entry.unlockedGateIds) ? entry.unlockedGateIds : [],
      unlockedBridgeIds: Array.isArray(entry.unlockedBridgeIds) ? entry.unlockedBridgeIds : [],
      defeatedBossIds: Array.isArray(entry.defeatedBossIds) ? entry.defeatedBossIds : [],
      solvedWordRuneIds: Array.isArray(entry.solvedWordRuneIds) ? entry.solvedWordRuneIds : [],
      wordScore: typeof entry.wordScore === "number" ? entry.wordScore : 0,
      keysOwned: typeof entry.keysOwned === "number" ? entry.keysOwned : 0,
      crystalsCollected: typeof entry.crystalsCollected === "number" ? entry.crystalsCollected : 0,
      coinsCollected: typeof entry.coinsCollected === "number" ? entry.coinsCollected : 0,
    };
  } catch {
    return createEmptyWorldState();
  }
}

export function savePersistedWorldState(islandId: IslandId, state: PersistedIslandWorldState): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(WORLD_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, PersistedIslandWorldState>) : {};
    parsed[islandId] = state;
    window.localStorage.setItem(WORLD_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

export class WordQuestSimulation {
  readonly blueprint: Island3DBlueprint;
  player: PlayerState3D;
  enemies: EnemyRuntimeState[];
  boss: BossRuntimeState | null;
  collectedSet: Set<string>;
  openedChestSet: Set<string>;
  unlockedGateSet: Set<string>;
  unlockedBridgeSet: Set<string>;
  defeatedBossSet: Set<string>;
  solvedWordRuneSet: Set<string>;
  keysOwned: number;
  crystalsCollected: number;
  coinsCollected: number;
  wordScore: number;
  wordCombo = 0;
  elapsed = 0;

  constructor(islandId: IslandId, persisted?: PersistedIslandWorldState) {
    this.blueprint = getIslandBlueprint(islandId);
    const init = persisted ?? createEmptyWorldState();
    this.collectedSet = new Set(init.collectedIds);
    this.openedChestSet = new Set(init.openedChestIds);
    this.unlockedGateSet = new Set(init.unlockedGateIds);
    this.unlockedBridgeSet = new Set(init.unlockedBridgeIds);
    this.defeatedBossSet = new Set(init.defeatedBossIds);
    this.solvedWordRuneSet = new Set(init.solvedWordRuneIds ?? []);
    this.keysOwned = init.keysOwned;
    this.crystalsCollected = init.crystalsCollected;
    this.coinsCollected = init.coinsCollected;
    this.wordScore = init.wordScore ?? 0;

    const spawnGround = groundHeightAt(
      this.blueprint.islandId,
      this.blueprint.spawn.x,
      this.blueprint.spawn.z,
      this.unlockedBridgeSet,
    );

    this.player = {
      x: this.blueprint.spawn.x,
      y: spawnGround,
      z: this.blueprint.spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI, // Facing -Z into the island
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      hearts: 3,
      maxHearts: 3,
      invulnTimer: 0,
      landingTimer: 0,
      victoryTimer: 0,
      damageTimer: 0,
      interactTimer: 0,
      strikeCooldown: 0,
      animState: "idle",
    };

    this.enemies = this.blueprint.enemies.map((e) => ({
      id: e.id,
      kind: e.kind,
      nameKey: e.nameKey,
      homeX: e.x,
      homeZ: e.z,
      x: e.x,
      y: groundHeightAt(this.blueprint.islandId, e.x, e.z, this.unlockedBridgeSet),
      z: e.z,
      yaw: 0,
      patrolRadius: e.patrolRadius,
      speed: e.speed,
      hp: e.maxHp,
      maxHp: e.maxHp,
      hitTimer: 0,
      attackCooldown: 0,
      defeated: false,
      color: e.color,
    }));

    if (this.blueprint.boss) {
      const b = this.blueprint.boss;
      const alreadyDefeated = this.defeatedBossSet.has(b.id);
      this.boss = {
        spec: b,
        x: b.x,
        y: groundHeightAt(this.blueprint.islandId, b.x, b.z, this.unlockedBridgeSet),
        z: b.z,
        yaw: 0,
        hp: alreadyDefeated ? 0 : b.maxHp,
        maxHp: b.maxHp,
        phase: "idle",
        phaseTimer: 0,
        telegraphRadius: 3.4,
        hitTimer: 0,
        defeated: alreadyDefeated,
      };
    } else {
      this.boss = null;
    }
  }

  toPersistedState(): PersistedIslandWorldState {
    return {
      collectedIds: [...this.collectedSet],
      openedChestIds: [...this.openedChestSet],
      unlockedGateIds: [...this.unlockedGateSet],
      unlockedBridgeIds: [...this.unlockedBridgeSet],
      defeatedBossIds: [...this.defeatedBossSet],
      solvedWordRuneIds: [...this.solvedWordRuneSet],
      wordScore: this.wordScore,
      keysOwned: this.keysOwned,
      crystalsCollected: this.crystalsCollected,
      coinsCollected: this.coinsCollected,
    };
  }

  isWordRuneUnlocked(runeId: string): boolean {
    const runes = this.blueprint.wordRunes ?? [];
    const rune = runes.find((r) => r.id === runeId);
    if (!rune || rune.difficulty === "easy") return true;

    const easyRunes = runes.filter((r) => r.difficulty === "easy");
    const allEasySolved = easyRunes.every((r) => this.solvedWordRuneSet.has(r.id));
    if (rune.difficulty === "medium") return allEasySolved;

    const mediumRunes = runes.filter((r) => r.difficulty === "medium");
    const allMediumSolved = mediumRunes.every((r) => this.solvedWordRuneSet.has(r.id));
    return allEasySolved && allMediumSolved;
  }

  getCurrentWordLevel(): 1 | 2 | 3 {
    const runes = this.blueprint.wordRunes ?? [];
    const easyRunes = runes.filter((r) => r.difficulty === "easy");
    if (easyRunes.some((r) => !this.solvedWordRuneSet.has(r.id))) return 1;
    const mediumRunes = runes.filter((r) => r.difficulty === "medium");
    if (mediumRunes.some((r) => !this.solvedWordRuneSet.has(r.id))) return 2;
    return 3;
  }

  getWordLevelProgress(): {
    currentLevel: 1 | 2 | 3;
    easy: { solved: number; total: number };
    medium: { solved: number; total: number };
    hard: { solved: number; total: number };
  } {
    const runes = this.blueprint.wordRunes ?? [];
    const countTier = (diff: "easy" | "medium" | "hard") => {
      const list = runes.filter((r) => r.difficulty === diff);
      return {
        solved: list.filter((r) => this.solvedWordRuneSet.has(r.id)).length,
        total: list.length,
      };
    };
    return {
      currentLevel: this.getCurrentWordLevel(),
      easy: countTier("easy"),
      medium: countTier("medium"),
      hard: countTier("hard"),
    };
  }

  solveWordRune(runeId: string, isCorrect: boolean): {
    success: boolean;
    xpEarned: number;
    coinsEarned: number;
    combo: number;
    scoreEarned: number;
    level: 1 | 2 | 3;
    unlockedNextLevel: 2 | 3 | null;
    rune: WordRuneSpec | undefined;
  } {
    const rune = this.blueprint.wordRunes?.find((r) => r.id === runeId);
    const level = wordLevelForDifficulty(rune?.difficulty ?? "easy");
    if (!isCorrect) {
      this.wordCombo = 0;
      return {
        success: false,
        xpEarned: 0,
        coinsEarned: 0,
        combo: 0,
        scoreEarned: 0,
        level,
        unlockedNextLevel: null,
        rune,
      };
    }
    const prevLevel = this.getCurrentWordLevel();
    this.solvedWordRuneSet.add(runeId);
    const nextLevel = this.getCurrentWordLevel();
    const unlockedNextLevel: 2 | 3 | null =
      nextLevel > prevLevel ? (nextLevel as 2 | 3) : null;

    this.wordCombo += 1;
    const comboMult = Math.min(4, 1 + (this.wordCombo - 1) * 0.5);
    const xp = Math.round((rune?.rewardXp ?? 25) * comboMult);
    const coins = Math.round((rune?.rewardCoins ?? 15) * comboMult);
    const baseScore =
      rune?.difficulty === "hard" ? 220 : rune?.difficulty === "medium" ? 150 : 100;
    const score = Math.round(baseScore * comboMult);
    this.coinsCollected += coins;
    this.wordScore += score;
    this.triggerVictory();
    return {
      success: true,
      xpEarned: xp,
      coinsEarned: coins,
      combo: this.wordCombo,
      scoreEarned: score,
      level,
      unlockedNextLevel,
      rune,
    };
  }

  /** Marks any word runes whose underlying word was already mastered elsewhere as solved without duplicate popups. */
  syncExternallySolvedRunes(matcher: (rune: WordRuneSpec) => boolean): number {
    let added = 0;
    for (const rune of this.blueprint.wordRunes ?? []) {
      if (!this.solvedWordRuneSet.has(rune.id) && matcher(rune)) {
        this.solvedWordRuneSet.add(rune.id);
        added += 1;
      }
    }
    return added;
  }

  triggerVictory(): void {
    this.player.victoryTimer = 1.6;
  }

  triggerInteraction(): void {
    this.player.interactTimer = 0.65;
  }

  unlockGate(gateId: string): void {
    this.unlockedGateSet.add(gateId);
  }

  unlockBridgeByMission(missionId: string): string[] {
    const unlocked: string[] = [];
    for (const br of this.blueprint.bridges) {
      if (br.requiresUnlock && br.missionId === missionId) {
        this.unlockedBridgeSet.add(br.id);
        unlocked.push(br.id);
      }
    }
    return unlocked;
  }

  unlockGateByMission(missionId: string): string[] {
    const unlocked: string[] = [];
    for (const g of this.blueprint.gates) {
      if (g.missionId === missionId) {
        this.unlockedGateSet.add(g.id);
        unlocked.push(g.id);
      }
    }
    return unlocked;
  }

  openChest(chestId: string): boolean {
    if (this.openedChestSet.has(chestId)) return false;
    this.openedChestSet.add(chestId);
    return true;
  }

  applyBossWordStrike(damage: number): { defeated: boolean } {
    if (!this.boss || this.boss.defeated) return { defeated: false };
    this.boss.hp = Math.max(0, this.boss.hp - damage);
    this.boss.hitTimer = 0.55;
    if (this.boss.hp === 0) {
      this.boss.defeated = true;
      this.defeatedBossSet.add(this.boss.spec.id);
      this.triggerVictory();
      return { defeated: true };
    }
    return { defeated: false };
  }

  private damagePlayer(pushFromX: number, pushFromZ: number): boolean {
    if (this.player.invulnTimer > 0) return false;
    this.player.hearts = Math.max(0, this.player.hearts - 1);
    this.player.invulnTimer = 1.35;
    this.player.damageTimer = 0.48;
    const dx = this.player.x - pushFromX;
    const dz = this.player.z - pushFromZ;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    this.player.vx = (dx / dist) * 7.5;
    this.player.vz = (dz / dist) * 7.5;
    this.player.vy = 5.2;
    this.player.grounded = false;

    if (this.player.hearts === 0) {
      // Safe harbor respawn on current island so learning never dead-ends
      this.player.hearts = this.player.maxHearts;
      this.player.x = this.blueprint.spawn.x;
      this.player.z = this.blueprint.spawn.z;
      this.player.y = groundHeightAt(this.blueprint.islandId, this.player.x, this.player.z, this.unlockedBridgeSet) + 1.2;
      this.player.vx = 0;
      this.player.vz = 0;
      this.player.vy = 0;
    }
    return true;
  }

  /**
   * Advances simulation by `dt` seconds. Performs movement, jump, gravity,
   * cylinder/gate collisions, collectible pickups, enemy AI, and boss attacks.
   */
  step(dt: number, input: PlayerInputState): StepEvents {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += safeDt;
    const events: StepEvents = {
      pickedUp: [],
      playerDamaged: false,
      enemyHit: null,
      enemyDefeated: null,
      bossTelegraphStrike: false,
      fellOutOfWorld: false,
      landed: false,
      jumped: false,
    };

    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - safeDt);
    p.landingTimer = Math.max(0, p.landingTimer - safeDt);
    p.victoryTimer = Math.max(0, p.victoryTimer - safeDt);
    p.damageTimer = Math.max(0, p.damageTimer - safeDt);
    p.interactTimer = Math.max(0, p.interactTimer - safeDt);
    p.strikeCooldown = Math.max(0, p.strikeCooldown - safeDt);

    if (input.jumpPressed) {
      p.jumpBufferTimer = 0.14;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - safeDt);
    }

    if (p.grounded) {
      p.coyoteTimer = 0.12;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - safeDt);
    }

    // 1. Camera-relative horizontal movement vector
    const mag = Math.hypot(input.moveX, input.moveZ);
    const clampedMag = mag > 1 ? 1 : mag;
    const normX = mag > 0.001 ? (input.moveX / mag) * clampedMag : 0;
    const normZ = mag > 0.001 ? (input.moveZ / mag) * clampedMag : 0;

    // Camera forward projected onto XZ plane: (-sin(camYaw), -cos(camYaw))
    const sinY = Math.sin(input.camYaw);
    const cosY = Math.cos(input.camYaw);
    const worldDirX = normX * cosY - normZ * sinY;
    const worldDirZ = -normX * sinY - normZ * cosY;

    const topSpeed = input.sprint ? 7.6 : 4.8;
    const accel = p.grounded ? 13 : 8;

    if (p.damageTimer <= 0.15) {
      const targetVx = worldDirX * topSpeed;
      const targetVz = worldDirZ * topSpeed;
      const blend = Math.min(1, accel * safeDt);
      p.vx += (targetVx - p.vx) * blend;
      p.vz += (targetVz - p.vz) * blend;
    }

    if (clampedMag > 0.08 && p.damageTimer <= 0.15) {
      const targetYaw = Math.atan2(worldDirX, worldDirZ);
      let diff = targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * Math.min(1, 8.5 * safeDt);
    }

    // 2. Jumping + Gravity
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = 10.6;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      events.jumped = true;
    }

    p.vy = Math.max(-28, p.vy - 26 * safeDt);

    p.x += p.vx * safeDt;
    p.z += p.vz * safeDt;
    p.y += p.vy * safeDt;

    // 3. Cylinder obstacle & castle tower collisions
    const playerRadius = 0.58;
    for (const obs of this.blueprint.obstacles) {
      const dx = p.x - obs.x;
      const dz = p.z - obs.z;
      const dist = Math.hypot(dx, dz);
      const minDist = playerRadius + obs.radius;
      if (dist < minDist && p.y < obs.height + 0.5) {
        const safeDist = Math.max(0.001, dist);
        const push = minDist - safeDist;
        p.x += (dx / safeDist) * push;
        p.z += (dz / safeDist) * push;
      }
    }

    // 4. Closed Locked Gate AABB collision (blocks Lexi physically until unlocked!)
    for (const gate of this.blueprint.gates) {
      if (this.unlockedGateSet.has(gate.id)) continue;
      const halfW = (gate.axis === "z" ? gate.width : 0.9) * 0.5 + playerRadius;
      const halfD = (gate.axis === "z" ? 0.9 : gate.width) * 0.5 + playerRadius;
      const dx = p.x - gate.x;
      const dz = p.z - gate.z;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD && p.y < 3.8) {
        const penX = halfW - Math.abs(dx);
        const penZ = halfD - Math.abs(dz);
        if (penX < penZ) {
          p.x += dx >= 0 ? penX : -penX;
        } else {
          p.z += dz >= 0 ? penZ : -penZ;
        }
      }
    }

    // 5. Ground resolution & Abyss / Water Hazard fall check
    const distFromCenter = Math.hypot(p.x, p.z);
    const overIsland = distFromCenter <= this.blueprint.radius + 0.8;
    if (overIsland) {
      const groundY = groundHeightAt(this.blueprint.islandId, p.x, p.z, this.unlockedBridgeSet);
      if (p.y <= groundY + 0.04 && p.vy <= 0) {
        if (!p.grounded && p.vy < -4.5) {
          p.landingTimer = 0.22;
          events.landed = true;
        }
        p.y = groundY;
        p.vy = 0;
        p.grounded = true;
      } else if (p.y > groundY + 0.14) {
        p.grounded = false;
      }
    } else {
      p.grounded = false;
    }

    // Lava check or fell off floating island edge
    const inLava = this.blueprint.waterZones.some(
      (w) =>
        w.kind === "lava" &&
        Math.abs(p.x - w.x) <= w.width * 0.48 &&
        Math.abs(p.z - w.z) <= w.depth * 0.48 &&
        p.y <= w.y + 0.35,
    );
    if (p.y < -7 || inLava) {
      events.fellOutOfWorld = true;
      events.playerDamaged = this.damagePlayer(p.x, p.z + 2);
      if (!inLava && p.hearts > 0) {
        // Recover onto island spawn if fell off sky abyss
        p.x = this.blueprint.spawn.x;
        p.z = this.blueprint.spawn.z;
        p.y = groundHeightAt(this.blueprint.islandId, p.x, p.z, this.unlockedBridgeSet) + 1.0;
        p.vx = 0;
        p.vz = 0;
        p.vy = 0;
      }
    }

    // 6. Collectible magnet & pickup
    for (const c of this.blueprint.collectibles) {
      if (this.collectedSet.has(c.id)) continue;
      const cy = groundHeightAt(this.blueprint.islandId, c.x, c.z, this.unlockedBridgeSet) + (c.yOffset ?? 0.75);
      const dist = Math.hypot(p.x - c.x, p.z - c.z);
      if (dist <= 1.35 && Math.abs(p.y + 0.6 - cy) <= 1.8) {
        this.collectedSet.add(c.id);
        if (c.kind === "coin") this.coinsCollected += c.value;
        else if (c.kind === "crystal") this.crystalsCollected += c.value;
        else if (c.kind === "key") this.keysOwned += c.value;
        events.pickedUp.push({ id: c.id, kind: c.kind, value: c.value, x: c.x, y: cy, z: c.z });
      }
    }

    // 7. Player Fox-Dash Strike vs Enemies / Boss
    const wantsStrike = input.strikePressed && p.strikeCooldown <= 0;
    if (wantsStrike) {
      p.strikeCooldown = 0.45;
      p.interactTimer = 0.32;
      const strikeX = p.x + Math.sin(p.yaw) * 1.4;
      const strikeZ = p.z + Math.cos(p.yaw) * 1.4;
      for (const e of this.enemies) {
        if (e.defeated) continue;
        if (Math.hypot(e.x - strikeX, e.z - strikeZ) <= 2.3 || Math.hypot(e.x - p.x, e.z - p.z) <= 2.1) {
          e.hp -= 1;
          e.hitTimer = 0.4;
          events.enemyHit = e.id;
          if (e.hp <= 0) {
            e.defeated = true;
            this.coinsCollected += 10;
            events.enemyDefeated = e.id;
          }
        }
      }
      if (this.boss && !this.boss.defeated && Math.hypot(this.boss.x - strikeX, this.boss.z - strikeZ) <= 3.6) {
        this.boss.hp = Math.max(5, this.boss.hp - 8); // Physical chip damage; Word Strikes finish bosses!
        this.boss.hitTimer = 0.35;
      }
    }

    // 8. Enemy AI (Patrol -> Aggro Chase -> Stomp / Contact)
    for (const e of this.enemies) {
      if (e.defeated) continue;
      e.hitTimer = Math.max(0, e.hitTimer - safeDt);
      e.attackCooldown = Math.max(0, e.attackCooldown - safeDt);

      const distToPlayer = Math.hypot(p.x - e.x, p.z - e.z);
      const distFromHome = Math.hypot(p.x - e.homeX, p.z - e.homeZ);

      let tx = e.homeX + Math.cos(this.elapsed * 0.9 + e.homeX) * e.patrolRadius;
      let tz = e.homeZ + Math.sin(this.elapsed * 0.9 + e.homeZ) * e.patrolRadius;
      let spd = e.speed * 0.65;

      if (distToPlayer < 8.5 && distFromHome < e.patrolRadius * 2.2) {
        tx = p.x;
        tz = p.z;
        spd = e.speed;
      }

      const dx = tx - e.x;
      const dz = tz - e.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.15 && e.hitTimer <= 0.1) {
        e.x += (dx / d) * spd * safeDt;
        e.z += (dz / d) * spd * safeDt;
        e.yaw = Math.atan2(dx, dz);
      }
      e.y = groundHeightAt(this.blueprint.islandId, e.x, e.z, this.unlockedBridgeSet);

      // Jump stomp defeat or contact damage
      if (distToPlayer < 1.25) {
        if (p.vy < -1.5 && p.y > e.y + 0.45) {
          e.hp -= 2;
          e.hitTimer = 0.45;
          p.vy = 8.4; // bounce off enemy!
          events.enemyHit = e.id;
          if (e.hp <= 0) {
            e.defeated = true;
            this.coinsCollected += 12;
            events.enemyDefeated = e.id;
          }
        } else if (e.attackCooldown <= 0 && Math.abs(p.y - e.y) < 1.3) {
          e.attackCooldown = 1.4;
          if (this.damagePlayer(e.x, e.z)) {
            events.playerDamaged = true;
          }
        }
      }
    }

    // 9. 3D Boss AI (Chasing -> Telegraph AoE -> Recover)
    if (this.boss && !this.boss.defeated) {
      const b = this.boss;
      b.hitTimer = Math.max(0, b.hitTimer - safeDt);
      b.phaseTimer = Math.max(0, b.phaseTimer - safeDt);
      const dist = Math.hypot(p.x - b.x, p.z - b.z);

      if (b.phase === "idle") {
        if (dist < 14) {
          b.phase = "chasing";
          b.phaseTimer = 3.2;
        } else {
          b.yaw = Math.sin(this.elapsed * 0.5) * 0.8;
        }
      } else if (b.phase === "chasing") {
        if (dist > 0.5) {
          const bx = p.x - b.x;
          const bz = p.z - b.z;
          b.yaw = Math.atan2(bx, bz);
          const homeDist = Math.hypot(b.x - b.spec.x, b.z - b.spec.z);
          if (dist > 3.2 && homeDist < 9.5) {
            b.x += (bx / dist) * 2.6 * safeDt;
            b.z += (bz / dist) * 2.6 * safeDt;
          }
        }
        if (b.phaseTimer <= 0 || dist < 4.2) {
          b.phase = "telegraph";
          b.phaseTimer = 1.35;
        }
      } else if (b.phase === "telegraph") {
        if (b.phaseTimer <= 0) {
          events.bossTelegraphStrike = true;
          if (dist <= b.telegraphRadius + 0.5 && Math.abs(p.y - b.y) < 2.2) {
            if (this.damagePlayer(b.x, b.z)) {
              events.playerDamaged = true;
            }
          }
          b.phase = "recover";
          b.phaseTimer = 1.8;
        }
      } else if (b.phase === "recover") {
        if (b.phaseTimer <= 0) {
          b.phase = dist < 16 ? "chasing" : "idle";
          b.phaseTimer = 3.0;
        }
      }
      b.y = groundHeightAt(this.blueprint.islandId, b.x, b.z, this.unlockedBridgeSet);
    }

    // 10. Resolve Lexi's 8-state animation priority
    const horizSpeed = Math.hypot(p.vx, p.vz);
    if (p.damageTimer > 0) {
      p.animState = "damage";
    } else if (p.victoryTimer > 0) {
      p.animState = "victory";
    } else if (p.interactTimer > 0) {
      p.animState = "interaction";
    } else if (!p.grounded) {
      p.animState = "jumping";
    } else if (p.landingTimer > 0) {
      p.animState = "landing";
    } else if (horizSpeed > 5.4) {
      p.animState = "running";
    } else if (horizSpeed > 0.35) {
      p.animState = "walking";
    } else {
      p.animState = "idle";
    }

    return events;
  }

  /**
   * Returns the closest interactive 3D entity (NPC, Chest, Locked Gate, Boss, or Sky Portal)
   * within Lexi's interaction reach (`<= 3.6m`).
   */
  getNearbyInteractable(): NearbyInteractable | null {
    const p = this.player;
    const candidates: NearbyInteractable[] = [];

    for (const npc of this.blueprint.npcs) {
      const d = Math.hypot(p.x - npc.x, p.z - npc.z);
      if (d <= 3.5) {
        candidates.push({ kind: "npc", id: npc.id, labelKey: npc.nameKey, npc, distance: d });
      }
    }

    for (const chest of this.blueprint.chests) {
      if (this.openedChestSet.has(chest.id)) continue;
      const d = Math.hypot(p.x - chest.x, p.z - chest.z);
      if (d <= 3.2) {
        candidates.push({ kind: "chest", id: chest.id, labelKey: chest.labelKey, chest, distance: d });
      }
    }

    for (const gate of this.blueprint.gates) {
      if (this.unlockedGateSet.has(gate.id)) continue;
      const d = Math.hypot(p.x - gate.x, p.z - gate.z);
      if (d <= 3.9) {
        candidates.push({ kind: "gate", id: gate.id, labelKey: gate.labelKey, gate, distance: d });
      }
    }

    if (this.boss && !this.boss.defeated) {
      const d = Math.hypot(p.x - this.boss.x, p.z - this.boss.z);
      if (d <= 5.2) {
        candidates.push({
          kind: "boss",
          id: this.boss.spec.id,
          labelKey: this.boss.spec.nameKey,
          boss: this.boss.spec,
          distance: d,
        });
      }
    }

    const dp = Math.hypot(p.x - this.blueprint.portal.x, p.z - this.blueprint.portal.z);
    if (dp <= 3.8) {
      candidates.push({
        kind: "portal",
        id: "island_portal",
        labelKey: "ცის პორტალი",
        targetIslandId: this.blueprint.portal.targetIslandId,
        distance: dp,
      });
    }

    for (const rune of this.blueprint.wordRunes ?? []) {
      if (this.solvedWordRuneSet.has(rune.id)) continue;
      const d = Math.hypot(p.x - rune.x, p.z - rune.z);
      if (d <= 3.4) {
        candidates.push({
          kind: "word_rune",
          id: rune.id,
          labelKey: rune.labelKey,
          rune,
          distance: d,
          solved: false,
          unlocked: this.isWordRuneUnlocked(rune.id),
          level: wordLevelForDifficulty(rune.difficulty),
        });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.distance - b.distance);
    return candidates[0] ?? null;
  }

  /**
   * Determines the highest-priority remaining objective on the island so a
   * wandering player can receive a smart directional compass hint.
   */
  getNextObjectiveTarget(nextIslandUnlocked: boolean): ObjectiveTarget | null {
    const p = this.player;
    const pickClosest = <T extends { x: number; z: number }>(
      items: T[],
      mapItem: (item: T, dist: number) => ObjectiveTarget,
    ): ObjectiveTarget | null => {
      let best: ObjectiveTarget | null = null;
      for (const item of items) {
        const dist = Math.hypot(item.x - p.x, item.z - p.z);
        if (!best || dist < best.distance) {
          best = mapItem(item, dist);
        }
      }
      return best;
    };

    const availableRunes = (this.blueprint.wordRunes ?? []).filter(
      (r) => !this.solvedWordRuneSet.has(r.id) && this.isWordRuneUnlocked(r.id),
    );
    if (availableRunes.length > 0) {
      return pickClosest(availableRunes, (r, distance) => ({
        kind: "word_rune",
        id: r.id,
        labelKey: r.labelKey,
        x: r.x,
        z: r.z,
        distance,
        wordPreview: r.en,
      }));
    }

    const unopenedChests = this.blueprint.chests.filter((c) => !this.openedChestSet.has(c.id));
    if (unopenedChests.length > 0) {
      return pickClosest(unopenedChests, (c, distance) => ({
        kind: "chest",
        id: c.id,
        labelKey: c.labelKey,
        x: c.x,
        z: c.z,
        distance,
      }));
    }

    const lockedGates = this.blueprint.gates.filter((g) => !this.unlockedGateSet.has(g.id));
    if (lockedGates.length > 0) {
      return pickClosest(lockedGates, (g, distance) => ({
        kind: "gate",
        id: g.id,
        labelKey: g.labelKey,
        x: g.x,
        z: g.z,
        distance,
      }));
    }

    if (this.boss && !this.boss.defeated) {
      return {
        kind: "boss",
        id: this.boss.spec.id,
        labelKey: this.boss.spec.nameKey,
        x: this.boss.x,
        z: this.boss.z,
        distance: Math.hypot(this.boss.x - p.x, this.boss.z - p.z),
      };
    }

    if (nextIslandUnlocked) {
      return {
        kind: "portal",
        id: "island_portal",
        labelKey: "ცის პორტალი",
        x: this.blueprint.portal.x,
        z: this.blueprint.portal.z,
        distance: Math.hypot(this.blueprint.portal.x - p.x, this.blueprint.portal.z - p.z),
      };
    }

    if (this.blueprint.npcs.length > 0) {
      return pickClosest(this.blueprint.npcs, (n, distance) => ({
        kind: "npc",
        id: n.id,
        labelKey: n.nameKey,
        x: n.x,
        z: n.z,
        distance,
      }));
    }

    return {
      kind: "portal",
      id: "island_portal",
      labelKey: "ცის პორტალი",
      x: this.blueprint.portal.x,
      z: this.blueprint.portal.z,
      distance: Math.hypot(this.blueprint.portal.x - p.x, this.blueprint.portal.z - p.z),
    };
  }
}

export interface ObjectiveTarget {
  kind: "word_rune" | "npc" | "chest" | "gate" | "boss" | "portal";
  id: string;
  labelKey: string;
  x: number;
  z: number;
  distance: number;
  wordPreview?: string;
}

/**
 * Returns clockwise screen-space angle in degrees (0deg = top/forward, 90deg = right, 180deg = down)
 * from player position toward target position relative to camera yaw.
 */
export function computeCompassDirectionAngleDeg(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  camYaw: number,
): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (Math.hypot(dx, dz) < 0.001) return 0;
  const cosY = Math.cos(camYaw);
  const sinY = Math.sin(camYaw);
  const screenRight = dx * cosY - dz * sinY;
  const screenForward = -dx * sinY - dz * cosY;
  return Math.atan2(screenRight, screenForward) * (180 / Math.PI);
}

export interface WaterSurfaceQuery {
  inWater: boolean;
  isLava: boolean;
  waterY: number;
  bedY: number;
  depth: number;
}

/**
 * Queries whether `(x, z)` lies within an island river or spring pond and returns exact
 * water surface height, riverbed elevation, and water depth for swimming buoyancy & splash VFX.
 */
export function queryWaterSurfaceAt(
  islandId: IslandId,
  x: number,
  z: number,
  unlockedBridges: ReadonlySet<string> = new Set(),
): WaterSurfaceQuery {
  const bp = getIslandBlueprint(islandId);
  const bedY = groundHeightAt(islandId, x, z, unlockedBridges);

  // If standing on an active bridge, player is above water
  for (const br of bp.bridges) {
    if (br.requiresUnlock && !unlockedBridges.has(br.id)) continue;
    const halfW = (br.axis === "z" ? br.width : br.length) * 0.52;
    const halfD = (br.axis === "z" ? br.length : br.width) * 0.52;
    if (Math.abs(x - br.x) <= halfW && Math.abs(z - br.z) <= halfD) {
      return { inWater: false, isLava: false, waterY: -0.14, bedY, depth: 0 };
    }
  }

  for (const wz of bp.waterZones) {
    if (wz.kind === "lava") {
      if (Math.abs(x - wz.x) <= wz.width * 0.48 && Math.abs(z - wz.z) <= wz.depth * 0.48) {
        const depth = Math.max(0, wz.y - bedY);
        return { inWater: true, isLava: true, waterY: wz.y, bedY, depth };
      }
      continue;
    }

    const isPondNoCut = wz.kind === "pond" && bp.riverCuts.length === 0;
    const waterY = isPondNoCut ? 0.54 : -0.14;
    if (isPondNoCut) {
      const nx = (x - wz.x) / Math.max(0.5, wz.width * 0.48);
      const nz = (z - wz.z) / Math.max(0.5, wz.depth * 0.48);
      if (nx * nx + nz * nz <= 1.0 && bedY < waterY - 0.04) {
        return {
          inWater: true,
          isLava: false,
          waterY,
          bedY,
          depth: Math.max(0, waterY - bedY),
        };
      }
    } else if (Math.abs(x - wz.x) <= wz.width * 0.49) {
      const matchCut =
        bp.riverCuts.find((c) => Math.abs(c.z - wz.z) < 2.5) ?? bp.riverCuts[0];
      if (matchCut) {
        const { centerZ, halfDepth, xEdgeFade } = riverCutMeander(matchCut, x);
        if (xEdgeFade > 0.08 && Math.abs(z - centerZ) <= halfDepth * 0.96 && bedY < waterY - 0.03) {
          return {
            inWater: true,
            isLava: false,
            waterY,
            bedY,
            depth: Math.max(0, waterY - bedY),
          };
        }
      } else if (Math.abs(z - wz.z) <= wz.depth * 0.48 && bedY < waterY - 0.03) {
        return {
          inWater: true,
          isLava: false,
          waterY,
          bedY,
          depth: Math.max(0, waterY - bedY),
        };
      }
    }
  }

  return { inWater: false, isLava: false, waterY: -0.14, bedY, depth: 0 };
}
