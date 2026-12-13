// High-Fidelity Smooth 3D Cinema Fox Heroes & NPCs for WordQuest (Zero Geometric Primitives / Zero Flat Spikes):
// Supports 5 selectable Fox Heroes:
//   1. "explorer" — Quadruped Explorer Fox (Lexi with cerulean scarf & red expedition backpack)
//   2. "knight"   — Bipedal Adventurer Knight Fox (beige vest, steel pauldrons, red scarf, cross-belt & blade)
//   3. "archer"   — Bipedal Forest Ranger Fox (emerald hooded cloak & cape, quiver, recurve bow, black-tipped ears)
//   4. "samurai"  — Bipedal Autumn Kitsune Samurai (cream & flame crest fur, crimson kimono, katana, multi-plume tail)
//   5. "mystic"   — Bipedal Solar Mystic Guardian (teal feathered mantle, tabard, golden sun-ring staff)
import * as THREE from "three";
import type { FoxHeroId } from "./cinemaAssets";
import type { QualityProfile } from "./materials";
import { WORDQUEST_PHOTO_URLS, enhanceOpaquePBRFromPhoto } from "./photoTextures";
import type { LexiAnimState } from "./physics";

export interface FoxDisposableRegistry {
  trackGeometry: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMaterial: <T extends THREE.Material>(m: T) => T;
  trackTexture: <T extends THREE.Texture>(t: T) => T;
}

interface LegJoints {
  hip: THREE.Group;
  knee: THREE.Group;
  paw: THREE.Group;
}

export interface BipedalJoints {
  torso: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  cape?: THREE.Object3D | undefined;
  weaponGlow?: THREE.Mesh | undefined;
}

export interface ExplorerFox3DRig {
  heroId: FoxHeroId;
  stance: "quadruped" | "bipedal";
  root: THREE.Group;
  shadowMesh: THREE.Mesh;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  eyelidL: THREE.Mesh;
  eyelidR: THREE.Mesh;
  tailSeg1: THREE.Group;
  tailSeg2: THREE.Group;
  backpack: THREE.Group;
  frontL: LegJoints;
  frontR: LegJoints;
  backL: LegJoints;
  backR: LegJoints;
  bipedal?: BipedalJoints;
  slashMesh: THREE.Mesh;
  furMaterials: THREE.MeshStandardMaterial[];
  stridePhase: number;
  blinkTimer: number;
  nextBlinkAt: number;
  landingBounce: number;
}

export interface GuardianFox3DRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  tailPivot: THREE.Group;
  weaponGlow: THREE.Mesh | null;
  haloMesh: THREE.Mesh;
  markerMesh: THREE.Mesh;
  isSeated?: boolean;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createCinemaFurMaps(
  reg: FoxDisposableRegistry,
  baseHex: string,
  highlightHex: string,
  shadowHex: string,
  anisotropy = 4,
  repeat = 2,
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

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#7c7c7c";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#d8d8d8";
  rCtx.fillRect(0, 0, size, size);

  // Subtle soft organic coat mottling so fur has depth underneath hair strands
  for (let m = 0; m < 48; m++) {
    const mx = seededRand(m * 4.7 + 1.3) * size;
    const my = seededRand(m * 8.1 + 5.9) * size;
    const mr = 24 + seededRand(m * 2.9) * 44;
    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
    mg.addColorStop(0, m % 2 === 0 ? "rgba(255,248,236,0.09)" : "rgba(92,50,24,0.06)");
    mg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  // Layer 1: Dense soft underfur tufts
  for (let i = 0; i < 4200; i++) {
    const x = seededRand(i * 1.41 + 2.1) * size;
    const y = seededRand(i * 2.93 + 6.7) * size;
    const len = 6 + seededRand(i * 4.51) * 12;
    const sway = (seededRand(i * 6.83) - 0.5) * 4.4;
    ctx.strokeStyle = i % 2 === 0 ? shadowHex : baseHex;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 1.3 + seededRand(i * 3.1) * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway * 0.5, y + len * 0.5, x + sway, y + len);
    ctx.stroke();
  }

  // Layer 2: Multi-toned directional guard hairs (darker follicle root -> bright sunlit tip)
  for (let i = 0; i < 9200; i++) {
    const x = seededRand(i * 1.13 + 3.1) * size;
    const y = seededRand(i * 2.71 + 9.7) * size;
    const len = 9 + seededRand(i * 4.19) * 21;
    const sway = (seededRand(i * 7.31) - 0.5) * 5.0;
    const isLight = seededRand(i * 5.47) > 0.4;
    const alpha = isLight ? 0.19 + seededRand(i * 8.3) * 0.24 : 0.13 + seededRand(i * 6.1) * 0.16;

    const hairGrad = ctx.createLinearGradient(x, y, x + sway, y + len);
    hairGrad.addColorStop(0, shadowHex);
    hairGrad.addColorStop(0.52, isLight ? baseHex : shadowHex);
    hairGrad.addColorStop(1, isLight ? highlightHex : baseHex);
    ctx.strokeStyle = hairGrad;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.7 + seededRand(i * 3.7) * 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway * 0.45, y + len * 0.55, x + sway, y + len);
    ctx.stroke();

    bCtx.strokeStyle = isLight ? "#dedede" : "#4f4f4f";
    bCtx.globalAlpha = 0.38;
    bCtx.lineWidth = 1.05;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sway, y + len);
    bCtx.stroke();

    // Smooth glossy guard hair tips vs matte underfur crevices in roughnessMap
    rCtx.strokeStyle = isLight ? "#b2b2b2" : "#efefef";
    rCtx.globalAlpha = 0.3;
    rCtx.lineWidth = 1.0;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + sway, y + len);
    rCtx.stroke();
  }

  // Layer 3: Ultra-fine close-up silky micro-strands for lifelike camera inspection
  for (let i = 0; i < 4800; i++) {
    const x = seededRand(i * 2.17 + 14.3) * size;
    const y = seededRand(i * 3.89 + 5.1) * size;
    const len = 4 + seededRand(i * 5.23) * 8;
    const sway = (seededRand(i * 8.11) - 0.5) * 2.4;
    const isHighlight = i % 3 !== 0;
    ctx.strokeStyle = isHighlight ? highlightHex : shadowHex;
    ctx.globalAlpha = isHighlight ? 0.16 : 0.12;
    ctx.lineWidth = 0.48 + seededRand(i * 1.9) * 0.42;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + sway, y + len);
    ctx.stroke();

    bCtx.strokeStyle = isHighlight ? "#e8e8e8" : "#5a5a5a";
    bCtx.globalAlpha = 0.28;
    bCtx.lineWidth = 0.65;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sway, y + len);
    bCtx.stroke();
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  const map = reg.trackTexture(new THREE.CanvasTexture(col));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = anisotropy;

  const bumpMap = reg.trackTexture(new THREE.CanvasTexture(bump));
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeat, repeat);
  bumpMap.anisotropy = anisotropy;

  const roughnessMap = reg.trackTexture(new THREE.CanvasTexture(rough));
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeat, repeat);
  roughnessMap.anisotropy = anisotropy;

  const cBase = new THREE.Color(baseHex);
  const isCreamCoat = cBase.r > 0.95 && cBase.g > 0.9;
  enhanceOpaquePBRFromPhoto({
    photoUrl: WORDQUEST_PHOTO_URLS.foxFur,
    colCanvas: col,
    colTex: map,
    bumpCanvas: bump,
    bumpTex: bumpMap,
    roughCanvas: rough,
    roughTex: roughnessMap,
    mode: isCreamCoat ? "fur_cream" : "fur",
    baseHex,
  });

  return { map, bumpMap, roughnessMap };
}

function createWovenFabricMaps(
  reg: FoxDisposableRegistry,
  baseHex: string,
  highlightHex: string,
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

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  ctx.strokeStyle = highlightHex;
  ctx.globalAlpha = 0.14;
  bCtx.strokeStyle = "#b4b4b4";
  bCtx.globalAlpha = 0.25;
  for (let i = 0; i < size; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i, size);
    bCtx.stroke();
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = reg.trackTexture(new THREE.CanvasTexture(col));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = anisotropy;

  const bumpMap = reg.trackTexture(new THREE.CanvasTexture(bump));
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function createBrushedMetalMaps(
  reg: FoxDisposableRegistry,
  baseHex = "#d8e0e8",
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

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const y = seededRand(i * 3.1 + 1.7) * size;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(255,255,255,0.16)" : "rgba(30,41,59,0.12)";
    ctx.lineWidth = 0.8 + seededRand(i * 7.3) * 1.1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (seededRand(i * 5.9) - 0.5) * 4);
    ctx.stroke();

    bCtx.strokeStyle = i % 2 === 0 ? "#a4a4a4" : "#626262";
    bCtx.lineWidth = 0.9;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  const map = reg.trackTexture(new THREE.CanvasTexture(col));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = reg.trackTexture(new THREE.CanvasTexture(bump));
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function createNoseLeatherMaps(
  reg: FoxDisposableRegistry,
): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 128;
  const bump = document.createElement("canvas");
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext("2d")!;

  const rough = document.createElement("canvas");
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext("2d")!;

  bCtx.fillStyle = "#767676";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#525252";
  rCtx.fillRect(0, 0, size, size);

  // Fine pebbled canine rhinarium papillae + moist micro-sheen variation
  for (let i = 0; i < 420; i++) {
    const x = seededRand(i * 3.17 + 1.1) * size;
    const y = seededRand(i * 5.41 + 2.9) * size;
    const rad = 1.4 + seededRand(i * 2.3) * 2.1;
    const g = bCtx.createRadialGradient(x, y, 0.2, x, y, rad);
    g.addColorStop(0, "#ededed");
    g.addColorStop(0.7, "#a6a6a6");
    g.addColorStop(1, "rgba(65,65,65,0)");
    bCtx.fillStyle = g;
    bCtx.beginPath();
    bCtx.arc(x, y, rad, 0, Math.PI * 2);
    bCtx.fill();

    rCtx.fillStyle = i % 2 === 0 ? "rgba(38,38,38,0.45)" : "rgba(110,110,110,0.3)";
    rCtx.beginPath();
    rCtx.arc(x, y, rad * 0.85, 0, Math.PI * 2);
    rCtx.fill();
  }

  const bumpMap = reg.trackTexture(new THREE.CanvasTexture(bump));
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const roughnessMap = reg.trackTexture(new THREE.CanvasTexture(rough));
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { bumpMap, roughnessMap };
}

function createFoxIrisTexture(reg: FoxDisposableRegistry, irisHex: string): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  const baseColor = new THREE.Color(irisHex);
  const brightColor = baseColor.clone().lerp(new THREE.Color("#fde68a"), 0.48);
  const warmCollarette = baseColor.clone().lerp(new THREE.Color("#f59e0b"), 0.35);
  const darkLimbal = baseColor.clone().multiplyScalar(0.2);

  const irisGrad = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
  irisGrad.addColorStop(0, `#${brightColor.getHexString()}`);
  irisGrad.addColorStop(0.38, `#${warmCollarette.getHexString()}`);
  irisGrad.addColorStop(0.64, `#${baseColor.getHexString()}`);
  irisGrad.addColorStop(0.86, `#${baseColor.clone().multiplyScalar(0.54).getHexString()}`);
  irisGrad.addColorStop(1, `#${darkLimbal.getHexString()}`);
  ctx.fillStyle = irisGrad;
  ctx.fillRect(0, 0, size, size);

  // Fine radial iris stroma fibers & amber collarette depth
  for (let i = 0; i < 280; i++) {
    const ang = (i / 280) * Math.PI * 2 + (seededRand(i * 3.7) - 0.5) * 0.03;
    const r0 = r * (0.28 + seededRand(i * 5.1) * 0.12);
    const r1 = r * (0.68 + seededRand(i * 2.9) * 0.24);
    const bend = (seededRand(i * 7.1) - 0.5) * 0.08;
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(255,244,205,${0.24 + seededRand(i * 8.3) * 0.24})`
        : i % 5 === 0
          ? `rgba(245,158,11,${0.22 + seededRand(i * 6.7) * 0.18})`
          : `rgba(18,10,6,${0.22 + seededRand(i * 4.3) * 0.22})`;
    ctx.lineWidth = 1.0 + seededRand(i * 6.1) * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.quadraticCurveTo(
      cx + Math.cos(ang + bend) * ((r0 + r1) * 0.5),
      cy + Math.sin(ang + bend) * ((r0 + r1) * 0.5),
      cx + Math.cos(ang) * r1,
      cy + Math.sin(ang) * r1,
    );
    ctx.stroke();
  }

  // Deep natural oval-round fox pupil centered cleanly on iris
  const pupilGrad = ctx.createRadialGradient(cx, cy, r * 0.16, cx, cy, r * 0.42);
  pupilGrad.addColorStop(0, "#080607");
  pupilGrad.addColorStop(0.78, "#0e0a0b");
  pupilGrad.addColorStop(1, "rgba(18,10,6,0)");
  ctx.fillStyle = pupilGrad;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.81, 1);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle upper eyelid ambient occlusion + organic skylight glints
  const lidShadow = ctx.createLinearGradient(0, cy - r, 0, cy + r * 0.15);
  lidShadow.addColorStop(0, "rgba(10, 8, 6, 0.36)");
  lidShadow.addColorStop(1, "rgba(10, 8, 6, 0)");
  ctx.fillStyle = lidShadow;
  ctx.fillRect(0, 0, size, size);

  // Soft crisp upper-right & tiny lower-left sky catchlights
  const glint = ctx.createRadialGradient(cx + r * 0.24, cy - r * 0.24, 1, cx + r * 0.24, cy - r * 0.24, r * 0.17);
  glint.addColorStop(0, "rgba(255,255,255,0.95)");
  glint.addColorStop(0.45, "rgba(255,252,240,0.42)");
  glint.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glint;
  ctx.beginPath();
  ctx.arc(cx + r * 0.24, cy - r * 0.24, r * 0.17, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255,252,240,0.52)";
  ctx.beginPath();
  ctx.arc(cx - r * 0.22, cy + r * 0.26, r * 0.065, 0, Math.PI * 2);
  ctx.fill();

  // Dark limbal outer ring
  ctx.strokeStyle = `#${darkLimbal.getHexString()}`;
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.93, 0, Math.PI * 2);
  ctx.stroke();

  const tex = reg.trackTexture(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Curved forward-facing iris cap with centered planar UVs so radial iris + pupil never rotate off-axis */
function createCurvedIrisCapGeo(reg: FoxDisposableRegistry, radius = 0.031): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.CircleGeometry(radius, 28));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const uv = geo.attributes["uv"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const rNorm = Math.min(1, Math.hypot(x, y) / Math.max(0.001, radius));
    const zCurve = Math.sqrt(Math.max(0, 1 - rNorm * rNorm * 0.72)) * radius * 0.42;
    pos.setZ(i, zCurve);
    uv.setXY(i, 0.5 + x / (radius * 2.08), 0.5 + y / (radius * 2.08));
  }
  geo.computeVertexNormals();
  return geo;
}

function createSoftShadowTexture(reg: FoxDisposableRegistry): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, "rgba(8, 14, 18, 0.56)");
  grad.addColorStop(0.55, "rgba(8, 14, 18, 0.22)");
  grad.addColorStop(1, "rgba(8, 14, 18, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const t = reg.trackTexture(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createBeveledRoundedRectGeo(
  reg: FoxDisposableRegistry,
  w: number,
  h: number,
  d: number,
  cornerR = Math.min(w, h) * 0.22,
  bevelSize = Math.min(w, h, d) * 0.14,
): THREE.BufferGeometry {
  const hw = Math.max(0.004, w * 0.5 - bevelSize);
  const hh = Math.max(0.004, h * 0.5 - bevelSize);
  const r = Math.min(cornerR, hw * 0.85, hh * 0.85);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const depth = Math.max(0.002, d - bevelSize * 2);
  const geo = reg.trackGeometry(
    new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize,
      bevelThickness: bevelSize,
    }),
  );
  geo.center();
  return geo;
}

function attachFurRimShader(
  mat: THREE.MeshStandardMaterial,
  sheenHex: string,
  strength: number,
  vertexColors: boolean,
  isPhysical: boolean,
): void {
  const sheenCol = new THREE.Color(sheenHex);
  mat.customProgramCacheKey = () =>
    `cinema-fox-fur-rim-v2-${vertexColors ? "vc" : "uv"}-${isPhysical ? "phys" : "std"}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms["uFurSheenCol"] = { value: sheenCol };
    shader.uniforms["uFurRimStrength"] = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uFurSheenCol;
        uniform float uFurRimStrength;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `{
          vec3 furV = normalize(vViewPosition);
          vec3 furN = normalize(normal);
          float furRim = pow(1.0 - clamp(abs(dot(furN, furV)), 0.0, 1.0), 2.35);
          float furTopMask = smoothstep(-0.35, 0.85, furN.y);
          gl_FragColor.rgb += uFurSheenCol * (furRim * uFurRimStrength * (0.65 + 0.55 * furTopMask));
        }
        #include <dithering_fragment>`,
      );
  };
}

