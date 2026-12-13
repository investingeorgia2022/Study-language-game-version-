import { WORDQUEST_PHOTO_URLS } from "@/lib/wordquest3d/photoTextures";
import {
  animateFoxHero3D,
  createFoxHero3D,
  type FoxDisposableRegistry,
} from "@/lib/wordquest3d/cinemaFox3D";
import { beforeEach, describe, expect, it } from "vitest";
import { WORDQUEST_ISLANDS } from "@/lib/wordquest";
import {
  ISLAND_BLUEPRINTS,
  getIslandBlueprint,
  groundHeightAt,
  riverCutMeander,
} from "@/lib/wordquest3d/worldData";
import { resolveQualityProfile } from "@/lib/wordquest3d/materials";
import {
  FOX_HERO_ROSTER,
  getFoxHeroMeta,
  loadSelectedFoxHero,
  saveSelectedFoxHero,
} from "@/lib/wordquest3d/cinemaAssets";
import {
  WordQuestSimulation,
  computeCompassDirectionAngleDeg,
  loadPersistedWorldState,
  queryWaterSurfaceAt,
  savePersistedWorldState,
  type PlayerInputState,
} from "@/lib/wordquest3d/physics";

function neutralInput(overrides: Partial<PlayerInputState> = {}): PlayerInputState {
  return {
    moveX: 0,
    moveZ: 0,
    camYaw: 0,
    sprint: false,
    jumpPressed: false,
    strikePressed: false,
    ...overrides,
  };
}

