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
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "rgba(255,252,245,0.06)");
  grad.addColorStop(0.5, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(60,40,25,0.05)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6800; i++) {
    const x = seededRand(i * 1.13 + 3.1) * size;
    const y = seededRand(i * 2.71 + 9.7) * size;
    const len = 8 + seededRand(i * 4.19) * 18;
    const sway = (seededRand(i * 7.31) - 0.5) * 4.5;
    const isLight = seededRand(i * 5.47) > 0.42;
    const alpha = isLight ? 0.14 + seededRand(i * 8.3) * 0.2 : 0.08 + seededRand(i * 6.1) * 0.14;
    ctx.strokeStyle = isLight ? highlightHex : shadowHex;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.8 + seededRand(i * 3.7) * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway * 0.5, y + len * 0.5, x + sway, y + len);
    ctx.stroke();

    bCtx.strokeStyle = isLight ? "#c8c8c8" : "#5e5e5e";
    bCtx.globalAlpha = 0.28;
    bCtx.lineWidth = 1.0;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + sway, y + len);
    bCtx.stroke();
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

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

  return { map, bumpMap };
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
  maps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  sheenHex: string,
  roughness = 0.84,
  vertexColors = false,
): THREE.MeshStandardMaterial {
  if (quality.enablePhysicalMaterials) {
    return reg.trackMaterial(
      new THREE.MeshPhysicalMaterial({
        map: maps.map,
        bumpMap: maps.bumpMap,
        bumpScale: 0.022,
        roughness,
        metalness: 0.0,
        sheen: 0.72,
        sheenRoughness: 0.62,
        sheenColor: new THREE.Color(sheenHex),
        vertexColors,
      }),
    );
  }
  return reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.022,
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
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(vCols, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return reg.trackGeometry(geo);
}

/** Smooth rounded Pixar-proportion fox cranium with fluffy cream cheeks & forehead blaze */
function createSmoothFoxCraniumGeo(
  reg: FoxDisposableRegistry,
  coatTopHex: string,
  coatCheekHex: string,
  blazeHex: string,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(0.225, 42, 32));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);

  const cTop = new THREE.Color(coatTopHex);
  const cMid = new THREE.Color(coatTopHex).lerp(new THREE.Color("#ffffff"), 0.08);
  const cCream = new THREE.Color(coatCheekHex);
  const cBlaze = new THREE.Color(blazeHex);
  const vCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Gentle Pixar fox head proportions: soft round brow + fluffy wider lower cheeks, NO wedge spike
    const nx = x / 0.225;
    const ny = y / 0.225;
    const nz = z / 0.225;

    const cheekSwell = THREE.MathUtils.smoothstep(-ny, -0.05, 0.72) * 0.22;
    const chinTuck = THREE.MathUtils.smoothstep(-ny, 0.5, 1.0) * 0.14;
    x *= 1.06 + cheekSwell - chinTuck * 0.4;
    y *= 0.94;
    z *= 0.98 + (nz > 0 ? 0.06 * (1 - Math.abs(ny) * 0.5) : 0);

    // Subtle soft ear-ridge roundness at upper temples
    if (ny > 0.45) {
      x *= 0.94;
    }

    pos.setXYZ(i, x, y, z);

    // Anatomical color painting: warm russet crown + soft cheek cream mask + gentle forehead blaze
    const lowerCheekMask =
      THREE.MathUtils.smoothstep(-ny + (nz > 0 ? 0.14 : -0.18), -0.06, 0.36) *
      THREE.MathUtils.smoothstep(nz, -0.35, 0.28);
    const blazeMask =
      THREE.MathUtils.smoothstep(nz, 0.56, 0.92) *
      (1 - THREE.MathUtils.smoothstep(Math.abs(nx), 0.05, 0.3)) *
      THREE.MathUtils.smoothstep(ny, -0.2, 0.65);

    vCol.copy(cTop).lerp(cMid, THREE.MathUtils.smoothstep(ny, 0.1, 0.9) * 0.35);
    vCol.lerp(cCream, Math.max(lowerCheekMask, nz < 0 && ny < -0.55 ? 0.8 : 0));
    vCol.lerp(cBlaze, blazeMask * 0.85);

    cols[i * 3] = vCol.r;
    cols[i * 3 + 1] = vCol.g;
    cols[i * 3 + 2] = vCol.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Smooth sculpted organic fox ear with curved hollow conch & zero flat decals */
