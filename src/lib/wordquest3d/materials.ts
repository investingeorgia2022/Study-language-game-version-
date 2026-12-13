// Procedural PBR Textures, Material Helpers, GPU Registry & Adaptive Android Quality Settings
// for WordQuest 3D AAA Upgrade. 100% procedural (Zero-404 external assets).
import * as THREE from "three";
import type { IslandId } from "@/lib/wordquest";
import { WORDQUEST_PHOTO_URLS, enhanceOpaquePBRFromPhoto } from "./photoTextures";

export type QualityTier = "auto" | "high" | "eco";

export interface QualityProfile {
  tier: "high" | "balanced" | "eco";
  dpr: number;
  shadowMapSize: number;
  shadowsEnabled: boolean;
  foliageMultiplier: number;
  ambientParticleCount: number;
  burstPoolSize: number;
  enablePhysicalMaterials: boolean;
  enableGodRays: boolean;
  maxAnisotropy: number;
}

export function resolveQualityProfile(
  pref: QualityTier,
  isSoftwareGl: boolean,
  isCompactMobile: boolean,
  maxAniso = 4,
): QualityProfile {
  const effective: "high" | "balanced" | "eco" = isSoftwareGl
    ? "eco"
    : pref === "high"
      ? "high"
      : pref === "eco"
        ? "eco"
        : isCompactMobile
          ? "balanced"
          : "high";

  if (effective === "eco") {
    return {
      tier: "eco",
      dpr: 1,
      shadowMapSize: 512,
      shadowsEnabled: !isSoftwareGl,
      foliageMultiplier: 0.45,
      ambientParticleCount: 36,
      burstPoolSize: 70,
      enablePhysicalMaterials: false,
      enableGodRays: false,
      maxAnisotropy: Math.min(2, maxAniso),
    };
  }
  if (effective === "balanced") {
    return {
      tier: "balanced",
      dpr: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 1.5) : 1.25,
      shadowMapSize: 1024,
      shadowsEnabled: true,
      foliageMultiplier: 0.72,
      ambientParticleCount: 64,
      burstPoolSize: 100,
      enablePhysicalMaterials: false,
      enableGodRays: true,
      maxAnisotropy: Math.min(4, maxAniso),
    };
  }
  if (isCompactMobile && effective === "high") {
    return {
      tier: "high",
      dpr: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 1.35) : 1.25,
      shadowMapSize: 1024,
      shadowsEnabled: true,
      foliageMultiplier: 0.78,
      ambientParticleCount: 60,
      burstPoolSize: 90,
      enablePhysicalMaterials: false,
      enableGodRays: true,
      maxAnisotropy: Math.min(4, maxAniso),
    };
  }
  return {
    tier: "high",
    dpr: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1.5,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    foliageMultiplier: 1.0,
    ambientParticleCount: 96,
    burstPoolSize: 130,
    enablePhysicalMaterials: true,
    enableGodRays: true,
    maxAnisotropy: Math.min(8, maxAniso),
  };
}

export interface DisposableRegistry {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  trackGeo<T extends THREE.BufferGeometry>(g: T): T;
  trackMat<T extends THREE.Material>(m: T): T;
  trackTex<T extends THREE.Texture>(t: T): T;
  disposeAll(): void;
}

