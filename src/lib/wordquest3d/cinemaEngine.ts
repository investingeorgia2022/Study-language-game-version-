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
import { groundHeightAt, type Island3DBlueprint, type WordRuneSpec } from "./worldData";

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
  kind: "grassFern" | "leafSpray" | "pineSpray" | "cloverFern" | "oakCluster",
  anisotropy: number,
  tintVariant: "green" | "teal" | "lavender" | "frost" = "green",
): THREE.CanvasTexture {
  const size = 512;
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
  } else if (kind === "oakCluster") {
    // Crisp centered sunlit oak leaf rosette fallback prior to photo decode
    for (let i = 0; i < 210; i++) {
      const r = Math.sqrt(seededRand(i * 3.17)) * 108;
      const a = seededRand(i * 7.43) * Math.PI * 2;
      const lx = 128 + Math.cos(a) * r;
      const ly = 128 + Math.sin(a) * r;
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
  mossColorHex = "#749c4f",
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.IcosahedronGeometry(radius, 3));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n1 = Math.sin(vx * 2.2 + seed) * Math.cos(vz * 2.0 - seed * 0.7) * 0.2;
    const n2 = Math.sin(vy * 3.6 + vx * 1.9 + seed * 1.4) * 0.11;
    const strata = Math.sin(vy * 5.2 + seed) * 0.05;
    const factor = 0.88 + n1 + n2 + strata;
    pos.setXYZ(i, vx * factor, vy * factor * 0.72, vz * factor);
  }
  geo.computeVertexNormals();

  const norms = geo.attributes["normal"] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cRock = new THREE.Color(rockColorHex);
  const cMoss = new THREE.Color(mossColorHex);
  const cShade = cRock.clone().multiplyScalar(0.88);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = norms.getY(i);
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const mossNoise = 0.5 + 0.5 * Math.sin(vx * 3.1 + vz * 2.7 + seed);
    const mossMix = THREE.MathUtils.smoothstep(ny, 0.34, 0.8) * (0.45 + 0.55 * mossNoise);
    tmp.copy(cShade).lerp(cRock, THREE.MathUtils.clamp((ny + 0.65) * 0.78, 0, 1));
    tmp.lerp(cMoss, mossMix * 0.68);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Crossed curved botanical fern & grass clump geometry mapped with alpha-tested fern texture.
 */