function createFurMat(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  maps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap?: THREE.CanvasTexture },
  sheenHex: string,
  roughness = 0.84,
  vertexColors = false,
): THREE.MeshStandardMaterial {
  if (quality.enablePhysicalMaterials) {
    const mat = reg.trackMaterial(
      new THREE.MeshPhysicalMaterial({
        map: maps.map,
        bumpMap: maps.bumpMap,
        bumpScale: 0.095,
        roughnessMap: maps.roughnessMap ?? null,
        roughness,
        metalness: 0.0,
        sheen: 0.92,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color(sheenHex),
        vertexColors,
      }),
    );
    attachFurRimShader(mat, sheenHex, 0.16, vertexColors, true);
    return mat;
  }
  const stdMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.072,
      roughnessMap: maps.roughnessMap ?? null,
      roughness,
      metalness: 0.0,
      vertexColors,
    }),
  );
  attachFurRimShader(stdMat, sheenHex, 0.28, vertexColors, false);
  return stdMat;
}

/**
 * Generates seamless variable-radius loft geometry along a 3D spline with vertex colors
 * interpolated smoothly between points — completely eliminating sharp geometric primitives.
 */
function createSeamlessPaintedTubeGeo(
  reg: FoxDisposableRegistry,
  points: THREE.Vector3[],
  radii: number[],
  colors: THREE.Color[],
  tubularSegments = 24,
  radialSegments = 24,
  profileSculpt?: (u: number, angle: number, r: number) => { rx: number; ry: number },
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const verts: number[] = [];
  const vCols: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const cTmp = new THREE.Color();

  const sampleLinear = (arr: number[], u: number) => {
    const f = u * (arr.length - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(arr.length - 1, i0 + 1);
    const t = f - i0;
    return arr[i0]! * (1 - t) + arr[i1]! * t;
  };
  const sampleColor = (arr: THREE.Color[], u: number) => {
    const f = u * (arr.length - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(arr.length - 1, i0 + 1);
    const t = f - i0;
    cTmp.copy(arr[i0]!).lerp(arr[i1]!, t);
    return cTmp;
  };

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    const baseR = sampleLinear(radii, u);
    const baseC = sampleColor(colors, u);

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      let rx = baseR;
      let ry = baseR;
      if (profileSculpt) {
        const res = profileSculpt(u, theta, baseR);
        rx = res.rx;
        ry = res.ry;
      }

      const vx = pt.x + rx * cos * N.x + ry * sin * B.x;
      const vy = pt.y + rx * cos * N.y + ry * sin * B.y;
      const vz = pt.z + rx * cos * N.z + ry * sin * B.z;
      verts.push(vx, vy, vz);
      vCols.push(baseC.r, baseC.g, baseC.b);
      uvs.push(v, u);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      // Outward CCW winding: (d - a) x (b - a) = B x T = +N
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Closed endcaps so spline tubes are watertight solid volumes from every angle
  const startPt = points[0]!;
  const startCol = colors[0]!;
  const capStartIdx = verts.length / 3;
  verts.push(startPt.x, startPt.y, startPt.z);
  vCols.push(startCol.r, startCol.g, startCol.b);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegments; j++) {
    indices.push(capStartIdx, j + 1, j);
  }

  const endPt = points[points.length - 1]!;
  const endCol = colors[colors.length - 1]!;
  const capEndIdx = verts.length / 3;
  const lastRingOffset = tubularSegments * stride;
  verts.push(endPt.x, endPt.y, endPt.z);
  vCols.push(endCol.r, endCol.g, endCol.b);
  uvs.push(0.5, 1);
  for (let j = 0; j < radialSegments; j++) {
    indices.push(capEndIdx, lastRingOffset + j, lastRingOffset + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(vCols, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return reg.trackGeometry(geo);
}

/** Smooth rounded anatomical fox cranium with orbital eye-socket recesses, fluffy cheeks & blaze */
function createSmoothFoxCraniumGeo(
  reg: FoxDisposableRegistry,
  coatTopHex: string,
  coatCheekHex: string,
  blazeHex: string,
  blazeWidth = 1.0,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(0.226, 48, 36));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);

  const cTop = new THREE.Color(coatTopHex);
  const cMid = new THREE.Color(coatTopHex).lerp(new THREE.Color("#ffffff"), 0.08);
  const cDeep = new THREE.Color(coatTopHex).multiplyScalar(0.68);
  const cTear = new THREE.Color("#2a1b16");
  const cCream = new THREE.Color(coatCheekHex);
  const cBlaze = new THREE.Color(blazeHex);
  const vCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.226;
    const ny = y / 0.226;
    const nz = z / 0.226;

    // Anatomical fox skull: soft heart-shaped cheek ruffs, tapered brow bridge, subtle orbital eye-socket hollows
    const cheekSwell = THREE.MathUtils.smoothstep(-ny, -0.05, 0.65) * 0.22;
    const chinTuck = THREE.MathUtils.smoothstep(-ny, 0.44, 1.0) * 0.19;
    const eyeSocketL = Math.exp(-((nx - 0.37) ** 2 / 0.055 + (ny - 0.19) ** 2 / 0.045 + (nz - 0.78) ** 2 / 0.08));
    const eyeSocketR = Math.exp(-((nx + 0.37) ** 2 / 0.055 + (ny - 0.19) ** 2 / 0.045 + (nz - 0.78) ** 2 / 0.08));
    const socketDepth = (eyeSocketL + eyeSocketR) * 0.018;

    x *= 1.02 + cheekSwell - chinTuck * 0.44;
    y *= 0.92;
    z *= 1.0 + (nz > 0 ? 0.08 * (1 - Math.abs(ny) * 0.45) : 0);
    z -= socketDepth;

    // Subtle sculpted fox cheek-fur flare along jaw contours
    const ruffWave = THREE.MathUtils.smoothstep(Math.abs(nx), 0.48, 0.96) * THREE.MathUtils.smoothstep(-ny, -0.08, 0.6);
    x += Math.sign(nx) * ruffWave * Math.sin(ny * 12) * 0.008;

    if (ny > 0.45) {
      x *= 0.92;
    }

    pos.setXYZ(i, x, y, z);

    // Smooth fur coat blend: crown highlight, subtle brow depth, soft cream whisker-cheeks & forehead blaze
    const lowerCheekMask =
      THREE.MathUtils.smoothstep(-ny + (nz > 0 ? 0.14 : -0.18), -0.04, 0.32) *
      THREE.MathUtils.smoothstep(nz, -0.35, 0.28);
    const bw = Math.max(0.1, blazeWidth);
    const blazeMask =
      blazeWidth <= 0
        ? 0
        : THREE.MathUtils.smoothstep(nz, 0.54, 0.94) *
          (1 - THREE.MathUtils.smoothstep(Math.abs(nx), 0.04 * bw, 0.22 * bw)) *
          THREE.MathUtils.smoothstep(ny, -0.2, 0.74);
    const tearShade = (eyeSocketL + eyeSocketR) * 0.28;
    const malarStripe =
      (Math.exp(-((nx - 0.24) ** 2 / 0.012 + (ny + 0.02) ** 2 / 0.032 + (nz - 0.88) ** 2 / 0.045)) +
        Math.exp(-((nx + 0.24) ** 2 / 0.012 + (ny + 0.02) ** 2 / 0.032 + (nz - 0.88) ** 2 / 0.045))) *
      0.34;

    vCol.copy(cTop).lerp(cMid, THREE.MathUtils.smoothstep(ny, 0.15, 0.9) * 0.28);
    vCol.lerp(cDeep, tearShade);
    vCol.lerp(cCream, Math.max(lowerCheekMask, nz < 0 && ny < -0.58 ? 0.82 : 0));
    vCol.lerp(cBlaze, blazeMask * 0.9);
    vCol.lerp(cTear, Math.min(0.45, malarStripe));

    cols[i * 3] = vCol.r;
    cols[i * 3 + 1] = vCol.g;
    cols[i * 3 + 2] = vCol.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Tapered anatomical 3D fox muzzle with seamlessly painted russet nose-bridge flowing into cream whisker cheeks */
function createSculptedFoxMuzzleGeo(
  reg: FoxDisposableRegistry,
  coatTopHex: string,
  cheekHex: string,
  blazeHex: string,
  blazeWidth = 1.0,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(0.122, 36, 26));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const cTop = new THREE.Color(coatTopHex);
  const cCream = new THREE.Color(cheekHex);
  const cBlaze = new THREE.Color(blazeHex);
  const vCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.122;
    const ny = y / 0.122;
    const tz = THREE.MathUtils.clamp((z / 0.122 + 1) * 0.5, 0, 1); // 0=back at skull, 1=snout tip
    const taper = THREE.MathUtils.lerp(1.16, 0.42, Math.pow(tz, 0.94));
    const whiskerPadSwell =
      THREE.MathUtils.smoothstep(tz, 0.25, 0.72) *
      (1 - THREE.MathUtils.smoothstep(tz, 0.72, 0.98)) *
      THREE.MathUtils.smoothstep(-ny, -0.1, 0.6) *
      0.012;
    const bridgeSlope = tz * 0.015 * (1 - Math.abs(nx) * 0.4);

    x = x * taper * 1.12 + Math.sign(x) * whiskerPadSwell;
    y = y * taper * 0.76 - bridgeSlope;
    z *= 1.38;
    pos.setXYZ(i, x, y, z);

    // Seamless nasal bridge shading (russet top ridge tapering cleanly above wet nose tip into cream sides)
    const bridgeMask =
      THREE.MathUtils.smoothstep(ny, 0.02, 0.58) *
      (1 - THREE.MathUtils.smoothstep(tz, 0.52, 0.9)) *
      (1 - THREE.MathUtils.smoothstep(Math.abs(nx), 0.28, 0.75));
    const blazeStrip =
      blazeWidth > 1.25
        ? THREE.MathUtils.smoothstep(ny, 0.18, 0.65) *
          (1 - THREE.MathUtils.smoothstep(Math.abs(nx), 0.05, 0.28)) *
          (1 - THREE.MathUtils.smoothstep(tz, 0.45, 0.85))
        : 0;

    vCol.copy(cCream).lerp(cTop, bridgeMask * 0.92);
    vCol.lerp(cBlaze, blazeStrip * 0.88);
    cols[i * 3] = vCol.r;
    cols[i * 3 + 1] = vCol.g;
    cols[i * 3 + 2] = vCol.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted wet fox rhinarium nose with anatomical nostril flares & bridge */
function createSculptedRhinariumGeo(reg: FoxDisposableRegistry): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(0.036, 22, 16));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / 0.036;
    const ny = y / 0.036;

    // Wider upper nose wings, narrower chin-ward philtrum point
    const heartW = ny > 0 ? 1.24 : THREE.MathUtils.lerp(1.2, 0.56, -ny);
    const nostrilIndent =
      (Math.exp(-((nx - 0.52) ** 2 / 0.08 + (ny + 0.05) ** 2 / 0.12)) +
        Math.exp(-((nx + 0.52) ** 2 / 0.08 + (ny + 0.05) ** 2 / 0.12))) *
      0.006;
    x *= heartW;
    y *= 0.86;
    z = z * 0.92 - (z > 0 ? nostrilIndent : 0);
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Fluffy sculpted fur tuft for inside ears & side cheek ruffs */
function createSculptedFurTuftGeo(
  reg: FoxDisposableRegistry,
  len = 0.09,
  width = 0.04,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(1, 14, 12));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = THREE.MathUtils.clamp((uy + 1) * 0.5, 0, 1);
    const taper = Math.sin(Math.pow(t, 0.65) * Math.PI * 0.96);
    const curl = Math.pow(t, 1.8) * len * 0.18;
    pos.setXYZ(i, ux * width * (0.28 + taper * 0.9), t * len, uz * width * 0.45 * taper + curl);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Smooth sculpted organic fox ear with upright alert profile, concave conch & rich fur coloration */
function createSmoothFoxEarGeo(
  reg: FoxDisposableRegistry,
  outerHex: string,
  tipHex: string,
  height = 0.32,
  width = 0.096,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(1, 32, 26));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const cOuter = new THREE.Color(outerHex);
  const cBack = new THREE.Color(tipHex).lerp(new THREE.Color("#141110"), 0.5);
  const cEdge = new THREE.Color(outerHex).multiplyScalar(0.84);
  const cTip = new THREE.Color("#141110").lerp(new THREE.Color(tipHex), 0.35);
  const vCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    const t = THREE.MathUtils.clamp((uy + 1) * 0.5, 0, 1);
    const wProfile = Math.sin(Math.pow(t, 0.62) * Math.PI * 0.92);
    const x = ux * width * (0.3 + wProfile * 0.92);
    const y = t * height;

    // Deep natural concave hollow on front conch (+Z), crisp pointed back (-Z)
    const frontBowl = uz > 0 ? Math.pow(1 - Math.abs(ux), 1.35) * Math.sin(t * Math.PI) * 0.036 : 0;
    const z = uz * 0.046 * (0.4 + (1 - t) * 0.82) - frontBowl - Math.pow(t, 1.75) * 0.015;

    pos.setXYZ(i, x, y, z);

    // Authentic wild red fox ear coloring: russet base shading cleanly to dark charcoal ear backs & pointed tips
    vCol.copy(cOuter).lerp(cEdge, Math.abs(ux) * 0.28);
    if (uz < 0.08) {
      vCol.lerp(cBack, THREE.MathUtils.smoothstep(t, 0.18, 0.62) * 0.92);
    }
    vCol.lerp(cTip, THREE.MathUtils.smoothstep(t, 0.5, 0.9));
    cols[i * 3] = vCol.r;
    cols[i * 3 + 1] = vCol.g;
    cols[i * 3 + 2] = vCol.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

function createSmoothInnerEarGeo(
  reg: FoxDisposableRegistry,
  height = 0.23,
  width = 0.062,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(1, 22, 16));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = THREE.MathUtils.clamp((uy + 1) * 0.5, 0, 1);
    const wProfile = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.9);
    pos.setXYZ(
      i,
      ux * width * (0.28 + wProfile * 0.84),
      0.035 + t * height,
      0.014 + uz * 0.011,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/** Smooth continuous bushy S-curved fox tail proportional to torso (or curled cleanly when seated) */
function createSmoothBushyTailMesh(
  reg: FoxDisposableRegistry,
  coatMat: THREE.MeshStandardMaterial,
  baseHex: string,
  tipHex: string,
  lengthScale = 1,
  thicknessScale = 1,
  curledSeated = false,
): THREE.Mesh {
  const cBase = new THREE.Color(baseHex);
  const cMid = new THREE.Color(baseHex).lerp(new THREE.Color("#c24110"), 0.34);
  const cBrushBand = new THREE.Color(baseHex).multiplyScalar(0.76);
  const cWarmTip = new THREE.Color(tipHex).lerp(cMid, 0.2);
  const cTip = new THREE.Color(tipHex);

  const pts = curledSeated
    ? [
        new THREE.Vector3(0, 0.02, 0),
        new THREE.Vector3(0.12 * lengthScale, -0.02 * lengthScale, -0.14 * lengthScale),
        new THREE.Vector3(0.24 * lengthScale, -0.03 * lengthScale, -0.01 * lengthScale),
        new THREE.Vector3(0.28 * lengthScale, -0.01 * lengthScale, 0.15 * lengthScale),
        new THREE.Vector3(0.22 * lengthScale, 0.02 * lengthScale, 0.28 * lengthScale),
      ]
    : [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.03 * lengthScale, -0.05 * lengthScale, -0.17 * lengthScale),
        new THREE.Vector3(0.08 * lengthScale, -0.04 * lengthScale, -0.36 * lengthScale),
        new THREE.Vector3(0.13 * lengthScale, 0.04 * lengthScale, -0.54 * lengthScale),
        new THREE.Vector3(0.15 * lengthScale, 0.14 * lengthScale, -0.69 * lengthScale),
      ];
  const radii = curledSeated
    ? [
        0.046 * thicknessScale,
        0.098 * thicknessScale,
        0.116 * thicknessScale,
        0.088 * thicknessScale,
        0.02 * thicknessScale,
      ]
    : [
        0.044 * thicknessScale,
        0.098 * thicknessScale,
        0.118 * thicknessScale,
        0.092 * thicknessScale,
        0.02 * thicknessScale,
      ];
  const colors = [cBase, cMid, cBrushBand, cWarmTip, cTip];
  const geo = createSeamlessPaintedTubeGeo(reg, pts, radii, colors, 36, 24, (u, angle, r) => {
    const clumpWave =
      1 +
      (0.08 * Math.sin(angle * 6 + u * 12.0) + 0.04 * Math.cos(angle * 10 - u * 16.0)) *
        Math.sin(u * Math.PI);
    return { rx: r * clumpWave * 0.96, ry: r * clumpWave * 1.1 };
  });
  const mesh = new THREE.Mesh(geo, coatMat);
  // Subtle tapered fur-tuft plumes hugging tail brush contour
  const tuftGeo = createSculptedFurTuftGeo(reg, 0.072 * thicknessScale, 0.028 * thicknessScale);
  const tuftCount = curledSeated ? 4 : 6;
  for (let tf = 0; tf < tuftCount; tf++) {
    const tuft = new THREE.Mesh(tuftGeo, coatMat);
    const u = 0.28 + tf * (0.64 / Math.max(1, tuftCount - 1));
    const side = tf % 2 === 0 ? 1 : -1;
    if (curledSeated) {
      tuft.position.set(
        (0.14 + u * 0.13) * lengthScale,
        0.01 * thicknessScale,
        (-0.08 + u * 0.3) * lengthScale,
      );
      tuft.rotation.set(0.3, side * 0.45, -side * 0.65);
    } else {
      tuft.position.set(
        (0.03 + u * 0.11) * lengthScale + side * (u > 0.78 ? 0.038 : 0.072) * thicknessScale,
        (-0.05 + u * 0.16) * lengthScale,
        (-0.14 - u * 0.5) * lengthScale,
      );
      tuft.rotation.set(-0.98, side * 0.32, -side * (u > 0.78 ? 0.28 : 0.52));
    }
    mesh.add(tuft);
  }
  return mesh;
}

/** Smooth sculpted anatomical paw with 4 rounded toes & subtle keratin claws */
function buildSculptedPaw(
  reg: FoxDisposableRegistry,
  pawMat: THREE.Material,
  toeHex: string,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const toeMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: toeHex, roughness: 0.72, metalness: 0.02 }),
  );
  const clawMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#1c1917", roughness: 0.36, metalness: 0.08 }),
  );
  const heel = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.052 * scale, 16, 12)), pawMat);
  heel.scale.set(1.06, 0.68, 1.38);
  heel.position.set(0, 0.032 * scale, 0.012 * scale);
  g.add(heel);

  const toeSpecs = [
    { x: -0.034, z: 0.056, rot: 0.14 },
    { x: -0.012, z: 0.072, rot: 0.04 },
    { x: 0.012, z: 0.072, rot: -0.04 },
    { x: 0.034, z: 0.056, rot: -0.14 },
  ];
  for (const spec of toeSpecs) {
    const toe = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.021 * scale, 12, 10)),
      toeMat,
    );
    toe.scale.set(0.84, 0.7, 1.48);
    toe.position.set(spec.x * scale, 0.021 * scale, spec.z * scale);
    toe.rotation.y = spec.rot;
    g.add(toe);

    const claw = new THREE.Mesh(
      reg.trackGeometry(new THREE.CapsuleGeometry(0.005 * scale, 0.014 * scale, 4, 6)),
      clawMat,
    );
    claw.rotation.x = Math.PI * 0.42;
    claw.rotation.z = -spec.rot;
    claw.position.set(spec.x * scale, 0.011 * scale, (spec.z + 0.023) * scale);
    g.add(claw);
  }

  // Soft anatomical dark paw pad cushions underneath for close-up fidelity
  const padMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#1f1917", roughness: 0.68, metalness: 0.02 }),
  );
  const mainPad = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.032 * scale, 10, 8)),
    padMat,
  );
  mainPad.scale.set(1.05, 0.34, 1.15);
  mainPad.position.set(0, 0.005 * scale, 0.016 * scale);
  g.add(mainPad);

  return g;
}

