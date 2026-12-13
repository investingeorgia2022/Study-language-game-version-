// Realistic 3D PBR Cinema Stage Engine for WordQuest:
// Crystal-clear zero-fog outdoor lighting, seamless fBm natural terrain & granite PBR textures,
// alpha-tested botanical grass/ferns & leaf-spray tree canopies, weathered river stepping stones,
// multi-petal wildflowers, organic mossy runestone shrines, hinged rounded treasure coffers,
// articulated 3D Explorer Fox (Lexi), 3D Guardian Fox NPCs, & Winged Bosses.
import * as THREE from "three";
import {
  getCinemaIslandConfig,
  type CinemaIslandSceneConfig,
  type CinemaVfxMode,
  type FoxHeroId,
} from "./cinemaAssets";
import {
  animateFoxHero3D,
  createFoxHero3D,
  createGuardianFox3D,
  type ExplorerFox3DRig,
  type GuardianFox3DRig,
} from "./cinemaFox3D";
import {
  makeBarkTextures,
  makeCobblestoneTextures,
  makeRoofShingleTextures,
  makeWaterRippleTexture,
  makeWoodPlankTextures,
  type DisposableRegistry,
  type QualityProfile,
} from "./materials";
import type { LexiAnimState } from "./physics";
import {
  WORDQUEST_PHOTO_URLS,
  enhanceBotanicalCutoutFromPhoto,
  enhanceOpaquePBRFromPhoto,
} from "./photoTextures";
import {
  groundHeightAt,
  riverCutMeander,
  type Island3DBlueprint,
  type WordRuneSpec,
} from "./worldData";

export interface CinemaDisposableRegistry {
  trackGeometry: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMaterial: <T extends THREE.Material>(m: T) => T;
  trackTexture: <T extends THREE.Texture>(t: T) => T;
  disposeAll: () => void;
}

export function createCinemaDisposableRegistry(): CinemaDisposableRegistry {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  return {
    trackGeometry: (g) => {
      geometries.add(g);
      return g;
    },
    trackMaterial: (m) => {
      materials.add(m);
      return m;
    },
    trackTexture: (t) => {
      textures.add(t);
      return t;
    },
    disposeAll: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      geometries.clear();
      materials.clear();
      textures.clear();
    },
  };
}

function asMaterialsDisposableReg(reg: CinemaDisposableRegistry): DisposableRegistry {
  return {
    geometries: [],
    materials: [],
    textures: [],
    trackGeo: reg.trackGeometry,
    trackMat: reg.trackMaterial,
    trackTex: reg.trackTexture,
    disposeAll: reg.disposeAll,
  };
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  const n = Math.sin(wx * 127.1 + wy * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2D(ix, iy, period, seed);
  const n10 = hash2D(ix + 1, iy, period, seed);
  const n01 = hash2D(ix, iy + 1, period, seed);
  const n11 = hash2D(ix + 1, iy + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise(u, v, p, seed + o * 19.3) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function createSoftBokehTexture(reg: CinemaDisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.32, "rgba(255,248,220,0.82)");
  grad.addColorStop(0.7, "rgba(255,220,160,0.18)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return reg.trackTexture(tex);
}

function createSoftContactShadowTex(reg: CinemaDisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, "rgba(8, 12, 18, 0.68)");
  grad.addColorStop(0.48, "rgba(8, 12, 18, 0.3)");
  grad.addColorStop(1, "rgba(8, 12, 18, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return reg.trackTexture(new THREE.CanvasTexture(canvas));
}

function createPortalVortexTexture(
  reg: CinemaDisposableRegistry,
  accentHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.28, "#7dd3fc");
  grad.addColorStop(0.65, accentHex);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.82)";
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(128, 128, 40 + i * 26, i * 0.9, i * 0.9 + Math.PI * 1.35);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return reg.trackTexture(tex);
}

function createSoftCloudTexture(reg: CinemaDisposableRegistry, tintHex = "#ffffff"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const puffs = [
    { x: 128, y: 132, r: 74, a: 0.42 },
    { x: 82, y: 142, r: 54, a: 0.34 },
    { x: 176, y: 144, r: 52, a: 0.34 },
    { x: 112, y: 102, r: 50, a: 0.28 },
    { x: 152, y: 108, r: 46, a: 0.28 },
  ];
  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    g.addColorStop(0, `rgba(255,255,255,${p.a})`);
    g.addColorStop(0.55, `${tintHex}44`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return reg.trackTexture(tex);
}

function createMoonSurfaceTexture(
  reg: CinemaDisposableRegistry,
  baseHex: string,
  craterHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const bg = ctx.createRadialGradient(96, 86, 12, 128, 128, 128);
  bg.addColorStop(0, "#ffffff");
  bg.addColorStop(0.65, baseHex);
  bg.addColorStop(1, craterHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 24; i++) {
    const cx = seededRand(i * 3.1 + 2) * 230 + 13;
    const cy = seededRand(i * 5.7 + 9) * 230 + 13;
    const cr = 4 + seededRand(i * 7.9) * 16;
    const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, cr);
    cg.addColorStop(0, `${craterHex}66`);
    cg.addColorStop(0.75, `${craterHex}33`);
    cg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return reg.trackTexture(tex);
}

export function createWordRuneBadgeTexture(
  reg: CinemaDisposableRegistry,
  rune: WordRuneSpec,
  solved: boolean,
  locked = false,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext("2d")!;

  const levelNum = rune.difficulty === "hard" ? 3 : rune.difficulty === "medium" ? 2 : 1;
  const accent = solved
    ? "#fbbf24"
    : locked
      ? "#64748b"
      : rune.difficulty === "hard"
        ? "#c084fc"
        : rune.difficulty === "medium"
          ? "#fbbf24"
          : "#34d399";
  const borderBg = solved
    ? "rgba(69, 39, 5, 0.94)"
    : locked
      ? "rgba(15, 23, 42, 0.9)"
      : "rgba(15, 23, 42, 0.94)";

  ctx.clearRect(0, 0, 512, 176);

  const r = 28;
  ctx.beginPath();
  ctx.moveTo(16 + r, 14);
  ctx.lineTo(496 - r, 14);
  ctx.quadraticCurveTo(496, 14, 496, 14 + r);
  ctx.lineTo(496, 158 - r);
  ctx.quadraticCurveTo(496, 158, 496 - r, 158);
  ctx.lineTo(16 + r, 158);
  ctx.quadraticCurveTo(16, 158, 16, 158 - r);
  ctx.lineTo(16, 14 + r);
  ctx.quadraticCurveTo(16, 14, 16 + r, 14);
  ctx.closePath();

  ctx.fillStyle = borderBg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.font = "bold 23px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = accent;
  const diffLabel = solved
    ? `✓ დონე ${levelNum} · ამოცნობილი`
    : locked
      ? `🔒 დონე ${levelNum} · ჩაკეტილი`
      : rune.difficulty === "hard"
        ? `◆ დონე 3 · რთული სიტყვა`
        : rune.difficulty === "medium"
          ? `◆ დონე 2 · საშუალო სიტყვა`
          : `◆ დონე 1 · მარტივი სიტყვა`;
  ctx.fillText(diffLabel, 256, 54);

  ctx.font = "bold 46px sans-serif";
  ctx.fillStyle = locked ? "#94a3b8" : "#f8fafc";
  ctx.fillText(locked ? "? ? ?" : rune.en.toUpperCase(), 256, 108);

  ctx.font = "bold 22px sans-serif";
  ctx.fillStyle = locked ? "#cbd5e1" : "#fde68a";
  ctx.fillText(
    solved
      ? `${rune.ka}`
      : locked
        ? `ჯერ დაასრულე დონე ${levelNum - 1}`
        : `+${rune.rewardXp} XP  ·  +${rune.rewardCoins} ქულა`,
    256,
    142,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return reg.trackTexture(tex);
}

/**
 * Generates seamless multi-octave fBm natural terrain PBR maps (ZERO circular polka dots or wet mirror spots):
 * authentic damp loam, forest moss, fine pebbles, twig/needle litter, and natural matte roughness.
 */
function createRealisticGroundPBRMaps(
  reg: CinemaDisposableRegistry,
  islandId: Island3DBlueprint["islandId"],
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const col = document.createElement("canvas");
  col.width = size;
  col.height = size;
  const ctx = col.getContext("2d")!;

  const bump = document.createElement("canvas");
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext("2d")!;

  const rough = document.createElement("canvas");
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext("2d")!;

  // High-albedo natural soil/moss grain map (0.74..1.0 luminance) so vertexColors never double-darken
  const palette =
    islandId === "dragons_challenge"
      ? { base: "#cfc5c0", mid: "#e8dcd6", moss: "#f7ece6", dark: "#9e8e86" }
      : { base: "#d6dcd2", mid: "#eaece6", moss: "#f8faf5", dark: "#adb5a6" };

  const cBase = new THREE.Color(palette.base);
  const cMid = new THREE.Color(palette.mid);
  const cMoss = new THREE.Color(palette.moss);
  const cDark = new THREE.Color(palette.dark);
  const tmp = new THREE.Color();

  const colImg = ctx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);
  const roughImg = rCtx.createImageData(size, size);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = (py * size + px) * 4;

      const fbmLow = periodicFbm(u, v, 4, 4, 3.1);
      const fbmDetail = periodicFbm(u + 0.37, v + 0.61, 16, 4, 11.7);
      const microSoil = periodicFbm(u + 0.13, v + 0.79, 32, 2, 23.4);
      const grit = hash2D(px, py, size, 5.9) * 0.16;

      tmp.copy(cBase);
      tmp.lerp(cMid, THREE.MathUtils.smoothstep(fbmLow, 0.34, 0.68));
      tmp.lerp(cMoss, THREE.MathUtils.smoothstep(fbmDetail, 0.5, 0.78) * 0.75);
      tmp.lerp(cDark, THREE.MathUtils.smoothstep(0.38, 0.15, fbmLow) * 0.72);

      const lumJitter = (fbmDetail - 0.5) * 0.19 + (microSoil - 0.5) * 0.1 + (grit - 0.08);
      colImg.data[idx] = THREE.MathUtils.clamp(Math.round((tmp.r + lumJitter) * 255), 0, 255);
      colImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round((tmp.g + lumJitter) * 255), 0, 255);
      colImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round((tmp.b + lumJitter) * 255), 0, 255);
      colImg.data[idx + 3] = 255;

      const bVal = THREE.MathUtils.clamp(
        Math.round((0.32 + fbmLow * 0.32 + fbmDetail * 0.24 + microSoil * 0.16 + grit) * 255),
        0,
        255,
      );
      bumpImg.data[idx] = bVal;
      bumpImg.data[idx + 1] = bVal;
      bumpImg.data[idx + 2] = bVal;
      bumpImg.data[idx + 3] = 255;

      const rVal = THREE.MathUtils.clamp(Math.round((0.8 + (1 - fbmDetail) * 0.17) * 255), 185, 252);
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(colImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  // Crisp forest floor needles, twigs, fine pebble specks, and humus detritus
  ctx.lineWidth = 1.15;
  for (let i = 0; i < 1150; i++) {
    const x = seededRand(i * 3.17 + 4) * size;
    const y = seededRand(i * 5.91 + 7) * size;
    const ang = seededRand(i * 7.3) * Math.PI * 2;
    const len = 3.5 + seededRand(i * 2.9) * 8.5;
    ctx.strokeStyle = i % 4 === 0 ? "rgba(255,244,214,0.11)" : "rgba(12,18,10,0.24)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();

    if (i % 5 === 0) {
      bCtx.fillStyle = "rgba(255,255,255,0.22)";
      bCtx.beginPath();
      bCtx.arc(x, y, 1.2 + seededRand(i * 4.1) * 1.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const finalize = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = reg.trackTexture(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(22, 22);
    t.anisotropy = anisotropy;
    return t;
  };

  const map = finalize(col, true);
  const bumpMap = finalize(bump, false);
  const roughnessMap = finalize(rough, false);

  enhanceOpaquePBRFromPhoto({
    photoUrl: WORDQUEST_PHOTO_URLS.meadowGround,
    colCanvas: col,
    colTex: map,
    bumpCanvas: bump,
    bumpTex: bumpMap,
    roughCanvas: rough,
    roughTex: roughnessMap,
    mode: islandId === "dragons_challenge" ? "ground_lava" : "ground",
  });

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates seamless natural granite rock, cliff strata & organic moss PBR textures
 * so boulders and cliffs never look like tiled bricks!
 */
function createNaturalGraniteMossTextures(
  reg: CinemaDisposableRegistry,
  anisotropy: number,
  rockHex = "#d8dde2",
  mossHex = "#8bb36d",
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const col = document.createElement("canvas");
  col.width = size;
  col.height = size;
  const ctx = col.getContext("2d")!;

  const bump = document.createElement("canvas");
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext("2d")!;

  // Keep stone albedo bright so vertexColors / instanceColor never double-darken rocks into charcoal
  const cRock = new THREE.Color(rockHex).lerp(new THREE.Color("#dce2e8"), 0.55);
  const cDark = cRock.clone().multiplyScalar(0.74);
  const cLight = cRock.clone().lerp(new THREE.Color("#f1f5f9"), 0.36);
  const cMoss = new THREE.Color(mossHex);
  const tmp = new THREE.Color();

  const colImg = ctx.createImageData(size, size);
  const bumpImg = bCtx.createImageData(size, size);

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = (py * size + px) * 4;

      const f1 = periodicFbm(u, v, 4, 4, 7.3);
      const f2 = periodicFbm(u + f1 * 0.18, v + f1 * 0.14, 10, 3, 15.1);
      // Natural mineral strata veins & rock crevices
      const crack = Math.abs(f2 - 0.5) * 2.0;
      const vein = THREE.MathUtils.smoothstep(crack, 0.03, 0.24);
      const mossPatch = THREE.MathUtils.smoothstep(periodicFbm(u, v, 3, 3, 29.4), 0.54, 0.74);

      tmp.copy(cDark).lerp(cRock, vein).lerp(cLight, THREE.MathUtils.smoothstep(f1, 0.52, 0.88) * 0.48);
      tmp.lerp(cMoss, mossPatch * 0.52);

      const grain = (hash2D(px, py, size, 1.9) - 0.5) * 0.09;
      colImg.data[idx] = THREE.MathUtils.clamp(Math.round((tmp.r + grain) * 255), 0, 255);
      colImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round((tmp.g + grain) * 255), 0, 255);
      colImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round((tmp.b + grain) * 255), 0, 255);
      colImg.data[idx + 3] = 255;

      const bVal = THREE.MathUtils.clamp(Math.round((vein * 0.65 + f1 * 0.35 + grain) * 255), 0, 255);
      bumpImg.data[idx] = bVal;
      bumpImg.data[idx + 1] = bVal;
      bumpImg.data[idx + 2] = bVal;
      bumpImg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(colImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);

  const finalize = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = reg.trackTexture(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    t.anisotropy = anisotropy;
    return t;
  };

  const map = finalize(col, true);
  const bumpMap = finalize(bump, false);
  enhanceOpaquePBRFromPhoto({
    photoUrl: WORDQUEST_PHOTO_URLS.mossyGranite,
    colCanvas: col,
    colTex: map,
    bumpCanvas: bump,
    bumpTex: bumpMap,
    mode: "granite",
  });

  return { map, bumpMap };
}

/**
 * Seamless opaque botanical leaf-crown PBR textures (`forestCanopy` photo) used on sculpted
 * inner foliage volumes so woodland oak trees have rich depth without hollow gaps or flat card seams.
 */
function createOpaqueCanopyCoreTextures(
  reg: CinemaDisposableRegistry,
  anisotropy: number,
  variant: "green" | "teal" | "lavender" | "frost" = "green",
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const col = document.createElement("canvas");
  col.width = size;
  col.height = size;
  const ctx = col.getContext("2d")!;

  const bump = document.createElement("canvas");
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext("2d")!;

  const pal =
    variant === "lavender"
      ? { base: "#2f214f", mid: "#4e397a", light: "#8a70c2" }
      : variant === "teal"
        ? { base: "#123c31", mid: "#1d5d4c", light: "#359479" }
        : variant === "frost"
          ? { base: "#283e45", mid: "#42636b", light: "#6c969e" }
          : { base: "#224219", mid: "#3b6b27", light: "#629b3a" };

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#525252";
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 340; i++) {
    const x = seededRand(i * 4.31) * size;
    const y = seededRand(i * 7.19) * size;
    const rx = 8 + seededRand(i * 2.13) * 10;
    const ry = 5 + seededRand(i * 5.71) * 6;
    const rot = seededRand(i * 9.07) * Math.PI * 2;
    const tone = i % 3 === 0 ? pal.base : i % 3 === 1 ? pal.mid : pal.light;

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -24 || x + ox > size + 24 || y + oy < -24 || y + oy > size + 24) continue;
        ctx.save();
        ctx.translate(x + ox, y + oy);
        ctx.rotate(rot);
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        bCtx.save();
        bCtx.translate(x + ox, y + oy);
        bCtx.rotate(rot);
        bCtx.fillStyle = i % 3 === 2 ? "#d8d8d8" : "#9c9c9c";
        bCtx.beginPath();
        bCtx.ellipse(0, 0, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.restore();
      }
    }
  }

  const finalize = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = reg.trackTexture(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.4, 2.4);
    t.anisotropy = anisotropy;
    return t;
  };

  const map = finalize(col, true);
  const bumpMap = finalize(bump, false);
  enhanceOpaquePBRFromPhoto({
    photoUrl: WORDQUEST_PHOTO_URLS.forestCanopy,
    colCanvas: col,
    colTex: map,
    bumpCanvas: bump,
    bumpTex: bumpMap,
    mode: "canopy",
    variant,
  });

  return { map, bumpMap };
}

/**
 * Generates crisp alpha-tested botanical textures (384px):
 * 1. Lush forest fern & grass blade clump (`grassFern`)
 * 2. Broadleaf tree bough spray (`leafSpray`)
 * 3. Conifer pine-needle bough spray (`pineSpray`)
 */
function createBotanicalFoliageTexture(
  reg: CinemaDisposableRegistry,
  kind: "grassFern" | "leafSpray" | "pineSpray" | "cloverFern" | "oakCluster" | "bushSpray",
  anisotropy: number,
  tintVariant: "green" | "teal" | "lavender" | "frost" = "green",
  texSize = 512,
): THREE.CanvasTexture {
  const size = texSize;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.scale(size / 256, size / 256);

  const pal =
    tintVariant === "lavender"
      ? { dark: "#2e1f4d", mid: "#4c3575", light: "#8b6fc4", tip: "#c4b5fd" }
      : tintVariant === "teal"
        ? { dark: "#0f3d32", mid: "#1b6350", light: "#329c7c", tip: "#6ee7b7" }
        : tintVariant === "frost"
          ? { dark: "#273b42", mid: "#3d5e66", light: "#648e96", tip: "#bae6fd" }
          : { dark: "#1d3a16", mid: "#366624", light: "#5c9638", tip: "#95bd52" };

  if (kind === "grassFern" || kind === "cloverFern") {
    // Central arching fern fronds + graceful tapered blades
    const frondCount = kind === "cloverFern" ? 13 : 19;
    for (let f = 0; f < frondCount; f++) {
      const t = f / Math.max(1, frondCount - 1) - 0.5;
      const startX = 128 + t * 44;
      const tipX = 128 + t * 204 + (seededRand(f * 3.7) - 0.5) * 20;
      const tipY = (kind === "cloverFern" ? 44 : 16) + Math.abs(t) * 84 + seededRand(f * 7.1) * 30;
      const ctrlX = startX + t * 78;
      const ctrlY = kind === "cloverFern" ? 136 : 114;

      const grad = ctx.createLinearGradient(startX, 256, tipX, tipY);
      grad.addColorStop(0, pal.dark);
      grad.addColorStop(0.52, pal.mid);
      grad.addColorStop(1, pal.tip);

      ctx.strokeStyle = grad;
      ctx.lineWidth = 5.2 - Math.abs(t) * 2.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, 254);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      if (f % 2 === 0 || kind === "cloverFern") {
        for (let step = 0.22; step <= 0.9; step += 0.08) {
          const bx = (1 - step) ** 2 * startX + 2 * (1 - step) * step * ctrlX + step ** 2 * tipX;
          const by = (1 - step) ** 2 * 254 + 2 * (1 - step) * step * ctrlY + step ** 2 * tipY;
          const pinnaLen = (1 - step) * 21 + 5;
          for (const s of [-1, 1] as const) {
            ctx.strokeStyle = step > 0.65 ? pal.tip : step > 0.42 ? pal.light : pal.mid;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + s * pinnaLen, by - pinnaLen * 0.48);
            ctx.stroke();
          }
        }
      }
    }
    if (kind === "cloverFern") {
      // Fallback small woodland white blossoms on low fern/clover clump
      for (let fl = 0; fl < 4; fl++) {
        const fx = 66 + fl * 42 + (seededRand(fl * 9.1) - 0.5) * 14;
        const fy = 112 + seededRand(fl * 4.7) * 56;
        ctx.fillStyle = "#fffdf4";
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(a) * 5.2, fy + Math.sin(a) * 5.2, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#eab308";
        ctx.beginPath();
        ctx.arc(fx, fy, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === "leafSpray") {
    // Organic forked woody twig stems radiating from base
    ctx.strokeStyle = "#593e2b";
    ctx.lineWidth = 4.0;
    ctx.lineCap = "round";
    for (let b = 0; b < 7; b++) {
      const ang = -Math.PI * 0.5 + (b - 3) * 0.31;
      const midX = 128 + Math.cos(ang) * 74;
      const midY = 232 + Math.sin(ang) * 78 - 8;
      const endX = 128 + Math.cos(ang) * 154;
      const endY = 232 + Math.sin(ang) * 154;
      ctx.beginPath();
      ctx.moveTo(128, 236);
      ctx.quadraticCurveTo(midX, midY, endX, endY);
      ctx.stroke();
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(midX + Math.cos(ang + 0.42) * 54, midY + Math.sin(ang + 0.42) * 54);
      ctx.stroke();
      ctx.lineWidth = 4.0;
    }
    // Layered veined delicate ovate leaves with airy negative space
    for (let i = 0; i < 165; i++) {
      const r = 10 + Math.sqrt(seededRand(i * 4.1)) * 102;
      const a = seededRand(i * 6.7) * Math.PI * 2;
      const lx = 128 + Math.cos(a) * r * 0.96;
      const ly = 120 + Math.sin(a) * r * 0.86;
      const lw = 7.2 + seededRand(i * 2.3) * 8.5;
      const lh = 3.8 + seededRand(i * 9.1) * 4.4;
      const rot = a + (seededRand(i * 3.3) - 0.5) * 0.9;

      const shade = ly < 78 ? pal.tip : ly < 134 ? pal.light : i % 3 === 0 ? pal.dark : pal.mid;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(-lw, 0);
      ctx.quadraticCurveTo(-lw * 0.15, -lh * 1.25, lw, 0);
      ctx.quadraticCurveTo(-lw * 0.15, lh * 1.25, -lw, 0);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,248,220,0.16)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-lw * 0.76, 0);
      ctx.lineTo(lw * 0.78, 0);
      ctx.stroke();
      ctx.restore();
    }
  } else if (kind === "oakCluster" || kind === "bushSpray") {
    // Crisp centered sunlit oak/woodland shrub leaf rosette fallback prior to photo decode
    const count = kind === "bushSpray" ? 235 : 210;
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(seededRand(i * 3.17)) * (kind === "bushSpray" ? 104 : 108);
      const a = seededRand(i * 7.43) * Math.PI * 2;
      const lx = 128 + Math.cos(a) * r;
      const ly = (kind === "bushSpray" ? 134 : 128) + Math.sin(a) * r * (kind === "bushSpray" ? 0.88 : 1);
      const lw = 8.5 + seededRand(i * 2.13) * 8.0;
      const lh = 4.8 + seededRand(i * 5.71) * 4.5;
      const rot = a + (seededRand(i * 4.19) - 0.5) * 1.1;
      const shade = r < 42 ? pal.dark : ly < 110 ? pal.tip : i % 3 === 0 ? pal.mid : pal.light;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Crisp fine conifer pine-needle sprig fan
    ctx.strokeStyle = "#563b29";
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(128, 244);
    ctx.lineTo(128, 24);
    ctx.stroke();

    for (let i = 0; i < 240; i++) {
      const t = i / 240;
      const sy = 238 - t * 208;
      const spread = (1 - t * 0.56) * 112;
      const side = i % 2 === 0 ? -1 : 1;
      const ex = 128 + side * (16 + seededRand(i * 3.7) * spread);
      const ey = sy - 16 - seededRand(i * 8.1) * 32;
      ctx.strokeStyle = t > 0.68 ? pal.tip : t > 0.36 ? pal.light : i % 3 === 0 ? pal.dark : pal.mid;
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(128, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }

  ctx.restore();
  const tex = reg.trackTexture(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;

  const photoMap: Record<typeof kind, string> = {
    leafSpray: WORDQUEST_PHOTO_URLS.treeFoliage,
    pineSpray: WORDQUEST_PHOTO_URLS.spruceCluster,
    grassFern: WORDQUEST_PHOTO_URLS.tallGrass,
    cloverFern: WORDQUEST_PHOTO_URLS.wildflowerClover,
    oakCluster: WORDQUEST_PHOTO_URLS.oakCluster,
    bushSpray: WORDQUEST_PHOTO_URLS.woodlandBush,
  };
  enhanceBotanicalCutoutFromPhoto({
    photoUrl: photoMap[kind],
    canvas,
    tex,
    variant: tintVariant,
  });
  return tex;
}

/**
 * Natural weathered river-worn stepping stone (organic flattened boulder embedded cleanly into soil).
 */
function createNaturalSteppingStoneGeo(reg: CinemaDisposableRegistry, seed = 2.1): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(0.56, 28, 18));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const n1 = Math.sin(ang * 3 + seed) * 0.14 + Math.cos(ang * 5 - seed * 1.3) * 0.08;
    x *= 1.05 + n1;
    z *= 0.88 - n1 * 0.5;
    // Gently flattened weathered top surface
    y *= y > 0 ? 0.24 : 0.34;
    if (y > 0.06) {
      y = 0.06 + (y - 0.06) * 0.38;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth beveled wooden deck plank for bridges (rounded timber edges, never raw polygons).
 */
function createWoodenBridgePlankGeo(reg: CinemaDisposableRegistry): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const hw = 0.46;
  const hh = 0.34;
  const r = 0.06;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const geo = reg.trackGeometry(
    new THREE.ExtrudeGeometry(s, {
      depth: 0.1,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    }),
  );
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * High-subdivision natural geological boulder with layered crags & vertex-colored moss cap.
 */
function createRealisticRockGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
  seed: number,
  rockColorHex = "#ced4db",
  mossColorHex = "#6c9648",
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.IcosahedronGeometry(radius, 3));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n1 = Math.sin(vx * 2.4 + seed) * Math.cos(vz * 2.1 - seed * 0.7) * 0.21;
    const n2 = Math.sin(vy * 3.9 + vx * 2.1 + seed * 1.4) * 0.12;
    const strata = Math.sin(vy * 5.8 + vx * 1.5 + seed) * 0.055;
    const ridge = Math.abs(Math.cos(vx * 3.2 - vz * 2.8 + seed)) * 0.06;
    const factor = 0.86 + n1 + n2 + strata + ridge;
    pos.setXYZ(i, vx * factor, vy * factor * 0.72, vz * factor);
  }
  geo.computeVertexNormals();

  const norms = geo.attributes["normal"] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cRock = new THREE.Color(rockColorHex);
  const cMoss = new THREE.Color(mossColorHex);
  const cDeepMoss = new THREE.Color("#3b5d24");
  const cShade = cRock.clone().multiplyScalar(0.84);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = norms.getY(i);
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const mossNoise = 0.5 + 0.5 * Math.sin(vx * 3.4 + vz * 2.9 + seed);
    const mossMix = THREE.MathUtils.smoothstep(ny, 0.28, 0.78) * (0.45 + 0.55 * mossNoise);
    tmp.copy(cShade).lerp(cRock, THREE.MathUtils.clamp((ny + 0.65) * 0.78, 0, 1));
    tmp.lerp(mossNoise > 0.52 ? cMoss : cDeepMoss, mossMix * 0.78);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Multi-angled cupped botanical grass/fern tuft geometry (non-X-crossing curved fanning sheets
 * with subtle root AO darkening so bases blend naturally into mossy turf and stone borders).
 */
