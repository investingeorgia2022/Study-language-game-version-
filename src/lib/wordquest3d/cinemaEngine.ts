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
  const size = 256;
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

  // High-albedo natural soil/moss grain map (0.74..1.0 luminance) so vertexColors never double-darken!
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
      const fbmDetail = periodicFbm(u + 0.37, v + 0.61, 16, 3, 11.7);
      const grit = hash2D(px, py, size, 5.9) * 0.14;

      tmp.copy(cBase);
      tmp.lerp(cMid, THREE.MathUtils.smoothstep(fbmLow, 0.34, 0.68));
      tmp.lerp(cMoss, THREE.MathUtils.smoothstep(fbmDetail, 0.52, 0.78) * 0.72);
      tmp.lerp(cDark, THREE.MathUtils.smoothstep(0.36, 0.16, fbmLow) * 0.7);

      const lumJitter = (fbmDetail - 0.5) * 0.18 + (grit - 0.07);
      colImg.data[idx] = THREE.MathUtils.clamp(Math.round((tmp.r + lumJitter) * 255), 0, 255);
      colImg.data[idx + 1] = THREE.MathUtils.clamp(Math.round((tmp.g + lumJitter) * 255), 0, 255);
      colImg.data[idx + 2] = THREE.MathUtils.clamp(Math.round((tmp.b + lumJitter) * 255), 0, 255);
      colImg.data[idx + 3] = 255;

      const bVal = THREE.MathUtils.clamp(Math.round((0.35 + fbmLow * 0.35 + fbmDetail * 0.3 + grit) * 255), 0, 255);
      bumpImg.data[idx] = bVal;
      bumpImg.data[idx + 1] = bVal;
      bumpImg.data[idx + 2] = bVal;
      bumpImg.data[idx + 3] = 255;

      // Natural organic matte earth/moss roughness (0.80..0.96 — never glossy circle puddles!)
      const rVal = THREE.MathUtils.clamp(Math.round((0.8 + (1 - fbmDetail) * 0.16) * 255), 185, 250);
      roughImg.data[idx] = rVal;
      roughImg.data[idx + 1] = rVal;
      roughImg.data[idx + 2] = rVal;
      roughImg.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(colImg, 0, 0);
  bCtx.putImageData(bumpImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);

  // Subtle organic twig/needle micro-strokes for natural forest floor texture
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 480; i++) {
    const x = seededRand(i * 3.17 + 4) * size;
    const y = seededRand(i * 5.91 + 7) * size;
    const ang = seededRand(i * 7.3) * Math.PI * 2;
    const len = 3 + seededRand(i * 2.9) * 6;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(255,244,214,0.08)" : "rgba(12,16,10,0.22)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const finalize = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = reg.trackTexture(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(10, 10);
    t.anisotropy = anisotropy;
    return t;
  };

  return {
    map: finalize(col, true),
    bumpMap: finalize(bump, false),
    roughnessMap: finalize(rough, false),
  };
}

/**
 * Generates seamless natural granite rock, cliff strata & organic moss PBR textures
 * so boulders and cliffs never look like tiled bricks!
 */
function createNaturalGraniteMossTextures(
  reg: CinemaDisposableRegistry,
  anisotropy: number,
  rockHex = "#5e6369",
  mossHex = "#48633b",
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

  const cRock = new THREE.Color(rockHex);
  const cDark = cRock.clone().multiplyScalar(0.55);
  const cLight = cRock.clone().lerp(new THREE.Color("#cbd5e1"), 0.22);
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
      const mossPatch = THREE.MathUtils.smoothstep(periodicFbm(u, v, 3, 3, 29.4), 0.56, 0.74);

      tmp.copy(cDark).lerp(cRock, vein).lerp(cLight, THREE.MathUtils.smoothstep(f1, 0.55, 0.88) * 0.45);
      tmp.lerp(cMoss, mossPatch * 0.65);

      const grain = (hash2D(px, py, size, 1.9) - 0.5) * 0.08;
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

  return {
    map: finalize(col, true),
    bumpMap: finalize(bump, false),
  };
}

/**
 * Generates crisp alpha-tested botanical textures:
 * 1. Lush forest fern & grass blade clump (`grassFern`)
 * 2. Broadleaf tree bough spray (`leafSpray`)
 * 3. Conifer pine-needle bough spray (`pineSpray`)
 */