function createSmoothFoxEarGeo(
  reg: FoxDisposableRegistry,
  outerHex: string,
  tipHex: string,
  height = 0.28,
  width = 0.115,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(1, 26, 20));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const cOuter = new THREE.Color(outerHex);
  const cTip = new THREE.Color(tipHex);
  const vCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    const t = THREE.MathUtils.clamp((uy + 1) * 0.5, 0, 1);
    const wProfile = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.94);
    const x = ux * width * (0.35 + wProfile * 0.92);
    const y = t * height;

    // Concave gentle hollow on front face (+Z), convex smooth back (-Z)
    const frontBowl = uz > 0 ? Math.pow(1 - Math.abs(ux), 1.4) * Math.sin(t * Math.PI) * 0.025 : 0;
    const z = uz * 0.044 * (0.45 + (1 - t) * 0.75) - frontBowl - Math.pow(t, 1.8) * 0.014;

    pos.setXYZ(i, x, y, z);

    vCol.copy(cOuter).lerp(cTip, THREE.MathUtils.smoothstep(t, 0.68, 0.96));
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
  height = 0.21,
  width = 0.072,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.SphereGeometry(1, 20, 16));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const t = THREE.MathUtils.clamp((uy + 1) * 0.5, 0, 1);
    const wProfile = Math.sin(Math.pow(t, 0.75) * Math.PI * 0.92);
    pos.setXYZ(
      i,
      ux * width * (0.3 + wProfile * 0.85),
      0.035 + t * height,
      0.016 + uz * 0.014,
    );
  }
  geo.computeVertexNormals();
  return geo;
}

/** Smooth continuous bushy S-curved tail without flat triangle spikes */
function createSmoothBushyTailMesh(
  reg: FoxDisposableRegistry,
  coatMat: THREE.MeshStandardMaterial,
  baseHex: string,
  tipHex: string,
  lengthScale = 1,
  thicknessScale = 1,
): THREE.Mesh {
  const cBase = new THREE.Color(baseHex);
  const cMid = new THREE.Color(baseHex).lerp(new THREE.Color("#f99a54"), 0.22);
  const cTip = new THREE.Color(tipHex);

  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.06 * lengthScale, -0.18 * lengthScale),
    new THREE.Vector3(0, 0.2 * lengthScale, -0.38 * lengthScale),
    new THREE.Vector3(0, 0.36 * lengthScale, -0.52 * lengthScale),
    new THREE.Vector3(0, 0.44 * lengthScale, -0.62 * lengthScale),
  ];
  const radii = [
    0.065 * thicknessScale,
    0.135 * thicknessScale,
    0.185 * thicknessScale,
    0.145 * thicknessScale,
    0.018 * thicknessScale,
  ];
  const colors = [cBase, cMid, cMid, cTip, cTip];
  const geo = createSeamlessPaintedTubeGeo(reg, pts, radii, colors, 28, 24, (u, angle, r) => {
    const organicWave = 1 + 0.055 * Math.sin(angle * 4 + u * 8) * Math.sin(u * Math.PI);
    return { rx: r * organicWave * 0.96, ry: r * organicWave * 1.06 };
  });
  return new THREE.Mesh(geo, coatMat);
}

/** Smooth sculpted paw with 3 rounded toe pads */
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
  const heel = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.052 * scale, 16, 12)), pawMat);
  heel.scale.set(1.05, 0.68, 1.35);
  heel.position.set(0, 0.032 * scale, 0.012 * scale);
  g.add(heel);

  for (const offsetX of [-0.03, 0, 0.03]) {
    const toe = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.026 * scale, 12, 10)),
      toeMat,
    );
    toe.scale.set(0.88, 0.72, 1.45);
    toe.position.set(offsetX * scale, 0.022 * scale, (0.068 - Math.abs(offsetX) * 0.28) * scale);
    g.add(toe);
  }
  return g;
}

interface HeadBuildSpec {
  coatTopHex: string;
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

  // 1. Soft Pixar-proportioned cranium with plump painted cheeks & blaze
  const cranium = new THREE.Mesh(
    createSmoothFoxCraniumGeo(reg, spec.coatTopHex, spec.cheekHex, spec.blazeHex),
    coatMat,
  );
  headPivot.add(cranium);