interface HeadBuildSpec {
  coatTopHex: string;
  coatCheekHex?: string;
  cheekHex: string;
  blazeHex: string;
  earOuterHex: string;
  earTipHex: string;
  earInnerHex: string;
  irisHex: string;
  browHex: string;
  hasCrestMane?: boolean;
  crestStyle?: "none" | "spiky" | "flame" | "fuzz";
  browStyle?: "natural" | "furrowed";
  eyeScale?: number;
  blazeWidth?: number;
  noseHex?: string;
  earHeight?: number;
  cheekTuftScale?: number;
  napeTuftLen?: number;
  hasEyelashFan?: boolean;
  hasEarEdgeFuzz?: boolean;
}

function buildExpressiveFoxHeadGroup(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  coatMat: THREE.MeshStandardMaterial,
  creamMat: THREE.MeshStandardMaterial,
  spec: HeadBuildSpec,
): {
  headPivot: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  eyelidL: THREE.Mesh;
  eyelidR: THREE.Mesh;
} {
  const headPivot = new THREE.Group();

  // 1. Anatomical fox cranium with orbital eye sockets, cheek ruffs & forehead blaze
  const cranium = new THREE.Mesh(
    createSmoothFoxCraniumGeo(reg, spec.coatTopHex, spec.cheekHex, spec.blazeHex, spec.blazeWidth ?? 1.0),
    coatMat,
  );
  headPivot.add(cranium);

  // Sleek swept cheek-ruff fur wisps & sculpted nape tufts framing natural fox jawline
  const cheekScale = spec.cheekTuftScale ?? 1.0;
  const ruffGeo = createSculptedFurTuftGeo(reg, 0.096 * cheekScale, 0.037 * cheekScale);
  for (const side of [-1, 1] as const) {
    for (let r = 0; r < 5; r++) {
      const ruff = new THREE.Mesh(ruffGeo, r === 0 ? coatMat : creamMat);
      ruff.position.set(
        side * (0.172 + r * 0.01 * cheekScale),
        -0.008 - r * 0.022,
        0.056 - r * 0.024,
      );
      ruff.rotation.set(-0.24, side * 0.5, -side * (1.12 + r * 0.15));
      headPivot.add(ruff);
    }
  }
  const napeLen = spec.napeTuftLen ?? 0.096;
  const napeGeo = createSculptedFurTuftGeo(reg, napeLen, 0.036);
  for (let np = 0; np < 6; np++) {
    const spread = np - 2.5;
    const nape = new THREE.Mesh(napeGeo, np % 2 === 0 ? coatMat : creamMat);
    nape.position.set(spread * 0.045, -0.07 - Math.abs(spread) * 0.012, -0.175);
    nape.rotation.x = -2.26;
    nape.rotation.z = spread * 0.18;
    headPivot.add(nape);
  }

  // 2. Unified painted fox muzzle + tucked anatomical chin extending cleanly forward (+Z)
  const muzzle = new THREE.Mesh(
    createSculptedFoxMuzzleGeo(reg, spec.coatTopHex, spec.cheekHex, spec.blazeHex, spec.blazeWidth ?? 1.0),
    coatMat,
  );
  muzzle.position.set(0, -0.044, 0.148);
  headPivot.add(muzzle);

  const lowerJaw = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.066, 18, 12)),
    creamMat,
  );
  lowerJaw.scale.set(0.95, 0.52, 1.38);
  lowerJaw.position.set(0, -0.095, 0.184);
  headPivot.add(lowerJaw);

  // 3. Pebbled wet leather rhinarium (nose) + cleft philtrum + whisker follicle stipple + tapered vibrissae
  const noseMaps = createNoseLeatherMaps(reg);
  const noseMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: spec.noseHex ?? "#1a1514",
          bumpMap: noseMaps.bumpMap,
          bumpScale: 0.014,
          roughnessMap: noseMaps.roughnessMap,
          roughness: 0.26,
          clearcoat: 0.72,
          clearcoatRoughness: 0.16,
        })
      : new THREE.MeshStandardMaterial({
          color: spec.noseHex ?? "#1a1514",
          bumpMap: noseMaps.bumpMap,
          bumpScale: 0.012,
          roughness: 0.28,
        }),
  );
  const nose = new THREE.Mesh(createSculptedRhinariumGeo(reg), noseMat);
  nose.position.set(0, -0.036, 0.304);
  headPivot.add(nose);

  const smileMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#2d1d17", roughness: 0.7 }),
  );
  const philtrumGeo = reg.trackGeometry(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.056, 0.296),
        new THREE.Vector3(0, -0.078, 0.286),
      ]),
      6,
      0.0024,
      6,
      false,
    ),
  );
  headPivot.add(new THREE.Mesh(philtrumGeo, smileMat));

  const smileGeo = reg.trackGeometry(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.042, -0.075, 0.256),
        new THREE.Vector3(0, -0.084, 0.285),
        new THREE.Vector3(0.042, -0.075, 0.256),
      ]),
      14,
      0.0024,
      8,
      false,
    ),
  );
  headPivot.add(new THREE.Mesh(smileGeo, smileMat));

  // Subtle whisker follicle pores + delicate tapered translucent vibrissae (4 muzzle + 2 brow per side)
  const poreMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#4c382e", roughness: 0.8 }),
  );
  const poreGeo = reg.trackGeometry(new THREE.SphereGeometry(0.0024, 6, 6));
  const whiskerMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#fbf5ea",
      roughness: 0.42,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const wColorRoot = new THREE.Color("#e8dfd1");
  const wColorMid = new THREE.Color("#f7f1e5");
  const wColorTip = new THREE.Color("#ffffff");

  for (const side of [-1, 1] as const) {
    for (let w = 0; w < 4; w++) {
      const wy = -0.052 - w * 0.011;
      const wz = 0.252 - w * 0.008;
      const pore = new THREE.Mesh(poreGeo, poreMat);
      pore.position.set(side * 0.061, wy, wz);
      headPivot.add(pore);

      const wGeo = createSeamlessPaintedTubeGeo(
        reg,
        [
          new THREE.Vector3(side * 0.061, wy, wz),
          new THREE.Vector3(side * (0.118 + w * 0.008), wy - 0.002 - w * 0.004, wz - 0.016),
          new THREE.Vector3(side * (0.172 + w * 0.012), wy - 0.012 - w * 0.008, wz - 0.044),
        ],
        [0.00125, 0.00068, 0.00022],
        [wColorRoot, wColorMid, wColorTip],
        8,
        6,
      );
      headPivot.add(new THREE.Mesh(wGeo, whiskerMat));
    }

    // Two delicate superciliary brow vibrissae
    for (let bw = 0; bw < 2; bw++) {
      const bwGeo = createSeamlessPaintedTubeGeo(
        reg,
        [
          new THREE.Vector3(side * (0.066 + bw * 0.014), 0.104 + bw * 0.004, 0.165),
          new THREE.Vector3(side * (0.098 + bw * 0.016), 0.138 + bw * 0.006, 0.155),
          new THREE.Vector3(side * (0.125 + bw * 0.014), 0.152 + bw * 0.004, 0.132),
        ],
        [0.001, 0.00055, 0.00018],
        [wColorRoot, wColorMid, wColorTip],
        6,
        5,
      );
      headPivot.add(new THREE.Mesh(bwGeo, whiskerMat));
    }
  }

  // 4. Hero crest/mane spikes (Knight's 3 orange crown spikes, Samurai's swept flame crest, or soft sunlit crown fuzz)
  const crestMode = spec.crestStyle ?? (spec.hasCrestMane ? "flame" : "fuzz");
  if (crestMode === "spiky") {
    const spikeMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: spec.coatTopHex, roughness: 0.76 }),
    );
    const spikeGeo = createSculptedFurTuftGeo(reg, 0.118, 0.035);
    for (let c = 0; c < 3; c++) {
      const spread = c - 1;
      const spike = new THREE.Mesh(spikeGeo, spikeMat);
      spike.position.set(spread * 0.032, 0.184 + (c === 1 ? 0.024 : 0), 0.034 - Math.abs(spread) * 0.012);
      spike.rotation.set(0.2, spread * 0.12, -spread * 0.22);
      headPivot.add(spike);
    }
  } else if (crestMode === "fuzz") {
    const fuzzGeo = createSculptedFurTuftGeo(reg, 0.068, 0.022);
    for (let c = 0; c < 5; c++) {
      const spread = c - 2;
      const fuzz = new THREE.Mesh(fuzzGeo, c % 2 === 0 ? creamMat : coatMat);
      fuzz.position.set(spread * 0.02, 0.186 + (2 - Math.abs(spread)) * 0.008, 0.032 - Math.abs(spread) * 0.01);
      fuzz.rotation.set(0.14 - Math.abs(spread) * 0.05, spread * 0.1, -spread * 0.22);
      headPivot.add(fuzz);
    }
  } else if (crestMode === "flame") {
    const flameMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#e86318", roughness: 0.72 }),
    );
    const flameTuftGeo = createSculptedFurTuftGeo(reg, 0.175, 0.048);
    for (let c = 0; c < 6; c++) {
      const plume = new THREE.Mesh(flameTuftGeo, c === 2 || c === 3 ? flameMat : creamMat);
      const spread = c - 2.5;
      plume.position.set(spread * 0.022, 0.156 + (2.5 - Math.abs(spread)) * 0.018, 0.095 - c * 0.016);
      plume.rotation.set(-0.36, spread * 0.14, -spread * 0.18);
      headPivot.add(plume);
    }
    const cheekFlameGeo = createSculptedFurTuftGeo(reg, 0.138, 0.044);
    for (const side of [-1, 1] as const) {
      for (let cf = 0; cf < 3; cf++) {
        const cfMesh = new THREE.Mesh(cheekFlameGeo, cf < 2 ? flameMat : creamMat);
        cfMesh.position.set(side * (0.215 + cf * 0.014), 0.075 - cf * 0.066, 0.028 - cf * 0.016);
        cfMesh.rotation.set(0.18, side * 0.28, -side * (0.72 + cf * 0.26));
        headPivot.add(cfMesh);
      }
    }
  }

  // 5. Expressive luminous fox eyes: centered forward-UV radial iris dome, warm sclera, physical wet cornea
  const irisTex = createFoxIrisTexture(reg, spec.irisHex);
  const irisCapGeo = createCurvedIrisCapGeo(reg, 0.031);
  const scleraMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#f3ede2", roughness: 0.28, metalness: 0 }),
  );
  const irisMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: irisTex,
      roughness: 0.18,
      metalness: 0.02,
      emissive: new THREE.Color(spec.irisHex),
      emissiveIntensity: 0.08,
    }),
  );
  const corneaMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#ffffff",
          roughness: 0.015,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.015,
          envMapIntensity: 1.75,
          ior: 1.42,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
        })
      : new THREE.MeshStandardMaterial({
          color: "#ffffff",
          roughness: 0.03,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        }),
  );
  const canthusMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#221712", roughness: 0.45 }),
  );
  const lidMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: spec.coatTopHex, roughness: 0.8 }),
  );

  const browBarMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: spec.browHex, roughness: 0.72 }),
  );
  const eyeScale = spec.eyeScale ?? 1.0;

  const buildEye = (side: -1 | 1): THREE.Mesh => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.077, 0.044, 0.179);
    socket.rotation.y = side * 0.21;
    socket.rotation.x = -0.04;
    socket.rotation.z = -side * 0.09;
    socket.scale.setScalar(eyeScale);

    const eyeball = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.041, 22, 18)),
      scleraMat,
    );
    eyeball.scale.set(1.04, 0.88, 0.78);
    socket.add(eyeball);

    const iris = new THREE.Mesh(irisCapGeo, irisMat);
    iris.scale.set(0.96, 0.94, 0.88);
    iris.position.set(side * -0.002, 0, 0.025);
    socket.add(iris);

    // Glossy refractive wet cornea dome catching real scene highlights naturally
    const cornea = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.0422, 22, 18)),
      corneaMat,
    );
    cornea.scale.set(1.05, 0.9, 0.82);
    socket.add(cornea);

    // Graceful dark almond fox lash line with gentle upturned outer sweep
    const lashCurve = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(-0.041, 0.002, 0.008),
        new THREE.Vector3(0, 0.036, 0.024),
        new THREE.Vector3(0.043, 0.007, 0.008),
      ],
      [0.0014, 0.003, 0.0018],
      [new THREE.Color("#221712"), new THREE.Color("#160f0c"), new THREE.Color("#221712")],
      12,
      8,
    );
    socket.add(new THREE.Mesh(lashCurve, canthusMat));

    const lowerRimCurve = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(-0.039, -0.001, 0.009),
        new THREE.Vector3(0, -0.031, 0.023),
        new THREE.Vector3(0.039, -0.001, 0.009),
      ],
      [0.0009, 0.0014, 0.0009],
      [new THREE.Color("#2c1e18"), new THREE.Color("#261a14"), new THREE.Color("#2c1e18")],
      12,
      8,
    );
    socket.add(new THREE.Mesh(lowerRimCurve, canthusMat));

    if (spec.hasEyelashFan) {
      for (let el = 0; el < 3; el++) {
        const lashWingGeo = createSeamlessPaintedTubeGeo(
          reg,
          [
            new THREE.Vector3(side * (0.024 + el * 0.008), 0.024 - el * 0.005, 0.017),
            new THREE.Vector3(side * (0.046 + el * 0.007), 0.032 - el * 0.006, 0.015),
          ],
          [0.0022, 0.0005],
          [new THREE.Color("#160f0c"), new THREE.Color("#221712")],
          5,
          6,
        );
        socket.add(new THREE.Mesh(lashWingGeo, canthusMat));
      }
    }

    const lid = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.045, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      lidMat,
    );
    lid.scale.set(1.06, 0.9, 0.91);
    lid.rotation.x = -0.35;
    lid.scale.y = 0.08;
    socket.add(lid);

    if (spec.browStyle === "furrowed") {
      // Bold expressive furrowed knight eyebrows (Ref Image 3)
      const browCurve = createSeamlessPaintedTubeGeo(
        reg,
        [
          new THREE.Vector3(-side * 0.046, 0.038, 0.025),
          new THREE.Vector3(0, 0.056, 0.029),
          new THREE.Vector3(side * 0.044, 0.046, 0.02),
        ],
        [0.007, 0.011, 0.006],
        [new THREE.Color(spec.browHex), new THREE.Color(spec.browHex), new THREE.Color(spec.browHex)],
        10,
        8,
      );
      socket.add(new THREE.Mesh(browCurve, browBarMat));
    } else {
      const orbitalRidge = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.036, 14, 10)),
        coatMat,
      );
      orbitalRidge.scale.set(1.38, 0.32, 0.52);
      orbitalRidge.position.set(0, 0.044, 0.012);
      orbitalRidge.rotation.z = side * -0.1;
      socket.add(orbitalRidge);
    }

    headPivot.add(socket);
    return lid;
  };

  const eyelidL = buildEye(1);
  const eyelidR = buildEye(-1);

  // 6. Upright alert fox ears set harmonically on crown with charcoal backs & plush cream inner hair tufts
  const earInnerMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: spec.earInnerHex, roughness: 0.88 }),
  );
  const earOuterMat = createFurMat(
    reg,
    quality,
    createCinemaFurMaps(reg, "#f2efeb", "#ffffff", "#d4cbc2", 2, 1.5),
    "#fff4e6",
    0.82,
    true,
  );
  const earH = (spec.earHeight ?? 0.34) * 1.02;
  const earOuterGeo = createSmoothFoxEarGeo(reg, spec.earOuterHex, spec.earTipHex, earH, 0.088);
  const earInnerGeo = createSmoothInnerEarGeo(reg, earH * 0.74, 0.054);
  const earTuftGeo = createSculptedFurTuftGeo(reg, 0.082, 0.024);

  const buildEar = (side: -1 | 1): THREE.Group => {
    const earG = new THREE.Group();
    earG.position.set(side * 0.086, 0.164, -0.016);
    earG.rotation.z = -side * 0.11;
    earG.rotation.y = side * 0.15;
    earG.rotation.x = 0.04;

    earG.add(new THREE.Mesh(earOuterGeo, earOuterMat));
    earG.add(new THREE.Mesh(earInnerGeo, earInnerMat));

    // Four delicate cream fur tufts curling out from lower & mid inner conch
    for (let tf = 0; tf < 4; tf++) {
      const tuft = new THREE.Mesh(earTuftGeo, creamMat);
      tuft.position.set((tf - 1.5) * 0.018, 0.044 + Math.abs(tf - 1.5) * 0.016, 0.022);
      tuft.rotation.z = -(tf - 1.5) * 0.28 - side * 0.12;
      tuft.rotation.x = 0.2;
      earG.add(tuft);
    }

    if (spec.hasEarEdgeFuzz) {
      const edgeFuzzGeo = createSculptedFurTuftGeo(reg, 0.045, 0.016);
      for (let ef = 0; ef < 3; ef++) {
        const edgeFuzz = new THREE.Mesh(edgeFuzzGeo, creamMat);
        edgeFuzz.position.set(side * (0.068 - ef * 0.01), 0.12 + ef * 0.055, 0.0);
        edgeFuzz.rotation.z = -side * (0.75 + ef * 0.12);
        earG.add(edgeFuzz);
      }
    }

    headPivot.add(earG);
    return earG;
  };

  const earL = buildEar(1);
  const earR = buildEar(-1);

  return { headPivot, earL, earR, eyelidL, eyelidR };
}