function createBotanicalFoliageTexture(
  reg: CinemaDisposableRegistry,
  kind: "grassFern" | "leafSpray" | "pineSpray",
  anisotropy: number,
  tintVariant: "green" | "teal" | "lavender" | "frost" = "green",
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  const pal =
    tintVariant === "lavender"
      ? { dark: "#2e1f4d", mid: "#4c3575", light: "#8b6fc4", tip: "#c4b5fd" }
      : tintVariant === "teal"
        ? { dark: "#0f3d32", mid: "#1b6350", light: "#329c7c", tip: "#6ee7b7" }
        : tintVariant === "frost"
          ? { dark: "#273b42", mid: "#3d5e66", light: "#648e96", tip: "#bae6fd" }
          : { dark: "#1b3618", mid: "#2f5926", light: "#4d8536", tip: "#80b34c" };

  if (kind === "grassFern") {
    // Central arching fern fronds + graceful tapered blades
    for (let f = 0; f < 13; f++) {
      const t = f / 12 - 0.5;
      const startX = size * 0.5 + t * 34;
      const tipX = size * 0.5 + t * 195 + (seededRand(f * 3.7) - 0.5) * 20;
      const tipY = 24 + Math.abs(t) * 85 + seededRand(f * 7.1) * 32;
      const ctrlX = startX + t * 75;
      const ctrlY = size * 0.45;

      const grad = ctx.createLinearGradient(startX, size, tipX, tipY);
      grad.addColorStop(0, pal.dark);
      grad.addColorStop(0.55, pal.mid);
      grad.addColorStop(1, pal.tip);

      ctx.strokeStyle = grad;
      ctx.lineWidth = 6.5 - Math.abs(t) * 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(startX, size - 2);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      // Delicate serrated fern pinnae leaflets along middle fronds
      if (f % 2 === 0) {
        for (let step = 0.25; step <= 0.88; step += 0.1) {
          const bx = (1 - step) ** 2 * startX + 2 * (1 - step) * step * ctrlX + step ** 2 * tipX;
          const by = (1 - step) ** 2 * (size - 2) + 2 * (1 - step) * step * ctrlY + step ** 2 * tipY;
          const pinnaLen = (1 - step) * 24 + 5;
          for (const s of [-1, 1] as const) {
            ctx.strokeStyle = step > 0.65 ? pal.light : pal.mid;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + s * pinnaLen, by - pinnaLen * 0.45);
            ctx.stroke();
          }
        }
      }
    }
  } else if (kind === "leafSpray") {
    // Organic woody twig stems radiating from center-bottom
    ctx.strokeStyle = "#3f2a1d";
    ctx.lineWidth = 5;
    for (let b = 0; b < 5; b++) {
      const ang = -Math.PI * 0.5 + (b - 2) * 0.38;
      ctx.beginPath();
      ctx.moveTo(128, 224);
      ctx.lineTo(128 + Math.cos(ang) * 145, 224 + Math.sin(ang) * 145);
      ctx.stroke();
    }
    // Layered organic painted leaves forming airy crown bough
    for (let i = 0; i < 86; i++) {
      const r = 18 + Math.sqrt(seededRand(i * 4.1)) * 96;
      const a = seededRand(i * 6.7) * Math.PI * 2;
      const lx = 128 + Math.cos(a) * r * 0.92;
      const ly = 122 + Math.sin(a) * r * 0.82;
      const lw = 11 + seededRand(i * 2.3) * 13;
      const lh = 6.5 + seededRand(i * 9.1) * 7;
      const rot = a + (seededRand(i * 3.3) - 0.5) * 0.9;

      const shade = ly < 90 ? pal.tip : ly < 140 ? pal.light : i % 3 === 0 ? pal.dark : pal.mid;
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
    // Conifer pine-needle sprig fan
    ctx.strokeStyle = "#3b271a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(128, 240);
    ctx.lineTo(128, 32);
    ctx.stroke();

    for (let i = 0; i < 120; i++) {
      const t = i / 120;
      const sy = 232 - t * 195;
      const spread = (1 - t * 0.55) * 104;
      const side = i % 2 === 0 ? -1 : 1;
      const ex = 128 + side * (22 + seededRand(i * 3.7) * spread);
      const ey = sy - 18 - seededRand(i * 8.1) * 28;
      ctx.strokeStyle = t > 0.65 ? pal.tip : i % 3 === 0 ? pal.dark : pal.mid;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(128, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }

  const tex = reg.trackTexture(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Natural weathered river-worn stepping stone (organic flattened boulder embedded cleanly into soil).
 */
function createNaturalSteppingStoneGeo(reg: CinemaDisposableRegistry, seed = 2.1): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(0.56, 22, 16));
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
  rockColorHex = "#686e73",
  mossColorHex = "#486939",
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
  const cShade = cRock.clone().multiplyScalar(0.68);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = norms.getY(i);
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const mossNoise = 0.5 + 0.5 * Math.sin(vx * 3.1 + vz * 2.7 + seed);
    const mossMix = THREE.MathUtils.smoothstep(ny, 0.32, 0.78) * (0.45 + 0.55 * mossNoise);
    tmp.copy(cShade).lerp(cRock, THREE.MathUtils.clamp((ny + 0.6) * 0.75, 0, 1));
    tmp.lerp(cMoss, mossMix * 0.75);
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
function createFernGrassClusterGeo(reg: DisposableRegistry): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const planes = 3;

  for (let p = 0; p < planes; p++) {
    const yaw = (p / planes) * Math.PI + (p % 2) * 0.28;
    const w = 0.42;
    const h = 0.62;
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
 * Curved multi-petal wildflower blossom geometry (5 angled delicate petals + subtle stem collar).
 */
function createWildflowerGeo(reg: CinemaDisposableRegistry): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  const petals = 5;
  const cStem = new THREE.Color("#3b6b29");
  const cCenter = new THREE.Color("#fbbf24");
  const cPetal = new THREE.Color("#ffffff");

  // Thin green stem
  const stemBase = 0;
  const sw = 0.014;
  const sh = 0.22;
  positions.push(-sw, 0, 0, sw, 0, 0, sw * 0.8, sh, 0, -sw * 0.8, sh, 0);
  for (let i = 0; i < 4; i++) colors.push(cStem.r, cStem.g, cStem.b);
  indices.push(stemBase, stemBase + 1, stemBase + 2, stemBase, stemBase + 2, stemBase + 3);

  // Small center bud + 5 angled curved petals
  for (let p = 0; p < petals; p++) {
    const a = (p / petals) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const perpX = -sin;
    const perpZ = cos;
    const b = positions.length / 3;

    positions.push(cos * 0.015, sh, sin * 0.015); // base
    colors.push(cCenter.r, cCenter.g, cCenter.b);

    positions.push(cos * 0.075 + perpX * 0.036, sh + 0.025, sin * 0.075 + perpZ * 0.036);
    colors.push(cPetal.r, cPetal.g, cPetal.b);

    positions.push(cos * 0.075 - perpX * 0.036, sh + 0.025, sin * 0.075 - perpZ * 0.036);
    colors.push(cPetal.r, cPetal.g, cPetal.b);

    positions.push(cos * 0.135, sh + 0.008, sin * 0.135); // petal tip
    colors.push(cPetal.r, cPetal.g, cPetal.b);

    indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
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

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const t = THREE.MathUtils.clamp(vy / Math.max(0.01, height), 0, 1);
    const ang = Math.atan2(vz, vx);
    const r = Math.hypot(vx, vz);

    // Smooth organic trunk lean + root buttress flares hugging ground
    const leanX = Math.sin(t * Math.PI * 0.8 + seed) * baseR * 0.45;
    const leanZ = Math.cos(t * Math.PI * 0.7 + seed * 1.4) * baseR * 0.35;
    if (r > 0.001) {
      const rootFlare = 1 + 0.62 * Math.pow(1 - t, 2.4) * (0.55 + 0.45 * Math.cos(ang * 4 + seed));
      const barkRib = 1 + 0.08 * Math.sin(ang * 6 + t * 5 + seed);
      const nextR = r * rootFlare * barkRib;
      pos.setX(i, (vx / r) * nextR + leanX);
      pos.setZ(i, (vz / r) * nextR + leanZ);
    } else {
      pos.setX(i, vx + leanX);
      pos.setZ(i, vz + leanZ);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a gently curved domed botanical foliage bough card for realistic tree canopies.
 */
function createCurvedLeafBoughCardGeo(reg: CinemaDisposableRegistry, size: number): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.PlaneGeometry(size, size, 3, 3));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const dist = Math.hypot(vx, vy) / (size * 0.7);
    pos.setZ(i, -dist * dist * size * 0.18);
  }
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
  const geo = reg.trackGeometry(new THREE.CylinderGeometry(0.22, 0.34, 1.05, 8, 6));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    const vy = pos.getY(i);
    let vz = pos.getZ(i);
    const t = (vy + 0.525) / 1.05;
    const ang = Math.atan2(vz, vx);
    const chiseled = 0.92 + 0.1 * Math.sin(ang * 4 + seed) + 0.06 * Math.cos(t * 7 + seed);
    const crownTaper = t > 0.78 ? 1 - ((t - 0.78) / 0.22) * 0.78 : 1;
    vx *= chiseled * crownTaper * 1.15;
    vz *= chiseled * crownTaper * 0.72;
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
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  const geo = reg.trackGeometry(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function setCastAndReceive(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((ch) => {
    if ((ch as THREE.Mesh).isMesh) {
      const mat = (ch as THREE.Mesh).material as THREE.Material | undefined;
      if (mat && "alphaTest" in mat && (mat as THREE.MeshStandardMaterial).alphaTest > 0) {
        ch.castShadow = false;
        ch.receiveShadow = receive;
      } else {
        ch.castShadow = cast;
        ch.receiveShadow = receive;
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
      ? "#bce8ff"
      : cfg.skyTop;
  const hemiGround =
    bp.islandId === "crystal_mountain" || bp.islandId === "sky_citadel"
      ? "#4a5d75"
      : bp.islandId === "dragons_challenge"
        ? "#6b2f16"
        : "#4f703c";
  const hemiLight = new THREE.HemisphereLight(hemiSky, hemiGround, 0.84);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(sunTint, 2.2);
  keyLight.position.set(18, 28, 16);
  keyLight.castShadow = quality.shadowsEnabled;
  keyLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  const sc = 34;
  keyLight.shadow.camera.left = -sc;
  keyLight.shadow.camera.right = sc;
  keyLight.shadow.camera.top = sc;
  keyLight.shadow.camera.bottom = -sc;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 85;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(cfg.rimTint, 0.72);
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
  const terrainSegs = quality.tier === "eco" ? 60 : 92;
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
      bumpScale: 0.09,
      roughnessMap: groundPBR.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      vertexColors: true,
    }),
  );
  const groundMesh = new THREE.Mesh(terrainGeom, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Natural granite & moss PBR material for rocks, cliffs & boulders (ZERO brick grids!)
  const graniteMaps = createNaturalGraniteMossTextures(
    reg,
    aniso,
    bp.palette.cliffStone || "#5e6369",
    bp.islandId === "dragons_challenge" ? "#452419" : "#446336",
  );
  const mossyRockMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: graniteMaps.map,
      bumpMap: graniteMaps.bumpMap,
      bumpScale: 0.14,
      roughness: 0.92,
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

  // Water / Lava Rivers
  const waterMeshes: CinemaWorldHandles["waterMeshes"] = [];
  for (const wz of bp.waterZones) {
    const isLava = wz.kind === "lava";
    const wTex = makeWaterRippleTexture(matReg, isLava ? "lava" : "ocean", aniso);
    const wMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: wTex,
        bumpMap: wTex,
        bumpScale: isLava ? 0.08 : 0.04,
        color: isLava ? "#ff7b29" : "#1e88e5",
        emissive: isLava ? "#ea580c" : "#0284c7",
        emissiveIntensity: isLava ? 0.95 : 0.3,
        roughness: isLava ? 0.35 : 0.08,
        metalness: isLava ? 0.08 : 0.42,
        transparent: !isLava,
        opacity: isLava ? 1 : 0.88,
      }),
    );
    const wMesh = new THREE.Mesh(reg.trackGeometry(new THREE.PlaneGeometry(wz.width, wz.depth, 16, 16)), wMat);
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
  const cobbleTex = makeCobblestoneTextures(matReg, aniso, "#5b6068");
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
    tmpColor.set("#7c8085").lerp(new THREE.Color("#56694a"), seededRand(i * 9.1) * 0.42);
    flagInst.setColorAt(i, tmpColor);
  }
  flagInst.instanceMatrix.needsUpdate = true;
  if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
  scene.add(flagInst);

  // Trail-border natural river pebbles
  const curbPebbleGeo = createRealisticRockGeo(reg, 0.14, 4.7);
  const curbCount = 38;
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
    tmpColor.set("#ffffff");
    curbInst.setColorAt(i, tmpColor);
  }
  curbInst.instanceMatrix.needsUpdate = true;
  if (curbInst.instanceColor) curbInst.instanceColor.needsUpdate = true;
  scene.add(curbInst);

  // Multi-petal sculpted Wildflowers along mossy path
  if (bp.islandId !== "dragons_challenge") {
    const flowerGeo = createWildflowerGeo(reg);
    const flowerMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.64,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    const flowerCount = Math.round(42 * quality.foliageMultiplier);
    if (flowerCount > 0) {
      const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
      for (let i = 0; i < flowerCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const fz = 16.5 - i * 0.86;
        const fx = side * (1.35 + seededRand(i * 4.9) * 1.85);
        const gy = groundHeightAt(bp.islandId, fx, fz, new Set());
        if (gy < 0) {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        } else {
          dummy.position.set(fx, gy, fz);
          dummy.rotation.set((seededRand(i * 2.1) - 0.5) * 0.16, seededRand(i * 6.1) * Math.PI * 2, 0);
          const scFl = 0.85 + seededRand(i * 5.3) * 0.55;
          dummy.scale.setScalar(scFl);
        }
        dummy.updateMatrix();
        flowerInst.setMatrixAt(i, dummy.matrix);
        const fCols = ["#fde047", "#f9a8d4", "#bae6fd", "#ddd6fe", "#fef3c7"];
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

  // Alpha-Tested Lush Forest Fern & Botanical Grass Tufts (ZERO triangle spikes!)
  const grassCount = Math.round(210 * quality.foliageMultiplier);
  if (grassCount > 0 && bp.islandId !== "dragons_challenge") {
    const fernTex = createBotanicalFoliageTexture(reg, "grassFern", aniso, foliageVariant);
    const grassGeo = createFernGrassClusterGeo(matReg);
    const grassMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: fernTex,
        alphaTest: 0.38,
        roughness: 0.84,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    grassInst.receiveShadow = true;
    for (let i = 0; i < grassCount; i++) {
      const ang = seededRand(i * 8.17) * Math.PI * 2;
      const rad = 2.4 + Math.sqrt(seededRand(i * 4.33)) * (bp.radius - 2.2);
      const gx = Math.cos(ang) * rad;
      const gz = Math.sin(ang) * rad;
      const gy = groundHeightAt(bp.islandId, gx, gz, new Set());
      if (gy < 0 || Math.abs(gx) < 1.75) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(0, seededRand(i * 2.9) * Math.PI * 2, 0);
        const gs = 0.72 + seededRand(i * 9.3) * 0.75;
        dummy.scale.set(gs, gs * (0.85 + seededRand(i * 1.4) * 0.4), gs);
      }
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set("#dbe8cf").lerp(new THREE.Color("#ffffff"), seededRand(i * 3.7));
      grassInst.setColorAt(i, tmpColor);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    scene.add(grassInst);
  }

  // ---- 5. REALISTIC VOLUMETRIC SCENERY (Gnarled Trees with Leaf-Spray Canopies, Mossy Boulders, Crystals) ----
  const barkMaps = makeBarkTextures(matReg, aniso, "#422c1d", "#24160e");
  const barkMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: barkMaps.map,
      bumpMap: barkMaps.bumpMap,
      bumpScale: 0.09,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  const leafSprayTex = createBotanicalFoliageTexture(reg, "leafSpray", aniso, foliageVariant);
  const pineSprayTex = createBotanicalFoliageTexture(reg, "pineSpray", aniso, foliageVariant);

  const oakCanopyMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: leafSprayTex,
      alphaTest: 0.36,
      roughness: 0.84,
      metalness: 0.01,
      side: THREE.DoubleSide,
    }),
  );
  const pineCanopyMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: pineSprayTex,
      alphaTest: 0.36,
      roughness: 0.84,
      metalness: 0.01,
      side: THREE.DoubleSide,
    }),
  );
  const canopyCoreMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: foliageVariant === "lavender" ? "#2e1f4d" : foliageVariant === "teal" ? "#113d32" : "#1c381a",
      roughness: 0.94,
    }),
  );

  const boughCardGeoLarge = createCurvedLeafBoughCardGeo(reg, 2.55);
  const boughCardGeoPine = createCurvedLeafBoughCardGeo(reg, 2.2);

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
        emissiveIntensity: 0.28,
        roughness: 0.14,
        metalness: 0.14,
      }),
    );
    for (let s = 0; s < 4; s++) {
      const sH = 1.2 + (s % 3) * 0.45;
      const shard = new THREE.Mesh(
        createSculptedCrystalGeo(reg, 0.19, sH, ci * 5 + s),
        cMat,
      );
      shard.position.set(Math.cos(s * 1.6) * 0.3, sH * 0.42 + 0.12, Math.sin(s * 1.6) * 0.3);
      shard.rotation.z = Math.cos(s * 1.6) * 0.24;
      shard.rotation.x = Math.sin(s * 1.6) * 0.24;
      cGroup.add(shard);
    }
    scene.add(cGroup);
  }

  // 3. Floating Golden Treasure Coins along the path (no flat white halos)
  const coinMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#facc15",
      emissive: "#b45309",
      emissiveIntensity: 0.2,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );
  const coinGeo = reg.trackGeometry(new THREE.CylinderGeometry(0.28, 0.28, 0.075, 22));
  coinGeo.rotateX(Math.PI / 2);
  const coinRimGeo = reg.trackGeometry(new THREE.TorusGeometry(0.28, 0.032, 8, 22));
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
      swayAmp: 0.08,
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
          opacity: 0.52,
          depthWrite: false,
        }),
      ),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    g.add(contactShadow);

    if (obs.kind === "tree" || obs.kind === "pine") {
      const trunkH = Math.max(2.8, obs.height * 0.78 * scMul);
      const trunk = new THREE.Mesh(
        createFlaredTrunkGeo(reg, obs.radius * 0.34, obs.radius * 0.14, trunkH, idx * 1.7),
        barkMat,
      );
      g.add(trunk);

      // Curved gnarled upper limbs reaching into leaf-spray crown
      for (let b = 0; b < 3; b++) {
        const bAng = (b / 3) * Math.PI * 2 + idx * 0.9;
        const bStartY = trunkH * (0.64 + (b % 2) * 0.1);
        const branchGeo = createOrganicSplineGeo(
          reg,
          [
            new THREE.Vector3(0, bStartY, 0),
            new THREE.Vector3(Math.cos(bAng) * 0.55 * scMul, bStartY + 0.55 * scMul, Math.sin(bAng) * 0.55 * scMul),
            new THREE.Vector3(Math.cos(bAng) * 1.05 * scMul, bStartY + 0.95 * scMul, Math.sin(bAng) * 1.05 * scMul),
          ],
          [obs.radius * 0.12, obs.radius * 0.08, obs.radius * 0.04],
          8,
          8,
        );
        g.add(new THREE.Mesh(branchGeo, barkMat));
      }

      if (obs.kind === "pine") {
        // Layered conifer pine-needle bough tiers (ZERO geometric cones or icosahedron blobs!)
        const tiers = 4;
        for (let t = 0; t < tiers; t++) {
          const tierY = trunkH * (0.44 + t * 0.18);
          const tierScale = (1.3 - t * 0.24) * scMul;
          for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2 + t * 0.65 + idx;
            const bough = new THREE.Mesh(boughCardGeoPine, pineCanopyMat);
            bough.position.set(Math.cos(ang) * 0.45 * tierScale, tierY, Math.sin(ang) * 0.45 * tierScale);
            bough.rotation.y = ang + Math.PI * 0.5;
            bough.rotation.x = -0.78;
            bough.scale.setScalar(tierScale);
            g.add(bough);
          }
        }
      } else {
        // Lush layered oak/forest leaf-spray canopy (crossed organic botanical boughs around shaded inner core)
        const core = new THREE.Mesh(
          createRealisticRockGeo(reg, 0.92 * scMul, idx * 2.1, "#1e3a1a", "#2c5425"),
          canopyCoreMat,
        );
        core.position.set(0, trunkH * 0.96, 0);
        g.add(core);

        const boughCount = 10;
        for (let c = 0; c < boughCount; c++) {
          const phi = (c / boughCount) * Math.PI * 2 + idx * 0.8;
          const elev = (c % 3) * 0.52 - 0.18;
          const dist = (0.55 + (c % 2) * 0.45) * scMul;
          const card = new THREE.Mesh(boughCardGeoLarge, oakCanopyMat);
          card.position.set(
            Math.cos(phi) * dist,
            trunkH * 0.92 + elev * scMul + (c === 0 ? 0.55 * scMul : 0),
            Math.sin(phi) * dist,
          );
          card.rotation.set(
            (seededRand(idx * 3 + c) - 0.5) * 0.95,
            phi + seededRand(c * 2.7) * 0.8,
            (seededRand(idx * 5 + c) - 0.5) * 0.65,
          );
          const bs = (0.85 + seededRand(c * 4.3) * 0.45) * scMul;
          card.scale.setScalar(bs);
          g.add(card);
        }
      }
    } else if (obs.kind === "rock") {
      const rock = new THREE.Mesh(createRealisticRockGeo(reg, obs.radius * 1.18 * scMul, idx * 4.1), mossyRockMat);
      rock.position.y = obs.radius * 0.42 * scMul;
      rock.rotation.y = idx * 1.1;
      g.add(rock);
      const pebble = new THREE.Mesh(createRealisticRockGeo(reg, obs.radius * 0.45 * scMul, idx * 2.3), mossyRockMat);
      pebble.position.set(obs.radius * 0.85 * scMul, obs.radius * 0.16 * scMul, obs.radius * 0.45 * scMul);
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
      baseRock.position.y = baseR * 0.24;
      g.add(baseRock);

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

      const winMesh = new THREE.Mesh(
        reg.trackGeometry(new THREE.CapsuleGeometry(baseR * 0.16, baseR * 0.24, 4, 10)),
        reg.trackMaterial(new THREE.MeshBasicMaterial({ color: "#fef08a" })),
      );
      winMesh.position.set(0, h * 0.62, baseR * 0.9);
      g.add(winMesh);

      if (obs.kind === "castle_tower") {
        const roofPts = [
          new THREE.Vector2(baseR * 1.28, 0),
          new THREE.Vector2(baseR * 0.85, h * 0.22),
          new THREE.Vector2(baseR * 0.35, h * 0.44),
          new THREE.Vector2(0.03, h * 0.64),
        ];
        const roof = new THREE.Mesh(reg.trackGeometry(new THREE.LatheGeometry(roofPts, 16)), roofMat);
        roof.position.y = h * 1.04;
        g.add(roof);
      }
    }

    setCastAndReceive(g, true, true);
    scene.add(g);
    sceneryProps.push({
      group: g,
      phase: idx * 1.37,
      swayAmp: obs.kind === "tree" || obs.kind === "pine" ? 0.014 : 0,
    });
  });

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
      const rim = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.36, 0.06, 10, 22)), goldMat);
      cg.add(rim);
      const disc = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 20)), goldMat);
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
      idx % 3 === 0 ? "mage" : idx % 3 === 1 ? "samurai" : "archer";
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
    const pedestal = new THREE.Mesh(createRealisticRockGeo(reg, 0.72, rune.x + rune.z), mossyRockMat);
    pedestal.position.y = 0.16;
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
        color: diffColor,
        emissive: initialLocked ? "#334155" : diffColor,
        emissiveIntensity: initialLocked ? 0.12 : 0.32,
        roughness: 0.24,
        metalness: 0.22,
      }),
    );

    // Carved chiseled runestone monolith (no 6-sided pointy cone!)
    const runeStone = new THREE.Mesh(
      createCarvedRunestoneGeo(reg, rune.x * 0.7 + rune.z),
      runeMat,
    );
    runeStone.position.y = 1.18;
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