  // 2. Plump rounded muzzle cushion & whisker pads clearly extending forward (+Z)
  const muzzle = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.112, 30, 22)),
    creamMat,
  );
  muzzle.scale.set(1.16, 0.74, 1.05);
  muzzle.position.set(0, -0.056, 0.168);
  headPivot.add(muzzle);

  for (const side of [-1, 1] as const) {
    const pad = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.062, 18, 14)),
      creamMat,
    );
    pad.scale.set(1.22, 0.85, 0.96);
    pad.position.set(side * 0.044, -0.068, 0.215);
    headPivot.add(pad);
  }

  // 3. Cute button nose + friendly curved smile + delicate whiskers
  const noseMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#18181b",
          roughness: 0.22,
          clearcoat: 0.9,
          clearcoatRoughness: 0.14,
        })
      : new THREE.MeshStandardMaterial({ color: "#18181b", roughness: 0.26 }),
  );
  const nose = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.036, 18, 14)),
    noseMat,
  );
  nose.scale.set(1.2, 0.84, 0.88);
  nose.position.set(0, -0.025, 0.278);
  headPivot.add(nose);

  const smileMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#2d1e17", roughness: 0.7 }),
  );
  const smileGeo = reg.trackGeometry(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.052, -0.072, 0.258),
        new THREE.Vector3(0, -0.088, 0.268),
        new THREE.Vector3(0.052, -0.072, 0.258),
      ]),
      14,
      0.0048,
      8,
      false,
    ),
  );
  headPivot.add(new THREE.Mesh(smileGeo, smileMat));

  const whiskerMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#f6ebd9", roughness: 0.6 }),
  );
  for (const side of [-1, 1] as const) {
    for (let w = 0; w < 2; w++) {
      const wy = -0.058 - w * 0.02;
      const wGeo = reg.trackGeometry(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.072, wy, 0.242),
            new THREE.Vector3(side * 0.165, wy - 0.008 - w * 0.008, 0.215),
          ]),
          6,
          0.0028,
          6,
          false,
        ),
      );
      headPivot.add(new THREE.Mesh(wGeo, whiskerMat));
    }
  }

  // 4. Optional Kitsune/Hero fluffy head crest tuft (sculpted smooth plumes, zero flat planes)
  if (spec.hasCrestMane) {
    for (let c = 0; c < 3; c++) {
      const plume = createSmoothBushyTailMesh(
        reg,
        coatMat,
        spec.coatTopHex,
        spec.blazeHex,
        0.34 - c * 0.04,
        0.34 - c * 0.04,
      );
      plume.position.set((c - 1) * 0.036, 0.185, 0.04 - c * 0.02);
      plume.rotation.set(0.32, (c - 1) * 0.18, 0);
      headPivot.add(plume);
    }
  }

  // 5. Large, bright, expressive glossy eyes clearly mounted in front orbital plane (z=+0.186)
  const scleraMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#fbfdff", roughness: 0.16, metalness: 0 }),
  );
  const irisMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: spec.irisHex,
          roughness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
        })
      : new THREE.MeshStandardMaterial({ color: spec.irisHex, roughness: 0.18 }),
  );
  const pupilMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#090a0f", roughness: 0.08 }),
  );
  const catchlightMat = reg.trackMaterial(new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  const lidMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: spec.coatTopHex, roughness: 0.78 }),
  );
  const browMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: spec.browHex, roughness: 0.72 }),
  );

  const buildEye = (side: -1 | 1): THREE.Mesh => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.088, 0.056, 0.186);
    socket.rotation.y = side * 0.22;
    socket.rotation.x = -0.05;

    const eyeball = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.052, 22, 18)),
      scleraMat,
    );
    eyeball.scale.set(1.02, 1.12, 0.82);
    socket.add(eyeball);

    const iris = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.038, 18, 14)),
      irisMat,
    );
    iris.scale.set(1, 1.08, 0.6);
    iris.position.set(side * -0.004, 0, 0.025);
    socket.add(iris);

    const pupil = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.022, 14, 12)),
      pupilMat,
    );
    pupil.scale.set(1, 1.08, 0.55);
    pupil.position.set(side * -0.004, 0, 0.037);
    socket.add(pupil);

    const catchlightMain = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.0085, 8, 8)),
      catchlightMat,
    );
    catchlightMain.position.set(side * -0.004 + 0.011, 0.013, 0.048);
    socket.add(catchlightMain);

    const catchlightSub = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.0045, 8, 8)),
      catchlightMat,
    );
    catchlightSub.position.set(side * -0.004 - 0.009, -0.01, 0.047);
    socket.add(catchlightSub);

    // Sculpted arched upper lash & blinking lid
    const lashCurve = reg.trackGeometry(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.048, 0.015, 0.012),
          new THREE.Vector3(0, 0.054, 0.028),
          new THREE.Vector3(0.048, 0.015, 0.012),
        ]),
        12,
        0.0055,
        8,
        false,
      ),
    );
    socket.add(new THREE.Mesh(lashCurve, pupilMat));

    const lid = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.056, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      lidMat,
    );
    lid.scale.set(1.04, 1.06, 0.92);
    lid.rotation.x = -0.35;
    lid.scale.y = 0.08;
    socket.add(lid);

    // Expressive eyebrow curve above each eye
    const browCurve = reg.trackGeometry(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.042, 0.072, 0.02),
          new THREE.Vector3(0, 0.088, 0.03),
          new THREE.Vector3(0.042, 0.068, 0.016),
        ]),
        10,
        0.0085,
        8,
        false,
      ),
    );
    socket.add(new THREE.Mesh(browCurve, browMat));

    headPivot.add(socket);
    return lid;
  };

  const eyelidL = buildEye(1);
  const eyelidR = buildEye(-1);

  // 6. Smooth Sculpted Ears (no flat circle decals!)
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
  const earH = spec.earHeight ?? 0.27;
  const earOuterGeo = createSmoothFoxEarGeo(reg, spec.earOuterHex, spec.earTipHex, earH, 0.115);
  const earInnerGeo = createSmoothInnerEarGeo(reg, earH * 0.74, 0.068);

  const buildEar = (side: -1 | 1): THREE.Group => {
    const earG = new THREE.Group();
    earG.position.set(side * 0.132, 0.155, -0.015);
    earG.rotation.z = -side * 0.24;
    earG.rotation.y = side * 0.18;
    earG.rotation.x = 0.08;

    earG.add(new THREE.Mesh(earOuterGeo, earOuterMat));
    earG.add(new THREE.Mesh(earInnerGeo, earInnerMat));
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
  const scarfMaps = createWovenFabricMaps(reg, "#1a84d6", "#64c0ff", anisotropy);
  const packMaps = createWovenFabricMaps(reg, "#b82828", "#e85454", anisotropy);
  const bootMaps = createWovenFabricMaps(reg, "#38414d", "#5b6575", anisotropy);

  const scarfMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          map: scarfMaps.map,
          bumpMap: scarfMaps.bumpMap,
          bumpScale: 0.02,
          roughness: 0.74,
          sheen: 0.52,
          sheenColor: new THREE.Color("#7dd3fc"),
        })
      : new THREE.MeshStandardMaterial({ map: scarfMaps.map, roughness: 0.76 }),
  );
  const packMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: packMaps.map,
      bumpMap: packMaps.bumpMap,
      bumpScale: 0.02,
      roughness: 0.7,
    }),
  );
  const harnessMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ map: bootMaps.map, color: "#434c59", roughness: 0.65 }),
  );
  const brassMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#eab308", roughness: 0.34, metalness: 0.78 }),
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

  const cCopper = new THREE.Color("#f06c24");
  const cWarm = new THREE.Color("#d85619");

  // Seamless athletic quadruped torso + neck rising cleanly into head
  const torsoGeo = createSeamlessPaintedTubeGeo(
    reg,
    [
      new THREE.Vector3(0, -0.02, -0.32),
      new THREE.Vector3(0, 0.02, -0.14),
      new THREE.Vector3(0, 0.06, 0.08),
      new THREE.Vector3(0, 0.14, 0.24),
      new THREE.Vector3(0, 0.28, 0.29),
    ],
    [0.105, 0.165, 0.185, 0.165, 0.115],
    [cWarm, cCopper, cCopper, cWarm, cCopper],
    24,
    24,
    (u, angle, r) => {
      const topChest = u > 0.45 && u < 0.85 ? 1.06 : 1;
      const bellyScale = Math.sin(angle) < -0.15 ? 0.94 : 1.04;
      return { rx: r * 0.92 * topChest, ry: r * 1.06 * bellyScale };
    },
  );
  bodyPivot.add(new THREE.Mesh(torsoGeo, coatMat));

  // Fluffy cream chest ruff bridging neck and harness
  const chestRuff = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.148, 22, 16)),
    creamMat,
  );
  chestRuff.scale.set(0.95, 1.24, 0.88);
  chestRuff.position.set(0, 0.12, 0.255);
  bodyPivot.add(chestRuff);

  // Soft folded cerulean explorer scarf seamlessly overlapping neck/chest (zero gap)
  const collarScarf = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.142, 0.048, 16, 28)),
    scarfMat,
  );
  collarScarf.position.set(0, 0.22, 0.27);
  collarScarf.rotation.x = Math.PI * 0.42;
  bodyPivot.add(collarScarf);

  const scarfFold = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.068, 16, 12)),
    scarfMat,
  );
  scarfFold.scale.set(1.5, 0.95, 0.9);
  scarfFold.position.set(0, 0.15, 0.34);
  bodyPivot.add(scarfFold);

  // Head anchored tightly onto neck top
  const head = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
    coatTopHex: "#f26f24",
    cheekHex: "#fff8ec",
    blazeHex: "#fff9ef",
    earOuterHex: "#e6611c",
    earTipHex: "#3a2b24",
    earInnerHex: "#fae3d0",
    irisHex: "#246e4b",
    browHex: "#7c300f",
    earHeight: 0.27,
  });
  head.headPivot.position.set(0, 0.37, 0.31);
  bodyPivot.add(head.headPivot);

  // Contoured Red Expedition Backpack + straps + gold badge
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.18, -0.07);
  const packBody = new THREE.Mesh(
    reg.trackGeometry(new THREE.CapsuleGeometry(0.125, 0.15, 10, 18)),
    packMat,
  );
  packBody.scale.set(1.12, 1.0, 0.78);
  backpack.add(packBody);

  const packFlap = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.12, 16, 12)),
    packMat,
  );
  packFlap.scale.set(1.16, 0.56, 0.82);
  packFlap.position.set(0, 0.1, -0.01);
  backpack.add(packFlap);

  const buckle = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.065, 0.045, 0.025)), brassMat);
  buckle.position.set(0, 0.02, -0.105);
  backpack.add(buckle);

  const strapRing = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.165, 0.022, 8, 22)),
    harnessMat,
  );
  strapRing.position.set(0, -0.06, 0.15);
  strapRing.rotation.x = Math.PI * 0.45;
  backpack.add(strapRing);
  bodyPivot.add(backpack);

  // Quadruped legs (sturdier proportions + blended slate boots + 3-toe sculpted paws)
  const cStocking = new THREE.Color("#434b56");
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
        new THREE.Vector3(0, -upperLen * 0.5, isFront ? 0.01 : -0.02),
        new THREE.Vector3(0, -upperLen, isFront ? 0.02 : -0.03),
      ],
      [0.068, 0.056, 0.048],
      [cCopper, cWarm, cStocking],
      10,
      14,
    );
    hip.add(new THREE.Mesh(upperGeo, coatMat));

    const knee = new THREE.Group();
    knee.position.set(0, -upperLen, isFront ? 0.02 : -0.03);
    hip.add(knee);

    const lowerGeo = createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0.01, 0),
        new THREE.Vector3(0, -lowerLen * 0.5, 0.01),
        new THREE.Vector3(0, -lowerLen, 0.015),
      ],
      [0.046, 0.04, 0.038],
      [cStocking, cStocking, cStocking],
      8,
      12,
    );
    knee.add(new THREE.Mesh(lowerGeo, coatMat));

    const paw = buildSculptedPaw(reg, harnessMat, "#6b7280", 0.96);
    paw.position.set(0, -lowerLen, 0.015);
    knee.add(paw);

    return { hip, knee, paw };
  };

  const frontL = buildLeg(0.112, 0.2, true);
  const frontR = buildLeg(-0.112, 0.2, true);
  const backL = buildLeg(0.116, -0.24, false);
  const backR = buildLeg(-0.116, -0.24, false);

  // Smooth Bushy White-Tipped Tail
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, 0.02, -0.32);
  tailSeg1.add(createSmoothBushyTailMesh(reg, coatMat, "#eb6620", "#fff9f0", 1.04, 1.05));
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
    ? "#c9b38f"
    : isArcher
      ? "#3d6b3b"
      : isSamurai
        ? "#b82d2d"
        : "#2a7b82";
  const pantsHex = isKnight
    ? "#8b7352"
    : isArcher
      ? "#5c4a32"
      : isSamurai
        ? "#2a2d36"
        : "#4f593b";
  const accentHex = isKnight
    ? "#b91c1c"
    : isArcher
      ? "#4d8a46"
      : isSamurai
        ? "#dc2626"
        : "#1d7a8c";
  const leatherHex = isKnight || isArcher ? "#5e3d26" : "#3a3538";
  const furMainHex = isSamurai ? "#fdf6eb" : "#f07228";
  const furCreamHex = "#fff8ed";

  const tunicMaps = createWovenFabricMaps(reg, tunicHex, "#f8fafc", anisotropy);
  const tunicMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ map: tunicMaps.map, bumpMap: tunicMaps.bumpMap, bumpScale: 0.018, roughness: 0.76 }),
  );
  const pantsMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.82 }),
  );
  const accentMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.7, side: THREE.DoubleSide }),
  );
  const leatherMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: leatherHex, roughness: 0.62, metalness: 0.08 }),
  );
  const steelMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.28, metalness: 0.85 }),
  );
  const goldMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#fbbf24",
      emissive: "#d97706",
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.82,
    }),
  );

  // Sculpted hero torso (smooth capsule-loft waist to shoulders)
  const torsoMesh = new THREE.Mesh(
    createSeamlessPaintedTubeGeo(
      reg,
      [
        new THREE.Vector3(0, -0.04, 0),
        new THREE.Vector3(0, 0.14, 0),
        new THREE.Vector3(0, 0.34, 0),
      ],
      [0.165, 0.185, 0.16],
      [new THREE.Color("#ffffff"), new THREE.Color("#ffffff"), new THREE.Color("#e8eef2")],
      16,
      20,
      (_u, _a, r) => ({ rx: r * 1.08, ry: r * 0.84 }),
    ),
    isMystic ? coatMat : tunicMat,
  );
  torso.add(torsoMesh);

  // Belt & waist sash / buckle
  const belt = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.162, 0.034, 12, 24)),
    isSamurai ? accentMat : leatherMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.84, 1.15);
  belt.position.y = 0.03;
  torso.add(belt);

  const beltBuckle = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.042, 14, 10)),
    isArcher ? reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0284c7", emissiveIntensity: 0.55 })) : goldMat,
  );
  beltBuckle.scale.set(1.1, 1.1, 0.55);
  beltBuckle.position.set(0, 0.03, 0.155);
  torso.add(beltBuckle);

  // Hero-specific chest armor / collar / cape / tabard
  let cape: THREE.Object3D | undefined;
  if (isKnight) {
    // Red neck scarf + leather cross-strap + riveted steel shoulder pauldrons
    const scarf = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.145, 0.046, 14, 24)), accentMat);
    scarf.rotation.x = Math.PI * 0.45;
    scarf.position.set(0, 0.35, 0.01);
    torso.add(scarf);

    const strap = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.19, 0.02, 8, 22)),
      leatherMat,
    );
    strap.rotation.set(0.3, 0.25, 0.65);
    strap.position.set(0, 0.19, 0);
    torso.add(strap);

    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.095, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        steelMat,
      );
      pauldron.position.set(side * 0.195, 0.31, 0);
      pauldron.rotation.z = -side * 0.48;
      torso.add(pauldron);
    }
  } else if (isArcher) {
    // Emerald hooded mantle & sculpted flowing back cape + quiver
    const hoodCollar = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.165, 0.052, 14, 26)),
      accentMat,
    );
    hoodCollar.rotation.x = Math.PI * 0.42;
    hoodCollar.position.set(0, 0.35, -0.01);
    torso.add(hoodCollar);

    const capeGeo = reg.trackGeometry(new THREE.CylinderGeometry(0.14, 0.32, 0.56, 18, 8, true, Math.PI * 0.62, Math.PI * 0.76));
    const capeMesh = new THREE.Mesh(capeGeo, accentMat);
    capeMesh.position.set(0, 0.08, -0.05);
    torso.add(capeMesh);
    cape = capeMesh;

    const quiver = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.042, 0.036, 0.32, 12)),
      leatherMat,
    );
    quiver.position.set(-0.12, 0.24, -0.15);
    quiver.rotation.z = -0.35;
    torso.add(quiver);
  } else if (isSamurai) {
    // Layered crimson kimono lapels & waist hakama flaps
    const obiKnot = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.068, 14, 12)), accentMat);
    obiKnot.scale.set(1.2, 0.9, 0.8);
    obiKnot.position.set(0, 0.04, -0.16);
    torso.add(obiKnot);

    for (const side of [-1, 1] as const) {
      const collar = new THREE.Mesh(
        reg.trackGeometry(new THREE.CapsuleGeometry(0.038, 0.24, 6, 10)),
        accentMat,
      );
      collar.position.set(side * 0.068, 0.24, 0.12);
      collar.rotation.z = side * 0.34;
      torso.add(collar);
    }
  } else if (isMystic) {
    // Teal feathered shoulder mantle & front cloth tabard
    const mantle = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.15, 0.24, 0.16, 20, 1, false)),
      accentMat,
    );
    mantle.position.set(0, 0.31, 0);
    torso.add(mantle);

    const tabard = new THREE.Mesh(
      reg.trackGeometry(new THREE.BoxGeometry(0.14, 0.26, 0.03)),
      accentMat,
    );
    tabard.position.set(0, -0.09, 0.14);
    torso.add(tabard);
  }

  // Sculpted Expressive Head matching each character artwork
  const head = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
    coatTopHex: furMainHex,
    cheekHex: furCreamHex,
    blazeHex: furCreamHex,
    earOuterHex: isSamurai ? "#fae8d4" : furMainHex,
    earTipHex: isArcher ? "#1f242b" : isSamurai ? "#f06a24" : "#f5e3cc",
    earInnerHex: "#fbdcc8",
    irisHex: isArcher || isSamurai ? "#d97706" : isKnight ? "#9c4f1c" : "#825429",
    browHex: isSamurai ? "#d95b16" : "#6c2e10",
    hasCrestMane: isSamurai || isKnight,
    earHeight: isArcher ? 0.31 : 0.27,
  });
  head.headPivot.position.set(0, 0.56, 0.02);
  torso.add(head.headPivot);

  // Articulated Arms + Weapon / Gear
  let weaponGlow: THREE.Mesh | undefined;
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.21, 0.3, 0);
    torso.add(arm);

    const limb = new THREE.Mesh(
      createSeamlessPaintedTubeGeo(
        reg,
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.04, -0.14, 0.02), new THREE.Vector3(side * 0.05, -0.26, 0.04)],
        [0.055, 0.048, 0.044],
        [new THREE.Color(furMainHex), new THREE.Color(furMainHex), new THREE.Color(furCreamHex)],
        10,
        12,
      ),
      coatMat,
    );
    arm.add(limb);

    const bracer = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.05, 0.046, 0.11, 14)),
      leatherMat,
    );
    bracer.position.set(side * 0.045, -0.18, 0.03);
    arm.add(bracer);

    const hand = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.045, 14, 12)), creamMat);
    hand.position.set(side * 0.05, -0.27, 0.045);
    arm.add(hand);

    return arm;
  };
  const armL = buildArm(1);
  const armR = buildArm(-1);

  if (isArcher) {
    // Curved Wooden Bow held in left arm
    const bowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06, 0.02, 0.06),
      new THREE.Vector3(0.08, -0.14, 0.16),
      new THREE.Vector3(0.06, -0.28, 0.18),
      new THREE.Vector3(0.08, -0.44, 0.12),
    ]);
    armL.add(new THREE.Mesh(reg.trackGeometry(new THREE.TubeGeometry(bowCurve, 16, 0.016, 8, false)), leatherMat));
    const bowTip = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.028, 10, 10)), goldMat);
    bowTip.position.set(0.06, -0.26, 0.24);
    armL.add(bowTip);
    weaponGlow = bowTip;
  } else if (isSamurai) {
    // Gleaming Steel Katana held in right arm
    const hilt = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 10)), leatherMat);
    hilt.position.set(-0.05, -0.27, 0.08);
    hilt.rotation.x = Math.PI / 2;
    armR.add(hilt);

    const blade = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.016, 0.028, 0.44)), steelMat);
    blade.position.set(-0.05, -0.26, 0.34);
    armR.add(blade);
    weaponGlow = blade;
  } else if (isMystic) {
    // Golden Sun-Ring Mystic Staff held in right arm
    const shaft = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 10)), leatherMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(-0.05, -0.26, 0.14);
    armR.add(shaft);

    const sunRing = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.11, 0.022, 12, 24)), goldMat);
    sunRing.position.set(-0.05, -0.26, 0.56);
    armR.add(sunRing);

    const sunOrb = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.048, 14, 12)),
      reg.trackMaterial(new THREE.MeshBasicMaterial({ color: "#fef08a" })),
    );
    sunOrb.position.set(-0.05, -0.26, 0.56);
    armR.add(sunOrb);
    weaponGlow = sunOrb;
  } else {
    // Knight Hero Sword
    const guard = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.09, 0.022, 0.025)), goldMat);
    guard.position.set(-0.05, -0.27, 0.12);
    armR.add(guard);

    const sword = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.024, 0.032, 0.36)), steelMat);
    sword.position.set(-0.05, -0.27, 0.3);
    armR.add(sword);
    weaponGlow = sword;
  }

  // Articulated Bipedal Legs + Breeches + 3-Toe Fox Paws resting flush on y=0
  const buildBipedLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.095, -0.02, 0);
    bodyPivot.add(leg);

    const thigh = new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.068, 0.13, 8, 14)), pantsMat);
    thigh.position.y = -0.1;
    leg.add(thigh);

    const shin = new THREE.Mesh(
      createSeamlessPaintedTubeGeo(
        reg,
        [new THREE.Vector3(0, -0.18, 0), new THREE.Vector3(0, -0.36, 0.015)],
        [0.052, 0.042],
        [new THREE.Color(furMainHex), new THREE.Color(furMainHex)],
        6,
        12,
      ),
      coatMat,
    );
    leg.add(shin);

    const paw = buildSculptedPaw(reg, isArcher ? leatherMat : coatMat, furCreamHex, 1.05);
    paw.position.set(0, -0.42, 0.02);
    leg.add(paw);

    return leg;
  };
  const legL = buildBipedLeg(1);
  const legR = buildBipedLeg(-1);

  // Smooth Fluffy Tail(s) — Multi-plume Kitsune tail for Samurai
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, -0.02, -0.14);
  if (isSamurai) {
    for (let t = 0; t < 3; t++) {
      const plume = createSmoothBushyTailMesh(reg, coatMat, "#fbe8d2", "#ffffff", 0.92 - t * 0.06, 0.85);
      plume.rotation.y = (t - 1) * 0.34;
      plume.rotation.x = 0.18;
      tailSeg1.add(plume);
    }
  } else {
    tailSeg1.add(createSmoothBushyTailMesh(reg, coatMat, furMainHex, "#fff9f0", 0.98, 1.0));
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
  // High-albedo soft fur map (#f2efeb..#ffffff) so vertex colors NEVER double-darken!
  const neutralFurMaps = createCinemaFurMaps(reg, "#f2efeb", "#ffffff", "#d2c8bd", anisotropy, 2.0);
  const creamMaps = createCinemaFurMaps(reg, "#fff6e8", "#ffffff", "#e5d5bf", anisotropy, 2.0);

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
    rig.headPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.04;
    rig.tailSeg1.rotation.y = Math.sin(elapsed * 3.4 + phase * 0.3) * 0.24;
    rig.earL.rotation.x = 0.08 + Math.sin(elapsed * 2.3) * 0.04;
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
    rig.headPivot.rotation.x = THREE.MathUtils.damp(rig.headPivot.rotation.x, headPitch, 8, dt);
    rig.headPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.04;
    rig.tailSeg1.rotation.y = Math.sin(elapsed * 3.8 + phase * 0.4) * 0.26;
    rig.earL.rotation.x = 0.08 + Math.sin(elapsed * 2.3) * 0.04;
    rig.earR.rotation.x = 0.08 + Math.cos(elapsed * 2.3) * 0.04;
  }

  // Damage flash tint
  const flash = invulnTimer > 0 && Math.floor(invulnTimer * 18) % 2 === 0;
  for (const m of rig.furMaterials) {
    m.emissive.set(flash ? "#ef4444" : "#000000");
    m.emissiveIntensity = flash ? 0.52 : 0;
  }
}

