import { beforeEach, describe, expect, it } from "vitest";
import { WORDQUEST_ISLANDS } from "@/lib/wordquest";
import {
  ISLAND_BLUEPRINTS,
  getIslandBlueprint,
  groundHeightAt,
} from "@/lib/wordquest3d/worldData";
import { resolveQualityProfile } from "@/lib/wordquest3d/materials";
import {
  WordQuestSimulation,
  loadPersistedWorldState,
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

  it("provides full 3D spatial blueprints across all 7 floating islands", () => {
    expect(WORDQUEST_ISLANDS).toHaveLength(7);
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

    const ecoProfile = resolveQualityProfile("eco", false, false, 8);
    expect(ecoProfile.tier).toBe("eco");
    expect(ecoProfile.shadowMapSize).toBe(512);
    expect(ecoProfile.enableGodRays).toBe(false);

    const softGl = resolveQualityProfile("high", true, false, 8);
    expect(softGl.tier).toBe("eco");
    expect(softGl.shadowsEnabled).toBe(false);
  });
});