function createFernGrassClusterGeo(
  reg: DisposableRegistry,
  halfWidth = 0.5,
  height = 0.76,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const planes = 4;

  const cBase = new THREE.Color("#738f59");
  const cMid = new THREE.Color("#dbe9c6");
  const cTop = new THREE.Color("#ffffff");

  for (let p = 0; p < planes; p++) {
    const yaw = (p / planes) * Math.PI + (p % 2) * 0.31;
    const w = halfWidth * (p % 2 === 0 ? 1.0 : 0.86);
    const h = height * (p % 2 === 0 ? 1.0 : 0.84);
    const dx = Math.cos(yaw) * w;
    const dz = Math.sin(yaw) * w;
    const nx = -Math.sin(yaw);
    const nz = Math.cos(yaw);
    // Offset radially slightly from origin so sheets form a lush natural rosette cup rather than an X-axis spike
    const offR = 0.055;
    const ox = nx * offR;
    const oz = nz * offR;
    const curveDrop = 0.14;

    const base = positions.length / 3;
    positions.push(ox - dx, -0.02, oz - dz, ox + dx, -0.02, oz + dz);
    uvs.push(0, 0, 1, 0);
    colors.push(cBase.r, cBase.g, cBase.b, cBase.r, cBase.g, cBase.b);

    positions.push(
      ox - dx * 1.04 + nx * curveDrop * 0.72,
      h * 0.52,
      oz - dz * 1.04 + nz * curveDrop * 0.72,
      ox + dx * 1.04 + nx * curveDrop * 0.72,
      h * 0.52,
      oz + dz * 1.04 + nz * curveDrop * 0.72,
    );
    uvs.push(0, 0.52, 1, 0.52);
    colors.push(cMid.r, cMid.g, cMid.b, cMid.r, cMid.g, cMid.b);

    positions.push(
      ox - dx * 1.12 + nx * curveDrop * 2.15,
      h,
      oz - dz * 1.12 + nz * curveDrop * 2.15,
      ox + dx * 1.12 + nx * curveDrop * 2.15,
      h,
      oz + dz * 1.12 + nz * curveDrop * 2.15,
    );
    uvs.push(0, 1, 1, 1);
    colors.push(cTop.r, cTop.g, cTop.b, cTop.r, cTop.g, cTop.b);

    indices.push(
      base,
      base + 1,
      base + 3,
      base,
      base + 3,
      base + 2,
      base + 2,
      base + 3,
      base + 5,
      base + 2,
      base + 5,
      base + 4,
    );
  }

  const geo = reg.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slender tall branching meadow wildflower spray (3 arching stems + delicate umbel florets matching photo refs).
 */
function createWildflowerGeo(reg: CinemaDisposableRegistry): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  const cStemBase = new THREE.Color("#2f5922");
  const cStemTop = new THREE.Color("#5c8d3e");
  const cCenter = new THREE.Color("#fde68a");
  const cPetal = new THREE.Color("#ffffff");

  const stemSpecs = [
    { leanX: -0.095, leanZ: 0.04, h: 0.44, yaw: 0.2 },
    { leanX: 0.085, leanZ: -0.055, h: 0.54, yaw: 2.3 },
    { leanX: 0.015, leanZ: 0.09, h: 0.38, yaw: 4.1 },
  ];

  for (let s = 0; s < stemSpecs.length; s++) {
    const sp = stemSpecs[s]!;
    const segs = 4;
    const sw = 0.008;
    const nx = -Math.sin(sp.yaw);
    const nz = Math.cos(sp.yaw);
    const stemStart = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const arch = t * t;
      const cx = sp.leanX * arch;
      const cz = sp.leanZ * arch;
      const cy = t * sp.h;
      const w = sw * (1 - t * 0.45);
      const col = cStemBase.clone().lerp(cStemTop, t);
      positions.push(cx - nx * w, cy, cz - nz * w, cx + nx * w, cy, cz + nz * w);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
    }
    for (let i = 0; i < segs; i++) {
      const r0 = stemStart + i * 2;
      indices.push(r0, r0 + 1, r0 + 3, r0, r0 + 3, r0 + 2);
    }

    // Dainty 3-floret umbel cluster crowning each slender stem
    const floretOffsets = [
      { dx: 0, dy: 0.014, dz: 0, rad: 0.032 },
      { dx: 0.038, dy: -0.004, dz: 0.022, rad: 0.025 },
      { dx: -0.034, dy: -0.008, dz: -0.02, rad: 0.024 },
    ];
    for (let f = 0; f < floretOffsets.length; f++) {
      const fo = floretOffsets[f]!;
      const fx = sp.leanX + fo.dx;
      const fy = sp.h + fo.dy;
      const fz = sp.leanZ + fo.dz;
      const petals = 4;
      for (let p = 0; p < petals; p++) {
        const a = (p / petals) * Math.PI * 2 + f * 0.45;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const px = -sin;
        const pz = cos;
        const b = positions.length / 3;

        positions.push(fx + cos * 0.004, fy, fz + sin * 0.004);
        colors.push(cCenter.r, cCenter.g, cCenter.b);

        positions.push(fx + cos * fo.rad * 0.62 + px * fo.rad * 0.34, fy + 0.007, fz + sin * fo.rad * 0.62 + pz * fo.rad * 0.34);
        colors.push(cPetal.r, cPetal.g, cPetal.b);

        positions.push(fx + cos * fo.rad * 0.62 - px * fo.rad * 0.34, fy + 0.007, fz + sin * fo.rad * 0.62 - pz * fo.rad * 0.34);
        colors.push(cPetal.r, cPetal.g, cPetal.b);

        positions.push(fx + cos * fo.rad, fy + 0.002, fz + sin * fo.rad);
        colors.push(cPetal.r, cPetal.g, cPetal.b);

        indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
      }
    }
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createFallenLeafGeo(reg: CinemaDisposableRegistry): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.14);
  s.quadraticCurveTo(0.11, -0.05, 0.09, 0.06);
  s.quadraticCurveTo(0.04, 0.14, 0, 0.18);
  s.quadraticCurveTo(-0.04, 0.14, -0.09, 0.06);
  s.quadraticCurveTo(-0.11, -0.05, 0, -0.14);
  const geo = reg.trackGeometry(new THREE.ShapeGeometry(s, 4));
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Organic gnarled tree trunk with seamless buttress root flares modulated directly into
 * the lower trunk vertices (zero ConeGeometry root spikes!).
 */