export function createDisposableRegistry(): DisposableRegistry {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  return {
    geometries,
    materials,
    textures,
    trackGeo<T extends THREE.BufferGeometry>(g: T): T {
      geometries.push(g);
      return g;
    },
    trackMat<T extends THREE.Material>(m: T): T {
      materials.push(m);
      return m;
    },
    trackTex<T extends THREE.Texture>(t: T): T {
      textures.push(t);
      return t;
    },
    disposeAll() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  reg: DisposableRegistry,
  opts: { srgb?: boolean; repeatX?: number; repeatY?: number; anisotropy?: number },
): THREE.CanvasTexture {
  const tex = reg.trackTex(new THREE.CanvasTexture(canvas));
  if (opts.srgb !== false) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else {
    tex.colorSpace = THREE.NoColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  if (opts.anisotropy) {
    tex.anisotropy = opts.anisotropy;
  }
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Rich painterly stylized ground albedo + micro-relief bump texture per island biome.
 */
export function makeBiomeGroundTextures(
  reg: DisposableRegistry,
  islandId: IslandId,
  anisotropy = 4,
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

  const baseFill =
    islandId === "dragons_challenge"
      ? "#44342d"
      : islandId === "crystal_mountain" || islandId === "sky_citadel"
        ? "#64748b"
        : islandId === "ocean_of_listening"
          ? "#e5c88c"
          : islandId === "legendary_island" || islandId === "celestial_nexus"
            ? "#2d325a"
            : islandId === "sentence_castle"
              ? "#5e35b1"
              : islandId === "emerald_sanctuary"
                ? "#1b7a5e"
                : islandId === "forest_of_words"
                  ? "#338c5a"
                  : "#58b35d";

  ctx.fillStyle = baseFill;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  if (islandId === "dragons_challenge") {
    // Cracked volcanic basalt plates + warm magma veins
    for (let i = 0; i < 160; i++) {
      const x = seededRand(i * 3.1) * size;
      const y = seededRand(i * 5.7) * size;
      const r = 8 + seededRand(i * 7.3) * 18;
      ctx.fillStyle = i % 2 === 0 ? "rgba(38,28,24,0.52)" : "rgba(92,66,54,0.34)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = i % 2 === 0 ? "#686868" : "#9c9c9c";
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      bCtx.fill();
    }
    for (let c = 0; c < 18; c++) {
      const sx = seededRand(c * 11.1) * size;
      const sy = seededRand(c * 17.3) * size;
      ctx.strokeStyle = c % 3 === 0 ? "rgba(251,146,60,0.45)" : "rgba(24,18,16,0.65)";
      ctx.lineWidth = c % 3 === 0 ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (seededRand(c * 2.9) - 0.5) * 44, sy + (seededRand(c * 4.3) - 0.5) * 44);
      ctx.stroke();
    }
  } else if (islandId === "legendary_island") {
    // Celestial marble veining + golden stardust flecks
    for (let i = 0; i < 110; i++) {
      const x = seededRand(i * 4.1) * size;
      const y = seededRand(i * 6.9) * size;
      const r = 10 + seededRand(i * 9.3) * 24;
      ctx.fillStyle = i % 2 === 0 ? "rgba(67,56,202,0.22)" : "rgba(234,179,8,0.16)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(253,224,71,0.32)";
    ctx.lineWidth = 1.6;
    for (let v = 0; v < 14; v++) {
      const y0 = (v / 14) * size;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(size * 0.35, y0 - 18, size * 0.65, y0 + 18, size, y0);
      ctx.stroke();
    }
    for (let s = 0; s < 90; s++) {
      ctx.fillStyle = "rgba(254,240,138,0.55)";
      ctx.fillRect(seededRand(s * 8.1) * size, seededRand(s * 12.7) * size, 2, 2);
    }
  } else if (islandId === "ocean_of_listening") {
    // Rippled golden coastal sand + tiny pebble/shell flecks
    for (let y = 0; y < size; y += 16) {
      ctx.strokeStyle = "rgba(180,140,82,0.24)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.35, y - 6, size * 0.7, y + 6, size, y);
      ctx.stroke();
      bCtx.strokeStyle = "#989898";
      bCtx.lineWidth = 3;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.bezierCurveTo(size * 0.35, y - 6, size * 0.7, y + 6, size, y);
      bCtx.stroke();
    }
    for (let p = 0; p < 160; p++) {
      const x = seededRand(p * 3.7) * size;
      const y = seededRand(p * 5.3) * size;
      ctx.fillStyle = p % 4 === 0 ? "rgba(255,250,240,0.45)" : "rgba(146,110,64,0.25)";
      ctx.fillRect(x, y, 2.5, 2.5);
    }
  } else if (islandId === "crystal_mountain") {
    // Frosted alpine rock & snow crystal facets
    for (let i = 0; i < 190; i++) {
      const x = seededRand(i * 3.3) * size;
      const y = seededRand(i * 7.1) * size;
      const r = 5 + seededRand(i * 9.7) * 14;
      ctx.fillStyle = i % 3 === 0 ? "rgba(224,242,254,0.34)" : "rgba(30,41,59,0.26)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = i % 2 === 0 ? "#a4a4a4" : "#6a6a6a";
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else {
    // Lush painterly stylized meadow / enchanted moss / arcane turf
    for (let i = 0; i < 180; i++) {
      const x = seededRand(i * 4.3) * size;
      const y = seededRand(i * 6.1) * size;
      const r = 7 + seededRand(i * 8.9) * 18;
      ctx.fillStyle =
        i % 3 === 0
          ? "rgba(255,255,255,0.11)"
          : i % 3 === 1
            ? "rgba(15,45,25,0.14)"
            : "rgba(190,242,100,0.12)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Delicate painted grass strokes & clover flecks
    for (let b = 0; b < 320; b++) {
      const x = seededRand(b * 2.3) * size;
      const y = seededRand(b * 9.1) * size;
      ctx.strokeStyle = b % 2 === 0 ? "rgba(220,252,231,0.22)" : "rgba(20,83,45,0.24)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (seededRand(b * 5.1) - 0.5) * 4, y - 6);
      ctx.stroke();

      const bv = Math.round(115 + seededRand(b * 3.9) * 55);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y - 4, 2, 5);
    }
  }

  return {
    map: finalizeTexture(col, reg, { srgb: true, repeatX: 10, repeatY: 10, anisotropy }),
    bumpMap: finalizeTexture(bump, reg, { srgb: false, repeatX: 10, repeatY: 10, anisotropy }),
  };
}

export function makeBarkTextures(
  reg: DisposableRegistry,
  anisotropy = 4,
  baseHex = "#5c3d2e",
  ridgeHex = "#3d251a",
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const col = document.createElement("canvas");
  col.width = size;
  col.height = size;
  const ctx = col.getContext("2d")!;

  const bump = document.createElement("canvas");
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext("2d")!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#8c8c8c";
  bCtx.fillRect(0, 0, size, size);

  // Broad vertical bark plate shading
  for (let i = 0; i < 96; i++) {
    const x = (i / 96) * size + (seededRand(i * 3.1) - 0.5) * 7;
    const w = 3 + seededRand(i * 7.7) * 7;
    const shift = (seededRand(i * 5.3) - 0.5) * 18;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(176,136,104,0.34)" : ridgeHex;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + shift, size * 0.33, x - shift, size * 0.67, x, size);
    ctx.stroke();

    bCtx.strokeStyle = i % 3 === 0 ? "#d2d2d2" : "#2c2c2c";
    bCtx.lineWidth = w * 1.1;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.bezierCurveTo(x + shift, size * 0.33, x - shift, size * 0.67, x, size);
    bCtx.stroke();
  }

  // Fine fibrous bark cracks, horizontal lenticels, and natural lichen/moss flecks
  for (let i = 0; i < 240; i++) {
    const x = seededRand(i * 4.7 + 2) * size;
    const y = seededRand(i * 9.3 + 5) * size;
    if (i % 7 === 0) {
      // Subtle moss/lichen patch on bark ridges
      ctx.fillStyle = "rgba(74, 108, 56, 0.28)";
      ctx.beginPath();
      ctx.ellipse(x, y, 6 + seededRand(i) * 10, 4 + seededRand(i * 2) * 7, seededRand(i * 3) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = i % 2 === 0 ? "rgba(22, 12, 8, 0.45)" : "rgba(210, 175, 145, 0.16)";
      ctx.lineWidth = 1.2 + seededRand(i * 1.7) * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (seededRand(i * 2.1) - 0.5) * 8, y + 10 + seededRand(i * 6.3) * 18);
      ctx.stroke();

      bCtx.strokeStyle = i % 2 === 0 ? "#242424" : "#c4c4c4";
      bCtx.lineWidth = 1.3;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + (seededRand(i * 2.1) - 0.5) * 8, y + 10 + seededRand(i * 6.3) * 18);
      bCtx.stroke();
    }
  }

  return {
    map: finalizeTexture(col, reg, { srgb: true, repeatX: 2, repeatY: 4, anisotropy }),
    bumpMap: finalizeTexture(bump, reg, { srgb: false, repeatX: 2, repeatY: 4, anisotropy }),
  };
}

export function makeRoofShingleTextures(
  reg: DisposableRegistry,
  anisotropy = 4,
  baseHex = "#3730a3",
  highlightHex = "#6366f1",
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

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#505050";
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  const baseColor = new THREE.Color(baseHex);
  const hlColor = new THREE.Color(highlightHex);

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? colW * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const seed = seededRand(r * 13 + c * 29);
      const tone = baseColor.clone().lerp(hlColor, seed * 0.45);
      const x = c * colW + offset;
      const y = r * rowH;
      ctx.fillStyle = `#${tone.getHexString()}`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, colW - 4, rowH - 3, [4, 4, 12, 12]);
      ctx.fill();
      ctx.strokeStyle = "rgba(15,23,42,0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();

      const bv = Math.round(145 + seed * 85);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.beginPath();
      bCtx.roundRect(x + 2, y + 2, colW - 4, rowH - 3, [4, 4, 12, 12]);
      bCtx.fill();
    }
  }

  return {
    map: finalizeTexture(col, reg, { srgb: true, repeatX: 3, repeatY: 2, anisotropy }),
    bumpMap: finalizeTexture(bump, reg, { srgb: false, repeatX: 3, repeatY: 2, anisotropy }),
  };
}

export function makeCobblestoneTextures(
  reg: DisposableRegistry,
  anisotropy = 4,
  tintHex = "#8c857d",
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;

  const base = new THREE.Color(tintHex);
  ctx.fillStyle = "#332e2a";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#222222";
  bCtx.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2);
    const colW = size / cols;
    const shift = r % 2 === 1 ? colW * 0.45 : 0;
    for (let c = -1; c <= cols; c++) {
      const seed = Math.abs(Math.sin(r * 17.3 + c * 31.7));
      const tone = base.clone().offsetHSL(0.01 * (seed - 0.5), (seed - 0.5) * 0.06, (seed - 0.45) * 0.16);
      const x = c * colW + shift + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;
      ctx.fillStyle = `#${tone.getHexString()}`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();

      // Sunlit top bevel highlight + subtle moss speckle
      ctx.strokeStyle = "rgba(255,248,235,0.24)";
      ctx.lineWidth = 2;
      ctx.stroke();

      if (seed > 0.72) {
        ctx.fillStyle = "rgba(74,222,128,0.16)";
        ctx.beginPath();
        ctx.arc(x + w * 0.3, y + h * 0.7, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bump height
      const bVal = Math.round(165 + seed * 70);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.beginPath();
      bCtx.roundRect(x, y, w, h, 8);
      bCtx.fill();
    }
  }

  return {
    map: finalizeTexture(colCanvas, reg, { srgb: true, repeatX: 2, repeatY: 2, anisotropy }),
    bumpMap: finalizeTexture(bumpCanvas, reg, { srgb: false, repeatX: 2, repeatY: 2, anisotropy }),
  };
}

export function makeWoodPlankTextures(
  reg: DisposableRegistry,
  anisotropy = 4,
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

  ctx.fillStyle = "#5c341a";
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#303030";
  bCtx.fillRect(0, 0, size, size);

  const plankH = 42;
  for (let y = 0; y < size; y += plankH) {
    const shade = (y / plankH) % 2 === 0 ? "#8f562e" : "#a36539";
    ctx.fillStyle = shade;
    ctx.fillRect(0, y + 2, size, plankH - 5);

    bCtx.fillStyle = "#d4d4d4";
    bCtx.fillRect(0, y + 2, size, plankH - 5);

    // Subtle wood grain streaks
    for (let g = 0; g < 6; g++) {
      const gy = y + 6 + g * 5;
      ctx.fillStyle = "rgba(45, 22, 8, 0.22)";
      ctx.fillRect(0, gy, size, 1.5);
      bCtx.fillStyle = "#a8a8a8";
      bCtx.fillRect(0, gy, size, 1.5);
    }

    // Iron nails at plank ends
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.arc(14, y + plankH * 0.5, 3, 0, Math.PI * 2);
    ctx.arc(size - 14, y + plankH * 0.5, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeTexture(col, reg, { srgb: true, repeatX: 2, repeatY: 4, anisotropy }),
    bumpMap: finalizeTexture(bump, reg, { srgb: false, repeatX: 2, repeatY: 4, anisotropy }),
  };
}

export function makeWaterRippleTexture(
  reg: DisposableRegistry,
  mode: "ocean" | "waterfall" | "lava" | "gold",
  anisotropy = 4,
): THREE.CanvasTexture {
  const size = mode === "lava" ? 256 : 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  if (mode === "lava") {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, "#7c2d12");
    g.addColorStop(0.5, "#ea580c");
    g.addColorStop(1, "#facc15");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    // Cooling dark basalt crust patches floating in glowing magma streams
    for (let k = 0; k < 22; k++) {
      const cx = seededRand(k * 7.1) * size;
      const cy = seededRand(k * 11.3) * size;
      const rx = 12 + seededRand(k * 3.9) * 20;
      const ry = 8 + seededRand(k * 5.2) * 14;
      ctx.fillStyle = "rgba(28,16,12,0.72)";
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, seededRand(k) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(253,224,71,0.8)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (let i = 0; i < 20; i++) {
      ctx.strokeStyle = i % 2 === 0 ? "rgba(254, 240, 138, 0.78)" : "rgba(251, 146, 60, 0.65)";
      ctx.lineWidth = i % 3 === 0 ? 4.5 : 2.2;
      ctx.beginPath();
      const y = (i * 21) % size;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(75, y - 14, 175, y + 14, size, y);
      ctx.stroke();
    }
  } else if (mode === "gold") {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, "#fbbf24");
    g.addColorStop(0.5, "#fef08a");
    g.addColorStop(1, "#f59e0b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 24; i++) {
      ctx.strokeStyle = i % 2 === 0 ? "rgba(255,255,255,0.75)" : "rgba(254,240,138,0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const y = (i * 22) % size;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.25, y - 12, size * 0.75, y + 12, size, y);
      ctx.stroke();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, mode === "waterfall" ? "#38bdf8" : "#0ea5e9");
    g.addColorStop(0.5, mode === "waterfall" ? "#bae6fd" : "#22d3ee");
    g.addColorStop(1, mode === "waterfall" ? "#f0f9ff" : "#0284c7");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 30; i++) {
      ctx.strokeStyle = i % 3 === 0 ? "rgba(255, 255, 255, 0.72)" : "rgba(186, 230, 253, 0.5)";
      ctx.lineWidth = i % 3 === 0 ? 4.5 : 2.2;
      ctx.beginPath();
      const y = (i * 18) % size;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.25, y - 12, size * 0.75, y + 12, size, y);
      ctx.stroke();
    }
  }

  const tex = finalizeTexture(canvas, reg, {
    srgb: true,
    repeatX: mode === "waterfall" || mode === "gold" ? 2 : 5,
    repeatY: mode === "waterfall" || mode === "gold" ? 3 : 2,
    anisotropy,
  });

  if (mode !== "lava") {
    enhanceOpaquePBRFromPhoto({
      photoUrl: WORDQUEST_PHOTO_URLS.riverWater,
      colCanvas: canvas,
      colTex: tex,
      mode: mode === "gold" ? "water_gold" : "water",
    });
  }

  return tex;
}

