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

  const irisGrad = ctx.createRadialGradient(cx, cy, r * 0.14, cx, cy, r);
  irisGrad.addColorStop(0, `#${brightColor.getHexString()}`);
  irisGrad.addColorStop(0.32, `#${warmCollarette.getHexString()}`);
  irisGrad.addColorStop(0.58, `#${baseColor.getHexString()}`);
  irisGrad.addColorStop(0.86, `#${baseColor.clone().multiplyScalar(0.58).getHexString()}`);
  irisGrad.addColorStop(1, `#${darkLimbal.getHexString()}`);
  ctx.fillStyle = irisGrad;
  ctx.fillRect(0, 0, size, size);

  // Fine radial iris stroma fibers & amber collarette depth
  for (let i = 0; i < 280; i++) {
    const ang = (i / 280) * Math.PI * 2 + (seededRand(i * 3.7) - 0.5) * 0.03;
    const r0 = r * (0.2 + seededRand(i * 5.1) * 0.14);
    const r1 = r * (0.64 + seededRand(i * 2.9) * 0.27);
    const bend = (seededRand(i * 7.1) - 0.5) * 0.08;
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(255,244,205,${0.2 + seededRand(i * 8.3) * 0.22})`
        : i % 5 === 0
          ? `rgba(245,158,11,${0.18 + seededRand(i * 6.7) * 0.16})`
          : `rgba(18,10,6,${0.2 + seededRand(i * 4.3) * 0.2})`;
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

  // Subtle upper eyelid ambient occlusion + organic wet skylight glint (no plastic sphere beads)
  const lidShadow = ctx.createLinearGradient(0, cy - r, 0, cy + r * 0.15);
  lidShadow.addColorStop(0, "rgba(10, 8, 6, 0.42)");
  lidShadow.addColorStop(1, "rgba(10, 8, 6, 0)");
  ctx.fillStyle = lidShadow;
  ctx.fillRect(0, 0, size, size);

  // Soft crisp upper-right sky catchlight reflection inside iris cornea
  const glint = ctx.createRadialGradient(cx + r * 0.25, cy - r * 0.24, 1, cx + r * 0.25, cy - r * 0.24, r * 0.15);
  glint.addColorStop(0, "rgba(255,255,255,0.88)");
  glint.addColorStop(0.5, "rgba(255,252,240,0.32)");
  glint.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glint;
  ctx.beginPath();
  ctx.arc(cx + r * 0.25, cy - r * 0.24, r * 0.15, 0, Math.PI * 2);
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

function createFurMat(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  maps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap?: THREE.CanvasTexture },
  sheenHex: string,
  roughness = 0.84,
  vertexColors = false,
): THREE.MeshStandardMaterial {
  if (quality.enablePhysicalMaterials) {
    return reg.trackMaterial(
      new THREE.MeshPhysicalMaterial({
        map: maps.map,
        bumpMap: maps.bumpMap,
        bumpScale: 0.082,
        roughnessMap: maps.roughnessMap ?? null,
        roughness,
        metalness: 0.0,
        sheen: 0.88,
        sheenRoughness: 0.44,
        sheenColor: new THREE.Color(sheenHex),
        vertexColors,
      }),
    );
  }
  return reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.058,
      roughnessMap: maps.roughnessMap ?? null,
      roughness,
      metalness: 0.0,
      vertexColors,
    }),
  );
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

    // Anatomical fox skull: wide fluffy cheek ruffs, tapered brow bridge, subtle eye-socket hollow
    const cheekSwell = THREE.MathUtils.smoothstep(-ny, -0.04, 0.7) * 0.27;
    const chinTuck = THREE.MathUtils.smoothstep(-ny, 0.48, 1.0) * 0.17;
    const eyeSocketL = Math.exp(-((nx - 0.39) ** 2 / 0.055 + (ny - 0.22) ** 2 / 0.045 + (nz - 0.78) ** 2 / 0.08));
    const eyeSocketR = Math.exp(-((nx + 0.39) ** 2 / 0.055 + (ny - 0.22) ** 2 / 0.045 + (nz - 0.78) ** 2 / 0.08));
    const socketDepth = (eyeSocketL + eyeSocketR) * 0.017;

    x *= 1.04 + cheekSwell - chinTuck * 0.42;
    y *= 0.92;
    z *= 1.0 + (nz > 0 ? 0.09 * (1 - Math.abs(ny) * 0.45) : 0);
    z -= socketDepth;

    // Organic cheek ruff tuft contour along lower side edges
    const ruffWave = THREE.MathUtils.smoothstep(Math.abs(nx), 0.45, 0.98) * THREE.MathUtils.smoothstep(-ny, -0.1, 0.65);
    x += Math.sign(nx) * ruffWave * Math.sin(ny * 14) * 0.009;

    if (ny > 0.45) {
      x *= 0.92;
    }

    pos.setXYZ(i, x, y, z);

    // Painted coat markings: crown highlight, subtle malar tear stripes, and cream cheek/chin ruffs
    const lowerCheekMask =
      THREE.MathUtils.smoothstep(-ny + (nz > 0 ? 0.14 : -0.16), -0.06, 0.34) *
      THREE.MathUtils.smoothstep(nz, -0.35, 0.3);
    const blazeMask =
      THREE.MathUtils.smoothstep(nz, 0.56, 0.94) *
      (1 - THREE.MathUtils.smoothstep(Math.abs(nx), 0.04, 0.26)) *
      THREE.MathUtils.smoothstep(ny, -0.22, 0.64);
    const tearShade = (eyeSocketL + eyeSocketR) * 0.38;
    const malarStripe =
      (Math.exp(-((nx - 0.24) ** 2 / 0.012 + (ny + 0.02) ** 2 / 0.032 + (nz - 0.88) ** 2 / 0.045)) +
        Math.exp(-((nx + 0.24) ** 2 / 0.012 + (ny + 0.02) ** 2 / 0.032 + (nz - 0.88) ** 2 / 0.045))) *
      0.52;

    vCol.copy(cTop).lerp(cMid, THREE.MathUtils.smoothstep(ny, 0.15, 0.9) * 0.32);
    vCol.lerp(cDeep, tearShade);
    vCol.lerp(cCream, Math.max(lowerCheekMask, nz < 0 && ny < -0.55 ? 0.84 : 0));
    vCol.lerp(cBlaze, blazeMask * 0.85);
    vCol.lerp(cTear, Math.min(0.65, malarStripe));

    cols[i * 3] = vCol.r;
    cols[i * 3 + 1] = vCol.g;
    cols[i * 3 + 2] = vCol.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Tapered anatomical 3D fox muzzle bridging naturally from between the eyes to the wet rhinarium */
function createSculptedFoxMuzzleGeo(reg: FoxDisposableRegistry): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(0.118, 32, 24));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const tz = THREE.MathUtils.clamp((z / 0.118 + 1) * 0.5, 0, 1); // 0=back at face, 1=snout tip
    const taper = THREE.MathUtils.lerp(1.12, 0.44, Math.pow(tz, 0.92));
    const bridgeRise = tz > 0.25 ? Math.sin(tz * Math.PI) * 0.008 * THREE.MathUtils.smoothstep(y, 0, 0.08) : 0;

    x *= taper * 1.06;
    y = y * taper * 0.72 + bridgeRise;
    z *= 1.32;
    pos.setXYZ(i, x, y, z);
  }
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

/** Smooth continuous bushy S-curved fox tail sweeping gracefully backward (or curled when seated) with shaggy fur plumes */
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
  const cMid = new THREE.Color(baseHex).lerp(new THREE.Color("#c24110"), 0.38);
  const cBrushBand = new THREE.Color(baseHex).multiplyScalar(0.68);
  const cWarmTip = new THREE.Color(tipHex).lerp(cMid, 0.22);
  const cTip = new THREE.Color(tipHex);

  const pts = curledSeated
    ? [
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(0.18 * lengthScale, -0.02 * lengthScale, -0.22 * lengthScale),
        new THREE.Vector3(0.36 * lengthScale, -0.04 * lengthScale, -0.02 * lengthScale),
        new THREE.Vector3(0.42 * lengthScale, -0.02 * lengthScale, 0.24 * lengthScale),
        new THREE.Vector3(0.32 * lengthScale, 0.02 * lengthScale, 0.44 * lengthScale),
      ]
    : [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.05 * lengthScale, -0.1 * lengthScale, -0.28 * lengthScale),
        new THREE.Vector3(0.14 * lengthScale, -0.14 * lengthScale, -0.6 * lengthScale),
        new THREE.Vector3(0.22 * lengthScale, -0.04 * lengthScale, -0.92 * lengthScale),
        new THREE.Vector3(0.26 * lengthScale, 0.09 * lengthScale, -1.16 * lengthScale),
      ];
  const radii = curledSeated
    ? [
        0.072 * thicknessScale,
        0.158 * thicknessScale,
        0.2 * thicknessScale,
        0.16 * thicknessScale,
        0.03 * thicknessScale,
      ]
    : [
        0.068 * thicknessScale,
        0.18 * thicknessScale,
        0.252 * thicknessScale,
        0.208 * thicknessScale,
        0.03 * thicknessScale,
      ];
  const colors = [cBase, cMid, cBrushBand, cWarmTip, cTip];
  const geo = createSeamlessPaintedTubeGeo(reg, pts, radii, colors, 44, 28, (u, angle, r) => {
    const clumpWave =
      1 +
      (0.11 * Math.sin(angle * 6 + u * 12.5) + 0.055 * Math.cos(angle * 10 - u * 18.0)) *
        Math.sin(u * Math.PI);
    return { rx: r * clumpWave * 0.96, ry: r * clumpWave * 1.14 };
  });
  const mesh = new THREE.Mesh(geo, coatMat);
  // Shaggy overlapping fur-tuft plumes along brush mid-body & serrated white-tipped plume end
  const tuftGeo = createSculptedFurTuftGeo(reg, 0.15 * thicknessScale, 0.058 * thicknessScale);
  const tuftCount = curledSeated ? 5 : 9;
  for (let tf = 0; tf < tuftCount; tf++) {
    const tuft = new THREE.Mesh(tuftGeo, coatMat);
    const u = 0.22 + tf * (0.7 / Math.max(1, tuftCount - 1));
    const side = tf % 2 === 0 ? 1 : -1;
    if (curledSeated) {
      tuft.position.set(
        (0.22 + u * 0.2) * lengthScale,
        0.02 * thicknessScale,
        (-0.14 + u * 0.5) * lengthScale,
      );
      tuft.rotation.set(0.3, side * 0.5, -side * 0.72);
    } else {
      tuft.position.set(
        (0.05 + u * 0.2) * lengthScale + side * (u > 0.78 ? 0.07 : 0.14) * thicknessScale,
        (-0.13 + u * 0.16) * lengthScale,
        (-0.22 - u * 0.88) * lengthScale,
      );
      tuft.rotation.set(-0.95, side * 0.36, -side * (u > 0.78 ? 0.32 : 0.58));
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
  earHeight?: number;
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
    createSmoothFoxCraniumGeo(reg, spec.coatTopHex, spec.cheekHex, spec.blazeHex),
    coatMat,
  );
  headPivot.add(cranium);

  // Fluffy cream cheek-ruff fur plumes, temple tufts & sculpted nape tufts for organic natural fox silhouette
  const ruffGeo = createSculptedFurTuftGeo(reg, 0.115, 0.05);
  for (const side of [-1, 1] as const) {
    for (let r = 0; r < 4; r++) {
      const ruff = new THREE.Mesh(ruffGeo, r === 0 ? coatMat : creamMat);
      ruff.position.set(side * (0.192 + r * 0.015), -0.015 - r * 0.03, 0.055 - r * 0.03);
      ruff.rotation.z = -side * (1.15 + r * 0.2);
      ruff.rotation.y = side * 0.22;
      headPivot.add(ruff);
    }
  }
  const napeGeo = createSculptedFurTuftGeo(reg, 0.105, 0.044);
  for (let np = 0; np < 5; np++) {
    const nape = new THREE.Mesh(napeGeo, coatMat);
    nape.position.set((np - 2) * 0.055, -0.085 - Math.abs(np - 2) * 0.01, -0.175);
    nape.rotation.x = -2.28;
    nape.rotation.z = (np - 2) * 0.18;
    headPivot.add(nape);
  }

  // 2. Sculpted tapered fox muzzle + smooth russet nasal bridge + anatomical whisker pads extending cleanly forward (+Z)
  const muzzle = new THREE.Mesh(createSculptedFoxMuzzleGeo(reg), creamMat);
  muzzle.position.set(0, -0.054, 0.158);
  headPivot.add(muzzle);

  const nasalBridge = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.068, 18, 14)),
    coatMat,
  );
  nasalBridge.scale.set(0.86, 0.62, 1.85);
  nasalBridge.position.set(0, -0.018, 0.185);
  nasalBridge.rotation.x = 0.22;
  headPivot.add(nasalBridge);

  for (const side of [-1, 1] as const) {
    const pad = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.054, 18, 14)),
      creamMat,
    );
    pad.scale.set(1.12, 0.78, 1.06);
    pad.position.set(side * 0.036, -0.07, 0.214);
    headPivot.add(pad);
  }

  // 3. Pebbled wet leather rhinarium (nose) + cleft philtrum + whisker follicle stipple + tapered vibrissae
  const noseMaps = createNoseLeatherMaps(reg);
  const noseMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#141316",
          bumpMap: noseMaps.bumpMap,
          bumpScale: 0.016,
          roughnessMap: noseMaps.roughnessMap,
          roughness: 0.28,
          clearcoat: 0.9,
          clearcoatRoughness: 0.12,
        })
      : new THREE.MeshStandardMaterial({
          color: "#141316",
          bumpMap: noseMaps.bumpMap,
          bumpScale: 0.014,
          roughness: 0.28,
        }),
  );
  const nose = new THREE.Mesh(createSculptedRhinariumGeo(reg), noseMat);
  nose.position.set(0, -0.032, 0.308);
  headPivot.add(nose);

  const smileMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#261812", roughness: 0.72 }),
  );
  const philtrumGeo = reg.trackGeometry(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.054, 0.302),
        new THREE.Vector3(0, -0.078, 0.292),
      ]),
      6,
      0.0028,
      6,
      false,
    ),
  );
  headPivot.add(new THREE.Mesh(philtrumGeo, smileMat));

  const smileGeo = reg.trackGeometry(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.044, -0.076, 0.264),
        new THREE.Vector3(0, -0.086, 0.289),
        new THREE.Vector3(0.044, -0.076, 0.264),
      ]),
      14,
      0.0028,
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

  // 4. Optional Kitsune/Hero fluffy head crest tuft (sculpted smooth plumes, zero flat planes)
  if (spec.hasCrestMane) {
    const crestTuftGeo = createSculptedFurTuftGeo(reg, 0.12, 0.045);
    for (let c = 0; c < 3; c++) {
      const plume = new THREE.Mesh(crestTuftGeo, coatMat);
      plume.position.set((c - 1) * 0.036, 0.185, 0.04 - c * 0.02);
      plume.rotation.set(0.38, (c - 1) * 0.18, 0);
      headPivot.add(plume);
    }
  }

  // 5. Realistic glossy amber fox eyes: recessed natural sockets, warm golden-amber iris, physical wet cornea (zero protruding plastic beads)
  const irisTex = createFoxIrisTexture(reg, spec.irisHex);
  const scleraMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#cfc4b2", roughness: 0.34, metalness: 0 }),
  );
  const irisMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: irisTex,
      roughness: 0.18,
      metalness: 0.02,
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
          envMapIntensity: 1.85,
          ior: 1.44,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      : new THREE.MeshStandardMaterial({
          color: "#ffffff",
          roughness: 0.03,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        }),
  );
  const pupilMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#090708", roughness: 0.08 }),
  );
  const canthusMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#17110e", roughness: 0.45 }),
  );
  const lidMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: spec.coatTopHex, roughness: 0.8 }),
  );

  const buildEye = (side: -1 | 1): THREE.Mesh => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.081, 0.048, 0.175);
    socket.rotation.y = side * 0.26;
    socket.rotation.x = -0.05;
    socket.rotation.z = -side * 0.13;

    const eyeball = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.041, 22, 18)),
      scleraMat,
    );
    eyeball.scale.set(1.04, 0.84, 0.78);
    socket.add(eyeball);

    const iris = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.037, 22, 18)),
      irisMat,
    );
    iris.scale.set(0.96, 0.88, 0.62);
    iris.position.set(side * -0.003, 0, 0.018);
    socket.add(iris);

    // Authentic wild fox vertical-almond pupil
    const pupil = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.018, 16, 14)),
      pupilMat,
    );
    pupil.scale.set(0.56, 1.0, 0.54);
    pupil.position.set(side * -0.003, 0, 0.031);
    socket.add(pupil);

    // Glossy refractive wet cornea dome catching real scene highlights naturally
    const cornea = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.0425, 22, 18)),
      corneaMat,
    );
    cornea.scale.set(1.05, 0.86, 0.81);
    socket.add(cornea);

    // Subtle dark almond fox canthus rims hugging the eyelid cleanly
    const lashCurve = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(-0.043, 0.003, 0.008),
        new THREE.Vector3(0, 0.036, 0.023),
        new THREE.Vector3(0.043, 0.003, 0.008),
      ],
      [0.0018, 0.0036, 0.0018],
      [new THREE.Color("#17110e"), new THREE.Color("#110d0b"), new THREE.Color("#17110e")],
      12,
      8,
    );
    socket.add(new THREE.Mesh(lashCurve, canthusMat));

    const lowerRimCurve = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(-0.041, -0.001, 0.008),
        new THREE.Vector3(0, -0.032, 0.022),
        new THREE.Vector3(0.041, -0.001, 0.008),
      ],
      [0.0014, 0.0025, 0.0014],
      [new THREE.Color("#1b1411"), new THREE.Color("#150f0d"), new THREE.Color("#1b1411")],
      12,
      8,
    );
    socket.add(new THREE.Mesh(lowerRimCurve, canthusMat));

    const lid = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.045, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      lidMat,
    );
    lid.scale.set(1.06, 0.9, 0.91);
    lid.rotation.x = -0.35;
    lid.scale.y = 0.08;
    socket.add(lid);

    // Subtle natural recessed fur orbital ridge (replaces cartoon eyeliner brow)
    const orbitalRidge = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.036, 14, 10)),
      coatMat,
    );
    orbitalRidge.scale.set(1.38, 0.32, 0.52);
    orbitalRidge.position.set(0, 0.044, 0.012);
    orbitalRidge.rotation.z = side * -0.1;
    socket.add(orbitalRidge);

    headPivot.add(socket);
    return lid;
  };

  const eyelidL = buildEye(1);
  const eyelidR = buildEye(-1);

  // 6. Tall upright alert fox ears set close on crown with charcoal backs & plush cream inner hair tufts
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
  const earH = (spec.earHeight ?? 0.34) * 1.12;
  const earOuterGeo = createSmoothFoxEarGeo(reg, spec.earOuterHex, spec.earTipHex, earH, 0.09);
  const earInnerGeo = createSmoothInnerEarGeo(reg, earH * 0.74, 0.054);
  const earTuftGeo = createSculptedFurTuftGeo(reg, 0.095, 0.026);

  const buildEar = (side: -1 | 1): THREE.Group => {
    const earG = new THREE.Group();
    earG.position.set(side * 0.088, 0.172, -0.016);
    earG.rotation.z = -side * 0.09;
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

    headPivot.add(earG);
    return earG;
  };

  const earL = buildEar(1);
  const earR = buildEar(-1);

  return { headPivot, earL, earR, eyelidL, eyelidR };
}

/** Quadruped Explorer Fox Rig ("explorer") */
function createQuadrupedExplorerFoxRig(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  anisotropy: number,
  coatMat: THREE.MeshStandardMaterial,
  creamMat: THREE.MeshStandardMaterial,
): ExplorerFox3DRig {
  const scarfMaps = createWovenFabricMaps(reg, "#2674a8", "#6fb8e8", anisotropy);
  const packMaps = createWovenFabricMaps(reg, "#783a24", "#a85a3a", anisotropy);
  const bootMaps = createWovenFabricMaps(reg, "#38414d", "#5b6575", anisotropy);

  const scarfMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          map: scarfMaps.map,
          bumpMap: scarfMaps.bumpMap,
          bumpScale: 0.02,
          roughness: 0.8,
          sheen: 0.45,
          sheenColor: new THREE.Color("#93c5fd"),
        })
      : new THREE.MeshStandardMaterial({ map: scarfMaps.map, roughness: 0.8 }),
  );
  const packMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: packMaps.map,
      bumpMap: packMaps.bumpMap,
      bumpScale: 0.024,
      roughness: 0.72,
    }),
  );
  const harnessMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ map: bootMaps.map, color: "#434c59", roughness: 0.65 }),
  );
  const brassMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#ca9432", roughness: 0.38, metalness: 0.76 }),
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

  const cCopper = new THREE.Color("#d95716");
  const cSpineDeep = new THREE.Color("#b03d10");
  const cWarm = new THREE.Color("#e87028");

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

  // Fluffy layered silver-cream chest bib + dorsal neck fur ruff matching Ref Photo 3 richness
  const chestRuff = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.152, 22, 16)),
    creamMat,
  );
  chestRuff.scale.set(0.96, 1.28, 0.9);
  chestRuff.position.set(0, 0.12, 0.258);
  bodyPivot.add(chestRuff);

  const neckFurCollar = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.148, 22, 16)),
    coatMat,
  );
  neckFurCollar.scale.set(1.08, 0.96, 1.1);
  neckFurCollar.position.set(0, 0.29, 0.27);
  bodyPivot.add(neckFurCollar);

  const chestTuftGeo = createSculptedFurTuftGeo(reg, 0.1, 0.04);
  for (let ct = 0; ct < 7; ct++) {
    const cTuft = new THREE.Mesh(chestTuftGeo, creamMat);
    const colOff = ct - 3;
    cTuft.position.set(colOff * 0.028, 0.01 + Math.abs(colOff) * 0.022, 0.336 - Math.abs(colOff) * 0.009);
    cTuft.rotation.set(2.45, 0, colOff * 0.18);
    bodyPivot.add(cTuft);
  }

  // Sculpted shoulder & hindquarter fur tufts for natural wild-fox coat silhouette
  const flankTuftGeo = createSculptedFurTuftGeo(reg, 0.11, 0.046);
  for (const side of [-1, 1] as const) {
    const shoulderTuft = new THREE.Mesh(flankTuftGeo, coatMat);
    shoulderTuft.position.set(side * 0.158, 0.13, 0.21);
    shoulderTuft.rotation.set(2.15, side * 0.35, -side * 0.82);
    bodyPivot.add(shoulderTuft);

    const haunchTuft = new THREE.Mesh(flankTuftGeo, coatMat);
    haunchTuft.position.set(side * 0.155, 0.01, -0.22);
    haunchTuft.rotation.set(2.25, -side * 0.3, -side * 0.86);
    bodyPivot.add(haunchTuft);
  }

  // Sleek explorer neckerchief tucked cleanly under chin
  const collarScarf = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.128, 0.032, 14, 26)),
    scarfMat,
  );
  collarScarf.position.set(0, 0.23, 0.285);
  collarScarf.rotation.x = Math.PI * 0.42;
  bodyPivot.add(collarScarf);

  const scarfFold = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.052, 14, 12)),
    scarfMat,
  );
  scarfFold.scale.set(1.32, 0.88, 0.82);
  scarfFold.position.set(0, 0.17, 0.348);
  bodyPivot.add(scarfFold);

  const scarfTailGeo = createSeamlessPaintedTubeGeo(
    reg,
    [
      new THREE.Vector3(0.05, 0.21, 0.22),
      new THREE.Vector3(0.13, 0.22, 0.09),
      new THREE.Vector3(0.16, 0.2, -0.05),
    ],
    [0.03, 0.036, 0.012],
    [new THREE.Color("#ffffff"), new THREE.Color("#ffffff"), new THREE.Color("#dbeafe")],
    10,
    10,
  );
  bodyPivot.add(new THREE.Mesh(scarfTailGeo, scarfMat));

  // Head anchored tightly onto neck top with taller dark-backed red fox ears
  const head = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
    coatTopHex: "#dc5a18",
    cheekHex: "#fff7ea",
    blazeHex: "#fff9ef",
    earOuterHex: "#d65214",
    earTipHex: "#191514",
    earInnerHex: "#fae3d0",
    irisHex: "#b45309",
    browHex: "#7c300f",
    earHeight: 0.34,
  });
  head.headPivot.position.set(0, 0.37, 0.31);
  bodyPivot.add(head.headPivot);

  // Compact Contoured Leather/Canvas Expedition Pack resting cleanly on upper back
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.18, -0.05);
  const packBody = new THREE.Mesh(
    reg.trackGeometry(new THREE.CapsuleGeometry(0.1, 0.12, 10, 18)),
    packMat,
  );
  packBody.scale.set(1.06, 0.94, 0.72);
  backpack.add(packBody);

  const packFlap = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.096, 16, 12)),
    packMat,
  );
  packFlap.scale.set(1.12, 0.54, 0.76);
  packFlap.position.set(0, 0.08, -0.01);
  backpack.add(packFlap);

  const buckle = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 12)), brassMat);
  buckle.rotation.x = Math.PI / 2;
  buckle.position.set(0, 0.01, -0.082);
  backpack.add(buckle);

  const strapRing = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.155, 0.018, 8, 22)),
    harnessMat,
  );
  strapRing.position.set(0, -0.06, 0.13);
  strapRing.rotation.x = Math.PI * 0.45;
  backpack.add(strapRing);
  bodyPivot.add(backpack);

  // Quadruped legs (natural canine/fox hock curvature + charcoal-black fox stockings + 4-toe paws)
  const cStocking = new THREE.Color("#262120");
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
      [isFront ? 0.072 : 0.088, 0.06, 0.048],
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
      [0.046, 0.039, 0.036],
      [cStocking, cStocking, cStocking],
      8,
      12,
    );
    knee.add(new THREE.Mesh(lowerGeo, coatMat));

    const paw = buildSculptedPaw(reg, coatMat, "#2b2523", 0.96);
    paw.position.set(0, -lowerLen, isFront ? 0.015 : 0.055);
    knee.add(paw);

    return { hip, knee, paw };
  };

  const frontL = buildLeg(0.112, 0.2, true);
  const frontR = buildLeg(-0.112, 0.2, true);
  const backL = buildLeg(0.116, -0.24, false);
  const backR = buildLeg(-0.116, -0.24, false);

  // Full Sweeping Red-Fox Tail Brush with Snowy White Tip & Haunch Ruff Tufts
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, 0.04, -0.34);
  tailSeg1.add(createSmoothBushyTailMesh(reg, coatMat, "#d85517", "#fbf7f0", 1.18, 1.18));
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

/** Builds any of the 4 Bipedal Fox Heroes ("knight" | "archer" | "samurai" | "mystic") */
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

  // Per-hero costume palettes matching the 5 reference artworks
  const isKnight = heroId === "knight";
  const isArcher = heroId === "archer";
  const isSamurai = heroId === "samurai";
  const isMystic = heroId === "mystic";

  const tunicHex = isKnight
    ? "#d6c7ac"
    : isArcher
      ? "#3d5e39"
      : isSamurai
        ? "#a82929"
        : "#2e5c61";
  const pantsHex = isKnight
    ? "#df5b18"
    : isArcher
      ? "#4e3e29"
      : isSamurai
        ? "#2a2d36"
        : "#3f4b36";
  const accentHex = isKnight
    ? "#b82424"
    : isArcher
      ? "#46753f"
      : isSamurai
        ? "#c92a2a"
        : "#2d6d75";
  const leatherHex = isKnight || isArcher ? "#6b442a" : "#3a3538";
  const furMainHex = isSamurai ? "#fdf6eb" : "#df5b18";
  const furCreamHex = "#faf4e8";

  const tunicMaps = createWovenFabricMaps(reg, tunicHex, "#f8fafc", anisotropy);
  const metalMaps = createBrushedMetalMaps(reg, "#dbe3ec", anisotropy);
  const tunicMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ map: tunicMaps.map, bumpMap: tunicMaps.bumpMap, bumpScale: 0.02, roughness: 0.82 }),
  );
  const pantsMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.84 }),
  );
  const accentMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.78, side: THREE.DoubleSide }),
  );
  const leatherMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: leatherHex, roughness: 0.56, metalness: 0.06 }),
  );
  const darkMittMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#3d271a", roughness: 0.62, metalness: 0.04 }),
  );
  const steelMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: metalMaps.map,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.016,
      color: "#cbd5e1",
      roughness: 0.34,
      metalness: 0.76,
    }),
  );
  const goldMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#c99636",
      emissive: "#6b4212",
      emissiveIntensity: 0.08,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );

  // Sculpted hero torso (fitted woven linen vest/tunic waist to shoulders)
  const torsoMesh = new THREE.Mesh(
    createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, -0.04, 0),
        new THREE.Vector3(0, 0.14, 0),
        new THREE.Vector3(0, 0.34, 0),
      ],
      [0.155, 0.178, 0.152],
      [new THREE.Color("#ffffff"), new THREE.Color("#ffffff"), new THREE.Color("#eef2f6")],
      18,
      22,
      (_u, _a, r) => ({ rx: r * 1.06, ry: r * 0.84 }),
    ),
    isMystic ? coatMat : tunicMat,
  );
  torso.add(torsoMesh);

  // Flared tailored linen tunic lower skirt hem bridging waist cleanly to furry thighs
  const hemPts = [
    new THREE.Vector2(0.152, 0.04),
    new THREE.Vector2(0.172, -0.03),
    new THREE.Vector2(0.2, -0.11),
    new THREE.Vector2(0.214, -0.165),
    new THREE.Vector2(0.162, -0.165),
  ];
  const hemGeo = reg.trackGeometry(new THREE.LatheGeometry(hemPts, 24));
  const hemPos = hemGeo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < hemPos.count; i++) {
    const vx = hemPos.getX(i);
    const vy = hemPos.getY(i);
    const vz = hemPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const fold = 1 + 0.04 * Math.sin(ang * 7) * THREE.MathUtils.clamp((-vy) / 0.17, 0, 1);
    hemPos.setXYZ(i, vx * 1.06 * fold, vy, vz * 0.86 * fold);
  }
  hemGeo.computeVertexNormals();
  torso.add(new THREE.Mesh(hemGeo, isMystic ? accentMat : tunicMat));

  // Plush cream chest fur V-peek & neck fur ruff bridging skull cleanly onto scarf/collar
  const neckFur = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.128, 18, 14)),
    coatMat,
  );
  neckFur.scale.set(1.04, 0.92, 0.98);
  neckFur.position.set(0, 0.39, 0.01);
  torso.add(neckFur);

  const chestV = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.088, 16, 12)),
    creamMat,
  );
  chestV.scale.set(0.86, 1.35, 0.62);
  chestV.position.set(0, 0.25, 0.115);
  torso.add(chestV);

  const tailRuff = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.09, 14, 12)),
    coatMat,
  );
  tailRuff.scale.set(1.1, 0.88, 0.92);
  tailRuff.position.set(0, -0.02, -0.145);
  torso.add(tailRuff);

  // Leather belt + rectangular brushed-brass frame buckle (Ref Photo 2)
  const belt = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.154, 0.03, 12, 24)),
    isSamurai ? accentMat : leatherMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.84, 1.24);
  belt.position.y = 0.028;
  torso.add(belt);

  if (isKnight || isArcher) {
    // Crisp rectangular brass buckle frame
    const bShape = new THREE.Shape();
    bShape.moveTo(-0.044, -0.036);
    bShape.lineTo(0.044, -0.036);
    bShape.lineTo(0.044, 0.036);
    bShape.lineTo(-0.044, 0.036);
    bShape.closePath();
    const bHole = new THREE.Path();
    bHole.moveTo(-0.027, -0.021);
    bHole.lineTo(0.027, -0.021);
    bHole.lineTo(0.027, 0.021);
    bHole.lineTo(-0.027, 0.021);
    bHole.closePath();
    bShape.holes.push(bHole);
    const buckleGeo = reg.trackGeometry(
      new THREE.ExtrudeGeometry(bShape, {
        depth: 0.014,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.004,
        bevelThickness: 0.004,
      }),
    );
    buckleGeo.center();
    const buckleMesh = new THREE.Mesh(buckleGeo, goldMat);
    buckleMesh.position.set(0, 0.028, 0.16);
    torso.add(buckleMesh);
  } else {
    const beltBuckle = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.034, 12, 10)), goldMat);
    beltBuckle.scale.set(1.15, 0.95, 0.5);
    beltBuckle.position.set(0, 0.028, 0.155);
    torso.add(beltBuckle);
  }

  // Hero-specific outfit tailoring (zero bulky spherical pauldrons on Knight — Ref Photos 1 & 2!)
  let cape: THREE.Object3D | undefined;
  if (isKnight) {
    // Double-wrap cozy crimson knit scarf around neck (Ref Photos 1 & 2)
    const scarfLower = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.146, 0.044, 14, 26)),
      accentMat,
    );
    scarfLower.rotation.x = Math.PI * 0.46;
    scarfLower.scale.set(1.06, 0.94, 1.0);
    scarfLower.position.set(0, 0.34, 0.01);
    torso.add(scarfLower);

    const scarfUpper = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.132, 0.036, 12, 24)),
      accentMat,
    );
    scarfUpper.rotation.x = Math.PI * 0.44;
    scarfUpper.position.set(0, 0.382, 0.014);
    torso.add(scarfUpper);

    // Subtle front button-placket seam line along cream vest
    const placket = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.007, 0.007, 0.32, 8)),
      reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#b6a489", roughness: 0.85 })),
    );
    placket.position.set(0, 0.14, 0.148);
    torso.add(placket);

    // Twin brown leather backpack shoulder straps curving over shoulders + compact back pack (Ref Photo 2)
    for (const side of [-1, 1] as const) {
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.105, 0.05, 0.145),
        new THREE.Vector3(side * 0.13, 0.25, 0.135),
        new THREE.Vector3(side * 0.128, 0.33, 0.01),
        new THREE.Vector3(side * 0.115, 0.24, -0.145),
        new THREE.Vector3(side * 0.1, 0.05, -0.145),
      ]);
      const strapMesh = new THREE.Mesh(
        reg.trackGeometry(new THREE.TubeGeometry(strapCurve, 18, 0.016, 8, false)),
        leatherMat,
      );
      torso.add(strapMesh);
    }

    const backPack = new THREE.Mesh(
      reg.trackGeometry(new THREE.CapsuleGeometry(0.088, 0.12, 10, 16)),
      leatherMat,
    );
    backPack.scale.set(1.18, 0.96, 0.62);
    backPack.position.set(0, 0.16, -0.175);
    torso.add(backPack);
  } else if (isArcher) {
    const hoodCollar = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.155, 0.048, 14, 26)),
      accentMat,
    );
    hoodCollar.rotation.x = Math.PI * 0.42;
    hoodCollar.position.set(0, 0.35, -0.01);
    torso.add(hoodCollar);

    const capeGeo = reg.trackGeometry(new THREE.CylinderGeometry(0.14, 0.3, 0.52, 18, 8, true, Math.PI * 0.62, Math.PI * 0.76));
    const capeMesh = new THREE.Mesh(capeGeo, accentMat);
    capeMesh.position.set(0, 0.08, -0.05);
    torso.add(capeMesh);
    cape = capeMesh;

    const quiver = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.04, 0.034, 0.3, 12)),
      leatherMat,
    );
    quiver.position.set(-0.12, 0.24, -0.15);
    quiver.rotation.z = -0.35;
    torso.add(quiver);

    for (let ar = 0; ar < 3; ar++) {
      const shaft = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.005, 0.005, 0.15, 6)), leatherMat);
      shaft.position.set(-0.165 - ar * 0.012, 0.39 + ar * 0.008, -0.15 + (ar - 1) * 0.012);
      shaft.rotation.z = -0.35;
      torso.add(shaft);
      const fletch = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.013, 6, 6)), goldMat);
      fletch.scale.set(0.5, 1.7, 0.2);
      fletch.position.set(-0.188 - ar * 0.012, 0.44 + ar * 0.008, -0.15 + (ar - 1) * 0.012);
      fletch.rotation.z = -0.35;
      torso.add(fletch);
    }
  } else if (isSamurai) {
    const obiKnot = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.065, 14, 12)), accentMat);
    obiKnot.scale.set(1.2, 0.9, 0.8);
    obiKnot.position.set(0, 0.04, -0.16);
    torso.add(obiKnot);

    for (const side of [-1, 1] as const) {
      const collar = new THREE.Mesh(
        reg.trackGeometry(new THREE.CapsuleGeometry(0.036, 0.24, 6, 10)),
        accentMat,
      );
      collar.position.set(side * 0.068, 0.24, 0.12);
      collar.rotation.z = side * 0.34;
      torso.add(collar);
    }
  } else if (isMystic) {
    const mantle = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.145, 0.23, 0.16, 20, 1, false)),
      accentMat,
    );
    mantle.position.set(0, 0.31, 0);
    torso.add(mantle);

    const tabard = new THREE.Mesh(
      reg.trackGeometry(new THREE.CapsuleGeometry(0.052, 0.2, 6, 10)),
      accentMat,
    );
    tabard.scale.set(1.3, 1.0, 0.3);
    tabard.position.set(0, -0.09, 0.142);
    torso.add(tabard);
  }

  // Sculpted Expressive Head with tall upright dark-backed fox ears
  const head = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
    coatTopHex: furMainHex,
    cheekHex: furCreamHex,
    blazeHex: furCreamHex,
    earOuterHex: isSamurai ? "#fae8d4" : furMainHex,
    earTipHex: isSamurai ? "#d95b16" : "#181413",
    earInnerHex: "#f8dec8",
    irisHex: isArcher || isSamurai ? "#d97706" : isKnight ? "#b45309" : "#9c6222",
    browHex: isSamurai ? "#d95b16" : "#6c2e10",
    hasCrestMane: isSamurai,
    earHeight: isArcher ? 0.35 : 0.34,
  });
  head.headPivot.position.set(0, 0.535, 0.025);
  torso.add(head.headPivot);

  // Articulated Furry Fox Arms + Fingerless Leather Paw-Mitts + Weapon
  let weaponGlow: THREE.Mesh | undefined;
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.175, 0.295, 0.01);
    torso.add(arm);

    const limb = new THREE.Mesh(
      createSeamlessPaintedTubeGeo(
        reg,
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.035, -0.13, 0.025), new THREE.Vector3(side * 0.04, -0.25, 0.055)],
        [0.054, 0.046, 0.039],
        [new THREE.Color(furMainHex), new THREE.Color(furMainHex), new THREE.Color("#292220")],
        10,
        12,
      ),
      coatMat,
    );
    arm.add(limb);

    const mitt = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.042, 0.038, 0.085, 14)),
      darkMittMat,
    );
    mitt.position.set(side * 0.038, -0.21, 0.042);
    mitt.rotation.x = 0.16;
    arm.add(mitt);

    const hand = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.038, 14, 12)), darkMittMat);
    hand.position.set(side * 0.04, -0.26, 0.058);
    arm.add(hand);

    return arm;
  };
  const armL = buildArm(1);
  const armR = buildArm(-1);

  if (isArcher) {
    // Curved Wooden Recurve Bow + taut bowstring held in left arm
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0.02, 0.06),
      new THREE.Vector3(0.07, -0.14, 0.16),
      new THREE.Vector3(0.05, -0.28, 0.18),
      new THREE.Vector3(0.07, -0.44, 0.12),
    ]);
    armL.add(new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(bowCurve, 18, 0.015, 8, false)), leatherMat));
    const bowString = new THREE.Mesh(
      reg.trackGeometry(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.05, 0.02, 0.06),
            new THREE.Vector3(0.07, -0.44, 0.12),
          ]),
          6,
          0.0026,
          6,
          false,
        ),
      ),
      reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.5 })),
    );
    armL.add(bowString);
    const bowTip = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.022, 10, 10)), goldMat);
    bowTip.position.set(0.05, -0.26, 0.23);
    armL.add(bowTip);
    weaponGlow = bowTip;
  } else if (isSamurai) {
    const hilt = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 10)), leatherMat);
    hilt.position.set(-0.04, -0.26, 0.09);
    hilt.rotation.x = Math.PI / 2;
    armR.add(hilt);

    const tsuba = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 14)), goldMat);
    tsuba.position.set(-0.04, -0.26, 0.15);
    tsuba.rotation.x = Math.PI / 2;
    armR.add(tsuba);

    const bladeGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(-0.04, -0.26, 0.15),
        new THREE.Vector3(-0.04, -0.24, 0.34),
        new THREE.Vector3(-0.04, -0.2, 0.54),
      ],
      [0.013, 0.012, 0.003],
      [new THREE.Color("#e2e8f0"), new THREE.Color("#f1f5f9"), new THREE.Color("#ffffff")],
      10,
      8,
      (_u, _a, r) => ({ rx: r * 0.45, ry: r * 1.35 }),
    );
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    armR.add(blade);
    weaponGlow = blade;
  } else if (isMystic) {
    const shaft = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.016, 0.016, 0.72, 10)), leatherMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(-0.04, -0.25, 0.14);
    armR.add(shaft);

    const sunRing = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.09, 0.018, 12, 24)), goldMat);
    sunRing.position.set(-0.04, -0.25, 0.54);
    armR.add(sunRing);

    const sunOrb = new THREE.Mesh(
      reg.trackGeometry(new THREE.OctahedronGeometry(0.036, 1)),
      reg.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: "#fef08a",
          emissive: "#d97706",
          emissiveIntensity: 0.45,
          roughness: 0.18,
        }),
      ),
    );
    sunOrb.position.set(-0.04, -0.25, 0.54);
    armR.add(sunOrb);
    weaponGlow = sunOrb;
  } else {
    // Adventurer Fox Sleek Brushed-Steel Short-Blade + Brass Crossguard (Ref Photo 1)
    const pommel = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.018, 10, 10)), goldMat);
    pommel.position.set(-0.04, -0.26, 0.03);
    armR.add(pommel);

    const hilt = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.014, 0.014, 0.095, 10)), leatherMat);
    hilt.position.set(-0.04, -0.26, 0.08);
    hilt.rotation.x = Math.PI / 2;
    armR.add(hilt);

    const guard = new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.012, 0.07, 4, 8)), goldMat);
    guard.rotation.z = Math.PI / 2;
    guard.position.set(-0.04, -0.26, 0.13);
    armR.add(guard);

    const swordGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(-0.04, -0.26, 0.14),
        new THREE.Vector3(-0.04, -0.26, 0.34),
        new THREE.Vector3(-0.04, -0.26, 0.5),
      ],
      [0.018, 0.015, 0.003],
      [new THREE.Color("#cbd5e1"), new THREE.Color("#f1f5f9"), new THREE.Color("#ffffff")],
      10,
      8,
      (_u, _a, r) => ({ rx: r * 0.44, ry: r * 1.18 }),
    );
    const sword = new THREE.Mesh(swordGeo, steelMat);
    armR.add(sword);
    weaponGlow = sword;
  }

  // Natural Fox Fur Thighs -> Matte-Black Stockings -> 4-Toe Fox Paws (Ref Photos 1 & 2)
  const buildBipedLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.088, -0.02, 0);
    bodyPivot.add(leg);

    const thighGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.1, 0.01),
        new THREE.Vector3(0, -0.2, 0),
      ],
      [0.072, 0.065, 0.048],
      [new THREE.Color(furMainHex), new THREE.Color(furMainHex), new THREE.Color(furMainHex)],
      8,
      14,
    );
    leg.add(new THREE.Mesh(thighGeo, isKnight || isSamurai ? coatMat : pantsMat));

    const shinHex = isSamurai ? furMainHex : "#1e1a18";
    const shin = new THREE.Mesh(
      createSeamlessPaintedTubeGeo(
        reg,
        [new THREE.Vector3(0, -0.18, 0), new THREE.Vector3(0, -0.36, 0.014)],
        [0.046, 0.036],
        [new THREE.Color(furMainHex), new THREE.Color(shinHex)],
        6,
        12,
      ),
      coatMat,
    );
    leg.add(shin);

    const paw = buildSculptedPaw(
      reg,
      coatMat,
      isSamurai ? furCreamHex : "#1b1715",
      1.02,
    );
    paw.position.set(0, -0.42, 0.02);
    leg.add(paw);

    return leg;
  };
  const legL = buildBipedLeg(1);
  const legR = buildBipedLeg(-1);

  // Full Lush Sweeping Tail(s) — flowing cleanly backward & slightly sideways (Ref Photos 1 & 2)
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, -0.03, -0.14);
  if (isSamurai) {
    for (let t = 0; t < 3; t++) {
      const plume = createSmoothBushyTailMesh(reg, coatMat, "#fbe8d2", "#ffffff", 0.96 - t * 0.06, 0.9);
      plume.rotation.y = (t - 1) * 0.34;
      plume.rotation.x = 0.08;
      tailSeg1.add(plume);
    }
  } else {
    const brushTail = createSmoothBushyTailMesh(reg, coatMat, furMainHex, "#fcfaf5", 1.16, 1.18);
    brushTail.rotation.y = 0.24;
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
): void {
  rig.root.rotation.y = playerYaw;

  const heightAboveGround = Math.max(0, playerY - groundY);
  const shadowScale = Math.max(0.55, 1 - heightAboveGround * 0.14);
  rig.shadowMesh.position.y = Math.max(0.015, groundY - playerY + 0.015);
  rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);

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
      // Calm breathing idle
      baseBodyY += Math.sin(elapsed * 2.6) * 0.014;
      headPitch = Math.sin(elapsed * 1.4) * 0.04;
      b.legL.rotation.x = THREE.MathUtils.damp(b.legL.rotation.x, 0, 10, dt);
      b.legR.rotation.x = THREE.MathUtils.damp(b.legR.rotation.x, 0, 10, dt);
      b.armL.rotation.x = THREE.MathUtils.damp(b.armL.rotation.x, -0.08 + Math.sin(elapsed * 2.2) * 0.03, 10, dt);
      b.armR.rotation.x = THREE.MathUtils.damp(b.armR.rotation.x, -0.08 - Math.sin(elapsed * 2.2) * 0.03, 10, dt);
      if (b.cape) b.cape.rotation.x = 0.05 + Math.sin(elapsed * 2.1) * 0.02;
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
    rig.tailSeg1.rotation.x = moveSpeedNorm * 0.18 + Math.cos(elapsed * 2.2) * 0.05;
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
    const sniffOffset = animState === "idle" ? Math.sin(elapsed * 5.6) * 0.007 : 0;
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headPitch + sniffOffset, 8, dt);
    rig.headPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.052;
    rig.headPivot.rotation.z = animState === "idle" ? Math.sin(elapsed * 0.55) * 0.024 : 0;
    rig.tailSeg1.rotation.y = Math.sin(elapsed * 3.8 + phase * 0.4) * 0.26;
    rig.tailSeg1.rotation.x = moveSpeedNorm * 0.16 + Math.cos(elapsed * 2.1) * 0.045;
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
      1.02,
      1.08,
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

    tailPivot.position.set(0, -0.1, -0.16);
    tailPivot.add(
      createSmoothBushyTailMesh(reg, coatMat, coatHex, "#f8f5ef", 1.05, 1.08, false),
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