/** Quadruped Explorer Fox Rig ("explorer") — matches Ref Image 1 (red backpack, blue collar + badge, charcoal chest harness & socks) */
function createQuadrupedExplorerFoxRig(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  anisotropy: number,
  coatMat: THREE.MeshStandardMaterial,
  creamMat: THREE.MeshStandardMaterial,
): ExplorerFox3DRig {
  const scarfMaps = createWovenFabricMaps(reg, "#2682be", "#6cc4f2", anisotropy);
  const packMaps = createWovenFabricMaps(reg, "#c92a2a", "#ef4444", anisotropy);
  const packFlapMaps = createWovenFabricMaps(reg, "#991b1b", "#dc2626", anisotropy);
  const bootMaps = createWovenFabricMaps(reg, "#353d47", "#525c6a", anisotropy);

  const scarfMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          map: scarfMaps.map,
          bumpMap: scarfMaps.bumpMap,
          bumpScale: 0.02,
          roughness: 0.78,
          sheen: 0.45,
          sheenColor: new THREE.Color("#93c5fd"),
        })
      : new THREE.MeshStandardMaterial({ map: scarfMaps.map, roughness: 0.78 }),
  );
  const packMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: packMaps.map,
      bumpMap: packMaps.bumpMap,
      bumpScale: 0.024,
      roughness: 0.68,
    }),
  );
  const packFlapMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: packFlapMaps.map,
      bumpMap: packFlapMaps.bumpMap,
      bumpScale: 0.024,
      roughness: 0.72,
    }),
  );
  const harnessMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ map: bootMaps.map, color: "#3d4551", roughness: 0.62 }),
  );
  const buckleMetalMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#94a3b8", roughness: 0.36, metalness: 0.68 }),
  );
  const patchWhiteMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.65 }),
  );
  const patchYellowMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.52 }),
  );

  const root = new THREE.Group();
  const shadowMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(1.18, 1.38)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(reg),
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.44;
  root.add(bodyPivot);

  const cCopper = new THREE.Color("#d95b16");
  const cSpineDeep = new THREE.Color("#b44112");
  const cWarm = new THREE.Color("#eb752a");

  const torsoGeo = createSeamlessPaintedTubeGeo(
    reg,
    [
      new THREE.Vector3(0, -0.015, -0.35),
      new THREE.Vector3(0, 0.03, -0.15),
      new THREE.Vector3(0, 0.06, 0.07),
      new THREE.Vector3(0, 0.15, 0.25),
      new THREE.Vector3(0, 0.3, 0.305),
    ],
    [0.112, 0.162, 0.194, 0.172, 0.122],
    [cSpineDeep, cCopper, cCopper, cWarm, cCopper],
    28,
    26,
    (u, angle, r) => {
      const ribSwell = u > 0.42 && u < 0.82 ? 1.08 : 1;
      const haunchFull = u > 0.12 && u < 0.38 ? 1.07 : 1;
      const bellyScale = Math.sin(angle) < -0.15 ? 0.92 : 1.06;
      return { rx: r * 0.92 * ribSwell * haunchFull, ry: r * 1.06 * bellyScale };
    },
  );
  bodyPivot.add(new THREE.Mesh(torsoGeo, coatMat));

  // Fluffy layered cream chest bib + dorsal neck fur ruff
  const chestRuff = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.15, 22, 16)),
    creamMat,
  );
  chestRuff.scale.set(0.94, 1.24, 0.88);
  chestRuff.position.set(0, 0.12, 0.258);
  bodyPivot.add(chestRuff);

  const neckFurCollar = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.146, 22, 16)),
    coatMat,
  );
  neckFurCollar.scale.set(1.08, 0.94, 1.08);
  neckFurCollar.position.set(0, 0.29, 0.27);
  bodyPivot.add(neckFurCollar);

  const chestTuftGeo = createSculptedFurTuftGeo(reg, 0.095, 0.038);
  for (let ct = 0; ct < 7; ct++) {
    const cTuft = new THREE.Mesh(chestTuftGeo, creamMat);
    const colOff = ct - 3;
    cTuft.position.set(colOff * 0.026, 0.01 + Math.abs(colOff) * 0.02, 0.332 - Math.abs(colOff) * 0.008);
    cTuft.rotation.set(2.45, 0, colOff * 0.18);
    bodyPivot.add(cTuft);
  }

  // Sculpted shoulder & hindquarter fur tufts for natural wild-fox coat silhouette
  const flankTuftGeo = createSculptedFurTuftGeo(reg, 0.105, 0.044);
  for (const side of [-1, 1] as const) {
    const shoulderTuft = new THREE.Mesh(flankTuftGeo, coatMat);
    shoulderTuft.position.set(side * 0.156, 0.13, 0.21);
    shoulderTuft.rotation.set(2.15, side * 0.35, -side * 0.82);
    bodyPivot.add(shoulderTuft);

    const haunchTuft = new THREE.Mesh(flankTuftGeo, coatMat);
    haunchTuft.position.set(side * 0.154, 0.01, -0.22);
    haunchTuft.rotation.set(2.25, -side * 0.3, -side * 0.86);
    bodyPivot.add(haunchTuft);
  }

  // Sky-Blue Folded Double-Collar Neckerchief + White Lapel Fox Patch Tag (Ref Image 1)
  const collarUpper = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.142, 0.038, 14, 28)),
    scarfMat,
  );
  collarUpper.position.set(0, 0.272, 0.285);
  collarUpper.rotation.x = Math.PI * 0.44;
  bodyPivot.add(collarUpper);

  const collarLower = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.154, 0.036, 14, 28)),
    scarfMat,
  );
  collarLower.position.set(0, 0.225, 0.29);
  collarLower.rotation.x = Math.PI * 0.46;
  bodyPivot.add(collarLower);

  const lapelBadge = new THREE.Mesh(
    createBeveledRoundedRectGeo(reg, 0.044, 0.024, 0.013, 0.006, 0.003),
    patchWhiteMat,
  );
  lapelBadge.position.set(-0.072, 0.228, 0.412);
  lapelBadge.rotation.y = -0.36;
  bodyPivot.add(lapelBadge);

  // Hanging drawstring cord & toggle bead on collar left side (Ref Image 2)
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.088, 0.205, 0.378),
    new THREE.Vector3(-0.118, 0.155, 0.392),
    new THREE.Vector3(-0.132, 0.11, 0.386),
  ]);
  bodyPivot.add(
    new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(cordCurve, 8, 0.0045, 6, false)), harnessMat),
  );
  const toggleBead = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.01, 8, 8)),
    harnessMat,
  );
  toggleBead.position.set(-0.132, 0.11, 0.386);
  bodyPivot.add(toggleBead);

  // Dark Charcoal Chest Harness with Vertical Straps & Beveled Buckle Clasp (Ref Image 2)
  for (const side of [-1, 1] as const) {
    const chestStrapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.068, 0.23, 0.34),
      new THREE.Vector3(side * 0.078, 0.12, 0.368),
      new THREE.Vector3(side * 0.072, 0.01, 0.25),
      new THREE.Vector3(side * 0.095, -0.03, 0.08),
    ]);
    bodyPivot.add(
      new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(chestStrapCurve, 14, 0.016, 8, false)), harnessMat),
    );
  }
  const chestBridge = new THREE.Mesh(
    createBeveledRoundedRectGeo(reg, 0.152, 0.048, 0.028, 0.012, 0.005),
    harnessMat,
  );
  chestBridge.position.set(0, 0.115, 0.366);
  bodyPivot.add(chestBridge);

  const centerClasp = new THREE.Mesh(
    createBeveledRoundedRectGeo(reg, 0.058, 0.052, 0.034, 0.012, 0.006),
    buckleMetalMat,
  );
  centerClasp.position.set(0, 0.115, 0.372);
  bodyPivot.add(centerClasp);

  // Head anchored tightly onto neck top with wide white forehead blaze & wide fluffy white cheeks (Ref Image 2)
  const head = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
    coatTopHex: "#de5d18",
    cheekHex: "#fff9f0",
    blazeHex: "#ffffff",
    earOuterHex: "#d85615",
    earTipHex: "#241d1a",
    earInnerHex: "#fae3d0",
    irisHex: "#2e4632",
    browHex: "#82330f",
    crestStyle: "fuzz",
    cheekTuftScale: 1.18,
    hasEyelashFan: true,
    hasEarEdgeFuzz: true,
    blazeWidth: 1.52,
    earHeight: 0.34,
  });
  head.headPivot.position.set(0, 0.37, 0.31);
  bodyPivot.add(head.headPivot);

  // Vivid Crimson-Red Rounded Explorer Backpack resting cleanly on upper back (Ref Image 2)
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.195, -0.04);

  const packBody = new THREE.Mesh(
    createBeveledRoundedRectGeo(reg, 0.242, 0.205, 0.224, 0.052, 0.026),
    packMat,
  );
  packBody.position.set(0, 0, 0);
  backpack.add(packBody);

  const packTopDome = new THREE.Mesh(
    reg.trackGeometry(new THREE.CapsuleGeometry(0.098, 0.08, 10, 16)),
    packFlapMat,
  );
  packTopDome.rotation.z = Math.PI / 2;
  packTopDome.scale.set(0.95, 1.0, 1.05);
  packTopDome.position.set(0, 0.088, 0);
  backpack.add(packTopDome);

  for (const side of [-1, 1] as const) {
    const sidePocket = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.044, 0.112, 0.122, 0.018, 0.008),
      packFlapMat,
    );
    sidePocket.position.set(side * 0.128, -0.025, -0.01);
    backpack.add(sidePocket);

    const yellowAccent = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.014, 0.042, 0.042, 0.006, 0.003),
      patchYellowMat,
    );
    yellowAccent.rotation.x = Math.PI / 4;
    yellowAccent.position.set(side * 0.148, -0.04, -0.01);
    backpack.add(yellowAccent);
  }

  const buckle = new THREE.Mesh(
    createBeveledRoundedRectGeo(reg, 0.05, 0.03, 0.024, 0.008, 0.004),
    harnessMat,
  );
  buckle.position.set(0, 0.02, -0.112);
  backpack.add(buckle);

  const strapRing = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.165, 0.018, 8, 22)),
    harnessMat,
  );
  strapRing.position.set(0, -0.075, 0.12);
  strapRing.rotation.x = Math.PI * 0.45;
  backpack.add(strapRing);
  bodyPivot.add(backpack);

  // Quadruped legs: slender russet upper legs -> crisp dark charcoal lower socks -> olive-charcoal 3-toe fox paws (Ref Image 1)
  const cStocking = new THREE.Color("#3a4046");
  const buildLeg = (x: number, z: number, isFront: boolean): LegJoints => {
    const hip = new THREE.Group();
    hip.position.set(x, -0.01, z);
    bodyPivot.add(hip);

    const upperLen = 0.22;
    const lowerLen = 0.2;
    const upperGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0.02, 0),
        new THREE.Vector3(0, -upperLen * 0.5, isFront ? 0.015 : -0.038),
        new THREE.Vector3(0, -upperLen, isFront ? 0.02 : -0.055),
      ],
      [isFront ? 0.068 : 0.084, 0.054, 0.042],
      [cCopper, cWarm, cStocking],
      10,
      14,
    );
    hip.add(new THREE.Mesh(upperGeo, coatMat));

    const knee = new THREE.Group();
    knee.position.set(0, -upperLen, isFront ? 0.02 : -0.055);
    hip.add(knee);

    const lowerGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0.01, 0),
        new THREE.Vector3(0, -lowerLen * 0.5, isFront ? 0.01 : 0.032),
        new THREE.Vector3(0, -lowerLen, isFront ? 0.015 : 0.055),
      ],
      [0.042, 0.035, 0.033],
      [cStocking, cStocking, cStocking],
      8,
      12,
    );
    knee.add(new THREE.Mesh(lowerGeo, coatMat));

    const paw = buildSculptedPaw(reg, coatMat, "#45423c", 0.96);
    paw.position.set(0, -lowerLen, isFront ? 0.015 : 0.055);
    knee.add(paw);

    return { hip, knee, paw };
  };

  const frontL = buildLeg(0.112, 0.2, true);
  const frontR = buildLeg(-0.112, 0.2, true);
  const backL = buildLeg(0.116, -0.24, false);
  const backR = buildLeg(-0.116, -0.24, false);

  // Proportional Sweeping Red-Fox Tail Brush with Snowy White Tip
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, 0.03, -0.33);
  tailSeg1.add(createSmoothBushyTailMesh(reg, coatMat, "#d85517", "#fbf7f0", 0.9, 0.88));
  const tailSeg2 = new THREE.Group();
  tailSeg1.add(tailSeg2);
  bodyPivot.add(tailSeg1);

  const slashMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.RingGeometry(0.55, 0.88, 26, 1, -0.9, Math.PI * 0.95)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: "#fde047",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  slashMesh.rotation.x = -Math.PI / 2;
  slashMesh.position.set(0, 0.55, 0.35);
  root.add(slashMesh);

  setCastShadows(root);

  return {
    heroId: "explorer",
    stance: "quadruped",
    root,
    shadowMesh,
    bodyPivot,
    headPivot: head.headPivot,
    earL: head.earL,
    earR: head.earR,
    eyelidL: head.eyelidL,
    eyelidR: head.eyelidR,
    tailSeg1,
    tailSeg2,
    backpack,
    frontL,
    frontR,
    backL,
    backR,
    slashMesh,
    furMaterials: [coatMat, creamMat],
    stridePhase: 0,
    blinkTimer: 0,
    nextBlinkAt: 2.6,
    landingBounce: 0,
  };
}