describe("WordQuest 3D World & Simulation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("provides full 3D spatial blueprints across all 10 floating islands", () => {
    expect(WORDQUEST_ISLANDS).toHaveLength(10);
    for (const isl of WORDQUEST_ISLANDS) {
      const bp = getIslandBlueprint(isl.id);
      expect(bp.islandId).toBe(isl.id);
      expect(bp.radius).toBeGreaterThanOrEqual(28);
      expect(bp.npcs.length).toBeGreaterThanOrEqual(1);
      expect(bp.collectibles.length).toBeGreaterThanOrEqual(3);
      expect(bp.chests.length).toBeGreaterThanOrEqual(1);
      expect(bp.obstacles.length).toBeGreaterThanOrEqual(3);
      const spawnY = groundHeightAt(isl.id, bp.spawn.x, bp.spawn.z);
      expect(Number.isFinite(spawnY)).toBe(true);
    }
    expect(ISLAND_BLUEPRINTS.crystal_mountain.boss?.id).toBe("boss_crystal_golem");
    expect(ISLAND_BLUEPRINTS.dragons_challenge.boss?.id).toBe("boss_ignis_dragon");
    expect(ISLAND_BLUEPRINTS.legendary_island.boss?.id).toBe("boss_star_guardian");
    expect(ISLAND_BLUEPRINTS.sky_citadel.boss?.id).toBe("boss_citadel_titan");
    expect(ISLAND_BLUEPRINTS.celestial_nexus.boss?.id).toBe("boss_nexus_emperor");
  });

  it("computes bridge heights vs river cuts and unlockable bridges accurately", () => {
    // Welcome island main bridge spans across z=3 river cut
    const onBridge = groundHeightAt("welcome_island", 0, 3);
    const inRiver = groundHeightAt("welcome_island", 12, 3);
    expect(onBridge).toBeCloseTo(0.45, 2);
    expect(inRiver).toBeLessThan(0);

    // Ocean of Listening unlockable bridge oc_b2 requires unlock before elevating above river cut
    const lockedBridge = groundHeightAt("ocean_of_listening", 0, -9, new Set());
    const unlockedBridge = groundHeightAt(
      "ocean_of_listening",
      0,
      -9,
      new Set(["oc_b2"]),
    );
    expect(unlockedBridge).toBeGreaterThan(lockedBridge);
  });

  it("handles walking, sprinting, jumping, gravity, landing, and all 8 Lexi animation states", () => {
    const sim = new WordQuestSimulation("welcome_island");
    expect(sim.player.animState).toBe("idle");

    // Walk forward
    for (let i = 0; i < 12; i++) {
      sim.step(1 / 60, neutralInput({ moveZ: 1, sprint: false }));
    }
    expect(sim.player.animState).toBe("walking");

    // Sprint forward
    for (let i = 0; i < 20; i++) {
      sim.step(1 / 60, neutralInput({ moveZ: 1, sprint: true }));
    }
    expect(sim.player.animState).toBe("running");

    // Jump into air
    const jumpEv = sim.step(1 / 60, neutralInput({ jumpPressed: true }));
    expect(jumpEv.jumped).toBe(true);
    expect(sim.player.grounded).toBe(false);
    expect(sim.player.animState).toBe("jumping");

    // Step gravity until landing occurs
    let sawLanded = false;
    for (let i = 0; i < 120; i++) {
      const ev = sim.step(1 / 60, neutralInput());
      if (ev.landed) {
        sawLanded = true;
        expect(sim.player.animState).toBe("landing");
        break;
      }
    }
    expect(sawLanded).toBe(true);

    // Interaction & victory timers resolve animation state cleanly
    sim.triggerInteraction();
    sim.step(1 / 60, neutralInput());
    expect(sim.player.animState).toBe("interaction");

    sim.player.interactTimer = 0;
    sim.triggerVictory();
    sim.step(1 / 60, neutralInput());
    expect(sim.player.animState).toBe("victory");
  });

  it("blocks Lexi physically at closed locked gates and allows passage once unlocked", () => {
    const sim = new WordQuestSimulation("welcome_island");
    // Position just south of Sun Gate (x=0, z=-14) walking north (-Z in world when camYaw=0)
    sim.player.x = 0;
    sim.player.z = -12.3;
    sim.player.y = groundHeightAt("welcome_island", 0, -12.3);

    for (let i = 0; i < 60; i++) {
      sim.step(1 / 60, neutralInput({ moveZ: 1, sprint: true }));
    }
    // Closed gate at z=-14 stops Lexi before passing through
    expect(sim.player.z).toBeGreaterThan(-14.0);
    expect(sim.getNearbyInteractable()?.kind).toBe("gate");

    // Unlock gate -> Lexi walks straight through past z=-15
    sim.unlockGateByMission("welcome_hunt");
    for (let i = 0; i < 60; i++) {
      sim.step(1 / 60, neutralInput({ moveZ: 1, sprint: true }));
    }
    expect(sim.player.z).toBeLessThan(-15.5);
  });

  it("collects coins/keys, opens treasure chests, and persists world progress", () => {
    const sim = new WordQuestSimulation("welcome_island");
    // Move onto coin wi_c1 (-3.2, 14)
    sim.player.x = -3.2;
    sim.player.z = 14;
    sim.player.y = groundHeightAt("welcome_island", -3.2, 14);
    const ev1 = sim.step(1 / 60, neutralInput());
    expect(ev1.pickedUp.some((p) => p.id === "wi_c1")).toBe(true);
    expect(sim.coinsCollected).toBe(5);

    // Move onto hidden cave key (-16, 6)
    sim.player.x = -16;
    sim.player.z = 6;
    sim.player.y = groundHeightAt("welcome_island", -16, 6);
    const ev2 = sim.step(1 / 60, neutralInput());
    expect(ev2.pickedUp.some((p) => p.kind === "key")).toBe(true);
    expect(sim.keysOwned).toBe(1);

    // Open chest once
    expect(sim.openChest("wi_chest_harbor")).toBe(true);
    expect(sim.openChest("wi_chest_harbor")).toBe(false);

    // Persist & reload from localStorage
    savePersistedWorldState("welcome_island", sim.toPersistedState());
    const reloaded = loadPersistedWorldState("welcome_island");
    expect(reloaded.collectedIds).toContain("wi_c1");
    expect(reloaded.collectedIds).toContain("wi_key_cave");
    expect(reloaded.openedChestIds).toContain("wi_chest_harbor");
    expect(reloaded.keysOwned).toBe(1);
    expect(reloaded.coinsCollected).toBe(5);
  });

  it("supports enemy dash-strike combat and boss Word Strike defeat", () => {
    const sim = new WordQuestSimulation("welcome_island");
    const slime = sim.enemies[0]!;
    sim.player.x = slime.x;
    sim.player.z = slime.z + 1.1;
    sim.player.yaw = Math.PI; // Facing -Z toward slime

    const ev = sim.step(1 / 60, neutralInput({ strikePressed: true }));
    expect(ev.enemyHit).toBe(slime.id);

    // Second strike after cooldown defeats slime
    sim.player.strikeCooldown = 0;
    const ev2 = sim.step(1 / 60, neutralInput({ strikePressed: true }));
    expect(ev2.enemyDefeated).toBe(slime.id);
    expect(slime.defeated).toBe(true);

    // Boss simulation & Word Strike finish on Crystal Mountain
    const bossSim = new WordQuestSimulation("crystal_mountain");
    expect(bossSim.boss).not.toBeNull();
    expect(bossSim.boss!.phase).toBe("idle");

    // Approach boss to trigger chase -> telegraph
    bossSim.player.x = bossSim.boss!.x;
    bossSim.player.z = bossSim.boss!.z + 3.0;
    for (let i = 0; i < 40; i++) {
      bossSim.step(0.05, neutralInput());
    }
    expect(["chasing", "telegraph", "recover"]).toContain(bossSim.boss!.phase);

    const strikeRes = bossSim.applyBossWordStrike(bossSim.boss!.hp);
    expect(strikeRes.defeated).toBe(true);
    expect(bossSim.boss!.defeated).toBe(true);
    expect(bossSim.player.animState === "victory" || bossSim.player.victoryTimer > 0).toBe(true);
  });

  it("adapts 3D graphics quality cleanly for desktop, compact Android mobile, eco, and software WebGL", () => {
    const desktopAuto = resolveQualityProfile("auto", false, false, 8);
    expect(desktopAuto.tier).toBe("high");
    expect(desktopAuto.shadowMapSize).toBe(2048);
    expect(desktopAuto.enablePhysicalMaterials).toBe(true);
    expect(desktopAuto.enableGodRays).toBe(true);

    const mobileAuto = resolveQualityProfile("auto", false, true, 4);
    expect(mobileAuto.tier).toBe("balanced");
    expect(mobileAuto.shadowMapSize).toBe(1024);
    expect(mobileAuto.foliageMultiplier).toBeLessThan(1);

    const mobileHigh = resolveQualityProfile("high", false, true, 8);
    expect(mobileHigh.tier).toBe("high");
    expect(mobileHigh.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(mobileHigh.enablePhysicalMaterials).toBe(false);
    expect(mobileHigh.foliageMultiplier).toBeLessThan(1);

    const ecoProfile = resolveQualityProfile("eco", false, false, 8);
    expect(ecoProfile.tier).toBe("eco");
    expect(ecoProfile.shadowMapSize).toBe(512);
    expect(ecoProfile.enableGodRays).toBe(false);

    const softGl = resolveQualityProfile("high", true, false, 8);
    expect(softGl.tier).toBe("eco");
    expect(softGl.shadowsEnabled).toBe(false);
  });

  it("places multi-difficulty Word Runes along paths on all 10 islands, enforces Level 1->2->3 progression, and scores combos with persistence", () => {
    for (const isl of WORDQUEST_ISLANDS) {
      const bp = getIslandBlueprint(isl.id);
      expect(bp.wordRunes.length).toBeGreaterThanOrEqual(6);
      const diffs = new Set(bp.wordRunes.map((r) => r.difficulty));
      expect(diffs.has("easy")).toBe(true);
      expect(diffs.has("medium")).toBe(true);
      expect(diffs.has("hard")).toBe(true);
    }

    const sim = new WordQuestSimulation("welcome_island");
    const easyRunes = sim.blueprint.wordRunes.filter((r) => r.difficulty === "easy");
    const medRunes = sim.blueprint.wordRunes.filter((r) => r.difficulty === "medium");
    const hardRunes = sim.blueprint.wordRunes.filter((r) => r.difficulty === "hard");
    expect(sim.getCurrentWordLevel()).toBe(1);
    expect(sim.isWordRuneUnlocked(easyRunes[0]!.id)).toBe(true);
    expect(sim.isWordRuneUnlocked(medRunes[0]!.id)).toBe(false);
    expect(sim.isWordRuneUnlocked(hardRunes[0]!.id)).toBe(false);

    const firstRune = easyRunes[0]!;
    sim.player.x = firstRune.x;
    sim.player.z = firstRune.z + 1.0;
    sim.player.y = groundHeightAt("welcome_island", sim.player.x, sim.player.z);

    const nearby = sim.getNearbyInteractable();
    expect(nearby?.kind).toBe("word_rune");
    expect(nearby?.id).toBe(firstRune.id);
    if (nearby?.kind === "word_rune") {
      expect(nearby.unlocked).toBe(true);
      expect(nearby.level).toBe(1);
    }

    // Wrong answer resets combo
    const badRes = sim.solveWordRune(firstRune.id, false);
    expect(badRes.success).toBe(false);
    expect(sim.wordCombo).toBe(0);

    // Correct answers build combo and unlock Level 2 after finishing all Level 1 runes
    const res1 = sim.solveWordRune(firstRune.id, true);
    expect(res1.success).toBe(true);
    expect(res1.combo).toBe(1);
    expect(res1.scoreEarned).toBe(100);

    const secondRune = easyRunes[1]!;
    const res2 = sim.solveWordRune(secondRune.id, true);
    expect(res2.success).toBe(true);
    expect(res2.combo).toBe(2);
    expect(res2.scoreEarned).toBe(150);
    expect(res2.unlockedNextLevel).toBe(2);
    expect(sim.wordScore).toBe(250);
    expect(sim.getCurrentWordLevel()).toBe(2);
    expect(sim.isWordRuneUnlocked(medRunes[0]!.id)).toBe(true);
    expect(sim.isWordRuneUnlocked(hardRunes[0]!.id)).toBe(false);

    // Solving medium runes unlocks Level 3
    for (const mr of medRunes) {
      sim.solveWordRune(mr.id, true);
    }
    expect(sim.getCurrentWordLevel()).toBe(3);
    expect(sim.isWordRuneUnlocked(hardRunes[0]!.id)).toBe(true);

    // Hard rune gives higher base score (220 * comboMult)
    sim.wordCombo = 0;
    const hardRes = sim.solveWordRune(hardRunes[0]!.id, true);
    expect(hardRes.scoreEarned).toBe(220);
    expect(hardRes.level).toBe(3);

    savePersistedWorldState("welcome_island", sim.toPersistedState());
    const reloaded = loadPersistedWorldState("welcome_island");
    expect(reloaded.solvedWordRuneIds).toContain(firstRune.id);
    expect(reloaded.solvedWordRuneIds).toContain(secondRune.id);
    expect(reloaded.solvedWordRuneIds).toContain(hardRunes[0]!.id);
  });

  it("provides 5 selectable 3D fox heroes with persistence", () => {
    expect(FOX_HERO_ROSTER).toHaveLength(5);
    expect(FOX_HERO_ROSTER.map((h) => h.id)).toEqual([
      "explorer",
      "knight",
      "archer",
      "samurai",
      "mystic",
    ]);
    expect(loadSelectedFoxHero()).toBe("explorer");

    saveSelectedFoxHero("samurai");
    expect(loadSelectedFoxHero()).toBe("samurai");
    expect(getFoxHeroMeta("samurai").stance).toBe("bipedal");
    expect(getFoxHeroMeta("explorer").stance).toBe("quadruped");
  });

  it("exports photorealistic scenery URLs including riverWater and woodlandBush and builds all 5 articulated fox hero rigs cleanly", () => {
    expect(WORDQUEST_PHOTO_URLS.riverWater).toBeTruthy();
    expect(WORDQUEST_PHOTO_URLS.woodlandBush).toBeTruthy();
    expect(WORDQUEST_PHOTO_URLS.foxFur).toBeTruthy();
    expect(WORDQUEST_PHOTO_URLS.oakBark).toBeTruthy();
    expect(WORDQUEST_PHOTO_URLS.mossyGranite).toBeTruthy();

    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const fakeCtx = {
      fillStyle: "#ffffff",
      strokeStyle: "#ffffff",
      lineWidth: 1,
      lineCap: "round",
      globalAlpha: 1,
      fillRect: () => {},
      clearRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      bezierCurveTo: () => {},
      arc: () => {},
      ellipse: () => {},
      fill: () => {},
      stroke: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      drawImage: () => {},
      getImageData: () => ({ data: new Uint8ClampedArray(64 * 64 * 4) }),
      putImageData: () => {},
    } as unknown as CanvasRenderingContext2D;

    HTMLCanvasElement.prototype.getContext = (() => fakeCtx) as typeof origGetContext;
    try {
      const geometries: { dispose: () => void }[] = [];
      const materials: { dispose: () => void }[] = [];
      const textures: { dispose: () => void }[] = [];
      const reg: FoxDisposableRegistry = {
        trackGeometry: (g) => {
          geometries.push(g);
          return g;
        },
        trackMaterial: (m) => {
          materials.push(m);
          return m;
        },
        trackTexture: (t) => {
          textures.push(t);
          return t;
        },
      };
      const quality = resolveQualityProfile("high", false, false, 8);

      for (const hero of FOX_HERO_ROSTER) {
        const rig = createFoxHero3D(reg, quality, hero.id, 4);
        expect(rig.heroId).toBe(hero.id);
        expect(rig.stance).toBe(hero.stance);
        expect(rig.root.children.length).toBeGreaterThanOrEqual(2);
        if (hero.stance === "bipedal") {
          expect(rig.bipedal).toBeDefined();
          expect(rig.bipedal?.armL).toBeDefined();
          expect(rig.bipedal?.armR).toBeDefined();
          expect(rig.bipedal?.legL).toBeDefined();
          expect(rig.bipedal?.legR).toBeDefined();
        }
        animateFoxHero3D(rig, 1 / 60, 0.5, "idle", 0, 0, 0, 0, 0, false, 0);
        animateFoxHero3D(rig, 1 / 60, 1.0, "running", 1, 0.2, 0, 0.5, 0, true, 0);
        animateFoxHero3D(rig, 1 / 60, 1.5, "victory", 0, 0, 0, 0, 0, false, 0);
        if (hero.id === "explorer" || hero.id === "knight") {
          animateFoxHero3D(rig, 1 / 60, 2.0, "walking", 0.6, -0.82, -0.85, 0, 0, false, 1);
          expect(Number.isFinite(rig.headPivot.rotation.x)).toBe(true);
          expect(rig.headPivot.rotation.x).toBeLessThan(0.05);
        }
      }

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext;
    }
  });

  it("computes next objective targets and camera-relative compass angles for wandering hint arrow", () => {
    const sim = new WordQuestSimulation("welcome_island");
    const target = sim.getNextObjectiveTarget(false);
    expect(target).not.toBeNull();
    expect(target?.kind).toBe("word_rune");

    // Target directly north (-Z) from origin with camYaw=0 -> 0 deg (straight ahead)
    expect(computeCompassDirectionAngleDeg(0, 0, 0, -10, 0)).toBeCloseTo(0, 2);
    // Target directly east (+X) with camYaw=0 -> 90 deg (right)
    expect(computeCompassDirectionAngleDeg(0, 0, 10, 0, 0)).toBeCloseTo(90, 2);
    // Target directly south (+Z) with camYaw=0 -> 180 deg (behind)
    expect(Math.abs(computeCompassDirectionAngleDeg(0, 0, 0, 10, 0))).toBeCloseTo(180, 2);
    // Target directly west (-X) with camYaw=0 -> -90 deg (left)
    expect(computeCompassDirectionAngleDeg(0, 0, -10, 0, 0)).toBeCloseTo(-90, 2);
  });

  it("queries river water surface vs bridge decks and dry ground for swimming buoyancy", () => {
    const bp = getIslandBlueprint("welcome_island");
    const spawnWater = queryWaterSurfaceAt("welcome_island", bp.spawn.x, bp.spawn.z);
    expect(spawnWater.inWater).toBe(false);

    const bridgeWater = queryWaterSurfaceAt("welcome_island", 0, 3);
    expect(bridgeWater.inWater).toBe(false);

    const cut = bp.riverCuts[0]!;
    const bridgeMeander = riverCutMeander(cut, 0);
    const eastMeander = riverCutMeander(cut, 12);
    expect(bridgeMeander.centerZ).toBeCloseTo(cut.z, 2);
    expect(Math.abs(eastMeander.centerZ - cut.z)).toBeGreaterThan(0.25);

    const riverWater = queryWaterSurfaceAt("welcome_island", 12, eastMeander.centerZ);
    expect(riverWater.inWater).toBe(true);
    expect(riverWater.isLava).toBe(false);
    expect(riverWater.waterY).toBeCloseTo(-0.14, 2);
    expect(riverWater.depth).toBeGreaterThan(0.25);
  });
});