export function makeFurTexture(
  reg: DisposableRegistry,
  baseHex: string,
  highlightHex: string,
): THREE.CanvasTexture {
  // High-resolution layered strand painting: broad undercoat variation, fine
  // directional guard hairs, and short curved flyaways break up the plastic look.
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const undercoat = ctx.createLinearGradient(0, 0, size, size);
  undercoat.addColorStop(0, "rgba(255,244,220,0.12)");
  undercoat.addColorStop(0.48, "rgba(255,255,255,0.015)");
  undercoat.addColorStop(1, "rgba(65,24,12,0.18)");
  ctx.fillStyle = undercoat;
  ctx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random values keep generated fur stable between runs.
  let seed = 7919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 5600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const length = 4 + rand() * 22;
    const drift = (rand() - 0.5) * 7;
    const light = rand() > 0.43;
    ctx.strokeStyle = light ? highlightHex : "rgba(65,24,12,0.72)";
    ctx.globalAlpha = light ? 0.12 + rand() * 0.24 : 0.08 + rand() * 0.19;
    ctx.lineWidth = 0.45 + rand() * 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + drift * 0.45, y + length * 0.48, x + drift, y + length);
    ctx.stroke();
  }
  // Sparse bright guard hairs catch the light without creating a noisy surface.
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = highlightHex;
    ctx.globalAlpha = 0.32 + rand() * 0.25;
    ctx.lineWidth = 0.5 + rand() * 0.55;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rand() - 0.5) * 3, y + 4, x + (rand() - 0.5) * 5, y + 9 + rand() * 5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const texture = finalizeTexture(canvas, reg, { srgb: true, repeatX: 1.5, repeatY: 1.5 });
  texture.anisotropy = 8;
  return texture;
}