/** Builds all 4 Bipedal Fox Heroes ("knight" | "archer" | "samurai" | "mystic") faithful to the 5 reference artworks */
function createBipedalFoxHeroRig(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  heroId: Exclude<FoxHeroId, "explorer">,
  anisotropy: number,
  coatMat: THREE.MeshStandardMaterial,
  creamMat: THREE.MeshStandardMaterial,
): ExplorerFox3DRig {
  const root = new THREE.Group();
  const shadowMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(1.12, 1.12)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: createSoftShadowTexture(reg),
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.44;
  root.add(bodyPivot);

  const torso = new THREE.Group();
  bodyPivot.add(torso);

  const isKnight = heroId === "knight";
  const isArcher = heroId === "archer";
  const isSamurai = heroId === "samurai";
  const isMystic = heroId === "mystic";

  // Exact hero palettes matched pixel-for-pixel to the 4 bipedal reference photos
  const tunicHex = isKnight
    ? "#d6c5a3"
    : isArcher
      ? "#426438"
      : isSamurai
        ? "#84745c"
        : "#2e6d78";
  const pantsHex = isKnight
    ? "#8a785d"
    : isArcher
      ? "#d8c7a3"
      : isSamurai
        ? "#8b2421"
        : "#5c5b3e";
  const accentHex = isKnight
    ? "#bf2626"
    : isArcher
      ? "#3d5e34"
      : isSamurai
        ? "#bf2b24"
        : "#2b6f7a";
  const leatherHex = isKnight || isArcher ? "#684027" : isSamurai ? "#332c2c" : "#443025";
  const furMainHex = isSamurai ? "#fdf6eb" : isMystic ? "#c97a46" : isArcher ? "#ea6d1e" : "#ec791b";
  const furCreamHex = isKnight ? "#fae8cc" : "#fbf5ea";

  const tunicMaps = createWovenFabricMaps(reg, tunicHex, "#f8fafc", anisotropy);
  const metalMaps = createBrushedMetalMaps(reg, "#dde5ef", anisotropy);
  const tunicMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ map: tunicMaps.map, bumpMap: tunicMaps.bumpMap, bumpScale: 0.02, roughness: 0.8 }),
  );
  const pantsMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.84 }),
  );
  const accentMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.76, side: THREE.DoubleSide }),
  );
  const darkOliveKimonoMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#6c5d49", roughness: 0.84 }),
  );
  const leatherMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: leatherHex, roughness: 0.56, metalness: 0.06 }),
  );
  const darkMittMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: isKnight ? "#4a3325" : "#4a3021", roughness: 0.62, metalness: 0.04 }),
  );
  const steelMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: metalMaps.map,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.016,
      color: "#cbd5e1",
      roughness: 0.3,
      metalness: 0.8,
    }),
  );
  const gauntletGreyMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#6b7075", roughness: 0.48, metalness: 0.45 }),
  );
  const goldMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: isKnight ? "#cbd5e1" : "#ca9636",
      emissive: isKnight ? "#000000" : "#5e380e",
      emissiveIntensity: 0.08,
      roughness: 0.3,
      metalness: isKnight ? 0.84 : 0.78,
    }),
  );
  const bronzeMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#a47438", roughness: 0.36, metalness: 0.72 }),
  );
  const cyanGemMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#99e9f2",
      emissive: "#22d3ee",
      emissiveIntensity: 0.72,
      roughness: 0.16,
      metalness: 0.18,
    }),
  );

  // Bare Mystic athletic torso vs tailored tunics for Knight / Archer / Samurai
  const torsoMesh = new THREE.Mesh(
    createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, -0.04, 0),
        new THREE.Vector3(0, 0.14, 0),
        new THREE.Vector3(0, 0.34, 0),
      ],
      [isSamurai ? 0.162 : 0.152, isSamurai ? 0.18 : 0.175, 0.148],
      isMystic
        ? [new THREE.Color("#e8cfb4"), new THREE.Color("#deb894"), new THREE.Color("#d59c6a")]
        : [new THREE.Color("#ffffff"), new THREE.Color("#ffffff"), new THREE.Color("#eef2f6")],
      18,
      22,
      (_u, _a, r) => ({ rx: r * 1.06, ry: r * 0.84 }),
    ),
    isMystic ? coatMat : isSamurai ? darkOliveKimonoMat : tunicMat,
  );
  torso.add(torsoMesh);

  // Tailored skirt/tunic hem or waist skirt
  if (isKnight || isArcher || isSamurai) {
    const hemPts = [
      new THREE.Vector2(0.152, 0.04),
      new THREE.Vector2(0.176, -0.03),
      new THREE.Vector2(0.206, -0.11),
      new THREE.Vector2(0.22, -0.175),
      new THREE.Vector2(0.165, -0.175),
    ];
    const hemGeo = reg.trackGeometry(new THREE.LatheGeometry(hemPts, 24));
    const hemPos = hemGeo.attributes["position"] as THREE.BufferAttribute;
    for (let i = 0; i < hemPos.count; i++) {
      const vx = hemPos.getX(i);
      const vy = hemPos.getY(i);
      const vz = hemPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const fold = 1 + 0.045 * Math.sin(ang * 7) * THREE.MathUtils.clamp(-vy / 0.175, 0, 1);
      hemPos.setXYZ(i, vx * 1.06 * fold, vy, vz * 0.86 * fold);
    }
    hemGeo.computeVertexNormals();
    torso.add(new THREE.Mesh(hemGeo, isSamurai ? accentMat : tunicMat));
  }

  // Neck fluff & cream chest fur peek
  const neckFur = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.125, 18, 14)),
    coatMat,
  );
  neckFur.scale.set(1.02, 0.9, 0.96);
  neckFur.position.set(0, 0.39, 0.01);
  torso.add(neckFur);

  if (isArcher || isMystic) {
    const chestV = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.088, 16, 12)),
      creamMat,
    );
    chestV.scale.set(0.84, 1.35, 0.62);
    chestV.position.set(0, 0.25, 0.115);
    torso.add(chestV);
  }

  const tailRuff = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.09, 14, 12)),
    coatMat,
  );
  tailRuff.scale.set(1.1, 0.88, 0.92);
  tailRuff.position.set(0, -0.02, -0.145);
  torso.add(tailRuff);

  // Waist Belt + Signature Hero Buckle
  const belt = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.156, isSamurai ? 0.044 : 0.032, 12, 24)),
    isSamurai ? accentMat : leatherMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.86, 1.28);
  belt.position.y = 0.032;
  torso.add(belt);

  if (isKnight) {
    // Large Rectangular Brushed-Silver Belt Buckle + Right-Hip Brown Leather Flap Pouch (Ref Image 3)
    const bShape = new THREE.Shape();
    bShape.moveTo(-0.048, -0.04);
    bShape.lineTo(0.048, -0.04);
    bShape.lineTo(0.048, 0.04);
    bShape.lineTo(-0.048, 0.04);
    bShape.closePath();
    const bHole = new THREE.Path();
    bHole.moveTo(-0.028, -0.023);
    bHole.lineTo(0.028, -0.023);
    bHole.lineTo(0.028, 0.023);
    bHole.lineTo(-0.028, 0.023);
    bHole.closePath();
    bShape.holes.push(bHole);
    const buckleGeo = reg.trackGeometry(
      new THREE.ExtrudeGeometry(bShape, { depth: 0.015, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.004, bevelThickness: 0.004 }),
    );
    buckleGeo.center();
    const buckleMesh = new THREE.Mesh(buckleGeo, steelMat);
    buckleMesh.position.set(0, 0.032, 0.165);
    torso.add(buckleMesh);

    const hipPouch = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.078, 0.114, 0.092, 0.022, 0.012),
      leatherMat,
    );
    hipPouch.position.set(-0.188, -0.02, 0.02);
    hipPouch.rotation.z = -0.14;
    torso.add(hipPouch);
    const pouchSnap = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.012, 8, 8)), bronzeMat);
    pouchSnap.position.set(-0.228, -0.01, 0.032);
    torso.add(pouchSnap);
  } else if (isArcher) {
    // Circular Silver-Rim Glowing Cyan Orb Belt Buckle + Right-Hip Crystal Holster + Left-Hip Pouch (Ref Image 5)
    const orbRim = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.036, 0.009, 10, 20)), steelMat);
    orbRim.position.set(0, 0.032, 0.162);
    torso.add(orbRim);
    const orbCrystal = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.03, 14, 12)), cyanGemMat);
    orbCrystal.scale.set(1, 1, 0.55);
    orbCrystal.position.set(0, 0.032, 0.164);
    torso.add(orbCrystal);

    // Right hip leather quiver/holster topped with glowing cyan orb
    const hipHolster = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.058, 0.165, 0.078, 0.02, 0.01),
      leatherMat,
    );
    hipHolster.position.set(-0.185, -0.06, 0.03);
    hipHolster.rotation.z = -0.18;
    torso.add(hipHolster);
    const hipCrystal = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.022, 10, 10)), cyanGemMat);
    hipCrystal.position.set(-0.188, 0.028, 0.045);
    torso.add(hipCrystal);

    // Left hip ranger pouch
    const leftPouch = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.058, 0.094, 0.074, 0.018, 0.01),
      leatherMat,
    );
    leftPouch.position.set(0.182, -0.03, 0.02);
    leftPouch.rotation.z = 0.15;
    torso.add(leftPouch);
  } else if (isSamurai) {
    // Swirled Cloud-Pattern Thick Crimson Obi Sash + Sculpted Cloud Medallions & Bow Knot (Ref Image 2)
    for (let ob = -2; ob <= 2; ob++) {
      const swirl = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.026, 0.011, 8, 16)), accentMat);
      swirl.position.set(ob * 0.048, 0.046, 0.156 - Math.abs(ob) * 0.012);
      swirl.rotation.y = ob * 0.25;
      torso.add(swirl);
    }
    const obiKnot = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.068, 14, 12)), accentMat);
    obiKnot.scale.set(1.25, 0.9, 0.8);
    obiKnot.position.set(0, 0.04, -0.16);
    torso.add(obiKnot);
  } else if (isMystic) {
    // Large Circular Bronze Medallion Belt Buckle (Ref Image 4)
    const medallion = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.046, 0.046, 0.018, 20)), bronzeMat);
    medallion.rotation.x = Math.PI / 2;
    medallion.position.set(0, 0.034, 0.162);
    torso.add(medallion);
    const innerRing = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.032, 0.006, 8, 18)), goldMat);
    innerRing.position.set(0, 0.034, 0.172);
    torso.add(innerRing);
  }

  // Hero-specific upper-body outfits & pauldrons/capes
  let cape: THREE.Object3D | undefined;
  if (isKnight) {
    // Cozy crimson neck scarf + fluttering scarf ribbon tail behind right shoulder (Ref Image 3)
    const scarfLower = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.142, 0.042, 14, 26)), accentMat);
    scarfLower.rotation.x = Math.PI * 0.46;
    scarfLower.position.set(0, 0.34, 0.01);
    torso.add(scarfLower);

    const scarfUpper = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.128, 0.034, 12, 24)), accentMat);
    scarfUpper.rotation.x = Math.PI * 0.44;
    scarfUpper.position.set(0, 0.38, 0.014);
    torso.add(scarfUpper);

    const scarfTail = new THREE.Mesh(
      createSeamlessPaintedTubeGeo(
        reg,
        [new THREE.Vector3(-0.08, 0.35, -0.06), new THREE.Vector3(-0.2, 0.36, -0.14), new THREE.Vector3(-0.29, 0.33, -0.16)],
        [0.022, 0.03, 0.012],
        [new THREE.Color("#bf2626"), new THREE.Color("#d63030"), new THREE.Color("#9e1b1b")],
        8,
        8,
      ),
      accentMat,
    );
    torso.add(scarfTail);

    // Khaki vest collar lapels & front buttons
    const lapelL = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.056, 0.082, 0.018, 0.012, 0.004),
      tunicMat,
    );
    lapelL.position.set(0.055, 0.28, 0.14);
    lapelL.rotation.z = -0.35;
    torso.add(lapelL);
    const lapelR = lapelL.clone();
    lapelR.position.x = -0.055;
    lapelR.rotation.z = 0.35;
    torso.add(lapelR);

    // Diagonal cross-chest brown strap with silver keeper loops (Ref Image 6)
    const diagCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.12, 0.32, 0.12),
      new THREE.Vector3(0, 0.19, 0.156),
      new THREE.Vector3(0.13, 0.06, 0.125),
      new THREE.Vector3(0.13, 0.06, -0.12),
      new THREE.Vector3(0, 0.21, -0.145),
      new THREE.Vector3(-0.12, 0.32, -0.11),
    ]);
    torso.add(new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(diagCurve, 22, 0.02, 8, true)), leatherMat));
    for (const kp of [
      new THREE.Vector3(-0.07, 0.26, 0.142),
      new THREE.Vector3(0.075, 0.115, 0.145),
    ]) {
      const keeper = new THREE.Mesh(
        createBeveledRoundedRectGeo(reg, 0.034, 0.02, 0.036, 0.006, 0.003),
        steelMat,
      );
      keeper.position.copy(kp);
      keeper.rotation.z = -0.78;
      torso.add(keeper);
    }

    // Riveted Curved Brushed-Silver Shoulder Pauldrons (3 raised rivets per shoulder — Ref Image 3!)
    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Group();
      pauldron.position.set(side * 0.185, 0.31, 0.01);
      pauldron.rotation.z = -side * 0.38;

      const mainPlate = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.095, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        steelMat,
      );
      mainPlate.scale.set(1.12, 0.72, 1.02);
      pauldron.add(mainPlate);

      const lowerPlate = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0.088, 0.096, 0.032, 16, 1, false)),
        steelMat,
      );
      lowerPlate.position.y = -0.022;
      pauldron.add(lowerPlate);

      for (const rv of [
        [0, 0.056, 0.048],
        [side * 0.045, 0.026, 0.062],
        [-side * 0.045, 0.026, -0.062],
      ] as const) {
        const rivet = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.009, 8, 8)), steelMat);
        rivet.position.set(rv[0], rv[1], rv[2]);
        pauldron.add(rivet);
      }
      torso.add(pauldron);
    }
  } else if (isArcher) {
    // Draped Emerald Ranger Hood/Cowl + Silver Leaf/Star Brooch + Flowing Green Cloak (Ref Image 5)
    const hoodCollar = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.162, 0.054, 14, 28)), accentMat);
    hoodCollar.rotation.x = Math.PI * 0.42;
    hoodCollar.position.set(0, 0.34, -0.01);
    torso.add(hoodCollar);

    // Draped hood fold lying behind head/shoulders
    const cowlBack = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.165, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      accentMat,
    );
    cowlBack.scale.set(1.15, 0.75, 1.05);
    cowlBack.rotation.x = -1.15;
    cowlBack.position.set(0, 0.33, -0.11);
    torso.add(cowlBack);

    const brooch = new THREE.Mesh(reg.trackGeometry(new THREE.OctahedronGeometry(0.024, 0)), steelMat);
    brooch.scale.set(0.85, 1.35, 0.45);
    brooch.position.set(0, 0.285, 0.145);
    torso.add(brooch);

    // Cross-chest brown leather strap
    const archerStrap = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.1, 0.33, 0.11),
      new THREE.Vector3(0, 0.18, 0.152),
      new THREE.Vector3(-0.12, 0.04, 0.11),
      new THREE.Vector3(-0.12, 0.04, -0.12),
      new THREE.Vector3(0.1, 0.33, -0.11),
    ]);
    torso.add(new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(archerStrap, 18, 0.016, 8, true)), leatherMat));

    const capeGeo = reg.trackGeometry(new THREE.CylinderGeometry(0.145, 0.34, 0.58, 20, 8, true, Math.PI * 0.58, Math.PI * 0.84));
    const capeMesh = new THREE.Mesh(capeGeo, accentMat);
    capeMesh.position.set(0, 0.06, -0.05);
    torso.add(capeMesh);
    cape = capeMesh;
  } else if (isSamurai) {
    // Crimson Shoulder Caps + Crossed Kimono V-Collar + Maple-Crest Armor Tassets (Ref Image 2)
    for (const side of [-1, 1] as const) {
      const collar = new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.036, 0.24, 6, 10)), accentMat);
      collar.position.set(side * 0.068, 0.24, 0.12);
      collar.rotation.z = side * 0.34;
      torso.add(collar);

      const shoulderCap = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.082, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
        accentMat,
      );
      shoulderCap.position.set(side * 0.175, 0.3, 0.01);
      shoulderCap.rotation.z = -side * 0.42;
      torso.add(shoulderCap);
    }

    // Sheathed black & silver katana scabbard angled across right hip (Ref Image 2)
    const scabbard = new THREE.Group();
    scabbard.position.set(-0.15, -0.03, 0.02);
    scabbard.rotation.set(0.68, 0.25, -0.45);
    scabbard.add(
      new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0.015, 0.012, 0.48, 10)),
        reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#1e2028", roughness: 0.45, metalness: 0.4 })),
      ),
    );
    const scabbardRing = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.017, 0.017, 0.03, 10)), steelMat);
    scabbardRing.position.y = 0.22;
    scabbard.add(scabbardRing);
    torso.add(scabbard);
  } else if (isMystic) {
    // Rolled Teal Neck Collar + Layered Feathered Teal Mantle + Diagonal Bare-Chest Strap + Striped Teal Front Tabard (Ref Image 4)
    const rolledCollar = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.132, 0.034, 14, 24)), accentMat);
    rolledCollar.rotation.x = Math.PI * 0.45;
    rolledCollar.position.set(0, 0.37, 0.01);
    torso.add(rolledCollar);

    const mantle = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.14, 0.235, 0.145, 22, 1, false)),
      accentMat,
    );
    mantle.position.set(0, 0.315, 0);
    torso.add(mantle);

    // Feathered mantle fringe tips (double tier teal + slate)
    const featherMat = reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#589aa6", roughness: 0.72 }));
    const slateFeatherMat = reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#2c4854", roughness: 0.78 }));
    const featherGeo = createSculptedFurTuftGeo(reg, 0.072, 0.02);
    for (let f = 0; f < 18; f++) {
      const ang = (f / 18) * Math.PI * 2;
      const ft = new THREE.Mesh(featherGeo, f % 2 === 0 ? featherMat : slateFeatherMat);
      ft.position.set(Math.sin(ang) * 0.218, 0.242 + (f % 2) * 0.012, Math.cos(ang) * 0.178);
      ft.rotation.set(Math.cos(ang) * 0.55 + Math.PI, 0, -Math.sin(ang) * 0.55);
      torso.add(ft);
    }

    // Diagonal dark leather chest strap over bare athletic torso
    const mysticStrap = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 0.3, 0.1),
      new THREE.Vector3(0.01, 0.21, 0.152),
      new THREE.Vector3(0.14, 0.11, 0.09),
      new THREE.Vector3(0.01, 0.21, -0.135),
      new THREE.Vector3(-0.11, 0.3, -0.09),
    ]);
    torso.add(new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(mysticStrap, 18, 0.014, 8, true)), leatherMat));

    // Layered Sculpted Teal & Striped Dark Front Waist Tabard (Ref Image 3)
    const tabardTeal = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.132, 0.204, 0.022, 0.018, 0.005),
      accentMat,
    );
    tabardTeal.position.set(0, -0.075, 0.155);
    torso.add(tabardTeal);

    const stripeDarkMat = reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#202a32", roughness: 0.85 }));
    const tabardStripe1 = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.128, 0.056, 0.02, 0.012, 0.004),
      stripeDarkMat,
    );
    tabardStripe1.position.set(0, -0.195, 0.152);
    torso.add(tabardStripe1);

    const tabardStripe2 = new THREE.Mesh(
      createBeveledRoundedRectGeo(reg, 0.124, 0.044, 0.02, 0.012, 0.004),
      stripeDarkMat,
    );
    tabardStripe2.position.set(0, -0.256, 0.148);
    torso.add(tabardStripe2);
  }

  // Sculpted Expressive Head with hero-accurate face traits, crests & ears
  const head = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
    coatTopHex: furMainHex,
    cheekHex: furCreamHex,
    blazeHex: furCreamHex,
    earOuterHex: isSamurai ? "#fae6d0" : isMystic ? "#b56436" : furMainHex,
    earTipHex: isSamurai ? "#d95b16" : isMystic ? "#3a251a" : "#181413",
    earInnerHex: "#f8dec8",
    irisHex: isArcher || isSamurai ? "#d97706" : isKnight ? "#8b4513" : "#7c4a1d",
    browHex: isKnight ? "#66371b" : isSamurai ? "#d95b16" : "#6c2e10",
    crestStyle: isKnight ? "spiky" : isSamurai ? "flame" : "fuzz",
    browStyle: isKnight ? "furrowed" : "natural",
    eyeScale: isSamurai ? 1.28 : isKnight ? 1.08 : 1.04,
    blazeWidth: isSamurai ? 0 : isArcher ? 0.85 : 1.05,
    noseHex: isSamurai ? "#56322d" : "#141316",
    earHeight: isArcher ? 0.39 : isSamurai ? 0.35 : isMystic ? 0.36 : 0.34,
    cheekTuftScale: isArcher ? 1.24 : isMystic ? 1.12 : 1.04,
    napeTuftLen: isMystic ? 0.162 : 0.096,
    hasEyelashFan: isSamurai || isArcher || isMystic,
    hasEarEdgeFuzz: isMystic || isArcher,
  });
  if (isSamurai) {
    head.headPivot.scale.setScalar(1.14);
    head.headPivot.position.set(0, 0.56, 0.025);
  } else {
    head.headPivot.position.set(0, 0.535, 0.025);
  }
  torso.add(head.headPivot);

  // Articulated Hero Arms, Gauntlets/Bracers, Fingerless Paws & Signature Weapons
  let weaponGlow: THREE.Mesh | undefined;
  const pawSkinMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: isKnight ? "#fae3bd" : furCreamHex, roughness: 0.72 }),
  );
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.178, 0.295, 0.01);
    torso.add(arm);

    const upperArmColor = isSamurai ? "#8a231f" : furMainHex;
    const limb = new THREE.Mesh(
      createSeamlessPaintedTubeGeo(
        reg,
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.035, -0.13, 0.025), new THREE.Vector3(side * 0.04, -0.25, 0.055)],
        [isSamurai ? 0.058 : 0.052, 0.045, 0.038],
        [new THREE.Color(upperArmColor), new THREE.Color(upperArmColor), new THREE.Color(isKnight ? "#fae3bd" : "#3a251b")],
        10,
        12,
      ),
      isSamurai ? accentMat : coatMat,
    );
    arm.add(limb);

    if (isMystic && side === 1) {
      // Glowing Pale-Cyan Spiral Swirl Arm Glyph on Left Upper Arm (Ref Image 4)
      const glyphCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.056, -0.05, 0.01),
        new THREE.Vector3(0.062, -0.072, 0.035),
        new THREE.Vector3(0.054, -0.09, 0.012),
        new THREE.Vector3(0.058, -0.068, -0.012),
      ]);
      arm.add(
        new THREE.Mesh(
          reg.trackGeometry(new THREE.TubeGeometry(glyphCurve, 14, 0.0055, 6, false)),
          cyanGemMat,
        ),
      );
    }

    if (isKnight) {
      // Cuffed Grey-Brown Gauntlets + Dark Fingerless Palm Wraps + 4 Cream Fingers (Ref Image 3)
      const cuff = new THREE.Mesh(
        reg.trackGeometry(new THREE.TorusGeometry(0.046, 0.011, 8, 16)),
        steelMat,
      );
      cuff.rotation.x = Math.PI * 0.45;
      cuff.position.set(side * 0.035, -0.155, 0.032);
      arm.add(cuff);

      const gauntlet = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0.044, 0.038, 0.09, 14)),
        gauntletGreyMat,
      );
      gauntlet.position.set(side * 0.038, -0.205, 0.042);
      gauntlet.rotation.x = 0.16;
      arm.add(gauntlet);

      const mittWrap = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.036, 12, 10)), darkMittMat);
      mittWrap.scale.set(1.02, 0.85, 0.95);
      mittWrap.position.set(side * 0.04, -0.255, 0.056);
      arm.add(mittWrap);

      for (let fg = 0; fg < 4; fg++) {
        const finger = new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.008, 0.022, 4, 6)), pawSkinMat);
        finger.position.set(side * (0.044 + (fg - 1.5) * 0.004), -0.285 - Math.abs(fg - 1.5) * 0.004, 0.042 + (fg - 1.5) * 0.016);
        finger.rotation.z = side * 0.18;
        arm.add(finger);
      }

      // Opposable cream thumb on inner hand rim (Ref Image 6)
      const thumb = new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.0085, 0.02, 4, 6)), pawSkinMat);
      thumb.position.set(side * 0.036, -0.264, 0.088);
      thumb.rotation.x = -0.58;
      thumb.rotation.z = side * 0.28;
      arm.add(thumb);
    } else {
      const mitt = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0.042, 0.038, 0.09, 14)),
        darkMittMat,
      );
      mitt.position.set(side * 0.038, -0.21, 0.042);
      mitt.rotation.x = 0.16;
      arm.add(mitt);

      const hand = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.038, 14, 12)), isMystic ? pawSkinMat : darkMittMat);
      hand.position.set(side * 0.04, -0.26, 0.058);
      arm.add(hand);
    }

    return arm;
  };
  const armL = buildArm(1);
  const armR = buildArm(-1);

  if (isArcher) {
    // Curved Wooden Recurve Bow + Bowstring + Nocked Arrow with Glowing Gold Arrowhead in Left Hand (Ref Image 5)
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0.04, 0.05),
      new THREE.Vector3(0.075, -0.14, 0.17),
      new THREE.Vector3(0.05, -0.28, 0.2),
      new THREE.Vector3(0.075, -0.44, 0.12),
    ]);
    armL.add(new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(bowCurve, 18, 0.015, 8, false)), leatherMat));
    const bowString = new THREE.Mesh(
      reg.trackGeometry(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.05, 0.04, 0.05),
            new THREE.Vector3(0.055, -0.21, 0.085),
            new THREE.Vector3(0.075, -0.44, 0.12),
          ]),
          8,
          0.0026,
          6,
          false,
        ),
      ),
      reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.5 })),
    );
    armL.add(bowString);

    const arrowShaft = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.004, 0.004, 0.42, 6)), leatherMat);
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.set(0.055, -0.24, 0.22);
    armL.add(arrowShaft);

    const arrowHead = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.015, 0.042, 4)), goldMat);
    arrowHead.rotation.x = Math.PI / 2;
    arrowHead.position.set(0.055, -0.24, 0.44);
    armL.add(arrowHead);
    weaponGlow = arrowHead;
  } else if (isSamurai) {
    // Curved Steel Katana / Tanto Blade held tilted diagonally upward in Left Hand (Ref Image 2)
    const hilt = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.015, 0.015, 0.11, 10)), leatherMat);
    hilt.position.set(0.042, -0.25, 0.09);
    hilt.rotation.x = Math.PI * 0.34;
    armL.add(hilt);

    const tsuba = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 14)), steelMat);
    tsuba.position.set(0.042, -0.21, 0.13);
    tsuba.rotation.x = Math.PI * 0.34;
    armL.add(tsuba);

    const bladeGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0.042, -0.21, 0.13),
        new THREE.Vector3(0.042, -0.07, 0.25),
        new THREE.Vector3(0.042, 0.09, 0.36),
      ],
      [0.015, 0.013, 0.003],
      [new THREE.Color("#cbd5e1"), new THREE.Color("#f1f5f9"), new THREE.Color("#ffffff")],
      10,
      8,
      (_u, _a, r) => ({ rx: r * 0.44, ry: r * 1.4 }),
    );
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    armL.add(blade);
    weaponGlow = blade;
  } else if (isMystic) {
    // Long Horizontal Sun-Staff Carried Across Waist Two-Handed + Radiant Golden Sun-Ring on Right End (Ref Image 4)
    const staffGroup = new THREE.Group();
    staffGroup.position.set(0, 0.045, 0.15);

    const staffShaft = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.016, 0.016, 0.94, 12)),
      leatherMat,
    );
    staffShaft.rotation.z = Math.PI / 2;
    staffGroup.add(staffShaft);

    const endPommel = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.024, 10, 10)), bronzeMat);
    endPommel.position.set(0.47, 0, 0);
    staffGroup.add(endPommel);

    const sunHaloMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#fde68a",
        emissive: "#f59e0b",
        emissiveIntensity: 0.78,
        roughness: 0.22,
        metalness: 0.45,
      }),
    );
    const sunRing = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.118, 0.016, 12, 28)),
      sunHaloMat,
    );
    sunRing.position.set(-0.56, 0, 0);
    staffGroup.add(sunRing);

    const sunInnerRing = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.074, 0.009, 10, 22)),
      sunHaloMat,
    );
    sunInnerRing.position.set(-0.56, 0, 0);
    staffGroup.add(sunInnerRing);

    const sunOrb = new THREE.Mesh(
      reg.trackGeometry(new THREE.OctahedronGeometry(0.046, 1)),
      reg.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: "#fef08a",
          emissive: "#fbbf24",
          emissiveIntensity: 1.0,
          roughness: 0.14,
        }),
      ),
    );
    sunOrb.position.set(-0.56, 0, 0);
    staffGroup.add(sunOrb);

    torso.add(staffGroup);
    weaponGlow = sunOrb;
  }
  // Note: Knight matches Ref Image 3 (riveted silver pauldrons, vest, fingerless gauntlet hands — NO oversized sword or pack)

  // Baggy Hero Trousers / Fur Thighs -> Cuffs/Boots -> Sculpted Paws
  const buildBipedLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.09, -0.02, 0);
    bodyPivot.add(leg);

    const baggyScale = isMystic || isKnight || isSamurai ? 1.24 : 1.02;
    const thighGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.11, 0.01),
        new THREE.Vector3(0, -0.23, 0),
      ],
      [0.076 * baggyScale, 0.074 * baggyScale, 0.052],
      [new THREE.Color("#ffffff"), new THREE.Color("#ffffff"), new THREE.Color("#e5e7eb")],
      8,
      14,
    );
    leg.add(new THREE.Mesh(thighGeo, isArcher ? creamMat : pantsMat));

    if (isKnight) {
      // Baggy olive-khaki trouser cuffs tucked cleanly over bright orange lower ankles (Ref Image 3)
      const cuffRing = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.054, 0.015, 8, 14)), pantsMat);
      cuffRing.rotation.x = Math.PI / 2;
      cuffRing.position.set(0, -0.235, 0.005);
      leg.add(cuffRing);
    }

    const shinHex = isKnight ? furMainHex : isSamurai ? "#564538" : isArcher || isMystic ? "#4a3021" : "#1e1a18";
    const shin = new THREE.Mesh(
      createSeamlessPaintedTubeGeo(
        reg,
        [new THREE.Vector3(0, -0.21, 0), new THREE.Vector3(0, -0.38, 0.014)],
        [0.046, 0.036],
        [new THREE.Color(shinHex), new THREE.Color(shinHex)],
        6,
        12,
      ),
      coatMat,
    );
    leg.add(shin);

    const paw = buildSculptedPaw(
      reg,
      coatMat,
      isKnight ? "#fae3bd" : isSamurai ? "#6e5c4d" : isMystic ? "#b56436" : "#3a2519",
      1.02,
    );
    paw.position.set(0, -0.42, 0.02);
    leg.add(paw);

    return leg;
  };
  const legL = buildBipedLeg(1);
  const legR = buildBipedLeg(-1);

  // Proportional Hero Tail(s): 5 fanned spiky cream plumes on Samurai (Ref Image 2), balanced swept tail on others
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, -0.02, -0.14);
  if (isSamurai) {
    for (let t = 0; t < 5; t++) {
      const fanOff = t - 2;
      const plume = createSmoothBushyTailMesh(
        reg,
        coatMat,
        "#f7e4cd",
        "#ffffff",
        0.84 - Math.abs(fanOff) * 0.04,
        0.68,
      );
      plume.rotation.y = fanOff * 0.28;
      plume.rotation.x = 0.28 - Math.abs(fanOff) * 0.04;
      tailSeg1.add(plume);
    }
  } else {
    const brushTail = createSmoothBushyTailMesh(
      reg,
      coatMat,
      furMainHex,
      "#fcfaf5",
      isArcher ? 0.95 : 0.86,
      isArcher ? 0.92 : 0.86,
    );
    brushTail.rotation.y = 0.26;
    brushTail.rotation.x = 0.04;
    tailSeg1.add(brushTail);
  }
  const tailSeg2 = new THREE.Group();
  tailSeg1.add(tailSeg2);
  torso.add(tailSeg1);

  const backpack = new THREE.Group();
  bodyPivot.add(backpack);

  const slashMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.RingGeometry(0.62, 0.98, 28, 1, -0.95, Math.PI * 1.05)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: isMystic ? "#fde047" : isArcher ? "#4ade80" : isSamurai ? "#fb7185" : "#38bdf8",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  slashMesh.rotation.x = -Math.PI / 2;
  slashMesh.position.set(0, 0.65, 0.38);
  root.add(slashMesh);

  const dummyJoints: LegJoints = {
    hip: legL,
    knee: new THREE.Group(),
    paw: new THREE.Group(),
  };

  setCastShadows(root);

  return {
    heroId,
    stance: "bipedal",
    root,
    shadowMesh,
    bodyPivot,
    headPivot: head.headPivot,
    earL: head.earL,
    earR: head.earR,
    eyelidL: head.eyelidL,
    eyelidR: head.eyelidR,
    tailSeg1,
    tailSeg2,
    backpack,
    frontL: dummyJoints,
    frontR: { hip: legR, knee: new THREE.Group(), paw: new THREE.Group() },
    backL: { hip: armL, knee: new THREE.Group(), paw: new THREE.Group() },
    backR: { hip: armR, knee: new THREE.Group(), paw: new THREE.Group() },
    bipedal: { torso, armL, armR, legL, legR, cape, weaponGlow },
    slashMesh,
    furMaterials: [coatMat, creamMat],
    stridePhase: 0,
    blinkTimer: 0,
    nextBlinkAt: 2.5,
    landingBounce: 0,
  };
}