export const animateRealisticExplorerFox3D = animateFoxHero3D;

/** Guardian Fox NPCs using the same smooth non-geometric Fox anatomy */
export function createGuardianFox3D(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  robeHex: string,
  accentHex: string,
  role: "mage" | "samurai" | "archer",
  anisotropy = 4,
): GuardianFox3DRig {
  const root = new THREE.Group();
  const neutralFurMaps = createCinemaFurMaps(reg, "#f2efeb", "#ffffff", "#d2c8bd", anisotropy, 2.0);
  const creamMaps = createCinemaFurMaps(reg, "#fff6e8", "#ffffff", "#e5d5bf", anisotropy, 2.0);
  const coatMat = createFurMat(reg, quality, neutralFurMaps, "#fff0db", 0.82, true);
  const creamMat = createFurMat(reg, quality, creamMaps, "#fff5e5", 0.84, false);

  const robeMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: robeHex, roughness: 0.72 }),
  );
  const accentMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.25,
      roughness: 0.32,
      metalness: 0.65,
    }),
  );

  const shadowMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(1.15, 1.15)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({ map: createSoftShadowTexture(reg), transparent: true, depthWrite: false }),
    ),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;
  root.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.92;
  root.add(bodyPivot);

  const robePts = [
    new THREE.Vector2(0.32, -0.78),
    new THREE.Vector2(0.28, -0.35),
    new THREE.Vector2(0.22, 0.05),
    new THREE.Vector2(0.18, 0.35),
    new THREE.Vector2(0.06, 0.42),
  ];
  const robe = new THREE.Mesh(reg.trackGeometry(new THREE.LatheGeometry(robePts, 20)), robeMat);
  bodyPivot.add(robe);

  const sash = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.22, 0.04, 10, 22)), accentMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.04;
  bodyPivot.add(sash);

  const head = buildExpressiveFoxHeadGroup(reg, quality, coatMat, creamMat, {
    coatTopHex: role === "samurai" ? "#fae8d4" : "#f06f24",
    cheekHex: "#fff7ec",
    blazeHex: "#fff8ed",
    earOuterHex: "#e6611c",
    earTipHex: role === "archer" ? "#1e293b" : "#3a2b24",
    earInnerHex: "#fbdcc8",
    irisHex: role === "mage" ? "#0284c7" : "#d97706",
    browHex: "#7c300f",
    hasCrestMane: role === "samurai",
    earHeight: 0.28,
  });
  head.headPivot.position.set(0, 0.62, 0.02);
  bodyPivot.add(head.headPivot);

  const armL = new THREE.Group();
  armL.position.set(0.24, 0.28, 0);
  armL.add(new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.052, 0.24, 6, 10)), robeMat));
  bodyPivot.add(armL);

  const armR = new THREE.Group();
  armR.position.set(-0.24, 0.28, 0);
  armR.add(new THREE.Mesh(reg.trackGeometry(new THREE.CapsuleGeometry(0.052, 0.24, 6, 10)), robeMat));
  bodyPivot.add(armR);

  let weaponGlow: THREE.Mesh | null = null;
  if (role === "mage") {
    const staff = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 10)), accentMat);
    staff.position.set(-0.08, 0.1, 0.18);
    armR.add(staff);
    weaponGlow = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.09, 12, 10)),
      reg.trackMaterial(new THREE.MeshBasicMaterial({ color: "#38bdf8" })),
    );
    weaponGlow.position.set(-0.08, 0.8, 0.18);
    armR.add(weaponGlow);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.45, -0.2);
  tailPivot.add(createSmoothBushyTailMesh(reg, coatMat, "#ee6820", "#fff9f0", 0.92, 0.96));
  bodyPivot.add(tailPivot);

  const haloMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.RingGeometry(0.6, 0.72, 28)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  haloMesh.rotation.x = -Math.PI / 2;
  haloMesh.position.y = 0.04;
  root.add(haloMesh);

  const markerMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.11, 14, 12)),
    reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#fbbf24",
        emissive: "#f59e0b",
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
    ),
  );
  markerMesh.position.y = 2.45;
  root.add(markerMesh);

  setCastShadows(root);

  return {
    root,
    bodyPivot,
    headPivot: head.headPivot,
    armR,
    armL,
    tailPivot,
    weaponGlow,
    haloMesh,
    markerMesh,
  };
}