export function makeLeatherTexture(reg: DisposableRegistry): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#5b3218";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    const x = (i * 29) % size;
    const y = (i * 43) % size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(146, 86, 42, 0.28)" : "rgba(38, 18, 6, 0.25)";
    ctx.fillRect(x, y, 4, 3);
  }
  ctx.strokeStyle = "rgba(253, 224, 71, 0.35)";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(4, 4, size - 8, size - 8);
  return finalizeTexture(canvas, reg, { srgb: true, repeatX: 1, repeatY: 1 });
}

export function makeStarCoinTexture(reg: DisposableRegistry): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 52, 8, 64, 64, 64);
  grad.addColorStop(0, "#fef08a");
  grad.addColorStop(0.55, "#f59e0b");
  grad.addColorStop(1, "#b45309");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "#fde68a";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();

  // Embossed 5-point star center
  ctx.fillStyle = "#fffbeb";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 30 : 13;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = 64 + Math.cos(a) * r;
    const py = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  return finalizeTexture(canvas, reg, { srgb: true, repeatX: 1, repeatY: 1 });
}

export function makePortalVortexTexture(
  reg: DisposableRegistry,
  innerHex = "#bae6fd",
  outerHex = "#2563eb",
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.32, innerHex);
  grad.addColorStop(0.75, outerHex);
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(128, 128, 36 + (i % 3) * 28, ang, ang + 0.9);
    ctx.stroke();
  }
  return finalizeTexture(canvas, reg, { srgb: true, repeatX: 1, repeatY: 1 });
}

export function makeTerrainBumpTexture(reg: DisposableRegistry): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const x = (i * 59) % size;
    const y = (i * 83) % size;
    const v = 90 + ((i * 23) % 90);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 4 + (i % 4), 4 + ((i * 3) % 4));
  }
  return finalizeTexture(canvas, reg, { srgb: false, repeatX: 8, repeatY: 8 });
}