function setCastShadows(root: THREE.Group): void {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mat = child.material as THREE.Material | undefined;
      if (mat && "alphaTest" in mat && (mat as THREE.MeshStandardMaterial).alphaTest > 0) {
        child.castShadow = false;
        child.receiveShadow = true;
      } else {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    }
  });
}

export function createFoxHero3D(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  heroId: FoxHeroId = "explorer",
  anisotropy = 4,
): ExplorerFox3DRig {
  // High-albedo fine guard-hair fur map (#f2efeb..#ffffff) at dense tiling so vertex colors never double-darken
  const neutralFurMaps = createCinemaFurMaps(reg, "#f2efeb", "#ffffff", "#d2c8bd", anisotropy, 4.2);
  const creamMaps = createCinemaFurMaps(reg, "#fff6e8", "#ffffff", "#e5d5bf", anisotropy, 4.2);

  const coatMat = createFurMat(reg, quality, neutralFurMaps, "#fff0db", 0.82, true);
  const creamMat = createFurMat(reg, quality, creamMaps, "#fff5e5", 0.84, false);

  if (heroId === "explorer") {
    return createQuadrupedExplorerFoxRig(reg, quality, anisotropy, coatMat, creamMat);
  }
  return createBipedalFoxHeroRig(reg, quality, heroId, anisotropy, coatMat, creamMat);
}