function createFernGrassClusterGeo(
  reg: DisposableRegistry,
  halfWidth = 0.54,
  height = 0.78,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const planes = 3;

  for (let p = 0; p < planes; p++) {
    const yaw = (p / planes) * Math.PI + (p % 2) * 0.28;
    const w = halfWidth;
    const h = height;
    const dx = Math.cos(yaw) * w;
    const dz = Math.sin(yaw) * w;
    const nx = -Math.sin(yaw);
    const nz = Math.cos(yaw);
    const curveDrop = 0.08;

    const base = positions.length / 3;
    // Bottom row
    positions.push(-dx, -0.02, -dz, dx, -0.02, dz);
    uvs.push(0, 0, 1, 0);
    // Mid bowed row
    positions.push(-dx * 1.05 + nx * curveDrop, h * 0.52, -dz * 1.05 + nz * curveDrop, dx * 1.05 + nx * curveDrop, h * 0.52, dz * 1.05 + nz * curveDrop);
    uvs.push(0, 0.52, 1, 0.52);
    // Top gently drooping row
    positions.push(-dx * 1.15 + nx * curveDrop * 2.2, h, -dz * 1.15 + nz * curveDrop * 2.2, dx * 1.15 + nx * curveDrop * 2.2, h, dz * 1.15 + nz * curveDrop * 2.2);
    uvs.push(0, 1, 1, 1);

    indices.push(
      base, base + 1, base + 3,
      base, base + 3, base + 2,
      base + 2, base + 3, base + 5,
      base + 2, base + 5, base + 4,
    );
  }

  const geo = reg.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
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
  const radialSegs = 16;
  const hSegs = 10;
  const geo = reg.trackGeometry(new THREE.CylinderGeometry(topR, baseR, height, radialSegs, hSegs, false));
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes["position"] as THREE.BufferAttribute;

  const cMoss = new THREE.Color("#698248");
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

    // Smooth organic trunk lean + root buttress flares hugging ground
    const leanX = Math.sin(t * Math.PI * 0.8 + seed) * baseR * 0.48;
    const leanZ = Math.cos(t * Math.PI * 0.7 + seed * 1.4) * baseR * 0.36;
    if (r > 0.001) {
      const rootFlare = 1 + 0.66 * Math.pow(1 - t, 2.4) * (0.55 + 0.45 * Math.cos(ang * 4 + seed));
      const barkRib = 1 + 0.09 * Math.sin(ang * 6 + t * 5 + seed);
      const nextR = r * rootFlare * barkRib;
      pos.setX(i, (vx / r) * nextR + leanX);
      pos.setZ(i, (vz / r) * nextR + leanZ);
    } else {
      pos.setX(i, vx + leanX);
      pos.setZ(i, vz + leanZ);
    }

    const mossMix = THREE.MathUtils.smoothstep(vy, 0.08, 0.92 + 0.25 * Math.sin(ang * 3 + seed));
    tmpColor.copy(cMoss).lerp(cBark, mossMix);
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

  const blades = 15;
  const segs = 5;
  for (let b = 0; b < blades; b++) {
    const yaw = (b / blades) * Math.PI * 2 + seededRand(b * 3.9) * 0.42;
    const radOff = 0.02 + seededRand(b * 2.1) * 0.2;
    const ox = Math.cos(yaw) * radOff;
    const oz = Math.sin(yaw) * radOff;
    const hasSeed = b % 5 === 0;
    const h = hasSeed ? 0.8 + seededRand(b * 7.3) * 0.16 : 0.38 + seededRand(b * 7.3) * 0.48;
    const baseHalfW = 0.015 + seededRand(b * 1.7) * 0.007;
    const leanOut = 0.13 + seededRand(b * 5.3) * 0.24;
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
 * Sculpted volumetric billowing inner foliage core nested behind outer branch bough sprays,
 * giving broadleaf woodland oaks real solid depth with zero hollow gaps.
 */
function createOakCrownCoreGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.IcosahedronGeometry(radius, 3));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cBottom = new THREE.Color("#263d1b");
  const cMid = new THREE.Color("#4f7a2c");
  const cTop = new THREE.Color("#96bd52");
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
      0.86 +
      0.16 * Math.sin(nx * 5.2 + seed) * Math.cos(nz * 4.8 - seed * 0.7) +
      0.1 * Math.cos(ny * 6.4 + nx * 3.1 + seed * 1.4);
    const squashY = ny < 0 ? 0.68 : 0.88;
    pos.setXYZ(i, vx * lobe, vy * lobe * squashY, vz * lobe);

    const sunBias = THREE.MathUtils.clamp((ny + 1) * 0.5, 0, 1);
    tmp.copy(cBottom).lerp(cMid, THREE.MathUtils.smoothstep(sunBias, 0.12, 0.58));
    tmp.lerp(cTop, THREE.MathUtils.smoothstep(sunBias, 0.54, 0.96));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Airy curved botanical oak bough rosette geometry (4 staggered cupped leaf domes)
 * so sunlight filters between leaves cleanly without revealing rigid flat card intersections.
 */
function createOakCanopyRosetteGeo(
  reg: CinemaDisposableRegistry,
  size: number,
  shadowCore = false,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const grid = 5;
  const planes = [
    { yaw: 0.12, tiltX: 0.88, lift: 0.08 * size },
    { yaw: 1.68, tiltX: -0.74, lift: -0.04 * size },
    { yaw: 3.24, tiltX: 0.64, lift: 0.05 * size },
    { yaw: 4.82, tiltX: -0.52, lift: -0.03 * size },
  ];
  const cInner = new THREE.Color(shadowCore ? "#4d6d2f" : "#71993e");
  const cOuter = new THREE.Color(shadowCore ? "#c8df9e" : "#ffffff");
  const tmp = new THREE.Color();

  const normals: number[] = [];
  const rowStride = grid + 1;
  const nVec = new THREE.Vector3();
  const spread = size * 1.08;

  for (let p = 0; p < planes.length; p++) {
    const { yaw, tiltX, lift } = planes[p]!;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosX = Math.cos(tiltX);
    const sinX = Math.sin(tiltX);
    const baseVertex = positions.length / 3;

    for (let iy = 0; iy <= grid; iy++) {
      const v = iy / grid;
      const py = (v - 0.5) * spread;
      for (let ix = 0; ix <= grid; ix++) {
        const u = ix / grid;
        const px = (u - 0.5) * spread;
        const dist = Math.min(1, Math.hypot(px, py) / (spread * 0.55));
        // Natural umbrella dome curvature softening corners + hiding orthogonal cross seams
        const pz = (1 - dist * dist * 1.35) * spread * 0.2;

        const y1 = py * cosX - pz * sinX + lift;
        const z1 = py * sinX + pz * cosX;
        const x2 = px * cosY + z1 * sinY;
        const z2 = -px * sinY + z1 * cosY;

        positions.push(x2, y1, z2);
        uvs.push(u, v);

        nVec.set(x2, y1 + spread * 0.54, z2).normalize();
        normals.push(nVec.x, nVec.y, nVec.z);

        tmp.copy(cInner).lerp(cOuter, THREE.MathUtils.smoothstep(dist, 0.06, 0.82));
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
 * Anchored spruce/pine conifer bough radiating along +Z from `(0, 0, 0)` where `u=0.5, v=0`
 * attaches directly into the bark trunk, with natural gravity droop & three dense needle fans.
 */
function createAnchoredPineBoughGeo(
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
  const rolls = [-0.34, 0, 0.34];
  const cStem = new THREE.Color("#63854f");
  const cTip = new THREE.Color("#ffffff");
  const tmp = new THREE.Color();
  const nVec = new THREE.Vector3();

  for (let p = 0; p < rolls.length; p++) {
    const roll = rolls[p]!;
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const baseVertex = positions.length / 3;

    for (let iv = 0; iv <= grid; iv++) {
      const v = iv / grid;
      const pz = v * length;
      const droopY = -0.22 * length * v * v + 0.08 * length * Math.sin(v * Math.PI);
      tmp.copy(cStem).lerp(cTip, THREE.MathUtils.smoothstep(v, 0.08, 0.85));

      for (let iu = 0; iu <= grid; iu++) {
        const u = iu / grid;
        const px0 = (u - 0.5) * width;
        const px = px0 * cosR;
        const py = droopY + px0 * sinR;

        positions.push(px, py, pz);
        uvs.push(u, v);
        colors.push(tmp.r, tmp.g, tmp.b);

        nVec.set(px * 0.6, 0.62 * length, pz * 0.45 + 0.15).normalize();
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
 * Upright 2-plane crossed conifer spire crown anchored at `v=0 -> y=0` up to `v=1 -> y=height`.
 */
function createPineSpireGeo(
  reg: CinemaDisposableRegistry,
  width: number,
  height: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const yaws = [0, Math.PI * 0.5];
  const cBase = new THREE.Color("#6b8c57");
  const cTop = new THREE.Color("#ffffff");
  const nVec = new THREE.Vector3();

  for (let p = 0; p < yaws.length; p++) {
    const yaw = yaws[p]!;
    const dx = Math.cos(yaw) * width * 0.5;
    const dz = Math.sin(yaw) * width * 0.5;
    const base = positions.length / 3;
    const pts: [number, number, number][] = [
      [-dx, 0, -dz],
      [dx, 0, dz],
      [-dx * 0.85, height, -dz * 0.85],
      [dx * 0.85, height, dz * 0.85],
    ];
    for (let k = 0; k < pts.length; k++) {
      const pt = pts[k]!;
      positions.push(pt[0], pt[1], pt[2]);
      nVec.set(pt[0], height * 0.55 + pt[1] * 0.3, pt[2]).normalize();
      normals.push(nVec.x, nVec.y, nVec.z);
    }
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    colors.push(
      cBase.r, cBase.g, cBase.b,
      cBase.r, cBase.g, cBase.b,
      cTop.r, cTop.g, cTop.b,
      cTop.r, cTop.g, cTop.b,
    );
    indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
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
 * Builds a gently curved 3D crossed two-plane botanical foliage spray for outer branch twigs & bushes.
 */
function createCrossedLeafBoughClusterGeo(reg: CinemaDisposableRegistry, size: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const grid = 4;
  const yawAngles = [0, 1.02];

  for (let p = 0; p < yawAngles.length; p++) {
    const yaw = yawAngles[p]!;
    const tiltX = p === 0 ? 0.14 : -0.22;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosX = Math.cos(tiltX);
    const sinX = Math.sin(tiltX);
    const baseVertex = positions.length / 3;

    for (let iy = 0; iy <= grid; iy++) {
      const v = iy / grid;
      const py = (v - 0.5) * size;
      for (let ix = 0; ix <= grid; ix++) {
        const u = ix / grid;
        const px = (u - 0.5) * size;
        const dist = Math.hypot(px, py) / (size * 0.7);
        const pz = -dist * dist * size * 0.22;

        const y1 = py * cosX - pz * sinX;
        const z1 = py * sinX + pz * cosX;
        const x2 = px * cosY + z1 * sinY;
        const z2 = -px * sinY + z1 * cosY;

        positions.push(x2, y1, z2);
        uvs.push(u, v);
      }
    }

    const rowStride = grid + 1;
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
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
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
      uvs.push(j / radialSegs, t);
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
  waterMeshes: Array<{ mesh: THREE.Mesh; texture: THREE.CanvasTexture; isLava: boolean }>;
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
  updateEnvironment: (elapsed: number, px: number, py: number, pz: number) => void;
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
            float uWrap = fract(vUv.x + uParallax.x * 0.012);
            uCoord = mix(uUvCrop.x, uUvCrop.z, uWrap);
          } else {
            float uSmooth = 0.5 - 0.5 * cos((vUv.x - 0.5 + uParallax.x * 0.012) * 6.2831853);
            uCoord = mix(uUvCrop.x, uUvCrop.z, clamp(uSmooth, 0.0, 1.0));
          }
          float vNorm = clamp((vUv.y - 0.20) / 0.68 + uParallax.y * 0.012, 0.0, 1.0);
          float vCoord = mix(uUvCrop.y, uUvCrop.w, vNorm);
          vec4 texCol = texture2D(uMap, vec2(uCoord, vCoord));

          // Preserve vivid panorama artwork down toward horizon without white/grey fog wash
          float zenithFade = smoothstep(0.82, 0.98, vUv.y);
          float horizonFade = 1.0 - smoothstep(0.08, 0.22, vUv.y);
          vec3 skyCol = mix(texCol.rgb, uSkyTop, zenithFade);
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
    loaded.anisotropy = aniso;
    extraTextures.push(loaded);
    backdropUniforms.uMap.value = loaded;
  });

  // ---- 3. REALISTIC NATURAL TERRAIN + MOSSY/EARTH TRAIL + CLIFF SKIRT ----
  const terrainRadius = bp.radius + 3.5;
  const terrainSize = terrainRadius * 2.1;
  const terrainSegs = quality.tier === "eco" ? 72 : 112;
  const terrainGeom = reg.trackGeometry(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeom.rotateX(-Math.PI / 2);

  const tPos = terrainGeom.attributes["position"] as THREE.BufferAttribute;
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
  }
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
  const groundMesh = new THREE.Mesh(terrainGeom, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Natural granite & moss PBR material for rocks, cliffs & boulders (bright sunlit rock albedo so vertexColors show naturally!)
  const graniteMaps = createNaturalGraniteMossTextures(
    reg,
    aniso,
    "#d8dde2",
    bp.islandId === "dragons_challenge" ? "#6d4838" : "#89b06d",
  );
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

  // Water / Lava Rivers with submerged riverbed silt & physical water reflections
  const waterMeshes: CinemaWorldHandles["waterMeshes"] = [];
  const riverBedMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: graniteMaps.map,
      color: "#152b2d",
      roughness: 0.95,
      metalness: 0.02,
    }),
  );
  for (const wz of bp.waterZones) {
    const isLava = wz.kind === "lava";
    if (!isLava) {
      const bed = new THREE.Mesh(reg.trackGeometry(new THREE.PlaneGeometry(wz.width, wz.depth, 4, 4)), riverBedMat);
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(wz.x, -0.34, wz.z);
      bed.receiveShadow = true;
      scene.add(bed);
    }
    const wTex = makeWaterRippleTexture(matReg, isLava ? "lava" : "ocean", aniso);
    const wMat = reg.trackMaterial(
      !isLava && quality.enablePhysicalMaterials
        ? new THREE.MeshPhysicalMaterial({
            map: wTex,
            bumpMap: wTex,
            bumpScale: 0.045,
            color: "#1d8fe6",
            emissive: "#0369a1",
            emissiveIntensity: 0.22,
            roughness: 0.06,
            metalness: 0.16,
            transmission: 0.18,
            thickness: 0.65,
            clearcoat: 0.72,
            clearcoatRoughness: 0.08,
            ior: 1.33,
            transparent: true,
            opacity: 0.86,
          })
        : new THREE.MeshStandardMaterial({
            map: wTex,
            bumpMap: wTex,
            bumpScale: isLava ? 0.08 : 0.045,
            color: isLava ? "#ff7b29" : "#1e88e5",
            emissive: isLava ? "#ea580c" : "#0284c7",
            emissiveIntensity: isLava ? 0.95 : 0.28,
            roughness: isLava ? 0.35 : 0.07,
            metalness: isLava ? 0.08 : 0.42,
            transparent: !isLava,
            opacity: isLava ? 1 : 0.86,
          }),
    );
    const wMesh = new THREE.Mesh(reg.trackGeometry(new THREE.PlaneGeometry(wz.width, wz.depth, 18, 18)), wMat);
    wMesh.rotation.x = -Math.PI / 2;
    wMesh.position.set(wz.x, -0.18, wz.z);
    wMesh.receiveShadow = true;
    scene.add(wMesh);
    waterMeshes.push({ mesh: wMesh, texture: wTex, isLava });
  }

  // 3D Cascading Waterfalls plunging off island cliffs
  const waterfallPositions: Array<{
    x: number;
    z: number;
    width: number;
    height: number;
    yaw: number;
    isLava: boolean;
  }> = [];
  if (bp.waterZones.length > 0) {
    for (const wz of bp.waterZones) {
      const isLava = wz.kind === "lava";
      const edgeX = wz.x > 0 ? wz.x + wz.width * 0.46 : wz.x - wz.width * 0.46;
      const edgeZ = wz.z;
      waterfallPositions.push({
        x: edgeX,
        z: edgeZ,
        width: Math.min(6.8, wz.depth * 0.8),
        height: 12.5,
        yaw: edgeX > 0 ? -Math.PI / 2 : Math.PI / 2,
        isLava,
      });
    }
  } else {
    waterfallPositions.push({
      x: bp.radius * 0.72,
      z: -bp.radius * 0.52,
      width: 4.8,
      height: 11.5,
      yaw: -Math.PI * 0.6,
      isLava: bp.islandId === "dragons_challenge",
    });
  }

  for (const wf of waterfallPositions) {
    const wfTex = makeWaterRippleTexture(matReg, wf.isLava ? "lava" : "ocean", aniso);
    wfTex.wrapS = THREE.RepeatWrapping;
    wfTex.wrapT = THREE.RepeatWrapping;
    wfTex.repeat.set(1, 3);
    const wfMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: wfTex,
        color: wf.isLava ? "#fb923c" : "#38bdf8",
        emissive: wf.isLava ? "#ea580c" : "#0284c7",
        emissiveIntensity: wf.isLava ? 1.0 : 0.48,
        roughness: 0.14,
        metalness: 0.14,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      }),
    );
    const wfGeo = reg.trackGeometry(new THREE.PlaneGeometry(wf.width, wf.height, 12, 20));
    const wfPos = wfGeo.attributes["position"] as THREE.BufferAttribute;
    for (let p = 0; p < wfPos.count; p++) {
      const vy = wfPos.getY(p);
      const topP = (vy + wf.height * 0.5) / wf.height;
      const arcOut = Math.sin(topP * Math.PI) * 0.65;
      wfPos.setZ(p, wfPos.getZ(p) + arcOut);
    }
    wfGeo.computeVertexNormals();
    const wfMesh = new THREE.Mesh(wfGeo, wfMat);
    wfMesh.position.set(wf.x, -wf.height * 0.44, wf.z);
    wfMesh.rotation.y = wf.yaw;
    scene.add(wfMesh);
    waterMeshes.push({ mesh: wfMesh, texture: wfTex, isLava: wf.isLava });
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
    const flowerCount = Math.round(96 * quality.foliageMultiplier);
    if (flowerCount > 0) {
      const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
      flowerInst.receiveShadow = true;
      const fCols =
        bp.islandId === "legendary_island" || bp.islandId === "celestial_nexus"
          ? ["#ffffff", "#f5f3ff", "#ede9fe", "#fefce8"]
          : bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
            ? ["#ffffff", "#f0f9ff", "#e0f2fe", "#f8fafc"]
            : ["#ffffff", "#f8faf4", "#fefce8", "#f3f7ec"];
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
              : bp.islandId === "celestial_nexus"
                ? ["#818cf8", "#c084fc", "#6366f1"]
                : ["#b45309", "#92400e", "#d97706", "#78350f"];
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

  // Live Wind + Player Proximity Parting + Subsurface Leaf Backlight Shader
  const envUniforms = {
    uWindTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3(bp.spawn.x, 0, bp.spawn.z) },
  };
  const backlightRgbGlsl =
    foliageVariant === "lavender"
      ? "vec3(0.08, 0.05, 0.14)"
      : foliageVariant === "teal"
        ? "vec3(0.02, 0.12, 0.08)"
        : foliageVariant === "frost"
          ? "vec3(0.04, 0.09, 0.13)"
          : "vec3(0.088, 0.138, 0.022)";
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
            float sunScatter = pow(clamp(dot(normalize(vNormal), vec3(0.32, 0.88, 0.34)) * 0.5 + 0.5, 0.0, 1.0), 1.6);
            gl_FragColor.rgb += ${backlightRgbGlsl} * sunScatter;
          }
          #endif`,
        );
      }
    };
  };

  const isInWaterBox = (px: number, pz: number, pad = 1.25): boolean => {
    for (const wz of bp.waterZones) {
      if (
        Math.abs(px - wz.x) < wz.width * 0.5 + pad &&
        Math.abs(pz - wz.z) < wz.depth * 0.5 + pad
      ) {
        return true;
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

  // Alpha-Tested Real Photographed Tall Meadow Grass Tufts (with wind sway & fox proximity parting)
  const grassCount = Math.round(960 * quality.foliageMultiplier);
  if (grassCount > 0 && bp.islandId !== "dragons_challenge") {
    const fernTex = createBotanicalFoliageTexture(reg, "grassFern", aniso, foliageVariant);
    const grassGeo = createFernGrassClusterGeo(matReg, 0.54, 0.78);
    const grassMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: fernTex,
        alphaTest: 0.36,
        roughness: 0.84,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(grassMat, {
      cacheKey: "fern",
      maxHeight: 0.78,
      amp: 0.075,
      speed: 2.1,
      playerBendStrength: 0.36,
      isInstanced: true,
    });
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    grassInst.receiveShadow = true;
    for (let i = 0; i < grassCount; i++) {
      let gx: number;
      let gz: number;
      if (i % 3 === 0) {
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
      if (
        gy < 0.02 ||
        Math.hypot(gx, gz) > bp.radius - 1.9 ||
        (gz > -21 && gz < 20 && Math.abs(gx - trailMid) < 1.32) ||
        isInWaterBox(gx, gz, 0.85)
      ) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(gx, gy - 0.02, gz);
        dummy.rotation.set(0, seededRand(i * 2.9) * Math.PI * 2, 0);
        const gs = 0.76 + seededRand(i * 9.3) * 0.74;
        dummy.scale.set(gs, gs * (0.85 + seededRand(i * 1.4) * 0.45), gs);
      }
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#dceac8").lerp(new THREE.Color("#ffffff"), seededRand(i * 3.7));
      grassInst.setColorAt(i, tmpColor);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    scene.add(grassInst);
  }

  // Real Photographed Woodland Ferns, Clover & Meadow Wildflowers bordering trail edges & trees
  const cloverFernCount = Math.round(620 * quality.foliageMultiplier);
  if (cloverFernCount > 0 && bp.islandId !== "dragons_challenge") {
    const cloverTex = createBotanicalFoliageTexture(reg, "cloverFern", aniso, foliageVariant);
    const cloverGeo = createFernGrassClusterGeo(matReg, 0.48, 0.52);
    const cloverMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: cloverTex,
        alphaTest: 0.36,
        roughness: 0.84,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    attachWindSwayShader(cloverMat, {
      cacheKey: "clover-fern",
      maxHeight: 0.52,
      amp: 0.048,
      speed: 1.9,
      playerBendStrength: 0.28,
      isInstanced: true,
    });
    const cloverFernInst = new THREE.InstancedMesh(cloverGeo, cloverMat, cloverFernCount);
    cloverFernInst.receiveShadow = true;
    for (let i = 0; i < cloverFernCount; i++) {
      let cx: number;
      let cz: number;
      if (i % 2 === 0) {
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
      if (
        cy < 0.03 ||
        Math.hypot(cx, cz) > bp.radius - 2.0 ||
        (cz > -21 && cz < 20 && Math.abs(cx - trailMid) < 1.15) ||
        isInWaterBox(cx, cz, 0.85)
      ) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(cx, cy - 0.02, cz);
        dummy.rotation.set(0, seededRand(i * 3.17) * Math.PI * 2, 0);
        const cs = 0.72 + seededRand(i * 6.53) * 0.58;
        dummy.scale.set(cs, cs * (0.88 + seededRand(i * 2.11) * 0.3), cs);
      }
      dummy.updateMatrix();
      cloverFernInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#e2efd1").lerp(new THREE.Color("#ffffff"), seededRand(i * 2.7));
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
      // Cluster along trail margins, boulder/tree skirts & open meadows so tall swaying grass frames the close-up view
      let gx: number;
      let gz: number;
      if (i % 4 === 1 && skirtHosts.length > 0) {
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
      if (
        gy < 0.04 ||
        Math.hypot(gx, gz) > bp.radius - 2.0 ||
        (gz > -21 && gz < 20 && Math.abs(gx - trailMid) < 1.28) ||
        isInWaterBox(gx, gz, 0.95)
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
      const rx = wz.x + (seededRand(i * 3.7) - 0.5) * wz.width * 0.88;
      const rz = wz.z + edgeSide * (wz.depth * 0.5 + 0.18 + seededRand(i * 5.9) * 0.72);
      const gy = groundHeightAt(bp.islandId, rx, rz, new Set());
      const trailMid = Math.sin(rz * 0.25) * 0.55;
      if (gy < -0.18 || Math.abs(rx - trailMid) < 1.8 || Math.hypot(rx, rz) > bp.radius - 1.6) {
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
  const barkMaps = makeBarkTextures(matReg, aniso, "#8e735a", "#4a3626");
  barkMaps.map.repeat.set(3, 4);
  barkMaps.bumpMap.repeat.set(3, 4);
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
      bumpScale: 0.24,
      color: "#cbbca9",
      roughness: 0.94,
      metalness: 0.02,
      vertexColors: true,
    }),
  );

  const leafSprayTex = createBotanicalFoliageTexture(reg, "leafSpray", aniso, foliageVariant);
  const oakClusterTex = createBotanicalFoliageTexture(reg, "oakCluster", aniso, foliageVariant);
  const pineSprayTex = createBotanicalFoliageTexture(reg, "pineSpray", aniso, foliageVariant);
  const oakCoreTex = createOpaqueCanopyCoreTextures(reg, aniso, foliageVariant);
  const foliageEmissiveHex =
    foliageVariant === "lavender"
      ? "#24163b"
      : foliageVariant === "teal"
        ? "#0c2b22"
        : foliageVariant === "frost"
          ? "#182830"
          : "#1d3812";

  const oakCoreMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: oakCoreTex.map,
      bumpMap: oakCoreTex.bumpMap,
      bumpScale: 0.14,
      color: "#d9eba8",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.11,
      roughness: 0.9,
      metalness: 0.0,
      vertexColors: true,
    }),
  );
  attachWindSwayShader(oakCoreMat, {
    cacheKey: "oak-crown-core",
    maxHeight: 5.0,
    amp: 0.045,
    speed: 1.65,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: false,
  });

  const oakCanopyMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: oakClusterTex,
      alphaTest: 0.34,
      color: "#eef8d8",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.16,
      roughness: 0.84,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(oakCanopyMat, {
    cacheKey: "oak-rosette",
    maxHeight: 5.0,
    amp: 0.075,
    speed: 1.9,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: true,
  });

  const oakShadeMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: oakClusterTex,
      alphaTest: 0.36,
      color: "#c5de9e",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.1,
      roughness: 0.9,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(oakShadeMat, {
    cacheKey: "oak-rosette-shade",
    maxHeight: 5.0,
    amp: 0.06,
    speed: 1.75,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: true,
  });

  const oakTwigMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: leafSprayTex,
      alphaTest: 0.34,
      color: "#f3fbe4",
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.14,
      roughness: 0.84,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(oakTwigMat, {
    cacheKey: "oak-twig",
    maxHeight: 5.0,
    amp: 0.09,
    speed: 2.05,
    playerBendStrength: 0,
    isInstanced: false,
    isCanopyCrown: true,
    enableBacklight: true,
  });

  const pineCanopyMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: pineSprayTex,
      alphaTest: 0.36,
      emissive: foliageEmissiveHex,
      emissiveIntensity: 0.13,
      roughness: 0.88,
      metalness: 0.0,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  attachWindSwayShader(pineCanopyMat, {
    cacheKey: "pine-sprig",
    maxHeight: 5.0,
    amp: 0.065,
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
  const oakClusterDepthMat = createFoliageDepthMat(oakClusterTex, 0.34);
  const oakCanopyDepthMat = createFoliageDepthMat(leafSprayTex, 0.34);
  const pineCanopyDepthMat = createFoliageDepthMat(pineSprayTex, 0.36);
  const foliageDepthMap = new Map<THREE.Material, THREE.MeshDepthMaterial>([
    [oakCanopyMat, oakClusterDepthMat],
    [oakShadeMat, oakClusterDepthMat],
    [oakTwigMat, oakCanopyDepthMat],
    [pineCanopyMat, pineCanopyDepthMat],
  ]);

  const oakCrownCoreGeo = createOakCrownCoreGeo(reg, 0.92, 1.3);
  const oakRosetteLarge = createOakCanopyRosetteGeo(reg, 1.95, false);
  const oakRosetteMedium = createOakCanopyRosetteGeo(reg, 1.48, false);
  const oakRosetteShade = createOakCanopyRosetteGeo(reg, 1.72, true);
  const oakRosetteBush = createOakCanopyRosetteGeo(reg, 0.96, false);
  const oakTwigCardGeo = createCrossedLeafBoughClusterGeo(reg, 1.25);
  const pineBoughGeo = createAnchoredPineBoughGeo(reg, 1.56, 1.76);
  const pineSpireGeo = createPineSpireGeo(reg, 1.22, 1.45);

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
      // 8 dense conical whorls of radial anchored mountain spruce boughs + upright spire top
      const tiers = 8;
      for (let t = 0; t < tiers; t++) {
        const tierRatio = t / (tiers - 1);
        const tierY = trunkH * (0.21 + tierRatio * 0.72);
        const tierScale = (1.26 - tierRatio * 0.78) * scMul;

        const innerTuft = new THREE.Mesh(pineSpireGeo, pineCanopyMat);
        innerTuft.position.set(0, tierY - 0.18 * tierScale, 0);
        innerTuft.rotation.y = seedIdx + t * 0.85;
        innerTuft.scale.set(0.68 * tierScale, 0.78 * tierScale, 0.68 * tierScale);
        target.add(innerTuft);

        const branchesInTier = t < 3 ? 7 : t < 6 ? 5 : 4;
        for (let k = 0; k < branchesInTier; k++) {
          const ang = (k / branchesInTier) * Math.PI * 2 + t * 0.74 + seedIdx * 1.1;
          const bLen = 1.18 * tierScale;
          const twigGeo = createOrganicSplineGeo(
            reg,
            [
              new THREE.Vector3(0, tierY, 0),
              new THREE.Vector3(Math.cos(ang) * bLen * 0.55, tierY - 0.1 * tierScale, Math.sin(ang) * bLen * 0.55),
              new THREE.Vector3(Math.cos(ang) * bLen, tierY - 0.14 * tierScale, Math.sin(ang) * bLen),
            ],
            [trunkBaseR * 0.24, trunkBaseR * 0.13, trunkBaseR * 0.05],
            6,
            6,
          );
          target.add(new THREE.Mesh(twigGeo, barkMat));

          const bough = new THREE.Mesh(pineBoughGeo, pineCanopyMat);
          bough.position.set(0, tierY, 0);
          bough.rotation.y = Math.PI * 0.5 - ang;
          bough.rotation.x = -0.1 + tierRatio * 0.16;
          bough.scale.set(tierScale, tierScale, tierScale);
          target.add(bough);
        }
      }

      const leaderSpire = new THREE.Mesh(pineSpireGeo, pineCanopyMat);
      leaderSpire.position.set(0, trunkH * 0.91, 0);
      leaderSpire.rotation.y = seedIdx * 0.9;
      leaderSpire.scale.setScalar(0.92 * scMul);
      target.add(leaderSpire);
    } else {
      // Natural Broadleaf Woodland Oak: optional Y-forked twin trunk (Ref Photos 1 & 2) + wide airy boughs
      const branchTips: THREE.Vector3[] = [new THREE.Vector3(0, trunkH * 1.12, 0)];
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
          [trunkBaseR * 0.64, trunkBaseR * 0.42, trunkBaseR * 0.22],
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
            createOrganicSplineGeo(reg, [forkMid, subEnd], [trunkBaseR * 0.3, trunkBaseR * 0.1], 7, 6),
            barkMat,
          ),
        );
      }

      const limbCount = 5;
      for (let b = 0; b < limbCount; b++) {
        const bAng = (b / limbCount) * Math.PI * 2 + seedIdx * 0.9 + (seededRand(seedIdx + b * 2.1) - 0.5) * 0.35;
        const bStartY = trunkH * (0.48 + (b % 3) * 0.09);
        const reach = (1.62 + seededRand(seedIdx * 3 + b) * 0.55) * scMul;
        const midPt = new THREE.Vector3(
          Math.cos(bAng) * reach * 0.52,
          bStartY + 0.62 * scMul,
          Math.sin(bAng) * reach * 0.52,
        );
        const endPt = new THREE.Vector3(
          Math.cos(bAng) * reach,
          bStartY + (1.12 + seededRand(b * 4.7) * 0.4) * scMul,
          Math.sin(bAng) * reach,
        );
        branchTips.push(endPt);

        const branchGeo = createOrganicSplineGeo(
          reg,
          [new THREE.Vector3(0, bStartY, 0), midPt, endPt],
          [trunkBaseR * 0.48, trunkBaseR * 0.29, trunkBaseR * 0.12],
          8,
          8,
        );
        target.add(new THREE.Mesh(branchGeo, barkMat));

        for (const side of [-1, 1] as const) {
          const subAng = bAng + side * (0.52 + seededRand(b * 3 + side) * 0.22);
          const forkTip = new THREE.Vector3(
            midPt.x + Math.cos(subAng) * 0.88 * scMul,
            midPt.y + (0.72 + (side > 0 ? 0.24 : 0.06)) * scMul,
            midPt.z + Math.sin(subAng) * 0.88 * scMul,
          );
          branchTips.push(forkTip);
          const subGeo = createOrganicSplineGeo(
            reg,
            [midPt, forkTip],
            [trunkBaseR * 0.24, trunkBaseR * 0.08],
            6,
            5,
          );
          target.add(new THREE.Mesh(subGeo, barkMat));
        }
      }

      // 4 sculpted opaque inner foliage volumes nested inside primary fork so canopy has real substance
      for (let ci = 0; ci < 4; ci++) {
        const cAng = (ci / 4) * Math.PI * 2 + seedIdx * 0.85;
        const cDist = (ci === 0 ? 0.15 : 0.72) * scMul;
        const coreVolume = new THREE.Mesh(oakCrownCoreGeo, oakCoreMat);
        coreVolume.position.set(
          Math.cos(cAng) * cDist,
          trunkH * (ci === 0 ? 1.06 : 0.92 + (ci % 2) * 0.08),
          Math.sin(cAng) * cDist,
        );
        coreVolume.rotation.y = cAng + seedIdx;
        coreVolume.scale.set(
          (ci === 0 ? 1.15 : 0.94) * scMul,
          (ci === 0 ? 0.96 : 0.82) * scMul,
          (ci === 0 ? 1.12 : 0.92) * scMul,
        );
        target.add(coreVolume);
      }

      // 6 airy shaded inner-crown leaf bough layers (letting sunlight peek between limbs!)
      for (let si = 0; si < 6; si++) {
        const sAng = (si / 6) * Math.PI * 2 + seedIdx * 0.6;
        const sDist = (si < 2 ? 0.34 : 0.78 + (si % 2) * 0.26) * scMul;
        const shadeRosette = new THREE.Mesh(oakRosetteShade, oakShadeMat);
        shadeRosette.position.set(
          Math.cos(sAng) * sDist,
          trunkH * (0.86 + (si < 2 ? 0.18 : (si % 3) * 0.06)),
          Math.sin(sAng) * sDist,
        );
        shadeRosette.rotation.set(
          (seededRand(seedIdx + si * 2.1) - 0.5) * 0.45,
          sAng + seededRand(si * 4.1) * 1.2,
          (seededRand(seedIdx + si * 3.7) - 0.5) * 0.4,
        );
        shadeRosette.scale.set(
          (0.95 + seededRand(si * 5.3) * 0.28) * scMul,
          (0.74 + seededRand(si * 2.9) * 0.2) * scMul,
          (0.95 + seededRand(si * 5.3) * 0.28) * scMul,
        );
        target.add(shadeRosette);
      }

      // Outer sunlit airy oak leaf sprays anchored around wide branch forks
      for (let ti = 0; ti < branchTips.length; ti++) {
        const tip = branchTips[ti]!;
        const outerMain = new THREE.Mesh(
          ti % 3 === 0 ? oakRosetteLarge : oakRosetteMedium,
          oakCanopyMat,
        );
        outerMain.position.copy(tip);
        outerMain.rotation.set(
          (seededRand(seedIdx * 2 + ti) - 0.5) * 0.55,
          seededRand(seedIdx + ti * 3.1) * Math.PI * 2,
          (seededRand(seedIdx * 5 + ti) - 0.5) * 0.45,
        );
        outerMain.scale.set(
          (0.86 + seededRand(ti * 4.1) * 0.34) * scMul,
          (0.68 + seededRand(ti * 2.3) * 0.22) * scMul,
          (0.86 + seededRand(ti * 4.1) * 0.34) * scMul,
        );
        target.add(outerMain);

        if (ti % 2 === 1) {
          const companion = new THREE.Mesh(oakRosetteMedium, oakCanopyMat);
          companion.position.set(
            tip.x + (seededRand(ti * 6.1) - 0.5) * 0.72 * scMul,
            tip.y + 0.3 * scMul,
            tip.z + (seededRand(ti * 8.3) - 0.5) * 0.72 * scMul,
          );
          companion.rotation.set(
            (seededRand(ti * 3.7) - 0.5) * 0.5,
            seededRand(ti * 7.1) * Math.PI * 2,
            0,
          );
          companion.scale.set(
            (0.76 + seededRand(ti * 2.9) * 0.28) * scMul,
            (0.64 + seededRand(ti * 1.9) * 0.2) * scMul,
            (0.76 + seededRand(ti * 2.9) * 0.28) * scMul,
          );
          target.add(companion);
        }
      }

      // 12 crisp sunlit leaf twig fans extending along lower outer woodland skirt
      for (let tw = 0; tw < 12; tw++) {
        const phi = (tw / 12) * Math.PI * 2 + seedIdx * 1.3;
        const twigSpray = new THREE.Mesh(oakTwigCardGeo, oakTwigMat);
        twigSpray.position.set(
          Math.cos(phi) * (1.55 + (tw % 2) * 0.42) * scMul,
          trunkH * (0.8 + (tw % 3) * 0.11),
          Math.sin(phi) * (1.55 + (tw % 2) * 0.42) * scMul,
        );
        twigSpray.rotation.set(
          0.35 + (seededRand(tw * 2.3) - 0.5) * 0.4,
          phi + seededRand(tw * 5.1) * 0.8,
          (seededRand(tw * 7.3) - 0.5) * 0.4,
        );
        twigSpray.scale.setScalar((0.92 + seededRand(tw * 3.3) * 0.34) * scMul);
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
    const buildWoodlandBush = (bx: number, bz: number, gy: number, scB: number, seed: number) => {
      const bush = new THREE.Group();
      bush.position.set(bx, gy, bz);

      for (let st = 0; st < 4; st++) {
        const sAng = (st / 4) * Math.PI * 2 + seed;
        const twig = new THREE.Mesh(
          createOrganicSplineGeo(
            reg,
            [
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(Math.cos(sAng) * 0.28 * scB, 0.34 * scB, Math.sin(sAng) * 0.28 * scB),
            ],
            [0.05 * scB, 0.018 * scB],
            6,
            5,
          ),
          barkMat,
        );
        bush.add(twig);
      }
      for (let sp = 0; sp < 7; sp++) {
        const spAng = (sp / 7) * Math.PI * 2 + seed * 0.9;
        const radDist = sp === 0 ? 0.04 * scB : (0.24 + (sp % 2) * 0.16) * scB;
        const rosette = new THREE.Mesh(
          oakRosetteBush,
          sp % 3 === 0 ? oakShadeMat : oakCanopyMat,
        );
        rosette.position.set(
          Math.cos(spAng) * radDist,
          (sp === 0 ? 0.44 : 0.26 + (sp % 3) * 0.09) * scB,
          Math.sin(spAng) * radDist,
        );
        rosette.rotation.set(
          (seededRand(seed + sp) - 0.5) * 0.55,
          spAng + seededRand(sp * 2.1) * 1.1,
          (seededRand(sp * 3.1) - 0.5) * 0.45,
        );
        rosette.scale.setScalar(scB * (sp === 0 ? 0.92 : 0.72 + (sp % 2) * 0.14));
        bush.add(rosette);
      }
      for (let tw = 0; tw < 3; tw++) {
        const tAng = (tw / 3) * Math.PI * 2 + seed * 1.4;
        const sprig = new THREE.Mesh(oakTwigCardGeo, oakTwigMat);
        sprig.position.set(Math.cos(tAng) * 0.34 * scB, 0.32 * scB, Math.sin(tAng) * 0.34 * scB);
        sprig.rotation.set((seededRand(tw + seed) - 0.5) * 0.5, tAng + 0.5, 0);
        sprig.scale.setScalar(scB * 0.65);
        bush.add(sprig);
      }
      setCastAndReceive(bush, true, true, foliageDepthMap);
      scene.add(bush);
      sceneryProps.push({ group: bush, phase: seed, swayAmp: 0.012 });
    };

    // Closer woodland bushes along both sides of the main adventure trail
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
    updateEnvironment: (elapsed: number, px: number, py: number, pz: number) => {
      envUniforms.uWindTime.value = elapsed;
      envUniforms.uPlayerPos.value.set(px, py, pz);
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
  );
}