function createFlaredTrunkGeo(
  reg: CinemaDisposableRegistry,
  baseR: number,
  topR: number,
  height: number,
  seed = 1.0,
): THREE.BufferGeometry {
  const radialSegs = 20;
  const hSegs = 14;
  const geo = reg.trackGeometry(new THREE.CylinderGeometry(topR, baseR, height, radialSegs, hSegs, false));
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes["position"] as THREE.BufferAttribute;

  const cMoss = new THREE.Color("#5a763a");
  const cMidBark = new THREE.Color("#ded5ca");
  const cBark = new THREE.Color("#ffffff");
  const tmpColor = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = THREE.MathUtils.clamp(vy / Math.max(0.01, height), 0, 1);
    const ang = Math.atan2(vz, vx);
    const r = Math.hypot(vx, vz);

    // Natural organic S-lean & gentle gnarl along the trunk
    const leanX = (Math.sin(t * Math.PI * 0.85 + seed) * 0.52 + Math.sin(t * Math.PI * 1.9 + seed * 1.7) * 0.14) * baseR;
    const leanZ = (Math.cos(t * Math.PI * 0.72 + seed * 1.4) * 0.4 + Math.cos(t * Math.PI * 1.7 + seed * 0.9) * 0.12) * baseR;
    if (r > 0.001) {
      const rootFlare = 1 + 0.84 * Math.pow(1 - t, 2.25) * (0.48 + 0.52 * Math.cos(ang * 5 + seed + t * 1.3));
      const barkRib = 1 + 0.11 * Math.sin(ang * 7 + t * 6.2 + seed) + 0.05 * Math.cos(ang * 11 - t * 4.5);
      const collarSwell = t > 0.48 && t < 0.78 ? 1 + 0.1 * Math.sin(((t - 0.48) / 0.3) * Math.PI) : 1;
      const nextR = r * rootFlare * barkRib * collarSwell;
      pos.setX(i, (vx / r) * nextR + leanX);
      pos.setZ(i, (vz / r) * nextR + leanZ);
    } else {
      pos.setX(i, vx + leanX);
      pos.setZ(i, vz + leanZ);
    }

    const mossMix = THREE.MathUtils.smoothstep(vy, 0.06, 0.95 + 0.28 * Math.sin(ang * 4 + seed));
    tmpColor.copy(cMoss).lerp(cMidBark, Math.min(1, mossMix * 1.25));
    tmpColor.lerp(cBark, THREE.MathUtils.smoothstep(t, 0.25, 0.7));
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Natural meadow tall-grass clump (15 slender 5-segment arching blades, 0.38m–0.94m tall,
 * plus delicate seed-head panicles on 3 tall stalks) with soil-AO roots & wind/parting shading.
 */
function createTallGrassClumpGeo(
  reg: CinemaDisposableRegistry,
  tintVariant: "green" | "teal" | "lavender" | "frost" = "green",
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pal =
    tintVariant === "lavender"
      ? { root: "#261b3d", mid: "#5c428f", tip: "#c4b5fd", seed: "#e9d5ff" }
      : tintVariant === "teal"
        ? { root: "#0e2e26", mid: "#23785f", tip: "#6ee7b7", seed: "#a7f3d0" }
        : tintVariant === "frost"
          ? { root: "#1e3038", mid: "#4c727c", tip: "#bae6fd", seed: "#e0f2fe" }
          : { root: "#1b2e13", mid: "#42682a", tip: "#88aa4d", seed: "#c7ba75" };
  const cRoot = new THREE.Color(pal.root);
  const cMid = new THREE.Color(pal.mid);
  const cTip = new THREE.Color(pal.tip);
  const cSeed = new THREE.Color(pal.seed);
  const tmp = new THREE.Color();

  const blades = 19;
  const segs = 5;
  for (let b = 0; b < blades; b++) {
    const yaw = (b / blades) * Math.PI * 2 + seededRand(b * 3.9) * 0.42;
    const radOff = 0.02 + seededRand(b * 2.1) * 0.22;
    const ox = Math.cos(yaw) * radOff;
    const oz = Math.sin(yaw) * radOff;
    const hasSeed = b % 6 === 0;
    const h = hasSeed ? 0.84 + seededRand(b * 7.3) * 0.18 : 0.4 + seededRand(b * 7.3) * 0.52;
    const baseHalfW = 0.017 + seededRand(b * 1.7) * 0.008;
    const leanOut = 0.14 + seededRand(b * 5.3) * 0.26;
    const dirX = Math.cos(yaw);
    const dirZ = Math.sin(yaw);
    const sideX = -dirZ;
    const sideZ = dirX;

    const baseIdx = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      // Gentle natural gravity arch near tip
      const y = t * h - Math.max(0, t - 0.6) * 0.06;
      const arch = t * t * leanOut;
      const cx = ox + dirX * arch;
      const cz = oz + dirZ * arch;

      tmp.copy(cRoot);
      if (t < 0.52) {
        tmp.lerp(cMid, t / 0.52);
      } else {
        tmp.copy(cMid).lerp(hasSeed && t > 0.78 ? cSeed : cTip, (t - 0.52) / 0.48);
      }

      if (s === segs) {
        positions.push(cx, y, cz);
        colors.push(tmp.r, tmp.g, tmp.b);
      } else {
        const seedPlume = hasSeed && s === segs - 1 ? 1.8 : 1.0;
        const hw = baseHalfW * (1 - t * 0.86) * seedPlume;
        positions.push(cx - sideX * hw, y, cz - sideZ * hw);
        colors.push(tmp.r, tmp.g, tmp.b);
        positions.push(cx + sideX * hw, y, cz + sideZ * hw);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    for (let s = 0; s < segs - 1; s++) {
      const r0 = baseIdx + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    }
    const lastRow = baseIdx + (segs - 1) * 2;
    const tipIdx = lastRow + 2;
    indices.push(lastRow, lastRow + 1, tipIdx);
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Low natural border turf clump (12 fine arching blades, 0.18m–0.32m tall)
 * bridging neatly between stone paths and taller meadow grass.
 */
function createShortTurfClumpGeo(
  reg: CinemaDisposableRegistry,
  tintVariant: "green" | "teal" | "lavender" | "frost" = "green",
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pal =
    tintVariant === "lavender"
      ? { root: "#24193a", mid: "#583d8a", tip: "#baa5f7" }
      : tintVariant === "teal"
        ? { root: "#0c2b23", mid: "#21715a", tip: "#66dfb2" }
        : tintVariant === "frost"
          ? { root: "#1d2e36", mid: "#476c76", tip: "#b2e0fa" }
          : { root: "#1a2f12", mid: "#416c28", tip: "#80a846" };
  const cRoot = new THREE.Color(pal.root);
  const cMid = new THREE.Color(pal.mid);
  const cTip = new THREE.Color(pal.tip);
  const tmp = new THREE.Color();

  const blades = 12;
  const segs = 3;
  for (let b = 0; b < blades; b++) {
    const yaw = (b / blades) * Math.PI * 2 + seededRand(b * 4.3) * 0.5;
    const radOff = 0.02 + seededRand(b * 3.1) * 0.14;
    const ox = Math.cos(yaw) * radOff;
    const oz = Math.sin(yaw) * radOff;
    const h = 0.18 + seededRand(b * 5.9) * 0.14;
    const baseHalfW = 0.014 + seededRand(b * 2.1) * 0.005;
    const leanOut = 0.09 + seededRand(b * 6.7) * 0.13;
    const dirX = Math.cos(yaw);
    const dirZ = Math.sin(yaw);
    const sideX = -dirZ;
    const sideZ = dirX;

    const baseIdx = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const y = t * h;
      const arch = t * t * leanOut;
      const cx = ox + dirX * arch;
      const cz = oz + dirZ * arch;
      tmp.copy(cRoot);
      if (t < 0.5) {
        tmp.lerp(cMid, t * 2);
      } else {
        tmp.copy(cMid).lerp(cTip, (t - 0.5) * 2);
      }
      if (s === segs) {
        positions.push(cx, y, cz);
        colors.push(tmp.r, tmp.g, tmp.b);
      } else {
        const hw = baseHalfW * (1 - t * 0.85);
        positions.push(cx - sideX * hw, y, cz - sideZ * hw);
        colors.push(tmp.r, tmp.g, tmp.b);
        positions.push(cx + sideX * hw, y, cz + sideZ * hw);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let s = 0; s < segs - 1; s++) {
      const r0 = baseIdx + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    }
    const lastRow = baseIdx + (segs - 1) * 2;
    indices.push(lastRow, lastRow + 1, lastRow + 2);
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Riverside reed / cattail clump (tall slender arching aquatic blades + dark seed spikes).
 */
function createReedClumpGeo(reg: CinemaDisposableRegistry): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cStemBase = new THREE.Color("#1f4222");
  const cStemTip = new THREE.Color("#6b9e42");
  const cCattail = new THREE.Color("#4a2c18");
  const tmp = new THREE.Color();

  for (let b = 0; b < 7; b++) {
    const yaw = (b / 7) * Math.PI * 2 + seededRand(b * 4.1) * 0.4;
    const rad = 0.03 + seededRand(b * 2.7) * 0.16;
    const ox = Math.cos(yaw) * rad;
    const oz = Math.sin(yaw) * rad;
    const h = 0.92 + seededRand(b * 6.3) * 0.48;
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const sx = -dz;
    const sz = dx;
    const lean = 0.1 + seededRand(b * 8.9) * 0.18;
    const segs = 4;
    const baseIdx = positions.length / 3;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const y = t * h;
      const arch = t * t * lean;
      const cx = ox + dx * arch;
      const cz = oz + dz * arch;
      const isSpike = b < 2 && t >= 0.65 && t <= 0.92;
      tmp.copy(isSpike ? cCattail : cStemBase).lerp(isSpike ? cCattail : cStemTip, t);
      if (s === segs) {
        positions.push(cx, y, cz);
        colors.push(tmp.r, tmp.g, tmp.b);
      } else {
        const hw = isSpike ? 0.038 : 0.026 * (1 - t * 0.78);
        positions.push(cx - sx * hw, y, cz - sz * hw);
        colors.push(tmp.r, tmp.g, tmp.b);
        positions.push(cx + sx * hw, y, cz + sz * hw);
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let s = 0; s < segs - 1; s++) {
      const r0 = baseIdx + s * 2;
      const r1 = r0 + 2;
      indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    }
    const lastRow = baseIdx + (segs - 1) * 2;
    indices.push(lastRow, lastRow + 1, lastRow + 2);
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted volumetric billowing foliage lobe (replaces smooth rock-blobs on living trees & bushes).
 */
/**
 * Compact, deeply shaded interior foliage core nested deep inside branch forks so tree crowns
 * retain dark organic shadow depth behind sunlit outer leaf boughs.
 */
function createOakCrownCoreGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.IcosahedronGeometry(radius, 3));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cBottom = new THREE.Color("#142610");
  const cMid = new THREE.Color("#25471a");
  const cTop = new THREE.Color("#48752a");
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const len = Math.max(0.001, Math.hypot(vx, vy, vz));
    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;
    const lobe =
      0.78 +
      0.22 * Math.sin(nx * 5.2 + seed) * Math.cos(nz * 4.8 - seed * 0.7) +
      0.14 * Math.cos(ny * 6.4 + nx * 3.1 + seed * 1.4);
    const squashY = ny < 0 ? 0.64 : 0.84;
    pos.setXYZ(i, vx * lobe, vy * lobe * squashY, vz * lobe);

    const sunBias = THREE.MathUtils.clamp((ny + 1) * 0.5, 0, 1);
    tmp.copy(cBottom).lerp(cMid, THREE.MathUtils.smoothstep(sunBias, 0.14, 0.58));
    tmp.lerp(cTop, THREE.MathUtils.smoothstep(sunBias, 0.55, 0.96));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Shingled 3-frond cupped botanical bough cluster (non-intersecting offset domed leaf fans
 * facing outward along +Z with smooth spherical normals and twig-base ambient occlusion).
 * Replaces rigid 4-plane X-crossed cards so crowns read as natural layered leaf sprays from any angle.
 */
function createCuppedLeafBoughGeo(
  reg: CinemaDisposableRegistry,
  size: number,
  shadowCore = false,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const grid = 5;
  const fronds = [
    { yaw: 0.0, pitch: -0.24, ox: 0.0, oy: 0.04 * size, oz: 0.09 * size, sc: 1.0 },
    { yaw: -0.54, pitch: -0.38, ox: -0.22 * size, oy: -0.04 * size, oz: -0.04 * size, sc: 0.84 },
    { yaw: 0.54, pitch: -0.18, ox: 0.22 * size, oy: 0.09 * size, oz: -0.05 * size, sc: 0.86 },
    { yaw: 0.14, pitch: -0.68, ox: 0.02 * size, oy: 0.2 * size, oz: -0.02 * size, sc: 0.78 },
  ];
  const cStem = new THREE.Color(shadowCore ? "#334f1e" : "#4e752a");
  const cMid = new THREE.Color(shadowCore ? "#6a913e" : "#afd16e");
  const cTip = new THREE.Color(shadowCore ? "#9cbd66" : "#ffffff");
  const tmp = new THREE.Color();
  const rowStride = grid + 1;
  const nVec = new THREE.Vector3();

  for (let f = 0; f < fronds.length; f++) {
    const fr = fronds[f]!;
    const cosY = Math.cos(fr.yaw);
    const sinY = Math.sin(fr.yaw);
    const cosX = Math.cos(fr.pitch);
    const sinX = Math.sin(fr.pitch);
    const spread = size * fr.sc;
    const baseVertex = positions.length / 3;

    for (let iy = 0; iy <= grid; iy++) {
      const v = iy / grid;
      const py = (v - 0.42) * spread;
      for (let ix = 0; ix <= grid; ix++) {
        const u = ix / grid;
        const px = (u - 0.5) * spread;
        const dist = Math.min(1, Math.hypot(px, py - 0.06 * spread) / (spread * 0.58));
        // Natural umbrella camber + gentle organic leaf-spray flutter wave
        const pz = (1.0 - dist * dist * 1.35) * spread * 0.24 + Math.sin((u + v) * Math.PI * 2 + f) * spread * 0.028;

        const y1 = py * cosX - pz * sinX;
        const z1 = py * sinX + pz * cosX;
        const x2 = px * cosY + z1 * sinY + fr.ox;
        const y2 = y1 + fr.oy;
        const z2 = -px * sinY + z1 * cosY + fr.oz;

        positions.push(x2, y2, z2);
        uvs.push(u, v);

        nVec.set(x2 * 0.62, y2 + spread * 0.55, z2 + spread * 0.52).normalize();
        normals.push(nVec.x, nVec.y, nVec.z);

        const tipT = THREE.MathUtils.clamp(v * 0.7 + (1 - dist) * 0.24 + (f === 3 ? 0.14 : 0), 0, 1);
        tmp.copy(cStem).lerp(cMid, THREE.MathUtils.smoothstep(tipT, 0.04, 0.5));
        tmp.lerp(cTip, THREE.MathUtils.smoothstep(tipT, 0.46, 0.94));
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    for (let iy = 0; iy < grid; iy++) {
      for (let ix = 0; ix < grid; ix++) {
        const a = baseVertex + iy * rowStride + ix;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Anchored 3D cambered spruce/pine conifer bough radiating along +Z from `(0, 0, 0)` with
 * a sculpted main frond, two shingled lateral needle sub-fronds, and an upper sunlit needle crest.
 */
function createSculptedPineFrondGeo(
  reg: CinemaDisposableRegistry,
  width: number,
  length: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const grid = 4;
  const fronds = [
    { yaw: 0.0, dropOffset: 0.02 * length, roll: 0.0, scW: 1.0, scL: 1.0 },
    { yaw: -0.28, dropOffset: -0.05 * length, roll: -0.16, scW: 0.78, scL: 0.88 },
    { yaw: 0.28, dropOffset: -0.05 * length, roll: 0.16, scW: 0.78, scL: 0.88 },
    { yaw: 0.05, dropOffset: 0.14 * length, roll: 0.08, scW: 0.72, scL: 0.82 },
  ];
  const cStem = new THREE.Color("#274420");
  const cMid = new THREE.Color("#527e3a");
  const cTip = new THREE.Color("#ffffff");
  const tmp = new THREE.Color();
  const nVec = new THREE.Vector3();

  for (let p = 0; p < fronds.length; p++) {
    const fr = fronds[p]!;
    const cosY = Math.cos(fr.yaw);
    const sinY = Math.sin(fr.yaw);
    const cosR = Math.cos(fr.roll);
    const sinR = Math.sin(fr.roll);
    const baseVertex = positions.length / 3;

    for (let iv = 0; iv <= grid; iv++) {
      const v = iv / grid;
      const pz0 = v * length * fr.scL;
      const droopY =
        fr.dropOffset * v +
        (-0.24 * length * v * v + 0.1 * length * Math.sin(v * Math.PI));
      tmp.copy(cStem).lerp(cMid, THREE.MathUtils.smoothstep(v, 0.05, 0.52));
      tmp.lerp(cTip, THREE.MathUtils.smoothstep(v, 0.42, 0.92));

      for (let iu = 0; iu <= grid; iu++) {
        const u = iu / grid;
        const px0 = (u - 0.5) * width * fr.scW;
        const lateralCup = -Math.abs(u - 0.5) * 0.14 * length * v;
        const pxR = px0 * cosR;
        const pyR = droopY + lateralCup + px0 * sinR;

        const wx = pxR * cosY + pz0 * sinY;
        const wz = -pxR * sinY + pz0 * cosY;

        positions.push(wx, pyR, wz);
        uvs.push(u, v);
        colors.push(tmp.r, tmp.g, tmp.b);

        nVec.set(wx * 0.45, 0.78 * length, wz * 0.45 + 0.14).normalize();
        normals.push(nVec.x, nVec.y, nVec.z);
      }
    }

    const rowStride = grid + 1;
    for (let iv = 0; iv < grid; iv++) {
      for (let iu = 0; iu < grid; iu++) {
        const a = baseVertex + iv * rowStride + iu;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * 4-frond radial shingled conifer spire tip anchored at `y=0` up to `y=height`
 * so the pine treetop reads as a lush 3D needle cone from every angle.
 */
function createConiferCrownTipGeo(
  reg: CinemaDisposableRegistry,
  width: number,
  height: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const frondCount = 4;
  const cBase = new THREE.Color("#3a632f");
  const cTop = new THREE.Color("#ffffff");
  const tmp = new THREE.Color();
  const nVec = new THREE.Vector3();
  const grid = 3;

  for (let p = 0; p < frondCount; p++) {
    const yaw = (p / frondCount) * Math.PI * 2 + 0.25;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const base = positions.length / 3;

    for (let iv = 0; iv <= grid; iv++) {
      const v = iv / grid;
      const py = v * height;
      const outR = (1 - v) * width * 0.22 + 0.04;
      const frondW = width * (1 - v * 0.45);
      tmp.copy(cBase).lerp(cTop, THREE.MathUtils.smoothstep(v, 0.1, 0.9));

      for (let iu = 0; iu <= grid; iu++) {
        const u = iu / grid;
        const lx = (u - 0.5) * frondW;
        const lz = outR - Math.abs(u - 0.5) * 0.12 * width;
        const wx = lx * cosY + lz * sinY;
        const wz = -lx * sinY + lz * cosY;

        positions.push(wx, py, wz);
        uvs.push(u, v);
        colors.push(tmp.r, tmp.g, tmp.b);

        nVec.set(wx * 0.7 + sinY * 0.4, height * 0.58 + py * 0.25, wz * 0.7 + cosY * 0.4).normalize();
        normals.push(nVec.x, nVec.y, nVec.z);
      }
    }

    const stride = grid + 1;
    for (let iv = 0; iv < grid; iv++) {
      for (let iu = 0; iu < grid; iu++) {
        const a = base + iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function createFloatingIslandUnderbellyGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
): THREE.BufferGeometry {
  const radialSegs = 40;
  const heightSegs = 12;
  const geo = reg.trackGeometry(
    new THREE.CylinderGeometry(radius + 1.6, radius * 0.18, 12.5, radialSegs, heightSegs, false),
  );
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = (vy + 6.25) / 12.5;
    const ang = Math.atan2(vz, vx);
    const r = Math.hypot(vx, vz);
    if (r > 0.01) {
      const crag1 = Math.sin(ang * 5.0 + t * 2.4) * 0.14;
      const crag2 = Math.cos(ang * 9.0 - t * 4.1) * 0.08;
      const ledge = Math.sin(t * Math.PI * 3.0) * 0.06;
      const scaleR = (1.0 + (crag1 + crag2 + ledge) * (1.15 - t * 0.45)) * (0.45 + 0.55 * Math.pow(t, 0.55));
      const nextR = Math.max(0.2, r * scaleR);
      pos.setX(i, (vx / r) * nextR);
      pos.setZ(i, (vz / r) * nextR);
    }
    const stalactiteY = Math.sin(ang * 7.0) * 1.15 * (1.0 - t);
    pos.setY(i, vy + stalactiteY);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedCrystalGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
  height: number,
  seed: number,
): THREE.BufferGeometry {
  const radial = 6;
  const hSegs = 5;
  const geo = reg.trackGeometry(new THREE.CylinderGeometry(radius * 0.46, radius, height, radial, hSegs));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = (vy + height * 0.5) / height;
    const taper = t > 0.68 ? Math.max(0.03, 1.0 - (t - 0.68) / 0.32) : 0.94 + 0.08 * Math.sin(t * Math.PI);
    const shearX = Math.sin(seed + t * 2.1) * radius * 0.1;
    const shearZ = Math.cos(seed * 1.3 + t * 1.8) * radius * 0.1;
    pos.setXYZ(i, vx * taper + shearX, vy, vz * taper + shearZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Carved mossy ancient runestone obelisk for on-path Word Runes (organic bevels, zero crude cones).
 */
function createCarvedRunestoneGeo(reg: CinemaDisposableRegistry, seed: number): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.CylinderGeometry(0.14, 0.22, 0.94, 6, 6));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    const vy = pos.getY(i);
    let vz = pos.getZ(i);
    const t = (vy + 0.47) / 0.94;
    const ang = Math.atan2(vz, vx);
    const chiseled = 0.9 + 0.08 * Math.sin(ang * 4 + seed) + 0.05 * Math.cos(t * 7 + seed);
    const crownTaper = t > 0.82 ? 1 - ((t - 0.82) / 0.18) * 0.62 : 1;
    vx *= chiseled * crownTaper * 1.18;
    vz *= chiseled * crownTaper * 0.58;
    pos.setXYZ(i, vx, vy, vz);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCurvedMushroomStemGeo(
  reg: CinemaDisposableRegistry,
  baseR: number,
  height: number,
  seed: number,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(baseR * 1.35, 0),
    new THREE.Vector2(baseR * 0.92, height * 0.22),
    new THREE.Vector2(baseR * 0.72, height * 0.58),
    new THREE.Vector2(baseR * 0.85, height * 0.92),
    new THREE.Vector2(baseR * 0.65, height),
  ];
  const geo = reg.trackGeometry(new THREE.LatheGeometry(pts, 14));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / Math.max(0.01, height);
    pos.setX(i, pos.getX(i) + Math.sin(t * Math.PI + seed) * baseR * 0.45);
  }
  geo.computeVertexNormals();
  return geo;
}

function createRuffledMushroomCapGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
  seed: number,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = Math.sin(t * Math.PI * 0.62) * radius;
    const y = Math.cos(t * Math.PI * 0.58) * radius * 0.65;
    pts.push(new THREE.Vector2(Math.max(0.01, r), y));
  }
  const geo = reg.trackGeometry(new THREE.LatheGeometry(pts, 20));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const r = Math.hypot(vx, vz) / Math.max(0.01, radius);
    const ruffle = Math.sin(ang * 7.0 + seed) * 0.1 * r * radius;
    pos.setY(i, vy + ruffle);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled rounded wood coffer base (no sharp cube edges).
 */
function createRoundedChestBaseGeo(reg: CinemaDisposableRegistry): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const hw = 0.66;
  const hh = 0.42;
  const r = 0.08;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = reg.trackGeometry(
    new THREE.ExtrudeGeometry(s, {
      depth: 0.58,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.05,
    }),
  );
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function createOrganicSplineGeo(
  reg: CinemaDisposableRegistry,
  points: THREE.Vector3[],
  radii: number[],
  radialSegs = 10,
  tubularSegs = 16,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const scaled = t * (radii.length - 1);
    const ri = Math.min(radii.length - 2, Math.floor(scaled));
    const radius = THREE.MathUtils.lerp(radii[ri]!, radii[ri + 1]!, scaled - ri);
    const center = curve.getPointAt(t);
    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const nx = Math.cos(a) * radius;
      const ny = Math.sin(a) * radius;
      const n = frames.normals[i]!;
      const b = frames.binormals[i]!;
      positions.push(
        center.x + n.x * nx + b.x * ny,
        center.y + n.y * nx + b.y * ny,
        center.z + n.z * nx + b.z * ny,
      );
      uvs.push((j / radialSegs) * 1.4, t * 2.2);
    }
  }
  // Outward CCW winding: (a, d, b) and (b, d, c) so surface normals point OUTWARD!
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  // Closed watertight endcaps at t=0 and t=1
  const startCenterIdx = positions.length / 3;
  const startPt = curve.getPointAt(0);
  positions.push(startPt.x, startPt.y, startPt.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(startCenterIdx, j, j + 1);
  }

  const endCenterIdx = positions.length / 3;
  const endPt = curve.getPointAt(1);
  positions.push(endPt.x, endPt.y, endPt.z);
  uvs.push(0.5, 1);
  const lastRow = tubularSegs * (radialSegs + 1);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(endCenterIdx, lastRow + j + 1, lastRow + j);
  }

  const cMoss = new THREE.Color("#788f54");
  const cBark = new THREE.Color("#ffffff");
  const tmpC = new THREE.Color();
  const vertCount = positions.length / 3;
  const colors = new Float32Array(vertCount * 3);
  for (let i = 0; i < vertCount; i++) {
    const py = positions[i * 3 + 1]!;
    const mix = THREE.MathUtils.smoothstep(py, 0.02, 0.52);
    tmpC.copy(cMoss).lerp(cBark, mix);
    colors[i * 3] = tmpC.r;
    colors[i * 3 + 1] = tmpC.g;
    colors[i * 3 + 2] = tmpC.b;
  }

  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function setCastAndReceive(
  obj: THREE.Object3D,
  cast = true,
  receive = true,
  foliageDepthMap?: Map<THREE.Material, THREE.MeshDepthMaterial>,
): void {
  obj.traverse((ch) => {
    if ((ch as THREE.Mesh).isMesh) {
      const mesh = ch as THREE.Mesh;
      const mat = mesh.material as THREE.Material | undefined;
      if (mat && "alphaTest" in mat && (mat as THREE.MeshStandardMaterial).alphaTest > 0) {
        const depthMat = foliageDepthMap?.get(mat);
        if (cast && depthMat) {
          mesh.customDepthMaterial = depthMat;
          mesh.castShadow = true;
        } else {
          mesh.castShadow = false;
        }
        mesh.receiveShadow = receive;
      } else {
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
      }
    }
  });
}

export interface CinemaWorldHandles {
  config: CinemaIslandSceneConfig;
  keyLight: THREE.DirectionalLight;
  backdropMesh: THREE.Mesh;
  backdropUniforms: {
    uMap: { value: THREE.Texture };
    uTime: { value: number };
    uParallax: { value: THREE.Vector2 };
    uUvCrop: { value: THREE.Vector4 };
    uRimTint: { value: THREE.Color };
    uSunIntensity: { value: number };
    uIsEquirect: { value: number };
    uSkyTop: { value: THREE.Color };
    uSkyHorizon: { value: THREE.Color };
  };
  sceneryProps: Array<{
    group: THREE.Group;
    phase: number;
    swayAmp: number;
  }>;
  cloudDriftMeshes: Array<{
    obj: THREE.Object3D;
    baseX: number;
    baseZ: number;
    speed: number;
    phase: number;
  }>;
  waterMeshes: Array<{ mesh: THREE.Mesh; texture: THREE.CanvasTexture; isLava: boolean; usesShader?: boolean }>;
  bridgeGroups: Map<string, { group: THREE.Group; locked: boolean }>;
  sunbeams: THREE.Mesh[];
  lexiRig: ExplorerFox3DRig;
  swapHeroFox: (heroId: FoxHeroId) => void;
  collectibleSprites: Map<string, { group: THREE.Group; baseY: number; spinSpeed: number }>;
  chestActors: Map<
    string,
    {
      root: THREE.Group;
      lidPivot: THREE.Group;
      beamMesh: THREE.Mesh;
      innerGlow: THREE.Mesh;
      openAmount: number;
    }
  >;
  gateActors: Map<
    string,
    {
      root: THREE.Group;
      barrierMesh: THREE.Mesh;
      keystoneMat: THREE.MeshStandardMaterial;
    }
  >;
  npcActors: Map<string, GuardianFox3DRig>;
  wordRuneActors: Map<
    string,
    {
      root: THREE.Group;
      runeStone: THREE.Mesh;
      haloMesh: THREE.Mesh;
      badgeMesh: THREE.Mesh;
      auraSprite: THREE.Sprite;
      difficulty: "easy" | "medium" | "hard";
      baseY: number;
      runeMat: THREE.MeshStandardMaterial;
      badgeSolved: boolean;
      badgeLocked: boolean;
      rune: WordRuneSpec;
    }
  >;
  enemyActors: Map<
    string,
    {
      root: THREE.Group;
      coreMesh: THREE.Mesh;
      ringGroup: THREE.Group;
      coreMat: THREE.MeshStandardMaterial;
      kind: string;
    }
  >;
  bossActor: {
    root: THREE.Group;
    bodyPivot: THREE.Group;
    headPivot: THREE.Group;
    wingL: THREE.Group;
    wingR: THREE.Group;
    tailPivot: THREE.Group;
    telegraphRing: THREE.Mesh;
    bodyMat: THREE.MeshStandardMaterial;
    isDragon: boolean;
  } | null;
  portalGroup: THREE.Group;
  portalVortex: THREE.Mesh;
  portalRing: THREE.Mesh;
  vfxPoints: THREE.Points;
  vfxBasePositions: Float32Array;
  vfxMode: CinemaVfxMode;
  burstSystem: {
    spawnBurst: (x: number, y: number, z: number, count?: number) => void;
    update: (dt: number) => void;
  };
  updateEnvironment: (
    elapsed: number,
    px: number,
    py: number,
    pz: number,
    swimFactor?: number,
  ) => void;
  disposeExtraTextures: () => void;
}

export function buildCinemaWorld(
  scene: THREE.Scene,
  bp: Island3DBlueprint,
  reg: CinemaDisposableRegistry,
  quality: QualityProfile,
  rendererAnisotropy: number,
  heroId: FoxHeroId = "explorer",
): CinemaWorldHandles {
  const cfg = getCinemaIslandConfig(bp.islandId);
  const aniso = Math.max(1, Math.min(rendererAnisotropy || 4, quality.maxAnisotropy || 4));
  const matReg = asMaterialsDisposableReg(reg);
  const extraTextures: THREE.Texture[] = [];

  // ---- 1. CRISP ZERO-HAZE CINEMA OUTDOOR LIGHTING & DEEP SHADOW CONTRAST ----
  const sunTint =
    bp.islandId === "dragons_challenge"
      ? "#ffaa66"
      : bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
        ? "#e0e7ff"
        : bp.islandId === "legendary_island" || bp.islandId === "celestial_nexus"
          ? "#fde68a"
          : "#fff3d6";

  const hemiSky =
    bp.islandId === "forest_of_words" ||
    bp.islandId === "welcome_island" ||
    bp.islandId === "emerald_sanctuary"
      ? "#cceeff"
      : cfg.skyTop;
  const hemiGround =
    bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
      ? "#4a5d75"
      : bp.islandId === "dragons_challenge"
        ? "#6b2f16"
        : "#638446";
  const hemiLight = new THREE.HemisphereLight(hemiSky, hemiGround, 0.94);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(sunTint, 2.46);
  keyLight.position.set(18, 28, 16);
  keyLight.castShadow = quality.shadowsEnabled;
  keyLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  const sc = 17;
  keyLight.shadow.camera.left = -sc;
  keyLight.shadow.camera.right = sc;
  keyLight.shadow.camera.top = sc;
  keyLight.shadow.camera.bottom = -sc;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 78;
  keyLight.shadow.bias = -0.00018;
  keyLight.shadow.normalBias = 0.012;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Soft warm bounce light lifting muzzle/cheek fur & paw shadows in close-ups
  const fillBounce = new THREE.DirectionalLight("#fff1d6", 0.42);
  fillBounce.position.set(-7, 4.5, 14);
  scene.add(fillBounce);

  const rimLight = new THREE.DirectionalLight(cfg.rimTint, 0.78);
  rimLight.position.set(-16, 12, -22);
  scene.add(rimLight);

  // ---- 2. CRISP PANORAMA SKY DOME (ZERO milky horizon haze wash) ----
  const placeholderCanvas = document.createElement("canvas");
  placeholderCanvas.width = 64;
  placeholderCanvas.height = 64;
  const pCtx = placeholderCanvas.getContext("2d")!;
  const pGrad = pCtx.createLinearGradient(0, 0, 0, 64);
  pGrad.addColorStop(0, cfg.skyTop);
  pGrad.addColorStop(1, cfg.skyHorizon);
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  const initialBackdropTex = reg.trackTexture(new THREE.CanvasTexture(placeholderCanvas));
  initialBackdropTex.colorSpace = THREE.SRGBColorSpace;

  const backdropUniforms = {
    uMap: { value: initialBackdropTex as THREE.Texture },
    uTime: { value: 0 },
    uParallax: { value: new THREE.Vector2(0, 0) },
    uUvCrop: {
      value: new THREE.Vector4(cfg.uvCrop[0], cfg.uvCrop[1], cfg.uvCrop[2], cfg.uvCrop[3]),
    },
    uRimTint: { value: new THREE.Color(cfg.rimTint) },
    uSunIntensity: { value: cfg.vfxMode === "lava_embers" ? 0.16 : 0.08 },
    uIsEquirect: { value: cfg.isEquirectangular ? 1.0 : 0.0 },
    uSkyTop: { value: new THREE.Color(cfg.skyTop) },
    uSkyHorizon: { value: new THREE.Color(cfg.skyHorizon) },
  };

  const backdropGeom = reg.trackGeometry(new THREE.SphereGeometry(165, 64, 36));
  const backdropMat = reg.trackMaterial(
    new THREE.ShaderMaterial({
      uniforms: backdropUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform vec2 uParallax;
        uniform vec4 uUvCrop;
        uniform vec3 uRimTint;
        uniform float uSunIntensity;
        uniform float uIsEquirect;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyHorizon;
        varying vec2 vUv;

        void main() {
          float uCoord;
          if (uIsEquirect > 0.5) {
            float uWrap = fract(vUv.x + uParallax.x * 0.008);
            uCoord = mix(uUvCrop.x, uUvCrop.z, uWrap);
          } else {
            // Un-mirrored center of 16:9 vista faces straight ahead (-Z at vUv.x = 0.75 -> uTile = 2.5)
            float uTile = vUv.x * 2.0 + 1.0 + uParallax.x * 0.008;
            uCoord = mix(uUvCrop.x, uUvCrop.z, uTile);
          }
          float vNorm = clamp((vUv.y - 0.25) / 0.54 + uParallax.y * 0.008, 0.0, 1.0);
          float vCoord = mix(uUvCrop.y, uUvCrop.w, vNorm);
          vec2 uvSample = vec2(uCoord, vCoord);
          vec2 texel = vec2(1.0 / 1376.0, 1.0 / 768.0);
          vec3 cCenter = texture2D(uMap, uvSample).rgb;
          vec3 cBlur = 0.25 * (
            texture2D(uMap, uvSample + vec2(texel.x, 0.0)).rgb +
            texture2D(uMap, uvSample - vec2(texel.x, 0.0)).rgb +
            texture2D(uMap, uvSample + vec2(0.0, texel.y)).rgb +
            texture2D(uMap, uvSample - vec2(0.0, texel.y)).rgb
          );
          vec3 sharpRgb = clamp(cCenter + (cCenter - cBlur) * 0.48, 0.0, 1.2);

          // Blend seamlessly into zenith sky color above peaks and horizon tint below island rim
          float zenithFade = smoothstep(0.77, 0.95, vUv.y);
          float horizonFade = 1.0 - smoothstep(0.12, 0.27, vUv.y);
          vec3 skyCol = mix(sharpRgb, uSkyTop, zenithFade);
          skyCol = mix(skyCol, uSkyHorizon * 0.72, horizonFade);

          float shaft = pow(max(0.0, sin(vUv.x * 8.0 + vUv.y * 3.5 - uTime * 0.18)), 6.0);
          vec3 col = skyCol + uRimTint * shaft * uSunIntensity * smoothstep(0.4, 0.85, vUv.y);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const backdropMesh = new THREE.Mesh(backdropGeom, backdropMat);
  backdropMesh.position.set(0, 6, 0);
  scene.add(backdropMesh);

  new THREE.TextureLoader().load(cfg.backdropUrl, (loaded) => {
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.wrapS = cfg.isEquirectangular ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping;
    loaded.wrapT = THREE.ClampToEdgeWrapping;
    loaded.generateMipmaps = true;
    loaded.minFilter = THREE.LinearMipmapLinearFilter;
    loaded.magFilter = THREE.LinearFilter;
    loaded.anisotropy = Math.max(aniso, Math.min(16, rendererAnisotropy || 8));
    extraTextures.push(loaded);
    backdropUniforms.uMap.value = loaded;
  });

  // Live Environment Uniforms shared across Terrain Riverbed Caustics, Water, Waterfalls, Wind Sway & Wake
  const envUniforms = {
    uWindTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3(bp.spawn.x, 0, bp.spawn.z) },
    uPlayerWater: { value: new THREE.Vector4(0, 0, -0.14, 0) }, // .x = swimFactor (0..1), .y = inWater, .z = waterY
  };

  // Natural granite & moss PBR material for rocks, cliffs, boulders & stony riverbeds
  const graniteMaps = createNaturalGraniteMossTextures(
    reg,
    aniso,
    "#d8dde2",
    bp.islandId === "dragons_challenge" ? "#6d4838" : "#89b06d",
  );

  const riverBedCanvas = document.createElement("canvas");
  riverBedCanvas.width = 512;
  riverBedCanvas.height = 512;
  const rbCtx = riverBedCanvas.getContext("2d")!;
  rbCtx.fillStyle = "#2b3832";
  rbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const px = seededRand(i * 4.7) * 512;
    const py = seededRand(i * 9.1) * 512;
    const rx = 5 + seededRand(i * 2.3) * 11;
    const ry = 4 + seededRand(i * 6.1) * 8;
    const l = 28 + Math.round(seededRand(i * 3.7) * 34);
    rbCtx.fillStyle = `rgb(${l - 2},${l + 4},${l})`;
    rbCtx.beginPath();
    rbCtx.ellipse(px, py, rx, ry, seededRand(i * 1.9) * Math.PI, 0, Math.PI * 2);
    rbCtx.fill();
  }
  const riverBedTex = reg.trackTexture(new THREE.CanvasTexture(riverBedCanvas));
  riverBedTex.colorSpace = THREE.SRGBColorSpace;
  riverBedTex.wrapS = THREE.RepeatWrapping;
  riverBedTex.wrapT = THREE.RepeatWrapping;
  riverBedTex.anisotropy = aniso;
  enhanceOpaquePBRFromPhoto({
    photoUrl: WORDQUEST_PHOTO_URLS.riverWater,
    colCanvas: riverBedCanvas,
    colTex: riverBedTex,
    mode: "riverbed",
  });

  // ---- 3. REALISTIC NATURAL TERRAIN + MOSSY/EARTH TRAIL + STONY RIVERBED ----
  const terrainRadius = bp.radius + 3.5;
  const terrainSize = terrainRadius * 2.1;
  const terrainSegs = quality.tier === "eco" ? 116 : 196;
  const terrainGeom = reg.trackGeometry(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeom.rotateX(-Math.PI / 2);

  const tPos = terrainGeom.attributes["position"] as THREE.BufferAttribute;
  const tWaterMask = new Float32Array(tPos.count);
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const dist = Math.hypot(vx, vz);
    let gy = groundHeightAt(bp.islandId, vx, vz, new Set());
    if (dist > bp.radius) {
      const falloff = Math.min(1, (dist - bp.radius) / 5.5);
      gy = THREE.MathUtils.lerp(gy, -6.5, falloff * falloff);
    }
    tPos.setY(i, gy - 0.01);

    let wMask = 0.0;
    for (const cut of bp.riverCuts) {
      if (Math.abs(vx - cut.x) <= cut.width * 0.52) {
        const { centerZ, halfDepth, xEdgeFade } = riverCutMeander(cut, vx);
        if (Math.abs(vz - centerZ) <= halfDepth * 1.24 && xEdgeFade > 0.02) {
          wMask = Math.max(wMask, xEdgeFade);
        }
      }
    }
    for (const wz of bp.waterZones) {
      if (wz.kind === "pond" && bp.riverCuts.length === 0) {
        const nx = (vx - wz.x) / Math.max(0.5, wz.width * 0.56);
        const nz = (vz - wz.z) / Math.max(0.5, wz.depth * 0.56);
        if (nx * nx + nz * nz <= 1.2) wMask = 1.0;
      }
    }
    tWaterMask[i] = wMask;
  }
  terrainGeom.setAttribute("aWaterMask", new THREE.BufferAttribute(tWaterMask, 1));
  terrainGeom.computeVertexNormals();

  const tColors = new Float32Array(tPos.count * 3);
  const tNorms = terrainGeom.attributes["normal"] as THREE.BufferAttribute;
  const vColor = new THREE.Color();
  const cValley = new THREE.Color(
    bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
      ? "#4a5c73"
      : bp.islandId === "dragons_challenge"
        ? "#4a1e12"
        : bp.islandId === "celestial_nexus" || bp.islandId === "legendary_island"
          ? "#3b3582"
          : "#476e31",
  );
  const cPlain = new THREE.Color(
    bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
      ? "#768da8"
      : bp.islandId === "dragons_challenge"
        ? "#8f3f1d"
        : bp.islandId === "emerald_sanctuary"
          ? "#38a172"
          : bp.islandId === "celestial_nexus"
            ? "#5a55b8"
            : "#6da141",
  );
  const cTrailEarth = new THREE.Color(
    bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
      ? "#8c939e"
      : bp.islandId === "dragons_challenge"
        ? "#6e3e29"
        : bp.islandId === "ocean_of_listening"
          ? "#cfb484"
          : "#9e835d",
  );
  const cPeak = new THREE.Color(
    bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
      ? "#e2e8f0"
      : bp.islandId === "dragons_challenge"
        ? "#d95d24"
        : bp.islandId === "emerald_sanctuary"
          ? "#52c794"
          : bp.islandId === "celestial_nexus"
            ? "#9a9af2"
            : "#87ba52",
  );
  const cCliff = new THREE.Color(
    bp.islandId === "dragons_challenge" ? "#5c2d1b" : "#5e6773",
  );

  const cWetShore = new THREE.Color(
    bp.islandId === "dragons_challenge" ? "#3b1c12" : "#3a4536",
  );
  const cRiverSilt = new THREE.Color(
    bp.islandId === "dragons_challenge" ? "#26120c" : "#1f2e28",
  );

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const y = tPos.getY(i);
    const vz = tPos.getZ(i);
    const ny = tNorms.getY(i);
    const slopeFactor = THREE.MathUtils.clamp((ny - 0.65) / 0.35, 0, 1);
    const heightP = THREE.MathUtils.clamp((y + 1) / 4.5, 0, 1);
    vColor.copy(cValley).lerp(cPlain, heightP * 0.85);
    if (heightP > 0.6) {
      vColor.lerp(cPeak, (heightP - 0.6) / 0.4);
    }
    // Natural worn earthen dirt path down the island trail
    const trailWobble = Math.sin(vz * 0.25) * 0.55;
    const trailDist = Math.abs(vx - trailWobble);
    if (vz > -22 && vz < 21 && y > 0.05) {
      const trailMask = 1.0 - THREE.MathUtils.smoothstep(trailDist, 0.9, 2.35);
      vColor.lerp(cTrailEarth, trailMask * 0.82);
    }
    vColor.lerp(cCliff, (1.0 - slopeFactor) * 0.88);
    // Wet darkened mossy stone & silt shoreline transition inside meandering river cuts
    if (tWaterMask[i]! > 0.01) {
      if (y < 0.18) {
        const wetT = THREE.MathUtils.smoothstep(0.18 - y, 0.0, 0.28);
        vColor.lerp(cWetShore, wetT * 0.72);
      }
      if (y < -0.1) {
        const bedT = THREE.MathUtils.smoothstep(-0.1 - y, 0.0, 0.45);
        vColor.lerp(cRiverSilt, bedT * 0.78);
      }
    }
    // Subtle natural soil/moss mottled micro-variation across terrain hills & grass beds
    const groundMottle =
      Math.sin(vx * 0.9 + vz * 0.7) * 0.032 + Math.cos(vx * 2.1 - vz * 1.9) * 0.024;
    vColor.offsetHSL(groundMottle * 0.15, groundMottle * 0.2, groundMottle);

    tColors[i * 3] = vColor.r;
    tColors[i * 3 + 1] = vColor.g;
    tColors[i * 3 + 2] = vColor.b;
  }
  terrainGeom.setAttribute("color", new THREE.BufferAttribute(tColors, 3));

  const groundPBR = createRealisticGroundPBRMaps(reg, bp.islandId, aniso);
  const groundMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: groundPBR.map,
      bumpMap: groundPBR.bumpMap,
      bumpScale: 0.19,
      roughnessMap: groundPBR.roughnessMap,
      roughness: 0.91,
      metalness: 0.02,
      vertexColors: true,
    }),
  );
  const hasPondOnly = bp.waterZones.some((w) => w.kind === "pond") && bp.riverCuts.length === 0;
  const hasLavaRiver = bp.waterZones.some((w) => w.kind === "lava");
  groundMat.customProgramCacheKey = () =>
    `wq-terrain-riverbed-v2-${hasLavaRiver ? "lava" : hasPondOnly ? "pond" : "river"}`;
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms["uWindTime"] = envUniforms.uWindTime;
    shader.uniforms["uBedMap"] = { value: riverBedTex };
    shader.uniforms["uWaterLevel"] = { value: hasPondOnly ? 0.54 : -0.14 };
    shader.uniforms["uIsLava"] = { value: hasLavaRiver ? 1.0 : 0.0 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float aWaterMask;
        varying vec3 vTerrainWorldPos;
        varying float vWaterMask;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vWaterMask = aWaterMask;
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uWindTime;
        uniform sampler2D uBedMap;
        uniform float uWaterLevel;
        uniform float uIsLava;
        varying vec3 vTerrainWorldPos;
        varying float vWaterMask;
        float wqBedHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float wqCausticWeb(vec2 p, float t) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          float d1 = 8.0;
          float d2 = 8.0;
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec2 g = vec2(float(x), float(y));
              vec2 o = vec2(wqBedHash(i + g), wqBedHash(i + g + 19.3));
              o = 0.5 + 0.40 * sin(t * 2.2 + 6.2831 * o);
              vec2 r = g + o - f;
              float dd = dot(r, r);
              if (dd < d1) {
                d2 = d1;
                d1 = dd;
              } else if (dd < d2) {
                d2 = dd;
              }
            }
          }
          float edge = abs(sqrt(d2) - sqrt(d1));
          return pow(clamp(1.0 - edge * 4.4, 0.0, 1.0), 4.2);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (vWaterMask > 0.02 && uIsLava < 0.5) {
          float wetShoreT = (1.0 - smoothstep(uWaterLevel - 0.02, uWaterLevel + 0.42, vTerrainWorldPos.y)) * vWaterMask;
          float bedT = (1.0 - smoothstep(uWaterLevel - 0.14, uWaterLevel + 0.14, vTerrainWorldPos.y)) * vWaterMask;
          vec2 bedUv1 = vTerrainWorldPos.xz * 0.72;
          vec2 bedUv2 = vTerrainWorldPos.xz * 1.48 + vec2(0.37, 0.61);
          vec3 pebbleA = texture2D(uBedMap, bedUv1).rgb;
          vec3 pebbleB = texture2D(uBedMap, bedUv2).rgb;
          vec3 pebbleSample = mix(pebbleA, pebbleB, 0.42);
          float pGrain = wqBedHash(floor(vTerrainWorldPos.xz * 5.2));
          vec3 riverStoneCol = pebbleSample * mix(vec3(0.46, 0.54, 0.48), vec3(0.76, 0.74, 0.64), pGrain);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42, wetShoreT * 0.80);
          diffuseColor.rgb = mix(diffuseColor.rgb, riverStoneCol, bedT * 0.96);
          float subDepth = max(0.0, uWaterLevel - vTerrainWorldPos.y);
          vec2 cPos = vTerrainWorldPos.xz * 1.55 - vec2(uWindTime * 0.55, 0.0);
          float c1 = wqCausticWeb(cPos, uWindTime);
          float c2 = wqCausticWeb(cPos * 1.32 + vec2(2.7, 1.4), -uWindTime * 0.85);
          float caustic = clamp(max(c1, c2 * 0.88), 0.0, 1.0);
          float causticMask = smoothstep(0.02, 0.14, subDepth) * (1.0 - smoothstep(0.62, 1.35, subDepth));
          diffuseColor.rgb += vec3(0.18, 0.34, 0.28) * caustic * causticMask * bedT;
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        if (vWaterMask > 0.02 && uIsLava < 0.5) {
          float wetGloss = (1.0 - smoothstep(uWaterLevel - 0.04, uWaterLevel + 0.26, vTerrainWorldPos.y)) * vWaterMask;
          roughnessFactor = mix(roughnessFactor, 0.14, wetGloss * 0.88);
        }`,
      );
  };
  const groundMesh = new THREE.Mesh(terrainGeom, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  const mossyRockMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: graniteMaps.map,
      bumpMap: graniteMaps.bumpMap,
      bumpScale: 0.16,
      roughness: 0.86,
      metalness: 0.03,
      vertexColors: true,
    }),
  );
  const cliffMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: graniteMaps.map,
      bumpMap: graniteMaps.bumpMap,
      bumpScale: 0.18,
      roughness: 0.94,
      metalness: 0.03,
    }),
  );
  const cliffBase = new THREE.Mesh(
    createFloatingIslandUnderbellyGeo(reg, bp.radius),
    cliffMat,
  );
  cliffBase.position.y = -6.4;
  cliffBase.receiveShadow = true;
  scene.add(cliffBase);

  // Clouds strictly far below floating island cliffs (cy <= -20) so horizon & foreground stay 100% clear!
  const cloudDriftMeshes: CinemaWorldHandles["cloudDriftMeshes"] = [];
  const cloudTex = createSoftCloudTexture(reg, cfg.rimTint);
  const cloudMat = reg.trackMaterial(
    new THREE.SpriteMaterial({
      map: cloudTex,
      color: cfg.vfxMode === "lava_embers" ? "#fed7aa" : "#ffffff",
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  const cloudCount = quality.tier === "eco" ? 10 : 18;
  for (let ci = 0; ci < cloudCount; ci++) {
    const ang = (ci / cloudCount) * Math.PI * 2 + seededRand(ci * 2.7) * 0.4;
    const dist = bp.radius + 14 + seededRand(ci * 5.3) * 34;
    const cx = Math.cos(ang) * dist;
    const cz = Math.sin(ang) * dist;
    const cy = -21 - seededRand(ci * 8.1) * 9;
    const sp = new THREE.Sprite(cloudMat);
    sp.position.set(cx, cy, cz);
    const sc = 14 + seededRand(ci * 3.9) * 16;
    sp.scale.set(sc * 1.5, sc * 0.55, 1);
    scene.add(sp);
    cloudDriftMeshes.push({
      obj: sp,
      baseX: cx,
      baseZ: cz,
      speed: 0.14 + seededRand(ci * 6.1) * 0.16,
      phase: ci * 1.1,
    });
  }

  // Real Flowing Mountain River & Rapids with Submerged Pebbles, Wet Glistening Boulders,
  // Obstacle-Wrapping Foam Wakes, Underwater Caustics & Swimming Fox Splash Collars
  const waterMeshes: CinemaWorldHandles["waterMeshes"] = [];
  const dummyRiver = new THREE.Object3D();
  const riverColorTmp = new THREE.Color();
  const rapidRocks: Array<{ x: number; z: number; r: number; w: number }> = [];

  // Prepare real river surface photography detail map (`riverWater`) for sparkling wave micro-normals & shimmer
  const riverDetailTex = makeWaterRippleTexture(matReg, "ocean", aniso);

  const nonLavaZones = bp.waterZones.filter((w) => w.kind !== "lava");
  if (nonLavaZones.length > 0) {
    const riverCobbleGeo = createNaturalSteppingStoneGeo(reg, 7.4);
    const riverBoulderGeo = createRealisticRockGeo(reg, 0.52, 7.4);
    const wetRiverLevel = hasPondOnly ? 0.54 : -0.14;
    const wetRiverRockMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: graniteMaps.map,
        bumpMap: graniteMaps.bumpMap,
        bumpScale: 0.18,
        color: "#bcc5bf",
        roughness: 0.34,
        metalness: 0.06,
      }),
    );
    wetRiverRockMat.customProgramCacheKey = () => "wq-wet-river-boulders-v2";
    wetRiverRockMat.onBeforeCompile = (shader) => {
      shader.uniforms["uWindTime"] = envUniforms.uWindTime;
      shader.uniforms["uWaterLevel"] = { value: wetRiverLevel };
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vRockWorldPos;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vRockWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          #else
            vRockWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          #endif`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform float uWindTime;
          uniform float uWaterLevel;
          varying vec3 vRockWorldPos;`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          {
            float splashZone = 1.0 - smoothstep(uWaterLevel - 0.06, uWaterLevel + 0.32, vRockWorldPos.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.56, splashZone * 0.72);
            float subDepth = max(0.0, uWaterLevel - vRockWorldPos.y);
            if (subDepth > 0.01) {
              float cA = sin(vRockWorldPos.x * 5.2 - uWindTime * 2.5 + sin(vRockWorldPos.z * 4.4 + uWindTime * 1.5));
              float cB = cos(vRockWorldPos.z * 5.8 + uWindTime * 1.9 + cos(vRockWorldPos.x * 4.1 - uWindTime * 2.1));
              float cGlint = pow(clamp(0.5 + 0.5 * (cA * cB), 0.0, 1.0), 3.6);
              diffuseColor.rgb += vec3(0.22, 0.42, 0.38) * cGlint * (1.0 - smoothstep(0.45, 1.15, subDepth));
            }
          }`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          {
            float wetZone = 1.0 - smoothstep(uWaterLevel - 0.05, uWaterLevel + 0.36, vRockWorldPos.y);
            roughnessFactor = mix(roughnessFactor, 0.09, wetZone * 0.92);
          }`,
        );
    };

    const riverMossyBoulderMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: graniteMaps.map,
        bumpMap: graniteMaps.bumpMap,
        bumpScale: 0.20,
        color: "#c4ccc6",
        roughness: 0.44,
        metalness: 0.04,
        vertexColors: true,
      }),
    );
    riverMossyBoulderMat.customProgramCacheKey = () => "wq-wet-moss-boulders-v2";
    riverMossyBoulderMat.onBeforeCompile = wetRiverRockMat.onBeforeCompile;

    // 1) Tall Sculpted Mossy Bank & Midstream Rapids Boulders lining both curving shores (Ref Image 2!)
    const boulderCount = quality.tier === "eco" ? 180 : 300;
    const riverBoulderInst = new THREE.InstancedMesh(riverBoulderGeo, riverMossyBoulderMat, boulderCount);
    riverBoulderInst.receiveShadow = true;
    riverBoulderInst.castShadow = true;

    for (let bi = 0; bi < boulderCount; bi++) {
      const wz = nonLavaZones[bi % nonLavaZones.length]!;
      const isPondNoCut = wz.kind === "pond" && bp.riverCuts.length === 0;
      let placed = false;
      let isBankMoss = true;

      if (isPondNoCut) {
        const ang = (bi / boulderCount) * Math.PI * 2 + seededRand(bi * 2.3) * 0.2;
        const rimT = bi % 5 === 0 ? 0.45 + seededRand(bi * 4.7) * 0.35 : 0.94 + seededRand(bi * 5.1) * 0.16;
        const rx = wz.x + Math.cos(ang) * wz.width * 0.46 * rimT;
        const rz = wz.z + Math.sin(ang) * wz.depth * 0.46 * rimT;
        const gy = groundHeightAt(bp.islandId, rx, rz, new Set());
        if (Math.hypot(rx, rz) < bp.radius - 1.2) {
          isBankMoss = rimT > 0.85;
          dummyRiver.position.set(rx, Math.max(wetRiverLevel - 0.04, gy + 0.04), rz);
          dummyRiver.rotation.set(
            (seededRand(bi * 1.3) - 0.5) * 0.25,
            seededRand(bi * 4.9) * Math.PI * 2,
            (seededRand(bi * 6.7) - 0.5) * 0.25,
          );
          const sc = isBankMoss ? 0.72 + seededRand(bi * 3.1) * 0.68 : 0.52 + seededRand(bi * 3.1) * 0.38;
          dummyRiver.scale.set(sc * 1.25, sc * 0.88, sc);
          placed = true;
          if (!isBankMoss) {
            rapidRocks.push({ x: rx, z: rz, r: sc * 0.48, w: 0.85 });
          }
        }
      } else {
        const matchCut =
          bp.riverCuts.find((c) => Math.abs(c.z - wz.z) < 2.5) ?? bp.riverCuts[0];
        const maxSpanX = Math.min(
          wz.width * 0.49,
          Math.sqrt(Math.max(4, (bp.radius - 1.3) ** 2 - wz.z ** 2)),
        );
        const isSpringhead = bi % 16 === 0;
        const isMidstream = !isSpringhead && bi % 7 === 0;
        isBankMoss = !isMidstream;
        const bankU = (bi + 0.5) / boulderCount;
        const jitterX = (seededRand(bi * 3.71) - 0.5) * ((2 * maxSpanX) / Math.max(10, boulderCount * 0.35));
        const rx = isSpringhead
          ? wz.x - maxSpanX * (0.86 + seededRand(bi * 2.13) * 0.12)
          : isMidstream
            ? wz.x + (seededRand(bi * 4.91) - 0.5) * 2 * maxSpanX * 0.92
            : wz.x + (bankU * 2 - 1) * maxSpanX + jitterX;
        const meander = matchCut
          ? riverCutMeander(matchCut, rx)
          : { centerZ: wz.z, halfDepth: wz.depth * 0.5, xEdgeFade: 1 };
        const bankSign = bi % 2 === 0 ? -1 : 1;
        const rzOffset = isSpringhead
          ? (seededRand(bi * 5.13) - 0.5) * meander.halfDepth * 1.35
          : isMidstream
            ? (seededRand(bi * 7.31) - 0.5) * meander.halfDepth * 0.72
            : bankSign * meander.halfDepth * (0.64 + seededRand(bi * 5.13) * 0.34);
        const rz = meander.centerZ + rzOffset;
        const gy = groundHeightAt(bp.islandId, rx, rz, new Set());
        const onBridgeZone = bp.bridges.some(
          (br) => Math.abs(rx - br.x) < br.width * 0.52 && Math.abs(rz - br.z) < br.length * 0.58,
        );
        if (!onBridgeZone && Math.hypot(rx, rz) < bp.radius - 1.25 && gy < 4.5) {
          const rockY = isMidstream
            ? Math.max(wetRiverLevel - 0.10, gy + 0.18)
            : Math.max(wetRiverLevel - 0.02, gy + 0.06);
          dummyRiver.position.set(rx, rockY, rz);
          dummyRiver.rotation.set(
            (seededRand(bi * 2.1) - 0.5) * 0.24,
            seededRand(bi * 6.3) * Math.PI * 2,
            (seededRand(bi * 4.7) - 0.5) * 0.24,
          );
          const sc = isSpringhead
            ? 0.88 + seededRand(bi * 4.1) * 0.72
            : isMidstream
              ? 0.62 + seededRand(bi * 3.7) * 0.48
              : 0.72 + seededRand(bi * 8.1) * 0.68;
          dummyRiver.scale.set(
            sc * (1.06 + seededRand(bi * 1.7) * 0.42),
            sc * (isMidstream ? 0.88 : 0.94),
            sc * (0.94 + seededRand(bi * 2.9) * 0.26),
          );
          placed = true;

          if (isMidstream || isSpringhead) {
            rapidRocks.push({
              x: rx,
              z: rz,
              r: sc * 0.48,
              w: isSpringhead ? 0.92 : 0.82,
            });
          }
        }
      }

      if (!placed) {
        dummyRiver.position.set(0, -99, 0);
        dummyRiver.scale.setScalar(0.001);
      }
      dummyRiver.updateMatrix();
      riverBoulderInst.setMatrixAt(bi, dummyRiver.matrix);
      riverColorTmp
        .set(bi % 3 === 0 ? "#9aa39d" : bi % 3 === 1 ? "#858f87" : "#a8b0a9")
        .lerp(new THREE.Color(isBankMoss ? "#6d8c54" : "#5e6e62"), isBankMoss ? 0.34 : 0.18);
      riverBoulderInst.setColorAt(bi, riverColorTmp);
    }
    riverBoulderInst.instanceMatrix.needsUpdate = true;
    if (riverBoulderInst.instanceColor) riverBoulderInst.instanceColor.needsUpdate = true;
    scene.add(riverBoulderInst);

    // 2) Submerged Riverbed Cobblestones clearly visible under crystal-clear water
    const cobbleCount = quality.tier === "eco" ? 130 : 240;
    const cobbleInst = new THREE.InstancedMesh(riverCobbleGeo, wetRiverRockMat, cobbleCount);
    cobbleInst.receiveShadow = true;

    for (let ci = 0; ci < cobbleCount; ci++) {
      const wz = nonLavaZones[ci % nonLavaZones.length]!;
      const isPondNoCut = wz.kind === "pond" && bp.riverCuts.length === 0;
      let placed = false;

      if (isPondNoCut) {
        const ang = (ci / cobbleCount) * Math.PI * 2 + seededRand(ci * 2.9) * 0.3;
        const rimT = 0.15 + seededRand(ci * 4.1) * 0.72;
        const rx = wz.x + Math.cos(ang) * wz.width * 0.44 * rimT;
        const rz = wz.z + Math.sin(ang) * wz.depth * 0.44 * rimT;
        const gy = groundHeightAt(bp.islandId, rx, rz, new Set());
        if (Math.hypot(rx, rz) < bp.radius - 1.2) {
          dummyRiver.position.set(rx, gy - 0.015, rz);
          dummyRiver.rotation.set(0, seededRand(ci * 4.9) * Math.PI * 2, 0);
          const sc = 0.28 + seededRand(ci * 3.1) * 0.36;
          dummyRiver.scale.set(sc * 1.15, sc * 0.65, sc * 0.95);
          placed = true;
        }
      } else {
        const matchCut =
          bp.riverCuts.find((c) => Math.abs(c.z - wz.z) < 2.5) ?? bp.riverCuts[0];
        const maxSpanX = Math.min(
          wz.width * 0.48,
          Math.sqrt(Math.max(4, (bp.radius - 1.5) ** 2 - wz.z ** 2)),
        );
        const rx = wz.x + (seededRand(ci * 3.71 + 9.2) - 0.5) * 2 * maxSpanX;
        const meander = matchCut
          ? riverCutMeander(matchCut, rx)
          : { centerZ: wz.z, halfDepth: wz.depth * 0.5, xEdgeFade: 1 };
        const rz = meander.centerZ + (seededRand(ci * 9.17) - 0.5) * meander.halfDepth * 1.45;
        const gy = groundHeightAt(bp.islandId, rx, rz, new Set());
        const onBridgeZone = bp.bridges.some(
          (br) => Math.abs(rx - br.x) < br.width * 0.50 && Math.abs(rz - br.z) < br.length * 0.56,
        );
        if (!onBridgeZone && Math.hypot(rx, rz) < bp.radius - 1.35 && gy < 0.28) {
          dummyRiver.position.set(rx, gy - 0.015, rz);
          dummyRiver.rotation.set(
            (seededRand(ci * 2.1) - 0.5) * 0.18,
            seededRand(ci * 6.3) * Math.PI * 2,
            (seededRand(ci * 4.7) - 0.5) * 0.18,
          );
          const sc = 0.24 + seededRand(ci * 8.1) * 0.38;
          dummyRiver.scale.set(
            sc * (0.98 + seededRand(ci * 1.7) * 0.4),
            sc * 0.65,
            sc,
          );
          placed = true;
        }
      }

      if (!placed) {
        dummyRiver.position.set(0, -99, 0);
        dummyRiver.scale.setScalar(0.001);
      }
      dummyRiver.updateMatrix();
      cobbleInst.setMatrixAt(ci, dummyRiver.matrix);
      riverColorTmp
        .set(ci % 3 === 0 ? "#7a847e" : ci % 3 === 1 ? "#636e66" : "#8c8778")
        .lerp(new THREE.Color("#3a5244"), 0.22 * (0.4 + seededRand(ci * 9.3) * 0.6));
      cobbleInst.setColorAt(ci, riverColorTmp);
    }
    cobbleInst.instanceMatrix.needsUpdate = true;
    if (cobbleInst.instanceColor) cobbleInst.instanceColor.needsUpdate = true;
    scene.add(cobbleInst);
  }

  const skyTopCol = new THREE.Color(cfg.skyTop);
  const skyHorizCol = new THREE.Color(cfg.skyHorizon);
  const waterShallowCol = new THREE.Color(
    bp.islandId === "emerald_sanctuary"
      ? "#187556"
      : bp.islandId === "crystal_mountain"
        ? "#1b6b82"
        : bp.islandId === "celestial_nexus"
          ? "#1f5094"
          : "#14635c",
  );
  const waterDeepCol = new THREE.Color(
    bp.islandId === "emerald_sanctuary"
      ? "#05261e"
      : bp.islandId === "ocean_of_listening"
        ? "#052438"
        : "#052626",
  );
  const waterSunDir = new THREE.Vector3(18, 28, 16).normalize();

  for (const wz of bp.waterZones) {
    const isLava = wz.kind === "lava";
    const isPondNoCut = wz.kind === "pond" && bp.riverCuts.length === 0;
    const waterY = isPondNoCut ? 0.54 : -0.14;
    const geoWidth = isPondNoCut ? wz.width : wz.width + 2.0;
    const geoDepth = isPondNoCut ? wz.depth : wz.depth + 7.4;
    const segX = Math.min(200, Math.max(56, Math.round(geoWidth * 3.1)));
    const segZ = isPondNoCut ? 42 : 64;
    const wGeo = reg.trackGeometry(new THREE.PlaneGeometry(geoWidth, geoDepth, segX, segZ));
    wGeo.rotateX(-Math.PI / 2);

    const wPos = wGeo.attributes["position"] as THREE.BufferAttribute;
    const aDepth = new Float32Array(wPos.count);
    const aCliffFade = new Float32Array(wPos.count);
    const aRapidMask = new Float32Array(wPos.count);
    const rightRimReach = Math.sqrt(Math.max(4, (bp.radius - 2.1) ** 2 - wz.z ** 2));
    const maxRightX = Math.min(wz.width * 0.48, rightRimReach);
    const minLeftX = -Math.min(wz.width * 0.49, Math.sqrt(Math.max(4, (bp.radius - 2.3) ** 2 - wz.z ** 2)));

    for (let i = 0; i < wPos.count; i++) {
      let lx = wPos.getX(i);
      const lz = wPos.getZ(i);
      const wx = wz.x + lx;
      const wzCoord = wz.z + lz;

      if (isPondNoCut) {
        const nx = lx / Math.max(0.5, wz.width * 0.48);
        const nz = lz / Math.max(0.5, wz.depth * 0.48);
        const r2 = nx * nx + nz * nz;
        aDepth[i] = Math.max(0, 0.85 * (1.0 - r2));
        aCliffFade[i] = THREE.MathUtils.clamp(1.0 - Math.pow(Math.sqrt(r2), 4.0), 0, 1);
      } else {
        const clampedWx = THREE.MathUtils.clamp(wx, minLeftX, maxRightX);
        lx = clampedWx - wz.x;
        wPos.setX(i, lx);

        const bedY = groundHeightAt(bp.islandId, clampedWx, wzCoord, new Set());
        const rawDepth = Math.max(0, waterY - bedY);
        const radialDist = Math.hypot(clampedWx, wzCoord);
        const radialRimFade = THREE.MathUtils.clamp((bp.radius - 2.0 - radialDist) / 2.2, 0.0, 1.0);
        const leftRimFade =
          clampedWx < minLeftX + 2.0
            ? THREE.MathUtils.clamp((clampedWx - minLeftX) / 2.0, 0.0, 1.0)
            : 1.0;
        const rightRimFade =
          clampedWx > maxRightX - 1.8
            ? THREE.MathUtils.clamp((maxRightX - clampedWx) / 1.8, 0.0, 1.0)
            : 1.0;
        aDepth[i] = rawDepth;
        aCliffFade[i] = Math.min(radialRimFade, leftRimFade, rightRimFade);

        let rapid = 0;
        if (rawDepth > 0.04) {
          for (let ri = 0; ri < rapidRocks.length; ri++) {
            const rk = rapidRocks[ri]!;
            const dx = clampedWx - rk.x;
            const dz = wzCoord - rk.z;
            if (dx > -rk.r * 1.4 && dx < rk.r * 3.0 && Math.abs(dz) < rk.r * 2.0) {
              const dist = Math.hypot(dx, dz);
              if (dist < rk.r + 0.36) {
                const collar = THREE.MathUtils.clamp(1 - (dist - rk.r * 0.72) / (rk.r * 0.28 + 0.36), 0, 1);
                rapid = Math.max(rapid, collar * rk.w);
              }
              if (dx > -rk.r * 0.2 && dx < rk.r * 2.7) {
                const wakeHalfW = rk.r * (0.62 + Math.max(0, dx) * 0.16);
                const centerT = THREE.MathUtils.clamp(1 - Math.abs(dz) / wakeHalfW, 0, 1);
                const lenT = THREE.MathUtils.clamp(1 - dx / (rk.r * 2.7), 0, 1);
                rapid = Math.max(rapid, centerT * lenT * 0.75 * rk.w);
              }
            }
          }
        }
        aRapidMask[i] = Math.min(1, rapid);
      }
    }
    wGeo.setAttribute("aDepth", new THREE.BufferAttribute(aDepth, 1));
    wGeo.setAttribute("aCliffFade", new THREE.BufferAttribute(aCliffFade, 1));
    wGeo.setAttribute("aRapidMask", new THREE.BufferAttribute(aRapidMask, 1));
    wGeo.computeVertexNormals();

    const wTex = makeWaterRippleTexture(matReg, isLava ? "lava" : "ocean", aniso);
    const wMat = reg.trackMaterial(
      isLava
        ? new THREE.ShaderMaterial({
            uniforms: {
              uWindTime: envUniforms.uWindTime,
            },
            transparent: true,
            depthWrite: false,
            vertexShader: `
              attribute float aDepth;
              attribute float aCliffFade;
              uniform float uWindTime;
              varying vec3 vWorldPos;
              varying float vDepth;
              varying float vFade;
              void main() {
                vec3 p = position;
                float flow = uWindTime * 1.25;
                float swell = (sin(p.x * 0.72 - flow + p.z * 0.45) * 0.075 + cos(p.x * 1.4 - flow * 1.3) * 0.032) * smoothstep(0.05, 0.42, aDepth) * aCliffFade;
                p.y += swell;
                vec4 worldP = modelMatrix * vec4(p, 1.0);
                vWorldPos = worldP.xyz;
                vDepth = aDepth;
                vFade = aCliffFade;
                gl_Position = projectionMatrix * viewMatrix * worldP;
              }
            `,
            fragmentShader: `
              uniform float uWindTime;
              varying vec3 vWorldPos;
              varying float vDepth;
              varying float vFade;

              float hash2(vec2 p) {
                return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
              }
              float noise2(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                vec2 u = f * f * (3.0 - 2.0 * f);
                return mix(
                  mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
                  mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
                  u.y
                );
              }
              float fbm(vec2 p) {
                float v = 0.0;
                float a = 0.5;
                for (int i = 0; i < 4; i++) {
                  v += a * noise2(p);
                  p *= 2.03;
                  a *= 0.5;
                }
                return v;
              }

              void main() {
                float edgeAlpha = smoothstep(0.01, 0.14, vDepth) * vFade;
                if (edgeAlpha < 0.01) discard;
                vec2 flowP = vWorldPos.xz * vec2(0.45, 0.65) - vec2(uWindTime * 0.28, 0.0);
                float crust = fbm(flowP + fbm(flowP * 1.6 + uWindTime * 0.14));
                float heat = smoothstep(0.32, 0.72, crust);
                float crack = smoothstep(0.42, 0.58, abs(crust - 0.52) * 3.2);
                vec3 magmaHot = vec3(1.18, 0.72, 0.14);
                vec3 magmaRed = vec3(0.92, 0.24, 0.04);
                vec3 basalt = vec3(0.11, 0.06, 0.05);
                vec3 col = mix(magmaHot, magmaRed, heat);
                col = mix(col, basalt, crack * 0.85);
                col += vec3(0.45, 0.18, 0.02) * (1.0 - crack) * (0.6 + 0.4 * sin(uWindTime * 3.0 + vWorldPos.x));
                gl_FragColor = vec4(col, edgeAlpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
              }
            `,
          })
        : new THREE.ShaderMaterial({
            uniforms: {
              uWindTime: envUniforms.uWindTime,
              uPlayerPos: envUniforms.uPlayerPos,
              uPlayerWater: envUniforms.uPlayerWater,
              uSkyTop: { value: skyTopCol },
              uShallowCol: { value: waterShallowCol },
              uDeepCol: { value: waterDeepCol },
              uSunDir: { value: waterSunDir },
              uIsPond: { value: isPondNoCut ? 1.0 : 0.0 },
              uWaterDetailTex: { value: riverDetailTex },
            },
            transparent: true,
            depthWrite: false,
            vertexShader: `
              precision highp float;
              attribute float aDepth;
              attribute float aCliffFade;
              attribute float aRapidMask;
              uniform float uWindTime;
              uniform float uIsPond;
              uniform vec3 uPlayerPos;
              uniform vec4 uPlayerWater;
              varying vec3 vWorldPos;
              varying float vDepth;
              varying float vFade;
              varying float vRapid;
              varying float vWaveCrest;
              void main() {
                vec3 p = position;
                float mask = smoothstep(0.03, 0.30, aDepth) * aCliffFade;
                float ampScale = mix(1.0, 0.42, uIsPond);
                float t = uWindTime;
                float s1 = sin(p.x * 1.15 - t * 2.6 + p.z * 0.65) * 0.048;
                float s2 = sin(p.x * 2.35 - t * 3.3 - p.z * 1.45) * 0.024;
                float s3 = cos(p.z * 2.8 + p.x * 0.7 - t * 2.2) * 0.014;
                float totalWave = (s1 + s2 + s3) * ampScale;
                p.y += totalWave * mask;
                vec4 worldP = modelMatrix * vec4(p, 1.0);
                float pDist = length(worldP.xz - uPlayerPos.xz);
                float swimActive = max(uPlayerWater.x, uPlayerPos.y < worldP.y + 0.32 ? 0.65 : 0.0);
                if (pDist < 2.1 && swimActive > 0.05) {
                  float ring = sin(pDist * 13.0 - t * 8.5) * (1.0 - smoothstep(0.2, 2.1, pDist)) * 0.042 * swimActive;
                  worldP.y += ring * mask;
                  totalWave += ring;
                }
                vWorldPos = worldP.xyz;
                vDepth = aDepth;
                vFade = aCliffFade;
                vRapid = aRapidMask;
                vWaveCrest = totalWave * mask;
                gl_Position = projectionMatrix * viewMatrix * worldP;
              }
            `,
            fragmentShader: `
              precision highp float;
              uniform float uWindTime;
              uniform vec3 uPlayerPos;
              uniform vec4 uPlayerWater;
              uniform vec3 uSkyTop;
              uniform vec3 uShallowCol;
              uniform vec3 uDeepCol;
              uniform vec3 uSunDir;
              uniform float uIsPond;
              uniform sampler2D uWaterDetailTex;
              varying vec3 vWorldPos;
              varying float vDepth;
              varying float vFade;
              varying float vRapid;
              varying float vWaveCrest;

              void main() {
                vec2 wp = vWorldPos.xz;
                float flowDir = mix(1.0, 0.28, uIsPond);
                float t = uWindTime;

                float edgeAlpha = smoothstep(0.03, 0.34, vDepth) * vFade;
                if (edgeAlpha < 0.01) discard;

                // Smooth analytic wave gradient + real river photography ripples (zero mediump noise blowup)
                float ampScale = mix(1.0, 0.42, uIsPond);
                float gx = (
                  cos(wp.x * 1.15 - t * 2.6 * flowDir + wp.y * 0.65) * 0.055 +
                  cos(wp.x * 2.35 - t * 3.3 * flowDir - wp.y * 1.45) * 0.056
                ) * ampScale;
                float gz = (
                  cos(wp.x * 1.15 - t * 2.6 * flowDir + wp.y * 0.65) * 0.031 -
                  sin(wp.y * 2.8 + wp.x * 0.7 - t * 2.2 * flowDir) * 0.039
                ) * ampScale;

                vec2 photoUv1 = wp * 0.24 - vec2(t * 0.14 * flowDir, t * 0.02);
                vec2 photoUv2 = wp * 0.38 - vec2(t * 0.19 * flowDir, -t * 0.03);
                vec3 det1 = texture2D(uWaterDetailTex, photoUv1).rgb;
                vec3 det2 = texture2D(uWaterDetailTex, photoUv2).rgb;
                float detGradX = (det1.g - det2.g) * 0.24;
                float detGradZ = (det1.b - det2.r) * 0.24;
                vec3 N = normalize(vec3(-gx * 2.4 + detGradX, 1.0, -gz * 2.4 + detGradZ));

                // Concentric splash collar & ripples around swimming fox
                float pDist = length(wp - uPlayerPos.xz);
                float wakeFoam = 0.0;
                float swimStrength = max(uPlayerWater.x, uPlayerPos.y < vWorldPos.y + 0.32 ? 0.72 : 0.0);
                if (pDist < 1.75 && swimStrength > 0.05) {
                  float fadeW = 1.0 - smoothstep(0.22, 1.75, pDist);
                  float ringWave = sin(pDist * 15.0 - t * 8.5);
                  float wakeSlope = ringWave * fadeW * 0.28 * swimStrength;
                  vec2 wDir = normalize(wp - uPlayerPos.xz + vec2(0.001));
                  N = normalize(N + vec3(wDir.x * wakeSlope, 0.0, wDir.y * wakeSlope));
                  float collarRing = smoothstep(0.35, 0.90, ringWave) * (1.0 - smoothstep(0.30, 1.45, pDist));
                  float tightSplash = (1.0 - smoothstep(0.22, 0.62, pDist)) * (0.55 + 0.45 * uPlayerWater.x);
                  wakeFoam = clamp((collarRing * 0.75 + tightSplash * 0.85) * swimStrength, 0.0, 0.95);
                }

                vec3 V = normalize(cameraPosition - vWorldPos);
                float NoV = clamp(dot(N, V), 0.001, 1.0);
                float fresnel = 0.02 + 0.44 * pow(max(1.0 - NoV, 0.0001), 4.0);

                // Dark pine canopy & clear alpine sky reflection
                vec3 R = reflect(-V, N);
                float skyUp = clamp(R.y * 1.4, 0.0, 1.0);
                vec3 pineCanopyRefl = vec3(0.02, 0.08, 0.06);
                vec3 alpineSkyRefl = mix(vec3(0.06, 0.20, 0.26), uSkyTop * 0.48 + vec3(0.02, 0.06, 0.12), skyUp);
                vec3 reflCol = mix(pineCanopyRefl, alpineSkyRefl, smoothstep(0.05, 0.58, R.y));

                // Crystal-clear emerald-teal Beer-Lambert water absorption + subtle photo caustic shimmer
                float depthT = smoothstep(0.05, 0.85, vDepth);
                vec3 waterBody = mix(uShallowCol, uDeepCol, depthT);
                float photoLuma = dot((det1 + det2) * 0.5, vec3(0.25, 0.55, 0.20));
                waterBody += vec3(0.03, 0.14, 0.13) * clamp(photoLuma * 0.9 + vWaveCrest * 2.4, 0.0, 0.24);

                // Crisp sunlit specular glints
                vec3 H = normalize(uSunDir + V);
                float NdH = clamp(dot(N, H), 0.0001, 1.0);
                float specTight = pow(NdH, 240.0) * 2.4;
                vec3 specCol = vec3(1.0, 0.99, 0.94) * specTight;

                // Strictly targeted whitewater: only vertex-baked boulder wakes, fox splash & faint crest glints
                float photoFoam = smoothstep(0.76, 0.96, max(det1.g, det2.b));
                float rapidFoam = smoothstep(0.32, 0.78, vRapid * (0.62 + 0.65 * photoFoam));
                float crestFoam = smoothstep(0.058, 0.092, vWaveCrest) * photoFoam * 0.36;
                float totalFoam = clamp(rapidFoam + crestFoam + wakeFoam, 0.0, 0.95);

                vec3 col = mix(waterBody, reflCol, clamp(fresnel * 0.36, 0.03, 0.36)) + specCol;
                col = mix(col, vec3(0.92, 0.97, 0.99), totalFoam * 0.90);

                // Stay clear & translucent (0.18..0.48) so riverbed stones & caustics pop cleanly underneath!
                float waterAlpha = mix(0.18, 0.48, depthT) + fresnel * 0.14;
                float alpha = edgeAlpha * clamp(mix(waterAlpha, 0.92, totalFoam), 0.16, 0.94);
                gl_FragColor = vec4(col, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
              }
            `,
          }),
    );

    const wMesh = new THREE.Mesh(wGeo, wMat);
    wMesh.position.set(wz.x, waterY, wz.z);
    wMesh.receiveShadow = true;
    scene.add(wMesh);
    waterMeshes.push({ mesh: wMesh, texture: wTex, isLava, usesShader: true });
  }

  // 3D Cascading Waterfalls plunging cleanly from the curved downstream river cliff edge with crest & plunge mist
  const waterfallPositions: Array<{
    x: number;
    yTop: number;
    z: number;
    width: number;
    height: number;
    yaw: number;
    isLava: boolean;
  }> = [];
  if (bp.waterZones.length > 0) {
    for (const wz of bp.waterZones) {
      if (wz.kind === "pond" && bp.riverCuts.length === 0) continue;
      const isLava = wz.kind === "lava";
      const rimReach = Math.sqrt(Math.max(4, (bp.radius - 2.35) ** 2 - wz.z ** 2));
      const edgeX = Math.min(wz.width * 0.48, rimReach) - 0.25;
      const matchCut = bp.riverCuts.find((c) => Math.abs(c.z - wz.z) < 2.5) ?? bp.riverCuts[0];
      const edgeZ = matchCut ? riverCutMeander(matchCut, edgeX).centerZ : wz.z;
      waterfallPositions.push({
        x: edgeX,
        yTop: -0.14,
        z: edgeZ,
        width: Math.min(5.6, wz.depth * 0.74),
        height: 11.8,
        yaw: Math.PI / 2,
        isLava,
      });
    }
  } else {
    waterfallPositions.push({
      x: bp.radius * 0.72,
      yTop: 0.4,
      z: -bp.radius * 0.52,
      width: 4.4,
      height: 11.5,
      yaw: Math.PI * 0.4,
      isLava: bp.islandId === "dragons_challenge",
    });
  }

  const mistTex = createSoftCloudTexture(reg, "#e0f2fe");
  for (const wf of waterfallPositions) {
    const wfTex = makeWaterRippleTexture(matReg, wf.isLava ? "lava" : "ocean", aniso);
    const wfMat = reg.trackMaterial(
      new THREE.ShaderMaterial({
        uniforms: {
          uWindTime: envUniforms.uWindTime,
          uIsLava: { value: wf.isLava ? 1.0 : 0.0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uWindTime;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float ripple = sin(uv.y * 16.0 + uWindTime * 7.5 + uv.x * 8.0) * 0.06 * (1.0 - uv.y * 0.6);
            p.z += ripple;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uWindTime;
          uniform float uIsLava;
          varying vec2 vUv;

          float hash2(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          float noise2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
              mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }

          void main() {
            float speed = mix(2.2, 0.9, uIsLava);
            vec2 flowUv = vec2(vUv.x * 5.0, vUv.y * 3.2 + uWindTime * speed);
            float streak1 = noise2(flowUv * vec2(2.6, 0.85));
            float streak2 = noise2(flowUv * vec2(5.2, 1.4) + vec2(1.7, uWindTime * 0.8));
            float foam = smoothstep(0.45, 0.88, streak1 * 0.6 + streak2 * 0.55);

            // Aerated white-water spill lip at the top crest & misty spray fade at the bottom
            float topLip = smoothstep(0.84, 0.99, vUv.y);
            float bottomFade = smoothstep(0.0, 0.24, vUv.y);
            float sideFeather = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));

            if (uIsLava > 0.5) {
              vec3 lavaCol = mix(vec3(0.95, 0.28, 0.05), vec3(1.15, 0.78, 0.18), clamp(foam + topLip * 0.4, 0.0, 1.0));
              gl_FragColor = vec4(lavaCol, bottomFade * sideFeather * 0.95);
            } else {
              vec3 baseCol = mix(vec3(0.08, 0.56, 0.72), vec3(0.58, 0.92, 0.98), streak1 * 0.65);
              vec3 foamCol = vec3(0.94, 0.98, 1.0);
              vec3 col = mix(baseCol, foamCol, clamp(foam * 0.78 + topLip * 0.85, 0.0, 1.0));
              float alpha = bottomFade * sideFeather * clamp(0.62 + foam * 0.34 + topLip * 0.28, 0.0, 0.94);
              gl_FragColor = vec4(col, alpha);
            }
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );

    const wfGeo = reg.trackGeometry(new THREE.PlaneGeometry(wf.width, wf.height, 18, 28));
    const wfPos = wfGeo.attributes["position"] as THREE.BufferAttribute;
    for (let p = 0; p < wfPos.count; p++) {
      const vy = wfPos.getY(p);
      const dropT = 1.0 - (vy + wf.height * 0.5) / wf.height; // 0 at top lip, 1 at base
      const parabolicOut = Math.sqrt(Math.max(0, dropT)) * 1.15;
      wfPos.setZ(p, wfPos.getZ(p) + parabolicOut);
    }
    wfGeo.computeVertexNormals();
    const wfMesh = new THREE.Mesh(wfGeo, wfMat);
    wfMesh.position.set(wf.x, wf.yTop - wf.height * 0.5, wf.z);
    wfMesh.rotation.y = wf.yaw;
    scene.add(wfMesh);
    waterMeshes.push({ mesh: wfMesh, texture: wfTex, isLava: wf.isLava, usesShader: true });

    // Frothy crest mist & plunge pool spray puffs
    if (!wf.isLava) {
      const mistMat = reg.trackMaterial(
        new THREE.SpriteMaterial({
          map: mistTex,
          color: "#f0f9ff",
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
        }),
      );
      for (let m = 0; m < 3; m++) {
        const crestPuff = new THREE.Sprite(mistMat);
        const offsetAlongWidth = (m - 1) * (wf.width * 0.28);
        crestPuff.position.set(
          wf.x + Math.cos(wf.yaw) * offsetAlongWidth + Math.sin(wf.yaw) * 0.35,
          wf.yTop + 0.05,
          wf.z - Math.sin(wf.yaw) * offsetAlongWidth + Math.cos(wf.yaw) * 0.35,
        );
        crestPuff.scale.set(wf.width * 0.55, 0.95, 1);
        scene.add(crestPuff);

        const basePuff = new THREE.Sprite(mistMat);
        basePuff.position.set(
          wf.x + Math.cos(wf.yaw) * offsetAlongWidth + Math.sin(wf.yaw) * 1.15,
          wf.yTop - wf.height * 0.9,
          wf.z - Math.sin(wf.yaw) * offsetAlongWidth + Math.cos(wf.yaw) * 1.15,
        );
        basePuff.scale.set(wf.width * 0.85, 2.2, 1);
        scene.add(basePuff);
      }
    }
  }

  // ---- 4. WEATHERED TRAIL STEPPING STONES, TIMBER BRIDGES, BOTANICAL FERNS & WILDFLOWERS ----
  const cobbleTex = makeCobblestoneTextures(matReg, aniso, "#989ea6");
  const archStoneMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: cobbleTex.map,
      bumpMap: cobbleTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const steppingStoneMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: graniteMaps.map,
      bumpMap: graniteMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.03,
    }),
  );
  const woodMaps = makeWoodPlankTextures(matReg, aniso);
  const woodMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.06,
      color: "#a86b3e",
      roughness: 0.78,
      metalness: 0.03,
    }),
  );
  const bridgeBronzeMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#b45309", roughness: 0.35, metalness: 0.75 }),
  );
  const lanternGlassMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#fde68a",
      emissive: "#f59e0b",
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
  );

  // Natural weathered stepping stones sunk cleanly into trail soil (ZERO extruded polygon slabs!)
  const stepStoneGeo = createNaturalSteppingStoneGeo(reg, 3.3);
  const flagCount = 24;
  const flagInst = new THREE.InstancedMesh(stepStoneGeo, steppingStoneMat, flagCount);
  flagInst.receiveShadow = true;
  flagInst.castShadow = true;
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < flagCount; i++) {
    const fz = 17.5 - i * 1.56;
    const fx = Math.sin(i * 0.85) * 0.75 + (seededRand(i * 3.1) - 0.5) * 0.25;
    const gy = groundHeightAt(bp.islandId, fx, fz, new Set());
    if (gy < 0.02) {
      dummy.position.set(0, -99, 0);
      dummy.scale.setScalar(0.001);
    } else {
      dummy.position.set(fx, gy - 0.02, fz);
      dummy.rotation.set((seededRand(i * 2.1) - 0.5) * 0.08, seededRand(i * 4.7) * Math.PI, (seededRand(i * 6.9) - 0.5) * 0.08);
      const scF = 0.72 + seededRand(i * 6.3) * 0.45;
      dummy.scale.set(scF * (0.9 + seededRand(i * 1.7) * 0.28), 0.72, scF * 0.92);
    }
    dummy.updateMatrix();
    flagInst.setMatrixAt(i, dummy.matrix);
    tmpColor.set("#b6bcc2").lerp(new THREE.Color("#829970"), seededRand(i * 9.1) * 0.36);
    flagInst.setColorAt(i, tmpColor);
  }
  flagInst.instanceMatrix.needsUpdate = true;
  if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
  scene.add(flagInst);

  // Trail-border natural river pebbles
  const curbPebbleGeo = createRealisticRockGeo(reg, 0.14, 4.7);
  const curbCount = 54;
  const curbInst = new THREE.InstancedMesh(curbPebbleGeo, mossyRockMat, curbCount);
  curbInst.castShadow = true;
  curbInst.receiveShadow = true;
  for (let i = 0; i < curbCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const fz = 17.2 - Math.floor(i / 2) * 1.95 + (seededRand(i * 3.1) - 0.5) * 0.6;
    const fx = Math.sin(i * 0.6) * 0.55 + side * (1.2 + seededRand(i * 5.7) * 0.75);
    const gy = groundHeightAt(bp.islandId, fx, fz, new Set());
    if (gy < -0.02) {
      dummy.position.set(0, -99, 0);
      dummy.scale.setScalar(0.001);
    } else {
      dummy.position.set(fx, gy + 0.015, fz);
      dummy.rotation.set(0, seededRand(i * 8.3) * Math.PI * 2, 0);
      dummy.scale.setScalar(0.55 + seededRand(i * 2.9) * 0.85);
    }
    dummy.updateMatrix();
    curbInst.setMatrixAt(i, dummy.matrix);
    tmpColor
      .set(i % 3 === 0 ? "#c8cdd2" : "#b8b1a3")
      .lerp(new THREE.Color("#8f9e7f"), seededRand(i * 7.3) * 0.35);
    curbInst.setColorAt(i, tmpColor);
  }
  curbInst.instanceMatrix.needsUpdate = true;
  if (curbInst.instanceColor) curbInst.instanceColor.needsUpdate = true;
  scene.add(curbInst);

  // Slender White Meadow Wildflower Sprays bordering path, boulders & tree bases
  if (bp.islandId !== "dragons_challenge") {
    const flowerGeo = createWildflowerGeo(reg);
    const flowerMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.62,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    const flowerCount = Math.round(136 * quality.foliageMultiplier);
    if (flowerCount > 0) {
      const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
      flowerInst.receiveShadow = true;
      const fCols =
        bp.islandId === "legendary_island" || bp.islandId === "celestial_nexus"
          ? ["#ffffff", "#c4b5fd", "#a78bfa", "#fefce8"]
          : bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
            ? ["#ffffff", "#bae6fd", "#e0f2fe", "#f8fafc"]
            : ["#ffffff", "#fefce8", "#c4b5fd", "#a78bfa", "#f8faf4"];
      const rockObs = bp.obstacles.filter((o) => o.kind === "rock" || o.kind === "tree" || o.kind === "pine");
      for (let i = 0; i < flowerCount; i++) {
        let fx: number;
        let fz: number;
        if (i % 3 === 0 && rockObs.length > 0) {
          const host = rockObs[i % rockObs.length]!;
          const ang = seededRand(i * 5.71) * Math.PI * 2;
          const dist = host.radius * (host.scale ?? 1) * (1.05 + seededRand(i * 3.19) * 0.85);
          fx = host.x + Math.cos(ang) * dist;
          fz = host.z + Math.sin(ang) * dist;
        } else {
          const side = i % 2 === 0 ? -1 : 1;
          fz = 18.2 - (i / flowerCount) * 38.5 + (seededRand(i * 2.73) - 0.5) * 1.1;
          const trailMid = Math.sin(fz * 0.25) * 0.55;
          fx = trailMid + side * (1.28 + seededRand(i * 4.9) * 3.6);
        }
        const gy = groundHeightAt(bp.islandId, fx, fz, new Set());
        const trailMid = Math.sin(fz * 0.25) * 0.55;
        if (
          gy < 0.02 ||
          Math.hypot(fx, fz) > bp.radius - 2.0 ||
          (fz > -21 && fz < 20 && Math.abs(fx - trailMid) < 1.18)
        ) {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        } else {
          dummy.position.set(fx, gy - 0.02, fz);
          dummy.rotation.set((seededRand(i * 2.1) - 0.5) * 0.14, seededRand(i * 6.1) * Math.PI * 2, 0);
          const scFl = 0.92 + seededRand(i * 5.3) * 0.58;
          dummy.scale.setScalar(scFl);
        }
        dummy.updateMatrix();
        flowerInst.setMatrixAt(i, dummy.matrix);
        tmpColor.set(fCols[i % fCols.length]!);
        flowerInst.setColorAt(i, tmpColor);
      }
      flowerInst.instanceMatrix.needsUpdate = true;
      if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
      scene.add(flowerInst);
    }
  }

  // Arched 3D Footbridges with beveled timber planks, curved handrails & warm bridge lanterns
  const bridgeGroups: CinemaWorldHandles["bridgeGroups"] = new Map();
  for (const br of bp.bridges) {
    const bGroup = new THREE.Group();
    const bw = br.axis === "z" ? br.width : br.length;
    const bd = br.axis === "z" ? br.length : br.width;
    const spanLen = br.axis === "z" ? bd : bw;
    const spanWidth = br.axis === "z" ? bw : bd;
    const plankCount = Math.max(7, Math.round(spanLen * 1.55));
    const plankGeo = createWoodenBridgePlankGeo(reg);
    const plankScaleX = spanWidth / 0.96;
    const plankScaleZ = ((spanLen / plankCount) * 0.88) / 0.72;
    const postGeo = createFlaredTrunkGeo(reg, 0.1, 0.08, 0.78, 2.3);

    const railPointsL: THREE.Vector3[] = [];
    const railPointsR: THREE.Vector3[] = [];

    for (let pi = 0; pi < plankCount; pi++) {
      const t = (pi + 0.5) / plankCount - 0.5;
      const archY = Math.cos(t * Math.PI) * 0.28 + 0.22;
      const plank = new THREE.Mesh(plankGeo, br.requiresUnlock ? archStoneMat : woodMat);
      plank.scale.set(plankScaleX, 0.9, plankScaleZ);
      if (br.axis === "z") {
        plank.position.set(br.x, archY, br.z + t * spanLen);
      } else {
        plank.position.set(br.x + t * spanLen, archY, br.z);
        plank.rotation.y = Math.PI / 2;
      }
      plank.castShadow = true;
      plank.receiveShadow = true;
      bGroup.add(plank);

      if (pi === 0 || pi === plankCount - 1 || pi === Math.floor(plankCount / 2)) {
        for (const side of [-1, 1] as const) {
          const px = br.x + (br.axis === "z" ? side * (spanWidth * 0.46) : t * spanLen);
          const pz = br.z + (br.axis === "z" ? t * spanLen : side * (spanWidth * 0.46));
          const post = new THREE.Mesh(postGeo, woodMat);
          post.position.set(px, archY, pz);
          post.castShadow = true;
          bGroup.add(post);

          const railPt = new THREE.Vector3(px, archY + 0.72, pz);
          if (side === -1) railPointsL.push(railPt);
          else railPointsR.push(railPt);

          if (pi === 0 || pi === plankCount - 1) {
            const cap = new THREE.Mesh(
              reg.trackGeometry(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 12)),
              bridgeBronzeMat,
            );
            cap.position.set(px, archY + 0.78, pz);
            bGroup.add(cap);

            const lantern = new THREE.Mesh(
              reg.trackGeometry(new THREE.SphereGeometry(0.085, 12, 10)),
              lanternGlassMat,
            );
            lantern.scale.set(0.85, 1.35, 0.85);
            lantern.position.set(px, archY + 0.89, pz);
            bGroup.add(lantern);
          }
        }
      }
    }

    for (const rPts of [railPointsL, railPointsR]) {
      if (rPts.length >= 2) {
        const railGeo = reg.trackGeometry(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 16, 0.042, 8, false),
        );
        const railMesh = new THREE.Mesh(railGeo, woodMat);
        railMesh.castShadow = true;
        bGroup.add(railMesh);
      }
    }

    scene.add(bGroup);
    bridgeGroups.set(br.id, { group: bGroup, locked: Boolean(br.requiresUnlock) });
  }

  // Scattered 3D Fallen Autumn Leaves
  const leafCount = Math.round(140 * quality.foliageMultiplier);
  if (leafCount > 0) {
    const leafGeo = createFallenLeafGeo(reg);
    const leafMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.74,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
    leafInst.receiveShadow = true;
    for (let i = 0; i < leafCount; i++) {
      const ang = seededRand(i * 3.91) * Math.PI * 2;
      const rad = 1.5 + Math.sqrt(seededRand(i * 7.13)) * (bp.radius - 2.5);
      const lx = Math.cos(ang) * rad;
      const lz = Math.sin(ang) * rad;
      const gy = groundHeightAt(bp.islandId, lx, lz, new Set());
      if (gy < -0.05) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(lx, gy + 0.015, lz);
        dummy.rotation.set(0, seededRand(i * 5.1) * Math.PI * 2, 0);
        dummy.scale.setScalar(0.8 + seededRand(i * 11.7) * 0.85);
      }
      dummy.updateMatrix();
      leafInst.setMatrixAt(i, dummy.matrix);
      const leafPalette =
        bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
          ? ["#cbd5e1", "#93c5fd", "#a5b4fc"]
          : bp.islandId === "dragons_challenge"
            ? ["#451a03", "#7c2d12", "#292524"]
            : bp.islandId === "emerald_sanctuary"
              ? ["#10b981", "#34d399", "#059669"]
              : bp.islandId === "celestial_nexus" || bp.islandId === "legendary_island"
                ? ["#818cf8", "#c084fc", "#6366f1"]
                : ["#3f6e27", "#4d8230", "#5c8c38", "#698a42"];
      tmpColor.set(leafPalette[i % leafPalette.length]!);
      leafInst.setColorAt(i, tmpColor);
    }
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    scene.add(leafInst);
  }

  // Botanical Tint Variant for Forest Foliage
  const foliageVariant: "green" | "teal" | "lavender" | "frost" =
    bp.islandId === "legendary_island" || bp.islandId === "celestial_nexus"
      ? "lavender"
      : bp.islandId === "emerald_sanctuary"
        ? "teal"
        : bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
          ? "frost"
          : "green";

  // Subsurface Leaf Backlight + Wind Shader (reusing hoisted envUniforms)
  const backlightRgbGlsl =
    foliageVariant === "lavender"
      ? "vec3(0.05, 0.03, 0.09)"
      : foliageVariant === "teal"
        ? "vec3(0.015, 0.065, 0.045)"
        : foliageVariant === "frost"
          ? "vec3(0.025, 0.055, 0.08)"
          : "vec3(0.042, 0.068, 0.012)";
  const attachWindSwayShader = (
    mat: THREE.Material,
    opts: {
      cacheKey: string;
      maxHeight: number;
      amp: number;
      speed: number;
      playerBendStrength: number;
      isInstanced: boolean;
      isCanopyCrown?: boolean;
      enableBacklight?: boolean;
    },
  ) => {
    mat.customProgramCacheKey = () =>
      `wq-wind-${opts.cacheKey}${opts.enableBacklight ? `-${foliageVariant}-bl` : ""}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms["uWindTime"] = envUniforms.uWindTime;
      shader.uniforms["uPlayerPos"] = envUniforms.uPlayerPos;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <common>",
        `#include <common>
        uniform float uWindTime;
        uniform vec3 uPlayerPos;`,
      );
      if (opts.isCanopyCrown) {
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          {
            vec4 wV = modelMatrix * vec4(transformed, 1.0);
            float gust = sin(uWindTime * ${opts.speed.toFixed(2)} + wV.x * 0.75 + wV.z * 0.62 + wV.y * 0.4)
                       + 0.45 * cos(uWindTime * ${(opts.speed * 1.85).toFixed(2)} + wV.x * 1.9 - wV.z * 1.7);
            float crownMask = smoothstep(0.0, 1.0, clamp((wV.y - 0.35) * 0.28, 0.0, 1.0));
            transformed.x += gust * ${opts.amp.toFixed(4)} * crownMask;
            transformed.z += gust * ${(opts.amp * 0.65).toFixed(4)} * crownMask;
            transformed.y += sin(uWindTime * ${(opts.speed * 2.2).toFixed(2)} + wV.x * 2.1) * ${(opts.amp * 0.32).toFixed(4)} * crownMask;
          }`,
        );
      } else if (opts.isInstanced) {
        shader.vertexShader = shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
          {
            vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float hFactor = smoothstep(0.04, ${opts.maxHeight.toFixed(2)}, max(0.0, transformed.y));
            float gust = sin(uWindTime * ${opts.speed.toFixed(2)} + instOrigin.x * 0.42 + instOrigin.z * 0.34)
                       + 0.55 * cos(uWindTime * ${(opts.speed * 1.68).toFixed(2)} - instOrigin.x * 0.78 + instOrigin.z * 0.61);
            float flutter = sin(uWindTime * ${(opts.speed * 2.85).toFixed(2)} + instOrigin.x * 2.3 + transformed.x * 3.1) * 0.24;
            float sway = (gust + flutter) * ${opts.amp.toFixed(4)} * hFactor;
            vec2 totalPush = vec2(sway, sway * 0.48);
            ${
              opts.playerBendStrength > 0.001
                ? `
            vec2 away = instOrigin.xz - uPlayerPos.xz;
            float pDist = length(away);
            if (pDist > 0.001 && pDist < 1.55 && abs(instOrigin.y - uPlayerPos.y) < 1.6) {
              float pushAmt = (1.0 - smoothstep(0.22, 1.55, pDist)) * ${opts.playerBendStrength.toFixed(3)} * hFactor;
              totalPush += normalize(away) * pushAmt;
            }`
                : ""
            }
            vec3 axX = normalize(instanceMatrix[0].xyz);
            vec3 axZ = normalize(instanceMatrix[2].xyz);
            float scX = max(0.25, length(instanceMatrix[0].xyz));
            float scZ = max(0.25, length(instanceMatrix[2].xyz));
            transformed.x += dot(vec3(totalPush.x, 0.0, totalPush.y), axX) / scX;
            transformed.z += dot(vec3(totalPush.x, 0.0, totalPush.y), axZ) / scZ;
            transformed.y -= min(${(opts.maxHeight * 0.35).toFixed(2)}, length(totalPush) * 0.22 * hFactor);
          }
          #endif`,
        );
      }
      if (opts.enableBacklight) {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <dithering_fragment>",
          `#include <dithering_fragment>
          #ifndef FLAT_SHADED
          {
            vec3 nDir = normalize(gl_FrontFacing ? vNormal : -vNormal);
            float sunWrap = pow(clamp(dot(nDir, vec3(0.32, 0.88, 0.34)) * 0.5 + 0.5, 0.0, 1.0), 1.5);
            vec3 viewDir = normalize(vViewPosition);
            float transRim = pow(clamp(1.0 - abs(dot(nDir, viewDir)), 0.0, 1.0), 2.1);
            gl_FragColor.rgb += ${backlightRgbGlsl} * (sunWrap * 0.85 + transRim * 0.55);
          }
          #endif`,
        );
      }
    };
  };

  const isInWaterBox = (px: number, pz: number, pad = 1.25): boolean => {
    for (const cut of bp.riverCuts) {
      if (Math.abs(px - cut.x) < cut.width * 0.5 + pad) {
        const { centerZ, halfDepth, xEdgeFade } = riverCutMeander(cut, px);
        if (xEdgeFade > 0.05 && Math.abs(pz - centerZ) < halfDepth + pad) {
          return true;
        }
      }
    }
    for (const wz of bp.waterZones) {
      if (wz.kind === "pond" && bp.riverCuts.length === 0) {
        if (
          Math.abs(px - wz.x) < wz.width * 0.5 + pad &&
          Math.abs(pz - wz.z) < wz.depth * 0.5 + pad
        ) {
          return true;
        }
      }
    }
    return false;
  };

  const isClearOfProps = (px: number, pz: number, trailPad = 2.0, obsPad = 1.65): boolean => {
    if (Math.hypot(px, pz) > bp.radius - 2.3) return false;
    const trailCenter = Math.sin(pz * 0.25) * 0.55;
    if (pz > -22 && pz < 21 && Math.abs(px - trailCenter) < trailPad) return false;
    if (isInWaterBox(px, pz, 1.35)) return false;
    for (const o of bp.obstacles) {
      if (Math.hypot(px - o.x, pz - o.z) < o.radius * (o.scale ?? 1) + obsPad) return false;
    }
    for (const n of bp.npcs) {
      if (Math.hypot(px - n.x, pz - n.z) < 2.4) return false;
    }
    for (const ch of bp.chests) {
      if (Math.hypot(px - ch.x, pz - ch.z) < 2.2) return false;
    }
    for (const gt of bp.gates) {
      if (Math.hypot(px - gt.x, pz - gt.z) < 3.0) return false;
    }
    for (const wr of bp.wordRunes ?? []) {
      if (Math.hypot(px - wr.x, pz - wr.z) < 2.3) return false;
    }
    if (Math.hypot(px - bp.portal.x, pz - bp.portal.z) < 4.0) return false;
    if (bp.boss && Math.hypot(px - bp.boss.x, pz - bp.boss.z) < 3.8) return false;
    return true;
  };

  // Alpha-Tested Real Photographed Tall Meadow Grass Tufts (curated curved clusters, riverbank tufts & rock skirts)
  const grassCount = Math.round(1080 * quality.foliageMultiplier);
  if (grassCount > 0 && bp.islandId !== "dragons_challenge") {
    const fernTex = createBotanicalFoliageTexture(reg, "grassFern", aniso, foliageVariant);
    const grassGeo = createFernGrassClusterGeo(matReg, 0.48, 0.74);
    const grassMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: fernTex,
        alphaTest: 0.42,
        vertexColors: true,
        roughness: 0.84,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(grassMat, {
      cacheKey: "fern",
      maxHeight: 0.74,
      amp: 0.078,
      speed: 2.15,
      playerBendStrength: 0.4,
      isInstanced: true,
    });
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    grassInst.receiveShadow = true;
    const bankHosts = bp.obstacles.filter((o) => o.kind === "rock" || o.kind === "tree" || o.kind === "pine");
    for (let i = 0; i < grassCount; i++) {
      let gx: number;
      let gz: number;
      if (i % 5 === 0 && bp.riverCuts.length > 0) {
        const cut = bp.riverCuts[i % bp.riverCuts.length]!;
        const side = i % 10 === 0 ? -1 : 1;
        gx = cut.x + (seededRand(i * 4.71) - 0.5) * cut.width * 0.92;
        const m = riverCutMeander(cut, gx);
        gz = m.centerZ + side * m.halfDepth * (0.76 + seededRand(i * 7.23) * 0.44);
      } else if (i % 4 === 1 && bankHosts.length > 0) {
        const host = bankHosts[i % bankHosts.length]!;
        const ang = seededRand(i * 5.91) * Math.PI * 2;
        const dist = host.radius * (host.scale ?? 1) * (0.95 + seededRand(i * 2.41) * 0.62);
        gx = host.x + Math.cos(ang) * dist;
        gz = host.z + Math.sin(ang) * dist;
      } else if (i % 3 === 0) {
        const side = i % 2 === 0 ? -1 : 1;
        gz = 18.5 - seededRand(i * 6.31) * 38;
        const trailMid = Math.sin(gz * 0.25) * 0.55;
        gx = trailMid + side * (1.38 + seededRand(i * 2.91) * 5.2);
      } else {
        const ang = seededRand(i * 8.17) * Math.PI * 2;
        const rad = 1.8 + Math.sqrt(seededRand(i * 4.33)) * (bp.radius - 2.1);
        gx = Math.cos(ang) * rad;
        gz = Math.sin(ang) * rad;
      }
      const gy = groundHeightAt(bp.islandId, gx, gz, new Set());
      const trailMid = Math.sin(gz * 0.25) * 0.55;
      const onBridgeApproach = bp.bridges.some(
        (br) => Math.abs(gx - br.x) < br.width * 0.56 && Math.abs(gz - br.z) < br.length * 0.72,
      );
      if (
        gy < (hasPondOnly ? 0.62 : 0.02) ||
        onBridgeApproach ||
        Math.hypot(gx, gz) > bp.radius - 1.75 ||
        (gz > -21 && gz < 20 && Math.abs(gx - trailMid) < 1.32) ||
        isInWaterBox(gx, gz, -0.55)
      ) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(gx, gy - 0.02, gz);
        dummy.rotation.set(0, seededRand(i * 2.9) * Math.PI * 2, 0);
        const gs = 0.72 + seededRand(i * 9.3) * 0.68;
        dummy.scale.set(gs, gs * (0.85 + seededRand(i * 1.4) * 0.45), gs);
      }
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#d9ebc4").lerp(new THREE.Color("#ffffff"), seededRand(i * 3.7));
      grassInst.setColorAt(i, tmpColor);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    scene.add(grassInst);
  }

  // Photorealistic Alpha-Tested Woodland Ferns & Wildflower Clover Cutouts bordering banks, boulders & trails
  const cloverFernTex = createBotanicalFoliageTexture(reg, "cloverFern", aniso, foliageVariant, 512);
  const cloverFernCount = Math.round(780 * quality.foliageMultiplier);
  if (cloverFernCount > 0 && bp.islandId !== "dragons_challenge") {
    const cloverGeo = createFernGrassClusterGeo(matReg, 0.48, 0.46);
    const cloverMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: cloverFernTex,
        alphaTest: 0.36,
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(cloverMat, {
      cacheKey: "fern-rosette-photo",
      maxHeight: 0.48,
      amp: 0.056,
      speed: 2.0,
      playerBendStrength: 0.34,
      isInstanced: true,
      enableBacklight: true,
    });
    const cloverFernInst = new THREE.InstancedMesh(cloverGeo, cloverMat, cloverFernCount);
    cloverFernInst.receiveShadow = true;
    const fernHosts = bp.obstacles.filter((o) => o.kind === "rock" || o.kind === "tree" || o.kind === "pine");
    for (let i = 0; i < cloverFernCount; i++) {
      let cx: number;
      let cz: number;
      if (i % 3 === 0 && bp.riverCuts.length > 0) {
        const cut = bp.riverCuts[i % bp.riverCuts.length]!;
        const side = i % 6 === 0 ? -1 : 1;
        cx = cut.x + (seededRand(i * 3.91) - 0.5) * cut.width * 0.92;
        const m = riverCutMeander(cut, cx);
        cz = m.centerZ + side * m.halfDepth * (0.74 + seededRand(i * 6.13) * 0.42);
      } else if (i % 4 === 1 && fernHosts.length > 0) {
        const host = fernHosts[i % fernHosts.length]!;
        const ang = seededRand(i * 7.29) * Math.PI * 2;
        const dist = host.radius * (host.scale ?? 1) * (0.9 + seededRand(i * 4.19) * 0.56);
        cx = host.x + Math.cos(ang) * dist;
        cz = host.z + Math.sin(ang) * dist;
      } else if (i % 2 === 0) {
        const side = i % 4 === 0 ? -1 : 1;
        cz = 19.0 - seededRand(i * 4.83) * 39;
        const trailMid = Math.sin(cz * 0.25) * 0.55;
        cx = trailMid + side * (1.22 + seededRand(i * 7.13) * 4.8);
      } else {
        const ang = seededRand(i * 5.29) * Math.PI * 2;
        const rad = 1.9 + Math.sqrt(seededRand(i * 8.41)) * (bp.radius - 2.3);
        cx = Math.cos(ang) * rad;
        cz = Math.sin(ang) * rad;
      }
      const cy = groundHeightAt(bp.islandId, cx, cz, new Set());
      const trailMid = Math.sin(cz * 0.25) * 0.55;
      const onBridgeApproach = bp.bridges.some(
        (br) => Math.abs(cx - br.x) < br.width * 0.56 && Math.abs(cz - br.z) < br.length * 0.72,
      );
      if (
        cy < (hasPondOnly ? 0.62 : 0.01) ||
        onBridgeApproach ||
        Math.hypot(cx, cz) > bp.radius - 1.85 ||
        (cz > -21 && cz < 20 && Math.abs(cx - trailMid) < 1.15) ||
        isInWaterBox(cx, cz, -0.58)
      ) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(cx, cy - 0.02, cz);
        dummy.rotation.set(0, seededRand(i * 3.17) * Math.PI * 2, 0);
        const cs = 0.72 + seededRand(i * 6.53) * 0.68;
        dummy.scale.set(cs, cs * (0.85 + seededRand(i * 2.11) * 0.4), cs);
      }
      dummy.updateMatrix();
      cloverFernInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#e2f0ce").lerp(new THREE.Color("#ffffff"), seededRand(i * 2.7));
      cloverFernInst.setColorAt(i, tmpColor);
    }
    cloverFernInst.instanceMatrix.needsUpdate = true;
    if (cloverFernInst.instanceColor) cloverFernInst.instanceColor.needsUpdate = true;
    scene.add(cloverFernInst);
  }

  // Dense Living Tall Meadow Grass Clumps (0.38m–0.94m fine arching blades rippling in wind + parting around Lexi)
  const tallGrassCount = Math.round(1950 * quality.foliageMultiplier);
  if (tallGrassCount > 0 && bp.islandId !== "dragons_challenge") {
    const tallGrassGeo = createTallGrassClumpGeo(reg, foliageVariant);
    const tallGrassMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(tallGrassMat, {
      cacheKey: "tall-grass",
      maxHeight: 1.15,
      amp: 0.16,
      speed: 2.35,
      playerBendStrength: 0.54,
      isInstanced: true,
    });
    const tallGrassInst = new THREE.InstancedMesh(tallGrassGeo, tallGrassMat, tallGrassCount);
    tallGrassInst.receiveShadow = true;
    const skirtHosts = bp.obstacles.filter((o) => o.kind === "rock" || o.kind === "tree" || o.kind === "pine");
    for (let i = 0; i < tallGrassCount; i++) {
      // Cluster along curved riverbanks, trail margins, boulder/tree skirts & open meadows
      let gx: number;
      let gz: number;
      if (i % 6 === 0 && bp.riverCuts.length > 0) {
        const cut = bp.riverCuts[i % bp.riverCuts.length]!;
        const side = i % 12 === 0 ? -1 : 1;
        gx = cut.x + (seededRand(i * 4.13) - 0.5) * cut.width * 0.90;
        const m = riverCutMeander(cut, gx);
        gz = m.centerZ + side * m.halfDepth * (0.78 + seededRand(i * 7.89) * 0.42);
      } else if (i % 4 === 1 && skirtHosts.length > 0) {
        const host = skirtHosts[i % skirtHosts.length]!;
        const ang = seededRand(i * 6.47) * Math.PI * 2;
        const dist = host.radius * (host.scale ?? 1) * (0.92 + seededRand(i * 3.11) * 0.72);
        gx = host.x + Math.cos(ang) * dist;
        gz = host.z + Math.sin(ang) * dist;
      } else if (i % 3 === 0) {
        const side = i % 2 === 0 ? -1 : 1;
        gz = 18.5 - seededRand(i * 5.71) * 38;
        const trailMid = Math.sin(gz * 0.25) * 0.55;
        gx = trailMid + side * (1.35 + seededRand(i * 3.37) * 5.2);
      } else {
        const ang = seededRand(i * 9.41) * Math.PI * 2;
        const rad = 2.0 + Math.sqrt(seededRand(i * 6.13)) * (bp.radius - 2.4);
        gx = Math.cos(ang) * rad;
        gz = Math.sin(ang) * rad;
      }
      const gy = groundHeightAt(bp.islandId, gx, gz, new Set());
      const trailMid = Math.sin(gz * 0.25) * 0.55;
      const onBridgeApproach = bp.bridges.some(
        (br) => Math.abs(gx - br.x) < br.width * 0.56 && Math.abs(gz - br.z) < br.length * 0.72,
      );
      if (
        gy < (hasPondOnly ? 0.62 : 0.02) ||
        onBridgeApproach ||
        Math.hypot(gx, gz) > bp.radius - 1.85 ||
        (gz > -21 && gz < 20 && Math.abs(gx - trailMid) < 1.28) ||
        isInWaterBox(gx, gz, -0.55)
      ) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(gx, gy - 0.03, gz);
        dummy.rotation.set(0, seededRand(i * 4.21) * Math.PI * 2, 0);
        const sxz = 0.78 + seededRand(i * 2.83) * 0.68;
        const sy = 0.74 + seededRand(i * 7.19) * 0.65;
        dummy.scale.set(sxz, sy, sxz);
      }
      dummy.updateMatrix();
      tallGrassInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#dcebc4").lerp(new THREE.Color("#ffffff"), seededRand(i * 1.9));
      tallGrassInst.setColorAt(i, tmpColor);
    }
    tallGrassInst.instanceMatrix.needsUpdate = true;
    if (tallGrassInst.instanceColor) tallGrassInst.instanceColor.needsUpdate = true;
    scene.add(tallGrassInst);
  }

  // Low Sunlit Meadow Border Turf (0.18m–0.32m blades bridging smoothly right up to the footpath)
  const shortTurfCount = Math.round(1150 * quality.foliageMultiplier);
  if (shortTurfCount > 0 && bp.islandId !== "dragons_challenge") {
    const shortTurfGeo = createShortTurfClumpGeo(reg, foliageVariant);
    const shortTurfMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.82,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(shortTurfMat, {
      cacheKey: "short-turf",
      maxHeight: 0.42,
      amp: 0.055,
      speed: 2.5,
      playerBendStrength: 0.36,
      isInstanced: true,
    });
    const shortTurfInst = new THREE.InstancedMesh(shortTurfGeo, shortTurfMat, shortTurfCount);
    shortTurfInst.receiveShadow = true;
    for (let i = 0; i < shortTurfCount; i++) {
      let sx: number;
      let sz: number;
      if (i % 2 === 0) {
        const side = i % 4 === 0 ? -1 : 1;
        sz = 19.2 - seededRand(i * 3.89) * 40;
        const trailMid = Math.sin(sz * 0.25) * 0.55;
        sx = trailMid + side * (1.06 + seededRand(i * 5.17) * 2.45);
      } else {
        const ang = seededRand(i * 7.77) * Math.PI * 2;
        const rad = 1.6 + Math.sqrt(seededRand(i * 4.09)) * (bp.radius - 2.1);
        sx = Math.cos(ang) * rad;
        sz = Math.sin(ang) * rad;
      }
      const sy = groundHeightAt(bp.islandId, sx, sz, new Set());
      const trailMid = Math.sin(sz * 0.25) * 0.55;
      if (
        sy < 0.03 ||
        Math.hypot(sx, sz) > bp.radius - 1.9 ||
        (sz > -21 && sz < 20 && Math.abs(sx - trailMid) < 1.02) ||
        isInWaterBox(sx, sz, 0.78)
      ) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(sx, sy - 0.02, sz);
        dummy.rotation.set(0, seededRand(i * 2.51) * Math.PI * 2, 0);
        const sc = 0.85 + seededRand(i * 6.91) * 0.65;
        dummy.scale.set(sc, sc * (0.85 + seededRand(i * 1.37) * 0.4), sc);
      }
      dummy.updateMatrix();
      shortTurfInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#d9ebc4").lerp(new THREE.Color("#ffffff"), seededRand(i * 3.1));
      shortTurfInst.setColorAt(i, tmpColor);
    }
    shortTurfInst.instanceMatrix.needsUpdate = true;
    if (shortTurfInst.instanceColor) shortTurfInst.instanceColor.needsUpdate = true;
    scene.add(shortTurfInst);
  }

  // Living Swaying Riverside Reeds & Cattails along water banks
  const nonLavaWaters = bp.waterZones.filter((w) => w.kind !== "lava");
  const reedCount = Math.round(140 * quality.foliageMultiplier);
  if (reedCount > 0 && nonLavaWaters.length > 0) {
    const reedGeo = createReedClumpGeo(reg);
    const reedMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.76,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(reedMat, {
      cacheKey: "reeds",
      maxHeight: 1.35,
      amp: 0.14,
      speed: 1.95,
      playerBendStrength: 0.45,
      isInstanced: true,
    });
    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
    reedInst.receiveShadow = true;
    for (let i = 0; i < reedCount; i++) {
      const wz = nonLavaWaters[i % nonLavaWaters.length]!;
      const edgeSide = i % 2 === 0 ? -1 : 1;
      const rx = wz.x + (seededRand(i * 3.7) - 0.5) * wz.width * 0.82;
      const matchCut = bp.riverCuts.find((c) => Math.abs(c.z - wz.z) < 2.5) ?? bp.riverCuts[0];
      const meander = matchCut
        ? riverCutMeander(matchCut, rx)
        : { centerZ: wz.z, halfDepth: wz.depth * 0.5, xEdgeFade: 1 };
      const rz = meander.centerZ + edgeSide * (meander.halfDepth * 0.94 + 0.14 + seededRand(i * 5.9) * 0.65);
      const gy = groundHeightAt(bp.islandId, rx, rz, new Set());
      const trailMid = Math.sin(rz * 0.25) * 0.55;
      if (gy < -0.05 || Math.abs(rx - trailMid) < 1.8 || Math.hypot(rx, rz) > bp.radius - 2.0) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(rx, gy - 0.04, rz);
        dummy.rotation.set(0, seededRand(i * 8.1) * Math.PI * 2, 0);
        const rs = 0.82 + seededRand(i * 2.3) * 0.55;
        dummy.scale.set(rs, rs * (0.88 + seededRand(i * 6.7) * 0.35), rs);
      }
      dummy.updateMatrix();
      reedInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#d9ebc6").lerp(new THREE.Color("#ffffff"), seededRand(i * 4.4));
      reedInst.setColorAt(i, tmpColor);
    }
    reedInst.instanceMatrix.needsUpdate = true;
    if (reedInst.instanceColor) reedInst.instanceColor.needsUpdate = true;
    scene.add(reedInst);
  }

  // ---- 5. REALISTIC LIVING WOODLAND TREES, BOTANICAL BUSHES, MOSSY BOULDERS, CRYSTALS ----
  const barkMaps = makeBarkTextures(matReg, aniso, "#7d5e45", "#3b281a");
  barkMaps.map.repeat.set(3, 5);
  barkMaps.bumpMap.repeat.set(3, 5);
  enhanceOpaquePBRFromPhoto({
    photoUrl: WORDQUEST_PHOTO_URLS.oakBark,
    colCanvas: barkMaps.map.image as HTMLCanvasElement,
    colTex: barkMaps.map,
    bumpCanvas: barkMaps.bumpMap.image as HTMLCanvasElement,
    bumpTex: barkMaps.bumpMap,
    mode: "bark",
  });
  const barkMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: barkMaps.map,
      bumpMap: barkMaps.bumpMap,
      bumpScale: 0.34,
      color: "#b89f84",
      roughness: 0.94,
      metalness: 0.02,
      vertexColors: true,
    }),
  );

  const treeTexSize = quality.tier === "eco" ? 512 : 1024;
  const leafSprayTex = createBotanicalFoliageTexture(reg, "leafSpray", aniso, foliageVariant, treeTexSize);
  const oakClusterTex = createBotanicalFoliageTexture(reg, "oakCluster", aniso, foliageVariant, treeTexSize);
  const bushSprayTex = createBotanicalFoliageTexture(reg, "bushSpray", aniso, foliageVariant, treeTexSize);
  const pineSprayTex = createBotanicalFoliageTexture(reg, "pineSpray", aniso, foliageVariant, treeTexSize);
  const oakCoreTex = createOpaqueCanopyCoreTextures(reg, aniso, foliageVariant);
  const foliageEmissiveHex =
    foliageVariant === "lavender"
      ? "#1a102b"
      : foliageVariant === "teal"
        ? "#081e17"
        : foliageVariant === "frost"
          ? "#101c22"
          : "#13260b";

  const oakCoreMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: oakCoreTex.map,
      bumpMap: oakCoreTex.bumpMap,
      bumpScale: 0.14,
      color: "#8ab054",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.025,
      roughness: 0.94,
      metalness: 0.0,
      vertexColors: true,
    }),
  );
  attachWindSwayShader(oakCoreMat, {
    cacheKey: "oak-crown-core",
    maxHeight: 5.0,
    amp: 0.04,
    speed: 1.65,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: false,
  });

  // Outer sunlit broadleaf boughs use forked natural oak twig photography (`leafSprayTex`)
  // for crisp individual leaves & airy open silhouette rather than solid round card blobs
  const oakCanopyMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: leafSprayTex,
      alphaTest: 0.42,
      color: "#eef6d8",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.035,
      roughness: 0.82,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(oakCanopyMat, {
    cacheKey: "oak-rosette",
    maxHeight: 5.0,
    amp: 0.072,
    speed: 1.9,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: true,
  });

  // Shaded inner crown boughs sit behind outer twigs for authentic 3D forest depth
  const oakShadeMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: oakClusterTex,
      alphaTest: 0.42,
      color: "#8eb064",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.025,
      roughness: 0.92,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(oakShadeMat, {
    cacheKey: "oak-rosette-shade",
    maxHeight: 5.0,
    amp: 0.055,
    speed: 1.75,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: false,
  });

  const oakTwigMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: leafSprayTex,
      alphaTest: 0.42,
      color: "#f2f8e0",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.035,
      roughness: 0.82,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(oakTwigMat, {
    cacheKey: "oak-twig",
    maxHeight: 5.0,
    amp: 0.082,
    speed: 2.05,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: true,
  });

  const bushSprayMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: bushSprayTex,
      alphaTest: 0.42,
      color: "#e6f2d4",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.03,
      roughness: 0.86,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(bushSprayMat, {
    cacheKey: "woodland-bush-spray",
    maxHeight: 2.2,
    amp: 0.052,
    speed: 1.95,
    playerBendStrength: 0.35,
    isInstanced: false,
    isCanopyCrown: false,
    enableBacklight: true,
  });

  const pineCanopyMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: pineSprayTex,
      alphaTest: 0.42,
      color: "#e6f3d8",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.03,
      roughness: 0.88,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(pineCanopyMat, {
    cacheKey: "pine-sprig",
    maxHeight: 5.0,
    amp: 0.06,
    speed: 1.8,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: true,
  });

  const createFoliageDepthMat = (tex: THREE.Texture, alphaTest: number) =>
    reg.trackMaterial(
      new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: tex,
        alphaTest,
      }),
    );
  const oakClusterDepthMat = createFoliageDepthMat(oakClusterTex, 0.42);
  const oakCanopyDepthMat = createFoliageDepthMat(leafSprayTex, 0.42);
  const bushSprayDepthMat = createFoliageDepthMat(bushSprayTex, 0.42);
  const pineCanopyDepthMat = createFoliageDepthMat(pineSprayTex, 0.42);
  const foliageDepthMap = new Map<THREE.Material, THREE.MeshDepthMaterial>([
    [oakCanopyMat, oakCanopyDepthMat],
    [oakShadeMat, oakClusterDepthMat],
    [oakTwigMat, oakCanopyDepthMat],
    [bushSprayMat, bushSprayDepthMat],
    [pineCanopyMat, pineCanopyDepthMat],
  ]);

  const oakCrownCoreGeo = createOakCrownCoreGeo(reg, 0.4, 1.3);
  const oakRosetteLarge = createCuppedLeafBoughGeo(reg, 1.18, false);
  const oakRosetteMedium = createCuppedLeafBoughGeo(reg, 0.94, false);
  const oakRosetteShade = createCuppedLeafBoughGeo(reg, 1.06, true);
  const oakRosetteBush = createCuppedLeafBoughGeo(reg, 0.68, false);
  const oakTwigCardGeo = createCuppedLeafBoughGeo(reg, 0.82, false);
  const bushFernRingGeo = createFernGrassClusterGeo(matReg, 0.52, 0.48);
  const pineBoughGeo = createSculptedPineFrondGeo(reg, 1.48, 1.72);
  const pineSpireGeo = createConiferCrownTipGeo(reg, 1.18, 1.5);

  const crystalMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#a855f7",
          emissive: "#6b21a8",
          emissiveIntensity: 0.32,
          roughness: 0.12,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          transparent: true,
          opacity: 0.9,
        })
      : new THREE.MeshStandardMaterial({
          color: "#a855f7",
          emissive: "#6b21a8",
          emissiveIntensity: 0.32,
          roughness: 0.16,
          metalness: 0.14,
        }),
  );
  const roofMaps = makeRoofShingleTextures(matReg, aniso, "#334155", "#64748b");
  const roofMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: roofMaps.map,
      bumpMap: roofMaps.bumpMap,
      bumpScale: 0.06,
      roughness: 0.72,
      metalness: 0.1,
    }),
  );

  const sceneryProps: CinemaWorldHandles["sceneryProps"] = [];

  // 1. Sculpted Ancient Monolith Rune Arch at the trail destination
  const portalArchGroup = new THREE.Group();
  const portalZ = -20.5;
  const portalGy = groundHeightAt(bp.islandId, 0, portalZ, new Set());
  portalArchGroup.position.set(0, portalGy, portalZ);

  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.7, 0, 0),
    new THREE.Vector3(-2.6, 3.2, 0),
    new THREE.Vector3(-1.4, 5.4, 0),
    new THREE.Vector3(0, 6.0, 0),
    new THREE.Vector3(1.4, 5.4, 0),
    new THREE.Vector3(2.6, 3.2, 0),
    new THREE.Vector3(2.7, 0, 0),
  ]);
  const archGeo = reg.trackGeometry(new THREE.TubeGeometry(archCurve, 28, 0.56, 12, false));
  const archPos = archGeo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < archPos.count; i++) {
    const vx = archPos.getX(i);
    const vy = archPos.getY(i);
    const vz = archPos.getZ(i);
    const n = 1 + 0.12 * Math.sin(vy * 3.1 + vx * 2.2) * Math.cos(vz * 4.0);
    archPos.setXYZ(i, vx * n, vy, vz * n);
  }
  archGeo.computeVertexNormals();
  const archMesh = new THREE.Mesh(archGeo, archStoneMat);
  archMesh.castShadow = true;
  portalArchGroup.add(archMesh);

  for (const pSide of [-1, 1] as const) {
    const baseRock = new THREE.Mesh(createRealisticRockGeo(reg, 1.15, pSide * 3.1), mossyRockMat);
    baseRock.position.set(pSide * 2.8, 0.3, 0);
    portalArchGroup.add(baseRock);
  }

  const archVortexTex = createPortalVortexTexture(reg, cfg.rimTint);
  const portalCoreMat = reg.trackMaterial(
    new THREE.MeshBasicMaterial({
      map: archVortexTex,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const portalEnergyCurtain = new THREE.Mesh(
    reg.trackGeometry(new THREE.CircleGeometry(2.35, 32)),
    portalCoreMat,
  );
  portalEnergyCurtain.position.set(0, 3.05, 0);
  portalArchGroup.add(portalEnergyCurtain);

  const portalPointLight = new THREE.PointLight(
    bp.islandId === "dragons_challenge" ? "#ff7820" : "#38bdf8",
    1.35,
    13,
  );
  portalPointLight.position.set(0, 3.2, 1.2);
  portalArchGroup.add(portalPointLight);
  scene.add(portalArchGroup);

  // 2. Sculpted Quartz Geode Clusters emerging from mossy granite boulders
  const crystalSpans = [
    { x: -3.2, z: 11.5, col: "#38bdf8", emissive: "#0284c7" },
    { x: 3.4, z: 4.2, col: "#a855f7", emissive: "#7e22ce" },
    { x: -3.5, z: -4.5, col: "#34d399", emissive: "#059669" },
    { x: 3.2, z: -12.8, col: "#38bdf8", emissive: "#0369a1" },
  ];
  for (let ci = 0; ci < crystalSpans.length; ci++) {
    const cData = crystalSpans[ci]!;
    const cGy = groundHeightAt(bp.islandId, cData.x, cData.z, new Set());
    const cGroup = new THREE.Group();
    cGroup.position.set(cData.x, cGy, cData.z);

    const cradleRock = new THREE.Mesh(createRealisticRockGeo(reg, 0.72, ci * 2.4 + 1), mossyRockMat);
    cradleRock.position.y = 0.2;
    cGroup.add(cradleRock);

    const cMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: cData.col,
        emissive: cData.emissive,
        emissiveIntensity: 0.18,
        roughness: 0.16,
        metalness: 0.12,
      }),
    );
    for (let s = 0; s < 4; s++) {
      const sH = 0.82 + (s % 3) * 0.3;
      const shard = new THREE.Mesh(
        createSculptedCrystalGeo(reg, 0.14, sH, ci * 5 + s),
        cMat,
      );
      shard.position.set(Math.cos(s * 1.6) * 0.26, sH * 0.4 + 0.1, Math.sin(s * 1.6) * 0.26);
      shard.rotation.z = Math.cos(s * 1.6) * 0.24;
      shard.rotation.x = Math.sin(s * 1.6) * 0.24;
      cGroup.add(shard);
    }
    scene.add(cGroup);
  }

  // 3. Delicate Floating Bronze-Gold Trail Medallions along the path
  const coinMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#d4a030",
      emissive: "#6b420b",
      emissiveIntensity: 0.12,
      roughness: 0.36,
      metalness: 0.82,
    }),
  );
  const coinGeo = reg.trackGeometry(new THREE.CylinderGeometry(0.095, 0.095, 0.026, 20));
  coinGeo.rotateX(Math.PI / 2);
  const coinRimGeo = reg.trackGeometry(new THREE.TorusGeometry(0.095, 0.012, 8, 20));
  const coinSpans = [13.5, 6.0, -2.5, -10.5];
  for (let cni = 0; cni < coinSpans.length; cni++) {
    const cz = coinSpans[cni]!;
    const cgy = groundHeightAt(bp.islandId, 0, cz, new Set());
    const coinGroup = new THREE.Group();
    coinGroup.position.set(0, cgy + 0.72, cz);
    coinGroup.add(new THREE.Mesh(coinGeo, coinMat));
    coinGroup.add(new THREE.Mesh(coinRimGeo, coinMat));
    scene.add(coinGroup);
    sceneryProps.push({
      group: coinGroup,
      phase: cni * 1.5,
      swayAmp: 0.06,
    });
  }

  // ---- 5B. 3D CELESTIAL TWIN MOONS ----
  const moonGroup = new THREE.Group();
  const mainMoonTex = createMoonSurfaceTexture(
    reg,
    cfg.vfxMode === "lava_embers" ? "#fed7aa" : "#e0e7ff",
    cfg.vfxMode === "lava_embers" ? "#c2410c" : "#64748b",
  );
  const mainMoon = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(12, 32, 24)),
    reg.trackMaterial(new THREE.MeshBasicMaterial({ map: mainMoonTex })),
  );
  mainMoon.position.set(-48, 62, -92);
  moonGroup.add(mainMoon);

  const subMoonTex = createMoonSurfaceTexture(
    reg,
    cfg.vfxMode === "lava_embers" ? "#fb923c" : "#c7d2fe",
    cfg.vfxMode === "lava_embers" ? "#9a3412" : "#475569",
  );
  const subMoon = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(5.2, 24, 18)),
    reg.trackMaterial(new THREE.MeshBasicMaterial({ map: subMoonTex })),
  );
  subMoon.position.set(-24, 48, -102);
  moonGroup.add(subMoon);
  scene.add(moonGroup);

  // ---- 5C. REALISTIC OBSTACLES & VEGETATION ----
  const buildLivingTreeInto = (
    target: THREE.Group,
    kind: "tree" | "pine",
    radius: number,
    height: number,
    scMul: number,
    seedIdx: number,
  ) => {
    const trunkH = Math.max(
      kind === "pine" ? 4.0 : 4.15,
      height * (kind === "pine" ? 1.06 : 1.08) * scMul,
    );
    const trunkBaseR = radius * (kind === "pine" ? 0.29 : 0.34) * scMul;
    const trunkTopR = radius * (kind === "pine" ? 0.04 : 0.115) * scMul;

    const trunk = new THREE.Mesh(
      createFlaredTrunkGeo(reg, trunkBaseR, trunkTopR, trunkH, seedIdx * 1.7),
      barkMat,
    );
    target.add(trunk);

    // Exposed gnarled surface roots gripping soil
    const rootCount = kind === "pine" ? 4 : 5;
    for (let r = 0; r < rootCount; r++) {
      const rAng = (r / rootCount) * Math.PI * 2 + seedIdx * 0.7;
      const rootLen = radius * (0.9 + seededRand(seedIdx * 3 + r) * 0.42) * scMul;
      const rootGeo = createOrganicSplineGeo(
        reg,
        [
          new THREE.Vector3(Math.cos(rAng) * trunkBaseR * 0.65, 0.28 * scMul, Math.sin(rAng) * trunkBaseR * 0.65),
          new THREE.Vector3(Math.cos(rAng) * rootLen * 0.62, 0.08 * scMul, Math.sin(rAng) * rootLen * 0.62),
          new THREE.Vector3(Math.cos(rAng) * rootLen, -0.07, Math.sin(rAng) * rootLen),
        ],
        [trunkBaseR * 0.5, trunkBaseR * 0.28, trunkBaseR * 0.09],
        8,
        8,
      );
      target.add(new THREE.Mesh(rootGeo, barkMat));
    }

    if (kind === "pine") {
      // 9 staggered radial whorls of cambered 3D spruce fronds + 4-frond radial crown spire
      const tiers = 9;
      for (let t = 0; t < tiers; t++) {
        const tierRatio = t / (tiers - 1);
        const tierY = trunkH * (0.19 + tierRatio * 0.74);
        const tierScale = (1.28 - tierRatio * 0.8) * scMul;

        const innerTuft = new THREE.Mesh(pineSpireGeo, pineCanopyMat);
        innerTuft.position.set(0, tierY - 0.16 * tierScale, 0);
        innerTuft.rotation.y = seedIdx + t * 0.85;
        innerTuft.scale.set(0.62 * tierScale, 0.72 * tierScale, 0.62 * tierScale);
        target.add(innerTuft);

        const branchesInTier = t < 3 ? 8 : t < 6 ? 6 : 5;
        for (let k = 0; k < branchesInTier; k++) {
          const ang =
            (k / branchesInTier) * Math.PI * 2 +
            t * 0.78 +
            seedIdx * 1.1 +
            (seededRand(seedIdx + t * 7 + k) - 0.5) * 0.22;
          const bLen = 1.14 * tierScale;
          const twigGeo = createOrganicSplineGeo(
            reg,
            [
              new THREE.Vector3(0, tierY, 0),
              new THREE.Vector3(Math.cos(ang) * bLen * 0.55, tierY - 0.08 * tierScale, Math.sin(ang) * bLen * 0.55),
              new THREE.Vector3(Math.cos(ang) * bLen, tierY - 0.13 * tierScale, Math.sin(ang) * bLen),
            ],
            [trunkBaseR * 0.24, trunkBaseR * 0.13, trunkBaseR * 0.05],
            6,
            6,
          );
          target.add(new THREE.Mesh(twigGeo, barkMat));

          const bough = new THREE.Mesh(pineBoughGeo, pineCanopyMat);
          bough.position.set(0, tierY, 0);
          bough.rotation.y = Math.PI * 0.5 - ang;
          bough.rotation.x = -0.06 + tierRatio * 0.18 + (seededRand(k * 3.1 + t) - 0.5) * 0.08;
          bough.scale.set(
            tierScale * (0.94 + seededRand(k * 2.1 + t) * 0.16),
            tierScale,
            tierScale * (0.94 + seededRand(k * 4.3 + t) * 0.16),
          );
          target.add(bough);
        }
      }

      const leaderSpire = new THREE.Mesh(pineSpireGeo, pineCanopyMat);
      leaderSpire.position.set(0, trunkH * 0.9, 0);
      leaderSpire.rotation.y = seedIdx * 0.9;
      leaderSpire.scale.setScalar(0.95 * scMul);
      target.add(leaderSpire);
    } else {
      // Natural Broadleaf Woodland Oak: optional Y-forked twin trunk + outward-cupped layered bough clusters
      const branchTips: THREE.Vector3[] = [new THREE.Vector3(0, trunkH * 1.12, 0)];
      const crownCenter = new THREE.Vector3(0, trunkH * 0.92, 0);
      const hasTwinFork = seedIdx % 2 === 0;
      if (hasTwinFork) {
        const forkYaw = seedIdx * 1.35 + 0.55;
        const forkStartY = trunkH * 0.34;
        const forkMid = new THREE.Vector3(
          Math.cos(forkYaw) * 0.52 * scMul,
          trunkH * 0.62,
          Math.sin(forkYaw) * 0.52 * scMul,
        );
        const forkTop = new THREE.Vector3(
          Math.cos(forkYaw) * 1.12 * scMul,
          trunkH * 0.98,
          Math.sin(forkYaw) * 1.12 * scMul,
        );
        branchTips.push(forkTop);
        const forkGeo = createOrganicSplineGeo(
          reg,
          [new THREE.Vector3(0, forkStartY, 0), forkMid, forkTop],
          [trunkBaseR * 0.66, trunkBaseR * 0.42, trunkBaseR * 0.22],
          10,
          10,
        );
        target.add(new THREE.Mesh(forkGeo, barkMat));

        const subYaw = forkYaw + 0.68;
        const subEnd = new THREE.Vector3(
          forkMid.x + Math.cos(subYaw) * 0.95 * scMul,
          forkMid.y + 0.92 * scMul,
          forkMid.z + Math.sin(subYaw) * 0.95 * scMul,
        );
        branchTips.push(subEnd);
        target.add(
          new THREE.Mesh(
            createOrganicSplineGeo(reg, [forkMid, subEnd], [trunkBaseR * 0.32, trunkBaseR * 0.1], 7, 6),
            barkMat,
          ),
        );
      }

      const limbCount = 5;
      for (let b = 0; b < limbCount; b++) {
        const bAng = (b / limbCount) * Math.PI * 2 + seedIdx * 0.9 + (seededRand(seedIdx + b * 2.1) - 0.5) * 0.35;
        const bStartY = trunkH * (0.46 + (b % 3) * 0.09);
        const reach = (1.66 + seededRand(seedIdx * 3 + b) * 0.56) * scMul;
        const collarPt = new THREE.Vector3(
          Math.cos(bAng) * trunkBaseR * 0.45,
          bStartY + 0.16 * scMul,
          Math.sin(bAng) * trunkBaseR * 0.45,
        );
        const midPt = new THREE.Vector3(
          Math.cos(bAng) * reach * 0.54,
          bStartY + 0.64 * scMul,
          Math.sin(bAng) * reach * 0.54,
        );
        const endPt = new THREE.Vector3(
          Math.cos(bAng) * reach,
          bStartY + (1.14 + seededRand(b * 4.7) * 0.42) * scMul,
          Math.sin(bAng) * reach,
        );
        branchTips.push(endPt);

        const branchGeo = createOrganicSplineGeo(
          reg,
          [new THREE.Vector3(0, bStartY - 0.06 * scMul, 0), collarPt, midPt, endPt],
          [trunkBaseR * 0.62, trunkBaseR * 0.42, trunkBaseR * 0.25, trunkBaseR * 0.1],
          10,
          12,
        );
        target.add(new THREE.Mesh(branchGeo, barkMat));

        for (const side of [-1, 1] as const) {
          const subAng = bAng + side * (0.52 + seededRand(b * 3 + side) * 0.24);
          const forkTip = new THREE.Vector3(
            midPt.x + Math.cos(subAng) * 0.9 * scMul,
            midPt.y + (0.74 + (side > 0 ? 0.24 : 0.06)) * scMul,
            midPt.z + Math.sin(subAng) * 0.9 * scMul,
          );
          branchTips.push(forkTip);
          const subGeo = createOrganicSplineGeo(
            reg,
            [midPt, forkTip],
            [trunkBaseR * 0.24, trunkBaseR * 0.08],
            7,
            6,
          );
          target.add(new THREE.Mesh(subGeo, barkMat));
        }
      }

      // 5 compact darkened interior shadow-leaf clusters tucked strictly inside branch forks
      for (let ci = 0; ci < 5; ci++) {
        const cAng = (ci / 5) * Math.PI * 2 + seedIdx * 0.85;
        const cDist = (ci === 0 ? 0.1 : 0.46) * scMul;
        const coreVolume = new THREE.Mesh(oakCrownCoreGeo, oakCoreMat);
        coreVolume.position.set(
          Math.cos(cAng) * cDist,
          trunkH * (ci === 0 ? 1.02 : 0.9 + (ci % 2) * 0.06),
          Math.sin(cAng) * cDist,
        );
        coreVolume.rotation.y = cAng + seedIdx;
        coreVolume.scale.set(
          (ci === 0 ? 0.8 : 0.68) * scMul,
          (ci === 0 ? 0.72 : 0.6) * scMul,
          (ci === 0 ? 0.8 : 0.68) * scMul,
        );
        target.add(coreVolume);
      }

      const orientOutward = (mesh: THREE.Object3D, pos: THREE.Vector3, rollJitter: number, pitchJitter = 0) => {
        const outDir = pos.clone().sub(crownCenter);
        if (outDir.lengthSq() < 0.01) outDir.set(0, 1, 0);
        outDir.y += 0.22;
        outDir.normalize();
        const lookAtTarget = pos.clone().add(outDir);
        mesh.position.copy(pos);
        mesh.lookAt(lookAtTarget);
        mesh.rotateZ(rollJitter);
        mesh.rotateX(pitchJitter);
      };

      // 10 shaded inner-crown bough clusters oriented outward around upper forks
      for (let si = 0; si < 10; si++) {
        const sAng = (si / 10) * Math.PI * 2 + seedIdx * 0.6;
        const sDist = (si < 2 ? 0.34 : 0.78 + (si % 2) * 0.26) * scMul;
        const sPos = new THREE.Vector3(
          Math.cos(sAng) * sDist,
          trunkH * (0.86 + (si < 2 ? 0.18 : (si % 3) * 0.06)),
          Math.sin(sAng) * sDist,
        );
        const shadeBough = new THREE.Mesh(oakRosetteShade, oakShadeMat);
        orientOutward(
          shadeBough,
          sPos,
          (seededRand(si * 3.1 + seedIdx) - 0.5) * 0.75,
          (seededRand(si * 2.3 + seedIdx) - 0.5) * 0.32,
        );
        shadeBough.scale.setScalar((0.92 + seededRand(si * 5.3) * 0.24) * scMul);
        target.add(shadeBough);
      }

      // Outer sunlit oak leaf sprays anchored around wide branch tips (multi-angled botanical silhouette)
      for (let ti = 0; ti < branchTips.length; ti++) {
        const tip = branchTips[ti]!;
        const outerMain = new THREE.Mesh(
          ti % 3 === 0 ? oakRosetteLarge : oakRosetteMedium,
          ti % 4 === 1 ? oakTwigMat : oakCanopyMat,
        );
        orientOutward(
          outerMain,
          tip,
          (seededRand(seedIdx * 2 + ti) - 0.5) * 0.85,
          (seededRand(seedIdx * 4 + ti) - 0.5) * 0.36,
        );
        outerMain.scale.setScalar((0.95 + seededRand(ti * 4.1) * 0.28) * scMul);
        target.add(outerMain);

        // Twin companion leaf sprays giving proportional dense foliage around close-up boughs
        for (let cp = 0; cp < 2; cp++) {
          const companionPos = new THREE.Vector3(
            tip.x + (seededRand(ti * 6.1 + cp * 2.7) - 0.5) * 0.68 * scMul,
            tip.y + (cp === 0 ? 0.24 : -0.14) * scMul + seededRand(ti * 1.9 + cp) * 0.2 * scMul,
            tip.z + (seededRand(ti * 8.3 + cp * 3.9) - 0.5) * 0.68 * scMul,
          );
          const companion = new THREE.Mesh(
            cp === 0 ? oakRosetteMedium : oakTwigCardGeo,
            cp === 0 ? oakCanopyMat : oakTwigMat,
          );
          orientOutward(
            companion,
            companionPos,
            (seededRand(ti * 3.7 + cp) - 0.5) * 0.9,
            (cp === 0 ? -0.24 : 0.14) + (seededRand(ti * 5.1 + cp) - 0.5) * 0.3,
          );
          companion.scale.setScalar((0.86 + seededRand(ti * 2.9 + cp) * 0.24) * scMul);
          target.add(companion);
        }
      }

      // 24 crisp outer sunlit twig sprays framing the airy canopy skirt & apex
      for (let tw = 0; tw < 24; tw++) {
        const phi = (tw / 24) * Math.PI * 2 + seedIdx * 1.3;
        const elev = tw < 7 ? trunkH * (1.13 + (tw % 2) * 0.08) : trunkH * (0.74 + (tw % 3) * 0.13);
        const radDist = tw < 7 ? 0.48 * scMul : (1.42 + (tw % 3) * 0.34) * scMul;
        const twPos = new THREE.Vector3(Math.cos(phi) * radDist, elev, Math.sin(phi) * radDist);
        const twigSpray = new THREE.Mesh(oakTwigCardGeo, tw % 3 === 0 ? oakCanopyMat : oakTwigMat);
        orientOutward(
          twigSpray,
          twPos,
          (seededRand(tw * 7.3) - 0.5) * 0.8,
          (tw < 7 ? -0.32 : 0.12) + (seededRand(tw * 4.9) - 0.5) * 0.28,
        );
        twigSpray.scale.setScalar((0.9 + seededRand(tw * 3.3) * 0.28) * scMul);
        target.add(twigSpray);
      }
    }
  };

  bp.obstacles.forEach((obs, idx) => {
    const gy = groundHeightAt(bp.islandId, obs.x, obs.z, new Set());
    const g = new THREE.Group();
    g.position.set(obs.x, gy, obs.z);
    const scMul = obs.scale ?? 1;

    const contactShadow = new THREE.Mesh(
      reg.trackGeometry(new THREE.PlaneGeometry(obs.radius * 2.6 * scMul, obs.radius * 2.6 * scMul)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          map: createSoftContactShadowTex(reg),
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        }),
      ),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    g.add(contactShadow);

    if (obs.kind === "tree" || obs.kind === "pine") {
      buildLivingTreeInto(g, obs.kind, obs.radius, obs.height, scMul, idx);
    } else if (obs.kind === "rock") {
      const rock = new THREE.Mesh(createRealisticRockGeo(reg, obs.radius * 1.18 * scMul, idx * 4.1), mossyRockMat);
      rock.position.y = obs.radius * 0.24 * scMul;
      rock.scale.set(1.22, 0.92, 1.15);
      rock.rotation.y = idx * 1.1;
      g.add(rock);
      const pebble = new THREE.Mesh(createRealisticRockGeo(reg, obs.radius * 0.48 * scMul, idx * 2.3), mossyRockMat);
      pebble.position.set(obs.radius * 0.88 * scMul, obs.radius * 0.1 * scMul, obs.radius * 0.48 * scMul);
      g.add(pebble);
    } else if (obs.kind === "crystal_pillar") {
      const mainH = obs.height * scMul;
      const baseBoulder = new THREE.Mesh(createRealisticRockGeo(reg, obs.radius * 0.9, idx * 3.1), mossyRockMat);
      baseBoulder.position.y = obs.radius * 0.25;
      g.add(baseBoulder);

      const centerCrystal = new THREE.Mesh(
        createSculptedCrystalGeo(reg, obs.radius * 0.42, mainH, idx * 2.1),
        crystalMat,
      );
      centerCrystal.position.y = mainH * 0.5;
      g.add(centerCrystal);

      const shardCount = 5;
      for (let s = 0; s < shardCount; s++) {
        const sAng = (s / shardCount) * Math.PI * 2 + idx;
        const sH = mainH * (0.46 + (s % 3) * 0.16);
        const sRad = obs.radius * (0.22 - (s % 2) * 0.05);
        const shard = new THREE.Mesh(
          createSculptedCrystalGeo(reg, sRad, sH, idx * 4 + s),
          crystalMat,
        );
        const distOut = obs.radius * 0.5;
        shard.position.set(Math.cos(sAng) * distOut, sH * 0.44, Math.sin(sAng) * distOut);
        shard.rotation.z = Math.cos(sAng) * 0.28;
        shard.rotation.x = Math.sin(sAng) * 0.28;
        g.add(shard);
      }
    } else if (obs.kind === "mushroom") {
      const stemH = obs.height * 0.72 * scMul;
      const stem = new THREE.Mesh(
        createCurvedMushroomStemGeo(reg, obs.radius * 0.26, stemH, idx * 1.9),
        reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#ede6da", roughness: 0.84 })),
      );
      g.add(stem);
      const cap = new THREE.Mesh(
        createRuffledMushroomCapGeo(reg, obs.radius * 0.98 * scMul, idx * 2.7),
        reg.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: idx % 2 === 0 ? "#9f1239" : "#6d28d9",
            roughness: 0.62,
            emissive: idx % 2 === 0 ? "#be123c" : "#7c3aed",
            emissiveIntensity: 0.35,
          }),
        ),
      );
      cap.position.set(Math.sin(Math.PI + idx * 1.9) * obs.radius * 0.12, stemH * 0.82, 0);
      g.add(cap);
    } else {
      const h = obs.height * scMul;
      const baseR = obs.radius * 0.92;
      const baseRock = new THREE.Mesh(createRealisticRockGeo(reg, baseR * 1.25, idx * 2.3), mossyRockMat);
      baseRock.position.y = baseR * 0.22;
      g.add(baseRock);

      if (obs.kind === "castle_tower") {
        const towerPts = [
          new THREE.Vector2(baseR * 1.15, 0),
          new THREE.Vector2(baseR * 0.98, h * 0.25),
          new THREE.Vector2(baseR * 0.9, h * 0.85),
          new THREE.Vector2(baseR * 1.16, h * 0.92),
          new THREE.Vector2(baseR * 1.16, h * 1.05),
          new THREE.Vector2(baseR * 0.82, h * 1.05),
        ];
        const baseKeep = new THREE.Mesh(reg.trackGeometry(new THREE.LatheGeometry(towerPts, 16)), archStoneMat);
        g.add(baseKeep);

        const slitWindow = new THREE.Mesh(
          reg.trackGeometry(new THREE.CapsuleGeometry(baseR * 0.1, baseR * 0.22, 4, 10)),
          reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.9 })),
        );
        slitWindow.position.set(0, h * 0.62, baseR * 0.86);
        g.add(slitWindow);

        const roofPts = [
          new THREE.Vector2(baseR * 1.28, 0),
          new THREE.Vector2(baseR * 0.85, h * 0.22),
          new THREE.Vector2(baseR * 0.35, h * 0.44),
          new THREE.Vector2(0.03, h * 0.64),
        ];
        const roof = new THREE.Mesh(reg.trackGeometry(new THREE.LatheGeometry(roofPts, 16)), roofMat);
        roof.position.y = h * 1.04;
        g.add(roof);
      } else {
        // Natural weathered mossy granite monolith dressed with ivy/woodland foliage (never a bare pole)
        const monolith = new THREE.Mesh(
          createCarvedRunestoneGeo(reg, idx * 3.7),
          mossyRockMat,
        );
        monolith.scale.set(baseR * 1.75, h * 1.05, baseR * 1.45);
        monolith.position.y = h * 0.56;
        g.add(monolith);

        const sideBoulder = new THREE.Mesh(
          createRealisticRockGeo(reg, baseR * 0.72, idx * 5.3),
          mossyRockMat,
        );
        sideBoulder.position.set(baseR * 0.85, baseR * 0.18, baseR * 0.4);
        g.add(sideBoulder);

        if (bp.islandId !== "dragons_challenge") {
          for (let lv = 0; lv < 2; lv++) {
            const ivyTuft = new THREE.Mesh(oakRosetteBush, lv === 0 ? oakShadeMat : oakCanopyMat);
            ivyTuft.position.set(
              (lv === 0 ? -0.35 : 0.42) * baseR,
              h * (0.28 + lv * 0.22),
              (lv === 0 ? 0.52 : -0.45) * baseR,
            );
            ivyTuft.scale.setScalar(0.58 * scMul);
            g.add(ivyTuft);
          }
        }
      }
    }

    setCastAndReceive(g, true, true, foliageDepthMap);
    scene.add(g);
    sceneryProps.push({
      group: g,
      phase: idx * 1.37,
      swayAmp: obs.kind === "tree" || obs.kind === "pine" ? 0.014 : 0,
    });
  });

  // ---- 5D. CLOSE WOODLAND DETAIL: FRAMING TREES, LEAFY BUSHES, FALLEN MOSSY LOGS & TRAIL MUSHROOMS ----
  if (bp.islandId !== "dragons_challenge") {
    const bushFernMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: cloverFernTex,
        alphaTest: 0.36,
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(bushFernMat, {
      cacheKey: "bush-fern-ring-photo",
      maxHeight: 0.48,
      amp: 0.045,
      speed: 1.9,
      playerBendStrength: 0.35,
      isInstanced: false,
      enableBacklight: true,
    });

    const buildWoodlandBush = (bx: number, bz: number, gy: number, scB: number, seed: number) => {
      const bush = new THREE.Group();
      bush.position.set(bx, gy, bz);

      // Branching gnarled woody shrub stems radiating outward from soil mound
      for (let st = 0; st < 5; st++) {
        const sAng = (st / 5) * Math.PI * 2 + seed;
        const mid = new THREE.Vector3(Math.cos(sAng) * 0.16 * scB, 0.22 * scB, Math.sin(sAng) * 0.16 * scB);
        const tip = new THREE.Vector3(Math.cos(sAng) * 0.38 * scB, 0.42 * scB, Math.sin(sAng) * 0.38 * scB);
        const twig = new THREE.Mesh(
          createOrganicSplineGeo(reg, [new THREE.Vector3(0, -0.02, 0), mid, tip], [0.042 * scB, 0.024 * scB, 0.01 * scB], 6, 5),
          barkMat,
        );
        bush.add(twig);
      }

      // 3 compact dark interior shadow-leaf cushions tucked inside stem forks so bushes are never hollow/papery
      for (let ic = 0; ic < 3; ic++) {
        const iAng = (ic / 3) * Math.PI * 2 + seed * 0.6;
        const core = new THREE.Mesh(oakCrownCoreGeo, oakCoreMat);
        core.position.set(Math.cos(iAng) * 0.14 * scB, (0.24 + (ic === 0 ? 0.08 : 0)) * scB, Math.sin(iAng) * 0.14 * scB);
        core.scale.set(0.62 * scB, 0.52 * scB, 0.62 * scB);
        bush.add(core);
      }

      // 3D arched basal woodland fern ring framing shrub base (Ref Image 1!)
      const fernSkirt = new THREE.Mesh(bushFernRingGeo, bushFernMat);
      fernSkirt.position.set(0, 0.01, 0);
      fernSkirt.rotation.y = seed;
      fernSkirt.scale.setScalar(0.95 * scB);
      bush.add(fernSkirt);

      const bushCenter = new THREE.Vector3(0, 0.24 * scB, 0);
      const orientBushBough = (mesh: THREE.Object3D, pos: THREE.Vector3, roll: number) => {
        const outDir = pos.clone().sub(bushCenter);
        if (outDir.lengthSq() < 0.005) outDir.set(0, 1, 0);
        outDir.normalize();
        mesh.position.copy(pos);
        mesh.lookAt(pos.clone().add(outDir));
        mesh.rotateZ(roll);
      };

      // 8 dense inner/mid shrub leaf clusters
      for (let sp = 0; sp < 8; sp++) {
        const spAng = (sp / 8) * Math.PI * 2 + seed * 0.9;
        const radDist = sp < 2 ? 0.1 * scB : (0.28 + (sp % 2) * 0.12) * scB;
        const rosette = new THREE.Mesh(
          oakRosetteBush,
          sp % 2 === 0 ? oakShadeMat : bushSprayMat,
        );
        orientBushBough(
          rosette,
          new THREE.Vector3(
            Math.cos(spAng) * radDist,
            (sp < 2 ? 0.48 : 0.26 + (sp % 3) * 0.09) * scB,
            Math.sin(spAng) * radDist,
          ),
          (seededRand(seed + sp) - 0.5) * 0.55,
        );
        rosette.scale.setScalar(scB * (sp < 2 ? 0.72 : 0.62 + (sp % 2) * 0.1));
        bush.add(rosette);
      }
      // 7 crisp outer woodland leaf sprigs oriented outward in layered tiers
      for (let tw = 0; tw < 7; tw++) {
        const tAng = (tw / 7) * Math.PI * 2 + seed * 1.3;
        const sprig = new THREE.Mesh(oakRosetteBush, tw % 3 === 0 ? oakTwigMat : bushSprayMat);
        orientBushBough(
          sprig,
          new THREE.Vector3(
            Math.cos(tAng) * (tw === 0 ? 0.06 : 0.34) * scB,
            (tw === 0 ? 0.54 : 0.34 + (tw % 2) * 0.08) * scB,
            Math.sin(tAng) * (tw === 0 ? 0.06 : 0.34) * scB,
          ),
          (seededRand(tw + seed) - 0.5) * 0.5,
        );
        sprig.scale.setScalar(scB * (tw === 0 ? 0.74 : 0.66));
        bush.add(sprig);
      }
      setCastAndReceive(bush, true, true, foliageDepthMap);
      scene.add(bush);
      sceneryProps.push({ group: bush, phase: seed, swayAmp: 0.012 });
    };

    // Closer woodland bushes along both sides of the main adventure trail & riverbanks
    const bushSlots = 18;
    for (let bi = 0; bi < bushSlots; bi++) {
      const side = bi % 2 === 0 ? -1 : 1;
      const bz = 17.5 - bi * 2.1 + (seededRand(bi * 4.3) - 0.5) * 0.9;
      const trailMid = Math.sin(bz * 0.25) * 0.55;
      const bx = trailMid + side * (2.35 + seededRand(bi * 7.1) * 3.4);
      const gy = groundHeightAt(bp.islandId, bx, bz, new Set());
      if (gy >= 0.06 && isClearOfProps(bx, bz, 2.05, 1.35)) {
        buildWoodlandBush(bx, bz, gy, 0.8 + seededRand(bi * 2.9) * 0.45, bi * 1.7 + 4.1);
      }
    }

    // Lush riverbank shrubs & mossy granite boulders flanking curved water banks
    for (const wz of bp.waterZones) {
      if (wz.kind === "lava") continue;
      const matchCut = bp.riverCuts.find((c) => Math.abs(c.z - wz.z) < 2.5) ?? bp.riverCuts[0];
      for (let rb = 0; rb < 22; rb++) {
        const edgeSign = rb % 2 === 0 ? -1 : 1;
        const rbx = wz.x + (seededRand(rb * 6.1 + wz.x) - 0.5) * wz.width * 0.86;
        const meander = matchCut
          ? riverCutMeander(matchCut, rbx)
          : { centerZ: wz.z, halfDepth: wz.depth * 0.5, xEdgeFade: 1 };
        const rbz = meander.centerZ + edgeSign * (meander.halfDepth + 0.18 + seededRand(rb * 3.3) * 0.65);
        const onBridge = bp.bridges.some(
          (br) => Math.abs(rbx - br.x) < br.width * 0.56 && Math.abs(rbz - br.z) < br.length * 0.65,
        );
        const rgy = groundHeightAt(bp.islandId, rbx, rbz, new Set());
        if (!onBridge && rgy >= 0.02 && isClearOfProps(rbx, rbz, 1.35, 0.95)) {
          if (rb % 3 === 0) {
            buildWoodlandBush(rbx, rbz, rgy, 0.72 + seededRand(rb * 4.9) * 0.38, rb * 2.3 + wz.z);
          } else {
            const bankBoulder = new THREE.Mesh(
              createRealisticRockGeo(reg, 0.46 + seededRand(rb * 2.1) * 0.42, rb + wz.x),
              mossyRockMat,
            );
            bankBoulder.position.set(rbx, rgy + 0.08, rbz);
            bankBoulder.scale.set(1.22, 0.82, 1.08);
            setCastAndReceive(bankBoulder, true, true);
            scene.add(bankBoulder);
          }
        }
      }
    }

    // Extra closer woodland trees safely off the central trail using unified Y-forked oak architecture
    const extraTreeCount = quality.tier === "eco" ? 5 : 9;
    let placedTrees = 0;
    for (let ti = 0; ti < 28 && placedTrees < extraTreeCount; ti++) {
      const side = ti % 2 === 0 ? -1 : 1;
      const tz = 15.8 - ti * 1.32;
      const trailMid = Math.sin(tz * 0.25) * 0.55;
      const tx = trailMid + side * (4.15 + seededRand(ti * 6.13) * 3.8);
      const gy = groundHeightAt(bp.islandId, tx, tz, new Set());
      if (gy >= 0.08 && isClearOfProps(tx, tz, 3.65, 2.45)) {
        const treeG = new THREE.Group();
        treeG.position.set(tx, gy, tz);
        const kind: "tree" | "pine" = ti % 4 === 2 ? "pine" : "tree";
        const scTree = 0.88 + seededRand(ti * 3.7) * 0.36;
        buildLivingTreeInto(treeG, kind, 0.98, 4.05, scTree, ti + 100);
        setCastAndReceive(treeG, true, true, foliageDepthMap);
        scene.add(treeG);
        sceneryProps.push({ group: treeG, phase: ti * 1.15, swayAmp: 0.015 });
        placedTrees++;
      }
    }

    // Fallen mossy forest logs with tiny wild mushroom caps
    const logCapMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#b45309", roughness: 0.62 }),
    );
    const logStemMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#f5efe6", roughness: 0.8 }),
    );
    for (let lgi = 0; lgi < 4; lgi++) {
      const side = lgi % 2 === 0 ? 1 : -1;
      const lz = 12.0 - lgi * 8.2;
      const trailMid = Math.sin(lz * 0.25) * 0.55;
      const lx = trailMid + side * (2.5 + seededRand(lgi * 4.7) * 1.4);
      const gy = groundHeightAt(bp.islandId, lx, lz, new Set());
      if (gy >= 0.05 && isClearOfProps(lx, lz, 2.0, 1.3)) {
        const logGroup = new THREE.Group();
        logGroup.position.set(lx, gy + 0.11, lz);
        logGroup.rotation.y = seededRand(lgi * 9.3) * Math.PI;
        const logMesh = new THREE.Mesh(createFlaredTrunkGeo(reg, 0.22, 0.16, 1.65, lgi * 3.1), barkMat);
        logMesh.rotation.z = Math.PI / 2;
        logMesh.position.x = 0.82;
        logGroup.add(logMesh);
        for (let m = 0; m < 3; m++) {
          const mSt = new THREE.Mesh(createCurvedMushroomStemGeo(reg, 0.035, 0.14, m), logStemMat);
          mSt.position.set(-0.3 + m * 0.28, 0.14, (m - 1) * 0.06);
          logGroup.add(mSt);
          const mCp = new THREE.Mesh(createRuffledMushroomCapGeo(reg, 0.1, m + lgi), logCapMat);
          mCp.position.set(-0.3 + m * 0.28, 0.27, (m - 1) * 0.06);
          logGroup.add(mCp);
        }
        setCastAndReceive(logGroup, true, true);
        scene.add(logGroup);
      }
    }
  }

  // No milky additive sunbeam planes across the viewport
  const sunbeams: THREE.Mesh[] = [];

  // ---- 7. HERO FOX: SELECTABLE SMOOTH 3D HERO ROSTER ----
  const initialRig = createFoxHero3D(reg, quality, heroId, aniso);
  initialRig.root.position.set(
    bp.spawn.x,
    groundHeightAt(bp.islandId, bp.spawn.x, bp.spawn.z, new Set()),
    bp.spawn.z,
  );
  initialRig.root.rotation.y = Math.PI;
  scene.add(initialRig.root);

  // ---- 8. REAL 3D COLLECTIBLES ----
  const goldMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#f5b82e",
      emissive: "#78350f",
      emissiveIntensity: 0.2,
      roughness: 0.22,
      metalness: 0.9,
    }),
  );
  const collectibleSprites = new Map<string, { group: THREE.Group; baseY: number; spinSpeed: number }>();
  for (const col of bp.collectibles) {
    const gy = groundHeightAt(bp.islandId, col.x, col.z, new Set());
    const cg = new THREE.Group();
    const baseY = gy + 0.92;
    cg.position.set(col.x, baseY, col.z);

    if (col.kind === "coin") {
      const rim = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.165, 0.024, 10, 22)), goldMat);
      cg.add(rim);
      const disc = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.15, 0.15, 0.036, 20)), goldMat);
      disc.rotation.x = Math.PI / 2;
      cg.add(disc);
    } else if (col.kind === "crystal") {
      const upperGem = new THREE.Mesh(createSculptedCrystalGeo(reg, 0.28, 0.52, col.x), crystalMat);
      upperGem.position.y = 0.22;
      cg.add(upperGem);
      const lowerGem = new THREE.Mesh(createSculptedCrystalGeo(reg, 0.28, 0.42, col.z), crystalMat);
      lowerGem.rotation.z = Math.PI;
      lowerGem.position.y = -0.18;
      cg.add(lowerGem);
    } else {
      const bow = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.18, 0.045, 10, 18)), goldMat);
      bow.position.y = 0.22;
      cg.add(bow);
      const shaft = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.036, 0.036, 0.45, 10)), goldMat);
      shaft.position.y = -0.14;
      cg.add(shaft);
      const tooth = new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.04, 0.08, 4, 8)), goldMat);
      tooth.rotation.z = Math.PI / 2;
      tooth.position.set(0.08, -0.28, 0);
      cg.add(tooth);
    }

    setCastAndReceive(cg, true, false);
    scene.add(cg);
    collectibleSprites.set(col.id, { group: cg, baseY, spinSpeed: col.kind === "crystal" ? 1.8 : 2.4 });
  }

  // ---- 9. BEVELED OAK-AND-IRON TREASURE COFFERS ----
  const ironMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#333942", roughness: 0.42, metalness: 0.78 }),
  );
  const chestActors: CinemaWorldHandles["chestActors"] = new Map();
  const chestBaseGeo = createRoundedChestBaseGeo(reg);
  for (const ch of bp.chests) {
    const gy = groundHeightAt(bp.islandId, ch.x, ch.z, new Set());
    const root = new THREE.Group();
    root.position.set(ch.x, gy, ch.z);

    const baseBox = new THREE.Mesh(chestBaseGeo, woodMat);
    baseBox.position.y = 0.34;
    root.add(baseBox);

    for (const sx of [-0.52, 0.52] as const) {
      const bandCurve = createOrganicSplineGeo(
        reg,
        [
          new THREE.Vector3(sx, 0.02, -0.45),
          new THREE.Vector3(sx, 0.65, -0.45),
          new THREE.Vector3(sx, 0.65, 0.45),
          new THREE.Vector3(sx, 0.02, 0.45),
        ],
        [0.045, 0.045, 0.045, 0.045],
        8,
        12,
      );
      root.add(new THREE.Mesh(bandCurve, ironMat));
    }

    const clasp = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.11, 12, 10)), goldMat);
    clasp.scale.set(1.1, 1.35, 0.55);
    clasp.position.set(0, 0.56, 0.46);
    root.add(clasp);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.68, -0.44);
    const lidMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.46, 0.46, 1.38, 16, 1, false, 0, Math.PI)),
      woodMat,
    );
    lidMesh.rotation.z = Math.PI / 2;
    lidMesh.position.set(0, 0, 0.44);
    lidPivot.add(lidMesh);
    root.add(lidPivot);

    const innerGlow = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.32, 10, 10)),
      reg.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: "#fef08a",
          emissive: "#fbbf24",
          emissiveIntensity: 1.35,
        }),
      ),
    );
    innerGlow.position.set(0, 0.62, 0);
    innerGlow.visible = false;
    root.add(innerGlow);

    const beamMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.65, 0.32, 3.2, 14, 1, true)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: "#fde047",
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
    );
    beamMesh.position.y = 2.0;
    root.add(beamMesh);

    setCastAndReceive(root, true, true);
    scene.add(root);
    chestActors.set(ch.id, { root, lidPivot, beamMesh, innerGlow, openAmount: 0 });
  }

  // ---- 10. SCULPTED CARVED STONE RUNE GATES ----
  const gateActors: CinemaWorldHandles["gateActors"] = new Map();
  const gateVortexTex = createPortalVortexTexture(reg, "#fbbf24");
  for (const g of bp.gates) {
    const gy = groundHeightAt(bp.islandId, g.x, g.z, new Set());
    const root = new THREE.Group();
    root.position.set(g.x, gy, g.z);
    if (g.axis === "x") root.rotation.y = Math.PI / 2;

    const span = Math.max(2.6, g.width * 0.55);
    const gateCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-span * 0.52, 0, 0),
      new THREE.Vector3(-span * 0.5, 2.3, 0),
      new THREE.Vector3(-span * 0.28, 3.4, 0),
      new THREE.Vector3(0, 3.7, 0),
      new THREE.Vector3(span * 0.28, 3.4, 0),
      new THREE.Vector3(span * 0.5, 2.3, 0),
      new THREE.Vector3(span * 0.52, 0, 0),
    ]);
    const gateArchMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.TubeGeometry(gateCurve, 24, 0.42, 12, false)),
      archStoneMat,
    );
    root.add(gateArchMesh);

    for (const side of [-1, 1] as const) {
      const rockFoot = new THREE.Mesh(createRealisticRockGeo(reg, 0.72, side * 4.2), mossyRockMat);
      rockFoot.position.set(side * span * 0.54, 0.22, 0);
      root.add(rockFoot);
    }

    const keystoneMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#fbbf24",
        emissive: "#f59e0b",
        emissiveIntensity: 0.9,
        roughness: 0.22,
      }),
    );
    const keystone = new THREE.Mesh(createSculptedCrystalGeo(reg, 0.24, 0.65, 1.7), keystoneMat);
    keystone.position.set(0, 3.65, 0.35);
    root.add(keystone);

    const barrierMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.CircleGeometry(span * 0.46, 28)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          map: gateVortexTex,
          color: "#fbbf24",
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    barrierMesh.position.set(0, 1.8, 0);
    root.add(barrierMesh);

    setCastAndReceive(root, true, true);
    scene.add(root);
    gateActors.set(g.id, { root, barrierMesh, keystoneMat });
  }

  // ---- 11. REAL 3D FOX GUARDIAN NPCs ----
  const npcActors: CinemaWorldHandles["npcActors"] = new Map();
  bp.npcs.forEach((npc, idx) => {
    const role: "mage" | "samurai" | "archer" =
      idx % 3 === 0 ? "archer" : idx % 3 === 1 ? "mage" : "samurai";
    const rig = createGuardianFox3D(
      reg,
      quality,
      npc.color || "#1e3a8a",
      npc.accentColor || "#f59e0b",
      role,
      aniso,
    );
    const gy = groundHeightAt(bp.islandId, npc.x, npc.z, new Set());
    rig.root.position.set(npc.x, gy, npc.z);
    scene.add(rig.root);
    npcActors.set(npc.id, rig);
  });

  // ---- 11B. ON-PATH INTERACTIVE WORD RUNESTONE SHRINES (Natural Granite Boulder + Carved Obelisk) ----
  const wordRuneActors: CinemaWorldHandles["wordRuneActors"] = new Map();
  const runeAuraTex = createSoftBokehTexture(reg);
  for (const rune of bp.wordRunes ?? []) {
    const gy = groundHeightAt(bp.islandId, rune.x, rune.z, new Set());
    const root = new THREE.Group();
    const baseY = gy + (rune.yOffset ?? 0);
    root.position.set(rune.x, baseY, rune.z);

    // Mossy granite shrine stone pedestal
    const pedestal = new THREE.Mesh(createRealisticRockGeo(reg, 0.64, rune.x + rune.z), mossyRockMat);
    pedestal.position.y = 0.14;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    root.add(pedestal);

    const initialLocked = rune.difficulty !== "easy";
    const diffColor = initialLocked
      ? "#64748b"
      : rune.difficulty === "hard"
        ? "#a855f7"
        : rune.difficulty === "medium"
          ? "#f59e0b"
          : "#10b981";
    const runeMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: graniteMaps.map,
        bumpMap: graniteMaps.bumpMap,
        bumpScale: 0.08,
        color: initialLocked ? "#858d96" : "#a8b2ba",
        emissive: initialLocked ? "#334155" : diffColor,
        emissiveIntensity: initialLocked ? 0.04 : 0.12,
        roughness: 0.84,
        metalness: 0.05,
      }),
    );

    // Carved chiseled runestone monolith (no 6-sided pointy cone!)
    const runeStone = new THREE.Mesh(
      createCarvedRunestoneGeo(reg, rune.x * 0.7 + rune.z),
      runeMat,
    );
    runeStone.position.y = 1.06;
    runeStone.castShadow = true;
    root.add(runeStone);

    // Ground-hugging engraved stone sigil circle (never a mid-air neon hoop!)
    const haloMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.RingGeometry(0.76, 0.88, 32)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: diffColor,
          transparent: true,
          opacity: initialLocked ? 0.2 : 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    haloMesh.rotation.x = -Math.PI / 2;
    haloMesh.position.y = 0.05;
    root.add(haloMesh);

    // Minimal subtle shimmer sprite (zero fog-like halo)
    const auraSprite = new THREE.Sprite(
      reg.trackMaterial(
        new THREE.SpriteMaterial({
          map: runeAuraTex,
          color: diffColor,
          transparent: true,
          opacity: initialLocked ? 0.02 : 0.08,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    auraSprite.position.y = 1.18;
    auraSprite.scale.set(1.1, 1.1, 1);
    root.add(auraSprite);

    const badgeTex = createWordRuneBadgeTexture(reg, rune, false, initialLocked);
    const badgeMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.PlaneGeometry(2.55, 0.88)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          map: badgeTex,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    badgeMesh.position.y = 2.42;
    root.add(badgeMesh);

    scene.add(root);
    wordRuneActors.set(rune.id, {
      root,
      runeStone,
      haloMesh,
      badgeMesh,
      auraSprite,
      difficulty: rune.difficulty,
      baseY,
      runeMat,
      badgeSolved: false,
      badgeLocked: initialLocked,
      rune,
    });
  }

  // ---- 12. ORGANIC SCULPTED CREATURES ----
  const enemyActors: CinemaWorldHandles["enemyActors"] = new Map();
  for (const en of bp.enemies) {
    const gy = groundHeightAt(bp.islandId, en.x, en.z, new Set());
    const root = new THREE.Group();
    root.position.set(en.x, gy, en.z);

    const coreMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: en.color || "#7c3aed",
        emissive: en.color || "#5b21b6",
        emissiveIntensity: 0.34,
        roughness: 0.28,
        metalness: 0.12,
      }),
    );

    const bodyPts =
      en.kind === "crab"
        ? [
            new THREE.Vector2(0.02, 0),
            new THREE.Vector2(0.62, 0.14),
            new THREE.Vector2(0.68, 0.35),
            new THREE.Vector2(0.45, 0.58),
            new THREE.Vector2(0.02, 0.66),
          ]
        : [
            new THREE.Vector2(0.02, 0),
            new THREE.Vector2(0.52, 0.16),
            new THREE.Vector2(0.58, 0.48),
            new THREE.Vector2(0.44, 0.82),
            new THREE.Vector2(0.18, 1.05),
            new THREE.Vector2(0.02, 1.15),
          ];
    const bodyGeo = reg.trackGeometry(new THREE.LatheGeometry(bodyPts, 20));
    const coreMesh = new THREE.Mesh(bodyGeo, coreMat);
    coreMesh.position.y = 0.28;
    root.add(coreMesh);

    const eyeMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#fef08a", emissive: "#fde047", emissiveIntensity: 1.1 }),
    );
    for (const sx of [-0.18, 0.18] as const) {
      const eye = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.09, 12, 10)), eyeMat);
      eye.position.set(sx, 0.78, 0.46);
      root.add(eye);
    }

    const ringGroup = new THREE.Group();
    ringGroup.position.y = 0.72;
    if (en.kind === "crab") {
      for (const side of [-1, 1] as const) {
        const claw = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.2, 0.06, 8, 14, Math.PI * 1.3)), coreMat);
        claw.position.set(side * 0.68, -0.1, 0.35);
        claw.rotation.y = side * 0.5;
        ringGroup.add(claw);
      }
    } else {
      for (let s = 0; s < 3; s++) {
        const a = (s / 3) * Math.PI * 2;
        const wisp = new THREE.Mesh(createFallenLeafGeo(reg), mossyRockMat);
        wisp.scale.setScalar(1.8);
        wisp.position.set(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
        wisp.rotation.y = a;
        ringGroup.add(wisp);
      }
    }
    root.add(ringGroup);

    setCastAndReceive(root, true, true);
    scene.add(root);
    enemyActors.set(en.id, { root, coreMesh, ringGroup, coreMat, kind: en.kind });
  }

  // ---- 13. ARTICULATED ORGANIC DRAGON / TITAN BOSS ----
  let bossActor: CinemaWorldHandles["bossActor"] = null;
  if (bp.boss) {
    const b = bp.boss;
    const isDragon = b.kind === "fire_dragon";
    const gy = groundHeightAt(bp.islandId, b.x, b.z, new Set());
    const root = new THREE.Group();
    root.position.set(b.x, gy, b.z);

    const bodyMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDragon ? "#7c1d18" : "#4338ca",
        emissive: isDragon ? "#9a3412" : "#3730a3",
        emissiveIntensity: 0.25,
        roughness: 0.54,
        metalness: 0.22,
      }),
    );
    const hornMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#fbbf24", roughness: 0.35, metalness: 0.65 }),
    );
    const wingMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDragon ? "#b91c1c" : "#6366f1",
        emissive: isDragon ? "#ea580c" : "#818cf8",
        emissiveIntensity: 0.22,
        roughness: 0.6,
        side: THREE.DoubleSide,
      }),
    );

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 2.1;
    root.add(bodyPivot);

    const torso = new THREE.Mesh(
      createOrganicSplineGeo(
        reg,
        [
          new THREE.Vector3(0, -0.5, -0.8),
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0.55, 0.75),
        ],
        [0.85, 1.25, 0.95],
        18,
        16,
      ),
      bodyMat,
    );
    bodyPivot.add(torso);

    // Sculpted dorsal spinal ridge crests
    for (let sp = 0; sp < 5; sp++) {
      const spine = new THREE.Mesh(
        createOrganicSplineGeo(
          reg,
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0.25, -0.08),
            new THREE.Vector3(0, 0.46 - sp * 0.05, -0.22),
          ],
          [0.12, 0.08, 0.015],
          8,
          8,
        ),
        hornMat,
      );
      spine.position.set(0, 0.65 + (sp % 2) * 0.08, -0.45 + sp * 0.32);
      bodyPivot.add(spine);
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.35, 1.05);
    bodyPivot.add(headPivot);

    const skull = new THREE.Mesh(createRealisticRockGeo(reg, 0.78, 2.2, isDragon ? "#7c1d18" : "#4338ca", "#451a03"), bodyMat);
    skull.scale.set(0.95, 0.88, 1.28);
    headPivot.add(skull);

    const snout = new THREE.Mesh(
      createOrganicSplineGeo(
        reg,
        [
          new THREE.Vector3(0, -0.06, 0.28),
          new THREE.Vector3(0, -0.08, 0.65),
          new THREE.Vector3(0, -0.05, 0.96),
        ],
        [0.34, 0.25, 0.16],
        12,
        10,
      ),
      bodyMat,
    );
    headPivot.add(snout);

    for (const side of [-1, 1] as const) {
      const horn = new THREE.Mesh(
        createOrganicSplineGeo(
          reg,
          [
            new THREE.Vector3(side * 0.28, 0.42, -0.1),
            new THREE.Vector3(side * 0.52, 0.88, -0.38),
            new THREE.Vector3(side * 0.68, 1.25, -0.78),
          ],
          [0.14, 0.09, 0.02],
          10,
          12,
        ),
        hornMat,
      );
      headPivot.add(horn);

      const eye = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.11, 12, 10)),
        reg.trackMaterial(
          new THREE.MeshStandardMaterial({ color: "#fef08a", emissive: isDragon ? "#f97316" : "#6366f1", emissiveIntensity: 2.0 }),
        ),
      );
      eye.position.set(side * 0.32, 0.18, 0.62);
      headPivot.add(eye);
    }

    const buildWing = (side: -1 | 1): THREE.Group => {
      const w = new THREE.Group();
      w.position.set(side * 0.95, 0.65, -0.25);

      const armStrut = new THREE.Mesh(
        createOrganicSplineGeo(
          reg,
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(side * 1.4, 0.72, 0),
            new THREE.Vector3(side * 2.7, 1.32, 0),
          ],
          [0.12, 0.09, 0.04],
          8,
          10,
        ),
        bodyMat,
      );
      w.add(armStrut);

      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.lineTo(side * 2.8, 1.35);
      wingShape.lineTo(side * 2.5, -0.95);
      wingShape.lineTo(side * 1.6, -0.65);
      wingShape.lineTo(side * 0.8, -0.85);
      wingShape.closePath();
      w.add(new THREE.Mesh(reg.trackGeometry(new THREE.ShapeGeometry(wingShape)), wingMat));
      bodyPivot.add(w);
      return w;
    };
    const wingL = buildWing(1);
    const wingR = buildWing(-1);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.55, -1.0);
    const tail = new THREE.Mesh(
      createOrganicSplineGeo(
        reg,
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.1, -1.1),
          new THREE.Vector3(0, 0.18, -2.2),
        ],
        [0.42, 0.22, 0.05],
        12,
        14,
      ),
      bodyMat,
    );
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    const telegraphRing = new THREE.Mesh(
      reg.trackGeometry(new THREE.RingGeometry(2.8, 3.8, 48)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: "#ef4444",
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.08;
    root.add(telegraphRing);

    setCastAndReceive(bodyPivot, true, true);
    scene.add(root);
    bossActor = { root, bodyPivot, headPivot, wingL, wingR, tailPivot, telegraphRing, bodyMat, isDragon };
  }

  // ---- 14. ANCIENT STONE PORTAL ARCHWAY ----
  const portalGroup = new THREE.Group();
  const pGy = groundHeightAt(bp.islandId, bp.portal.x, bp.portal.z, new Set());
  portalGroup.position.set(bp.portal.x, pGy, bp.portal.z);

  const portalRing = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(2.25, 0.34, 12, 32)),
    archStoneMat,
  );
  portalRing.position.y = 2.4;
  portalRing.castShadow = true;
  portalGroup.add(portalRing);

  const portalTex = createPortalVortexTexture(reg, cfg.rimTint);
  const portalVortex = new THREE.Mesh(
    reg.trackGeometry(new THREE.CircleGeometry(1.98, 32)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: portalTex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  );
  portalVortex.position.y = 2.4;
  portalGroup.add(portalVortex);
  scene.add(portalGroup);

  // ---- 15. CRISP DELICATE ATMOSPHERIC VFX MOTES ----
  const bokehTex = createSoftBokehTexture(reg);
  const vfxCount = quality.ambientParticleCount;
  const vfxPositions = new Float32Array(vfxCount * 3);
  const vfxBasePositions = new Float32Array(vfxCount * 3);
  for (let i = 0; i < vfxCount; i++) {
    const px = (Math.random() - 0.5) * 44;
    const py = 0.6 + Math.random() * 12;
    const pz = (Math.random() - 0.5) * 44;
    vfxPositions[i * 3] = px;
    vfxPositions[i * 3 + 1] = py;
    vfxPositions[i * 3 + 2] = pz;
    vfxBasePositions[i * 3] = px;
    vfxBasePositions[i * 3 + 1] = py;
    vfxBasePositions[i * 3 + 2] = pz;
  }
  const vfxGeom = reg.trackGeometry(new THREE.BufferGeometry());
  vfxGeom.setAttribute("position", new THREE.BufferAttribute(vfxPositions, 3));

  const vfxColor =
    cfg.vfxMode === "lava_embers"
      ? "#fb923c"
      : cfg.vfxMode === "fireflies"
        ? "#a7f3d0"
        : cfg.vfxMode === "aurora_snow"
          ? "#e0e7ff"
          : cfg.vfxMode === "ocean_mist"
            ? "#bae6fd"
            : "#fde68a";

  const vfxPoints = new THREE.Points(
    vfxGeom,
    reg.trackMaterial(
      new THREE.PointsMaterial({
        map: bokehTex,
        color: vfxColor,
        size: cfg.vfxMode === "lava_embers" ? 0.15 : 0.11,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  scene.add(vfxPoints);

  const MAX_BURST = quality.burstPoolSize;
  const burstPos = new Float32Array(MAX_BURST * 3);
  const burstVel = new Float32Array(MAX_BURST * 3);
  const burstLife = new Float32Array(MAX_BURST);
  const burstGeom = reg.trackGeometry(new THREE.BufferGeometry());
  burstGeom.setAttribute("position", new THREE.BufferAttribute(burstPos, 3));

  const burstPoints = new THREE.Points(
    burstGeom,
    reg.trackMaterial(
      new THREE.PointsMaterial({
        map: bokehTex,
        color: "#fde047",
        size: 0.48,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  burstPoints.frustumCulled = false;
  scene.add(burstPoints);

  let nextBurstSlot = 0;
  const burstSystem = {
    spawnBurst: (x: number, y: number, z: number, count = 12) => {
      for (let i = 0; i < count; i++) {
        const slot = nextBurstSlot;
        nextBurstSlot = (nextBurstSlot + 1) % MAX_BURST;
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.4 + Math.random() * 3.8;
        burstPos[slot * 3] = x;
        burstPos[slot * 3 + 1] = y;
        burstPos[slot * 3 + 2] = z;
        burstVel[slot * 3] = Math.cos(angle) * speed;
        burstVel[slot * 3 + 1] = 1.8 + Math.random() * 4.0;
        burstVel[slot * 3 + 2] = Math.sin(angle) * speed;
        burstLife[slot] = 0.58;
      }
      (burstGeom.attributes["position"] as THREE.BufferAttribute).needsUpdate = true;
    },
    update: (dt: number) => {
      let changed = false;
      for (let i = 0; i < MAX_BURST; i++) {
        if (burstLife[i]! > 0) {
          burstLife[i] = Math.max(0, burstLife[i]! - dt);
          burstPos[i * 3]! += burstVel[i * 3]! * dt;
          burstPos[i * 3 + 1]! += burstVel[i * 3 + 1]! * dt;
          burstPos[i * 3 + 2]! += burstVel[i * 3 + 2]! * dt;
          burstVel[i * 3 + 1]! -= 9.8 * dt;
          if (burstLife[i]! <= 0) {
            burstPos[i * 3 + 1] = -999;
          }
          changed = true;
        }
      }
      if (changed) {
        (burstGeom.attributes["position"] as THREE.BufferAttribute).needsUpdate = true;
      }
    },
  };

  const handles: CinemaWorldHandles = {
    config: cfg,
    keyLight,
    backdropMesh,
    backdropUniforms,
    sceneryProps,
    cloudDriftMeshes,
    waterMeshes,
    bridgeGroups,
    sunbeams,
    lexiRig: initialRig,
    swapHeroFox: (nextHeroId: FoxHeroId) => {
      if (handles.lexiRig.heroId === nextHeroId) return;
      const prevRoot = handles.lexiRig.root;
      const prevPos = prevRoot.position.clone();
      const prevRotY = prevRoot.rotation.y;
      scene.remove(prevRoot);

      const nextRig = createFoxHero3D(reg, quality, nextHeroId, aniso);
      nextRig.root.position.copy(prevPos);
      nextRig.root.rotation.y = prevRotY;
      scene.add(nextRig.root);
      handles.lexiRig = nextRig;
      burstSystem.spawnBurst(prevPos.x, prevPos.y + 0.9, prevPos.z, 22);
    },
    collectibleSprites,
    chestActors,
    gateActors,
    npcActors,
    wordRuneActors,
    enemyActors,
    bossActor,
    portalGroup,
    portalVortex,
    portalRing,
    vfxPoints,
    vfxBasePositions,
    vfxMode: cfg.vfxMode,
    burstSystem,
    updateEnvironment: (
      elapsed: number,
      px: number,
      py: number,
      pz: number,
      swimFactor = 0,
    ) => {
      envUniforms.uWindTime.value = elapsed;
      envUniforms.uPlayerPos.value.set(px, py, pz);
      envUniforms.uPlayerWater.value.x = swimFactor;
    },
    disposeExtraTextures: () => {
      for (const tex of extraTextures) tex.dispose();
    },
  };
  return handles;
}

export function updateCinemaLexiVisuals(
  handles: CinemaWorldHandles,
  dt: number,
  elapsed: number,
  animState: LexiAnimState,
  moveSpeedNorm: number,
  playerY: number,
  groundY: number,
  playerYaw: number,
  invulnTimer: number,
  strikeActive: boolean,
  swimFactor = 0,
): void {
  animateFoxHero3D(
    handles.lexiRig,
    dt,
    elapsed,
    animState,
    moveSpeedNorm,
    playerY,
    groundY,
    playerYaw,
    invulnTimer,
    strikeActive,
    swimFactor,
  );
}