/** Backwards-compatible alias for Cinema Explorer Fox builder */
export function createRealisticExplorerFox3D(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  anisotropy = 4,
  heroId: FoxHeroId = "explorer",
): ExplorerFox3DRig {
  return createFoxHero3D(reg, quality, heroId, anisotropy);
}

/**
 * Animates quadruped OR bipedal fox hero across all 8 gameplay states cleanly.
 */
export function animateFoxHero3D(
  rig: ExplorerFox3DRig,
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
  rig.root.rotation.y = playerYaw;

  const heightAboveGround = Math.max(0, playerY - groundY);
  const shadowScale = Math.max(0.55, 1 - heightAboveGround * 0.14);
  rig.shadowMesh.position.y = Math.max(0.015, groundY - playerY + 0.015);
  rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);
  const shadowMat = rig.shadowMesh.material as THREE.MeshBasicMaterial | undefined;
  if (shadowMat && typeof shadowMat.opacity === "number") {
    const baseOp = playerY < -0.2 ? 0.15 : 0.42;
    shadowMat.opacity = Math.max(0.06, baseOp * (1 - swimFactor * 0.72));
  }

  // Blinking
  rig.blinkTimer += dt;
  let blinkClosed = 0;
  if (rig.blinkTimer >= rig.nextBlinkAt) {
    const over = rig.blinkTimer - rig.nextBlinkAt;
    if (over < 0.14) {
      blinkClosed = Math.sin((over / 0.14) * Math.PI);
    } else {
      rig.blinkTimer = 0;
      rig.nextBlinkAt = 2.4 + Math.random() * 2.2;
    }
  }
  const lidScaleY = 0.08 + blinkClosed * 0.94;
  rig.eyelidL.scale.y = lidScaleY;
  rig.eyelidR.scale.y = lidScaleY;

  if (animState === "landing") {
    rig.landingBounce = Math.min(1, rig.landingBounce + dt * 10);
  } else {
    rig.landingBounce = Math.max(0, rig.landingBounce - dt * 6);
  }

  const speedFactor = animState === "running" ? 13 : animState === "walking" ? 7.8 : 0;
  rig.stridePhase += dt * (speedFactor + moveSpeedNorm * 4);
  const phase = rig.stridePhase;
  const swimPhase = elapsed * (5.6 + moveSpeedNorm * 4.8);

  if (rig.stance === "bipedal" && rig.bipedal) {
    const b = rig.bipedal;
    let baseBodyY = 0.44;
    let bodyPitch = 0;
    let headPitch = 0;
    let swingAmp = 0;

    if (animState === "walking" || animState === "running") {
      swingAmp = animState === "running" ? 0.72 : 0.42;
      baseBodyY += Math.abs(Math.sin(phase)) * (animState === "running" ? 0.075 : 0.035);
      bodyPitch = animState === "running" ? 0.18 : 0.08;
      headPitch = -bodyPitch * 0.45;
      b.legL.rotation.x = Math.sin(phase) * swingAmp;
      b.legR.rotation.x = -Math.sin(phase) * swingAmp;
      b.armL.rotation.x = -Math.sin(phase) * swingAmp * 0.85;
      b.armR.rotation.x = Math.sin(phase) * swingAmp * 0.85;
      if (b.cape) b.cape.rotation.x = 0.12 + swingAmp * 0.25 + Math.sin(elapsed * 8) * 0.04;
    } else if (animState === "jumping") {
      baseBodyY += 0.04;
      bodyPitch = -0.08;
      b.legL.rotation.x = 0.42;
      b.legR.rotation.x = -0.35;
      b.armL.rotation.x = -0.75;
      b.armR.rotation.x = -0.75;
    } else if (animState === "landing") {
      baseBodyY -= rig.landingBounce * 0.09;
      bodyPitch = 0.14 * rig.landingBounce;
      b.legL.rotation.x = -0.2;
      b.legR.rotation.x = -0.2;
      b.armL.rotation.x = 0.25;
      b.armR.rotation.x = 0.25;
    } else if (animState === "victory") {
      baseBodyY += Math.abs(Math.sin(elapsed * 6.5)) * 0.16;
      b.armL.rotation.x = -2.2;
      b.armR.rotation.x = -2.2;
      b.legL.rotation.x = Math.sin(elapsed * 6.5) * 0.18;
      b.legR.rotation.x = -Math.sin(elapsed * 6.5) * 0.18;
    } else {
      // Calm breathing idle (hero-specific signature ready poses)
      baseBodyY += Math.sin(elapsed * 2.6) * 0.014;
      headPitch = Math.sin(elapsed * 1.4) * 0.04;
      b.legL.rotation.x = THREE.MathUtils.damp(b.legL.rotation.x, 0, 10, dt);
      b.legR.rotation.x = THREE.MathUtils.damp(b.legR.rotation.x, 0, 10, dt);
      const idleArmLTarget =
        rig.heroId === "mystic"
          ? -0.48
          : rig.heroId === "archer"
            ? -0.22
            : rig.heroId === "samurai"
              ? -0.32
              : -0.08 + Math.sin(elapsed * 2.2) * 0.03;
      const idleArmRTarget =
        rig.heroId === "mystic"
          ? -0.48
          : -0.08 - Math.sin(elapsed * 2.2) * 0.03;
      b.armL.rotation.x = THREE.MathUtils.damp(b.armL.rotation.x, idleArmLTarget, 10, dt);
      b.armR.rotation.x = THREE.MathUtils.damp(b.armR.rotation.x, idleArmRTarget, 10, dt);
      if (b.cape) b.cape.rotation.x = 0.05 + Math.sin(elapsed * 2.1) * 0.02;
    }

    if (swimFactor > 0.02) {
      baseBodyY = THREE.MathUtils.lerp(baseBodyY, 0.44 + Math.sin(elapsed * 3.4) * 0.032, swimFactor);
      bodyPitch = THREE.MathUtils.lerp(bodyPitch, 0.22 + moveSpeedNorm * 0.16, swimFactor);
      headPitch = THREE.MathUtils.lerp(headPitch, -0.22 - moveSpeedNorm * 0.1, swimFactor);
      const paddleAmp = 0.42 + moveSpeedNorm * 0.34;
      b.legL.rotation.x = THREE.MathUtils.lerp(b.legL.rotation.x, Math.sin(swimPhase) * paddleAmp, swimFactor);
      b.legR.rotation.x = THREE.MathUtils.lerp(b.legR.rotation.x, -Math.sin(swimPhase) * paddleAmp, swimFactor);
      b.armL.rotation.x = THREE.MathUtils.lerp(
        b.armL.rotation.x,
        -0.55 + Math.cos(swimPhase) * paddleAmp * 0.8,
        swimFactor,
      );
      b.armR.rotation.x = THREE.MathUtils.lerp(
        b.armR.rotation.x,
        -0.55 - Math.cos(swimPhase) * paddleAmp * 0.8,
        swimFactor,
      );
    }

    if (strikeActive) {
      b.armR.rotation.x = -1.45;
      b.torso.rotation.y = -0.45;
      bodyPitch = 0.22;
      (rig.slashMesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
      rig.slashMesh.rotation.z = elapsed * 14;
      rig.slashMesh.scale.setScalar(1.08);
    } else {
      b.torso.rotation.y = THREE.MathUtils.damp(b.torso.rotation.y, 0, 10, dt);
      (rig.slashMesh.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.damp(
        (rig.slashMesh.material as THREE.MeshBasicMaterial).opacity,
        0,
        14,
        dt,
      );
    }

    rig.bodyPivot.position.y = baseBodyY;
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, bodyPitch, 11, dt);
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headPitch, 9, dt);
    rig.headPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.045;
    rig.tailSeg1.rotation.y = Math.sin(elapsed * 3.4 + phase * 0.3) * 0.24;
    rig.tailSeg1.rotation.x = moveSpeedNorm * 0.18 + Math.cos(elapsed * 2.2) * 0.05 + swimFactor * 0.22;
    const earFlickB = Math.max(0, Math.sin(elapsed * 0.72)) > 0.96 ? Math.sin(elapsed * 28) * 0.14 : 0;
    rig.earL.rotation.x = 0.08 + Math.sin(elapsed * 2.3) * 0.04 + earFlickB;
    rig.earR.rotation.x = 0.08 + Math.cos(elapsed * 2.3) * 0.04;
  } else {
    // Quadruped Explorer Fox Locomotion
    let bodyY = 0.44;
    let bodyPitch = 0;
    let headPitch = 0;

    if (animState === "walking" || animState === "running") {
      const amp = animState === "running" ? 0.56 : 0.34;
      const gallop = animState === "running";
      bodyY += Math.abs(Math.sin(phase)) * (gallop ? 0.065 : 0.028);
      bodyPitch = Math.sin(phase) * (gallop ? 0.09 : 0.03);
      headPitch = -bodyPitch * 0.5;

      const fL = Math.sin(phase);
      const fR = gallop ? Math.sin(phase + 0.55) : -Math.sin(phase);
      const bL = gallop ? -Math.sin(phase + 0.25) : -Math.sin(phase);
      const bR = gallop ? -Math.sin(phase + 0.75) : Math.sin(phase);

      rig.frontL.hip.rotation.x = fL * amp;
      rig.frontL.knee.rotation.x = Math.max(0, -fL) * 0.52;
      rig.frontR.hip.rotation.x = fR * amp;
      rig.frontR.knee.rotation.x = Math.max(0, -fR) * 0.52;
      rig.backL.hip.rotation.x = bL * amp;
      rig.backL.knee.rotation.x = -Math.max(0, bL) * 0.42;
      rig.backR.hip.rotation.x = bR * amp;
      rig.backR.knee.rotation.x = -Math.max(0, bR) * 0.42;
      rig.backpack.rotation.z = Math.sin(phase) * 0.05;
    } else if (animState === "jumping") {
      bodyPitch = -0.24;
      rig.frontL.hip.rotation.x = -0.58;
      rig.frontR.hip.rotation.x = -0.52;
      rig.backL.hip.rotation.x = 0.52;
      rig.backR.hip.rotation.x = 0.58;
    } else if (animState === "landing") {
      bodyY -= rig.landingBounce * 0.08;
      bodyPitch = 0.12 * rig.landingBounce;
      rig.frontL.hip.rotation.x = 0.22;
      rig.frontR.hip.rotation.x = 0.22;
      rig.backL.hip.rotation.x = -0.22;
      rig.backR.hip.rotation.x = -0.22;
    } else if (animState === "victory") {
      bodyY += Math.abs(Math.sin(elapsed * 6.2)) * 0.14;
      bodyPitch = -0.22;
      headPitch = -0.14;
      rig.frontL.hip.rotation.x = -0.55 + Math.sin(elapsed * 9) * 0.22;
      rig.frontR.hip.rotation.x = -0.55 - Math.sin(elapsed * 9) * 0.22;
    } else {
      bodyY += Math.sin(elapsed * 2.5) * 0.012;
      headPitch = Math.sin(elapsed * 1.3) * 0.035;
      for (const leg of [rig.frontL, rig.frontR, rig.backL, rig.backR]) {
        leg.hip.rotation.x = THREE.MathUtils.damp(leg.hip.rotation.x, 0, 10, dt);
        leg.knee.rotation.x = THREE.MathUtils.damp(leg.knee.rotation.x, 0, 10, dt);
      }
    }

    if (swimFactor > 0.02) {
      // Dog-paddle: lift nose & ears cleanly above water surface while alternating underwater strokes
      bodyY = THREE.MathUtils.lerp(bodyY, 0.44 + Math.sin(elapsed * 3.6) * 0.028, swimFactor);
      bodyPitch = THREE.MathUtils.lerp(bodyPitch, -0.12, swimFactor);
      headPitch = THREE.MathUtils.lerp(headPitch, -0.16, swimFactor);
      const qPad = 0.45 + moveSpeedNorm * 0.34;
      const pL = Math.sin(swimPhase);
      const pR = -pL;
      rig.frontL.hip.rotation.x = THREE.MathUtils.lerp(rig.frontL.hip.rotation.x, pL * qPad - 0.18, swimFactor);
      rig.frontL.knee.rotation.x = THREE.MathUtils.lerp(rig.frontL.knee.rotation.x, Math.max(0, -pL) * 0.55, swimFactor);
      rig.frontR.hip.rotation.x = THREE.MathUtils.lerp(rig.frontR.hip.rotation.x, pR * qPad - 0.18, swimFactor);
      rig.frontR.knee.rotation.x = THREE.MathUtils.lerp(rig.frontR.knee.rotation.x, Math.max(0, -pR) * 0.55, swimFactor);
      rig.backL.hip.rotation.x = THREE.MathUtils.lerp(rig.backL.hip.rotation.x, pR * qPad + 0.14, swimFactor);
      rig.backR.hip.rotation.x = THREE.MathUtils.lerp(rig.backR.hip.rotation.x, pL * qPad + 0.14, swimFactor);
    }

    if (strikeActive) {
      bodyPitch += 0.18;
      rig.frontL.hip.rotation.x = -0.82;
      rig.frontR.hip.rotation.x = -0.68;
      (rig.slashMesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
      rig.slashMesh.rotation.z = elapsed * 14;
      rig.slashMesh.scale.setScalar(1.05);
    } else {
      (rig.slashMesh.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.damp(
        (rig.slashMesh.material as THREE.MeshBasicMaterial).opacity,
        0,
        14,
        dt,
      );
    }

    rig.bodyPivot.position.y = bodyY;
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, bodyPitch, 10, dt);
    const sniffOffset = animState === "idle" && swimFactor < 0.1 ? Math.sin(elapsed * 5.6) * 0.007 : 0;
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headPitch + sniffOffset, 8, dt);
    rig.headPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.052;
    rig.headPivot.rotation.z = animState === "idle" ? Math.sin(elapsed * 0.55) * 0.024 : 0;
    rig.tailSeg1.rotation.y = Math.sin(elapsed * 3.8 + phase * 0.4) * 0.26;
    rig.tailSeg1.rotation.x = moveSpeedNorm * 0.16 + Math.cos(elapsed * 2.1) * 0.045 + swimFactor * 0.24;
    const earFlickQ = Math.max(0, Math.sin(elapsed * 0.72)) > 0.96 ? Math.sin(elapsed * 28) * 0.14 : 0;
    rig.earL.rotation.x = 0.08 + Math.sin(elapsed * 2.3) * 0.04 + earFlickQ;
    rig.earR.rotation.x = 0.08 + Math.cos(elapsed * 2.3) * 0.04;
    rig.earL.rotation.z = -0.09 + Math.sin(elapsed * 1.4) * 0.025;
    rig.earR.rotation.z = 0.09 - Math.cos(elapsed * 1.3) * 0.025;
  }

  // Damage flash tint
  const flash = invulnTimer > 0 && Math.floor(invulnTimer * 18) % 2 === 0;
  for (const m of rig.furMaterials) {
    m.emissive.set(flash ? "#ef4444" : "#000000");
    m.emissiveIntensity = flash ? 0.52 : 0;
  }
}

export const animateRealisticExplorerFox3D = animateFoxHero3D;

/** Guardian Fox NPCs: Seated Wild Red Fox (Ref Photo 3) + Natural Woodland Guardians */
export function createGuardianFox3D(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  robeHex: string,
  accentHex: string,
  role: "mage" | "samurai" | "archer",
  anisotropy = 4,
): GuardianFox3DRig {
  const root = new THREE.Group();
  const isSeatedFox = role === "archer";
  const coatHex = role === "samurai" ? "#d95b16" : "#cf4e17";
  const russetMaps = createCinemaFurMaps(
    reg,
    coatHex,
    "#f08036",
    "#7d270a",
    anisotropy,
    4.2,
  );
  const neutralFurMaps = createCinemaFurMaps(reg, "#f2efeb", "#ffffff", "#d2c8bd", anisotropy, 4.2);
  const creamMaps = createCinemaFurMaps(reg, "#f8f4ec", "#ffffff", "#ddd2c2", anisotropy, 4.2);

  const coatMat = createFurMat(reg, quality, neutralFurMaps, "#fff0db", 0.84, true);
  const russetMat = createFurMat(reg, quality, russetMaps, "#ffe5c8", 0.83, false);
  const creamMat = createFurMat(reg, quality, creamMaps, "#fffaf0", 0.85, false);
  const blackStockingMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#1c1816", roughness: 0.86, metalness: 0.02 }),
  );

  const shadowMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(1.18, 1.18)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({ map: createSoftShadowTexture(reg), transparent: true, depthWrite: false }),
    ),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;
  root.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const armL = new THREE.Group();
  const armR = new THREE.Group();
  const tailPivot = new THREE.Group();
  let weaponGlow: THREE.Mesh | null = null;
  let headRig: ReturnType<typeof buildExpressiveFoxHeadGroup>;

  if (isSeatedFox) {
    // Authentic Seated Wild Red Fox (Ref Photo 3): shaggy silver-white chest bib, black forelegs, curled bushy tail
    bodyPivot.position.y = 0.54;

    const torsoGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, -0.46, -0.09),
        new THREE.Vector3(0, -0.24, -0.05),
        new THREE.Vector3(0, -0.02, 0.01),
        new THREE.Vector3(0, 0.24, 0.04),
        new THREE.Vector3(0, 0.42, 0.04),
      ],
      [0.21, 0.23, 0.19, 0.16, 0.12],
      [
        new THREE.Color(coatHex),
        new THREE.Color(coatHex),
        new THREE.Color("#d95b1e"),
        new THREE.Color(coatHex),
        new THREE.Color(coatHex),
      ],
      22,
      20,
      (_u, _a, r) => ({ rx: r * 0.94, ry: r * 1.14 }),
    );
    bodyPivot.add(new THREE.Mesh(torsoGeo, coatMat));

    // Shaggy silver-cream chest & throat bib (8 sculpted fur tufts)
    const chestBack = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.165, 20, 16)),
      creamMat,
    );
    chestBack.scale.set(0.95, 1.85, 0.68);
    chestBack.position.set(0, 0.08, 0.115);
    bodyPivot.add(chestBack);

    const bibTuftGeo = createSculptedFurTuftGeo(reg, 0.145, 0.056);
    for (let bt = 0; bt < 8; bt++) {
      const tuft = new THREE.Mesh(bibTuftGeo, creamMat);
      const row = Math.floor(bt / 3);
      const col = (bt % 3) - 1;
      tuft.position.set(col * 0.058, 0.24 - row * 0.135, 0.145 + (1 - row * 0.25) * 0.025);
      tuft.rotation.set(2.55 + row * 0.08, 0, col * 0.16);
      bodyPivot.add(tuft);
    }

    // Tucked seated hind haunches resting cleanly on moss beside tail
    for (const side of [-1, 1] as const) {
      const haunch = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.138, 18, 14)),
        russetMat,
      );
      haunch.scale.set(0.84, 1.24, 1.38);
      haunch.position.set(side * 0.135, -0.4, -0.02);
      haunch.rotation.x = 0.22;
      bodyPivot.add(haunch);

      const hindPaw = buildSculptedPaw(reg, blackStockingMat, "#181412", 0.96);
      hindPaw.position.set(side * 0.135, -0.54, 0.12);
      bodyPivot.add(hindPaw);
    }

    // Straight alert forelegs planted together in front (russet upper arm -> matte-black stockings -> black paws)
    const buildForeleg = (target: THREE.Group, side: -1 | 1) => {
      target.position.set(side * 0.086, 0.14, 0.105);
      const upperLeg = new THREE.Mesh(
        createSeamlessPaintedTubeGeo(
          reg,
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(-side * 0.01, -0.28, 0.02),
            new THREE.Vector3(-side * 0.016, -0.62, 0.03),
          ],
          [0.068, 0.05, 0.037],
          [new THREE.Color(coatHex), new THREE.Color(coatHex), new THREE.Color("#1c1816")],
          14,
          14,
        ),
        coatMat,
      );
      target.add(upperLeg);

      const paw = buildSculptedPaw(reg, blackStockingMat, "#191513", 0.98);
      paw.position.set(-side * 0.016, -0.68, 0.036);
      target.add(paw);
      bodyPivot.add(target);
    };
    buildForeleg(armL, 1);
    buildForeleg(armR, -1);

    headRig = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
      coatTopHex: coatHex,
      cheekHex: "#f8f4ec",
      blazeHex: "#f7f3eb",
      earOuterHex: coatHex,
      earTipHex: "#151211",
      earInnerHex: "#f6dcc6",
      irisHex: "#b45309",
      browHex: "#7c2d12",
      hasCrestMane: false,
      earHeight: 0.34,
    });
    headRig.headPivot.position.set(0, 0.51, 0.055);
    headRig.headPivot.rotation.set(0.03, 0.06, 0);
    bodyPivot.add(headRig.headPivot);

    tailPivot.position.set(0.06, -0.42, -0.14);
    const seatedTail = createSmoothBushyTailMesh(
      reg,
      coatMat,
      "#ce4d16",
      "#f7f3eb",
      0.86,
      0.86,
      true,
    );
    tailPivot.add(seatedTail);
    bodyPivot.add(tailPivot);
  } else {
    // Muted Natural Woodland Guardian Foxes (no neon cones!)
    bodyPivot.position.y = 0.88;
    const cMutedRobe = new THREE.Color(robeHex).lerp(
      new THREE.Color(role === "samurai" ? "#5c4033" : "#4b5c49"),
      0.54,
    );
    const mutedRobeHex = `#${cMutedRobe.getHexString()}`;
    const robeMaps = createWovenFabricMaps(reg, mutedRobeHex, "#d6d3c9", anisotropy);
    const robeMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: robeMaps.map,
        bumpMap: robeMaps.bumpMap,
        bumpScale: 0.028,
        roughness: 0.88,
        metalness: 0.02,
      }),
    );
    const scarfMaps = createWovenFabricMaps(
      reg,
      role === "samurai" ? "#8c3322" : "#5e432c",
      "#cbb8a4",
      anisotropy,
    );
    const scarfMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: scarfMaps.map,
        bumpMap: scarfMaps.bumpMap,
        bumpScale: 0.03,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    const leatherMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#4e331f", roughness: 0.62, metalness: 0.06 }),
    );
    const accentMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#b48a3e",
        roughness: 0.38,
        metalness: 0.58,
      }),
    );

    const torsoGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, -0.12, 0),
        new THREE.Vector3(0, 0.04, 0.01),
        new THREE.Vector3(0, 0.24, 0.01),
        new THREE.Vector3(0, 0.39, 0.01),
      ],
      [0.185, 0.165, 0.19, 0.128],
      [
        new THREE.Color(mutedRobeHex),
        new THREE.Color(mutedRobeHex),
        new THREE.Color(mutedRobeHex),
        new THREE.Color(mutedRobeHex),
      ],
      16,
      20,
      (_u, _a, r) => ({ rx: r * 1.04, ry: r * 0.88 }),
    );
    bodyPivot.add(new THREE.Mesh(torsoGeo, robeMat));

    const skirtPts = [
      new THREE.Vector2(0.15, 0.01),
      new THREE.Vector2(0.21, -0.14),
      new THREE.Vector2(0.24, -0.34),
      new THREE.Vector2(0.18, -0.34),
    ];
    const skirtGeo = reg.trackGeometry(new THREE.LatheGeometry(skirtPts, 22));
    const skPos = skirtGeo.attributes["position"] as THREE.BufferAttribute;
    for (let i = 0; i < skPos.count; i++) {
      const vx = skPos.getX(i);
      const vy = skPos.getY(i);
      const vz = skPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const fold = 1 + 0.05 * Math.sin(ang * 7) * THREE.MathUtils.clamp((-vy) / 0.34, 0, 1);
      skPos.setXYZ(i, vx * 1.05 * fold, vy, vz * 0.88 * fold);
    }
    skirtGeo.computeVertexNormals();
    bodyPivot.add(new THREE.Mesh(skirtGeo, robeMat));

    const shawl = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.148, 0.042, 12, 24)),
      scarfMat,
    );
    shawl.rotation.x = Math.PI * 0.45;
    shawl.position.set(0, 0.355, 0.01);
    bodyPivot.add(shawl);

    const neckFur = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.125, 16, 14)),
      coatMat,
    );
    neckFur.scale.set(1.02, 0.92, 0.96);
    neckFur.position.set(0, 0.42, 0.01);
    bodyPivot.add(neckFur);

    const bibTuftGeo = createSculptedFurTuftGeo(reg, 0.11, 0.044);
    for (let bt = 0; bt < 5; bt++) {
      const tuft = new THREE.Mesh(bibTuftGeo, creamMat);
      tuft.position.set(((bt % 3) - 1) * 0.036, 0.31 - Math.floor(bt / 3) * 0.095, 0.142);
      tuft.rotation.set(2.55, 0, ((bt % 3) - 1) * 0.14);
      bodyPivot.add(tuft);
    }

    const sash = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.172, 0.028, 10, 22)),
      leatherMat,
    );
    sash.rotation.x = Math.PI / 2;
    sash.scale.set(1.04, 0.86, 1.15);
    sash.position.y = 0.02;
    bodyPivot.add(sash);

    const clasp = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.034, 12, 10)), accentMat);
    clasp.scale.set(1.1, 0.95, 0.5);
    clasp.position.set(0, 0.02, 0.17);
    bodyPivot.add(clasp);

    // Fur legs tapering cleanly to black fox stockings & 4-toed paws on ground
    for (const side of [-1, 1] as const) {
      const legGeo = createSeamlessPaintedTubeGeo(
        reg,
        [
          new THREE.Vector3(side * 0.09, -0.28, 0),
          new THREE.Vector3(side * 0.09, -0.58, 0.01),
          new THREE.Vector3(side * 0.09, -0.82, 0.015),
        ],
        [0.068, 0.048, 0.036],
        [new THREE.Color(coatHex), new THREE.Color("#1f1a18"), new THREE.Color("#1b1715")],
        10,
        14,
      );
      bodyPivot.add(new THREE.Mesh(legGeo, coatMat));

      const paw = buildSculptedPaw(reg, blackStockingMat, "#1a1614", 0.98);
      paw.position.set(side * 0.09, -0.88, 0.02);
      bodyPivot.add(paw);
    }

    headRig = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
      coatTopHex: role === "samurai" ? "#f4dec4" : coatHex,
      cheekHex: "#f7f3eb",
      blazeHex: "#f8f4ec",
      earOuterHex: coatHex,
      earTipHex: "#181413",
      earInnerHex: "#fbdcc8",
      irisHex: "#b45309",
      browHex: "#7c300f",
      hasCrestMane: role === "samurai",
      earHeight: 0.34,
    });
    headRig.headPivot.position.set(0, 0.56, 0.025);
    bodyPivot.add(headRig.headPivot);

    const buildGuardianArm = (target: THREE.Group, side: -1 | 1) => {
      target.position.set(side * 0.19, 0.3, 0.01);
      const sleeveGeo = createSeamlessPaintedTubeGeo(
        reg,
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.03, -0.14, 0.02),
          new THREE.Vector3(side * 0.036, -0.26, 0.045),
        ],
        [0.058, 0.05, 0.042],
        [
          new THREE.Color(mutedRobeHex),
          new THREE.Color(mutedRobeHex),
          new THREE.Color("#26201e"),
        ],
        10,
        12,
      );
      target.add(new THREE.Mesh(sleeveGeo, robeMat));
      const paw = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.038, 12, 10)),
        blackStockingMat,
      );
      paw.position.set(side * 0.036, -0.28, 0.05);
      target.add(paw);
      bodyPivot.add(target);
    };
    buildGuardianArm(armL, 1);
    buildGuardianArm(armR, -1);

    if (role === "mage") {
      const woodStaffMat = reg.trackMaterial(
        new THREE.MeshStandardMaterial({ color: "#5e3d24", roughness: 0.82 }),
      );
      const staff = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0.02, 0.016, 1.32, 10)),
        woodStaffMat,
      );
      staff.position.set(-0.04, -0.18, 0.12);
      armR.add(staff);

      weaponGlow = new THREE.Mesh(
        reg.trackGeometry(new THREE.OctahedronGeometry(0.058, 0)),
        reg.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: "#fbbf24",
            emissive: "#d97706",
            emissiveIntensity: 0.32,
            roughness: 0.24,
          }),
        ),
      );
      weaponGlow.position.set(-0.04, 0.51, 0.12);
      armR.add(weaponGlow);
    }

    tailPivot.position.set(0, -0.1, -0.15);
    tailPivot.add(
      createSmoothBushyTailMesh(reg, coatMat, coatHex, "#f8f5ef", 0.86, 0.86, false),
    );
    bodyPivot.add(tailPivot);
  }

  const haloMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.RingGeometry(0.54, 0.62, 28)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  haloMesh.rotation.x = -Math.PI / 2;
  haloMesh.position.y = 0.035;
  root.add(haloMesh);

  const markerMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.OctahedronGeometry(0.042, 0)),
    reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#fbbf24",
        emissive: "#d97706",
        emissiveIntensity: 0.34,
        roughness: 0.25,
        metalness: 0.25,
        transparent: true,
        opacity: 0.85,
      }),
    ),
  );
  markerMesh.scale.set(0.85, 1.25, 0.85);
  markerMesh.position.y = isSeatedFox ? 1.62 : 2.18;
  root.add(markerMesh);

  setCastShadows(root);

  return {
    root,
    bodyPivot,
    headPivot: headRig.headPivot,
    armR,
    armL,
    tailPivot,
    weaponGlow,
    haloMesh,
    markerMesh,
    isSeated: isSeatedFox,
  };
}
