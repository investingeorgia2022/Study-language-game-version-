// Realistic 3D PBR Cinema Stage Engine for WordQuest:
// Replaces all 2D billboards and flat cartoon shapes with true volumetric 3D PBR geometry,
// real-time directional sunlight & shadows, realistic damp mossy/slate/autumn-leaf terrain,
// sculpted 3D ancient trees, boulders, crystals, hinged oak-and-iron chests, rune stone gates,
// articulated 3D Explorer Fox (Lexi), 3D Guardian Fox NPCs, 3D Elementals & 3D Winged Bosses,
// blended seamlessly into distant Cinema 3D horizon panoramas.
import * as THREE from "three";
import {
  getCinemaIslandConfig,
  type CinemaIslandSceneConfig,
  type CinemaVfxMode,
} from "./cinemaAssets";
import {
  animateRealisticExplorerFox3D,
  createGuardianFox3D,
  createRealisticExplorerFox3D,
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
import { groundHeightAt, type Island3DBlueprint } from "./worldData";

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

function createSoftBokehTexture(reg: CinemaDisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.32, "rgba(255,248,220,0.86)");
  grad.addColorStop(0.7, "rgba(255,220,160,0.24)");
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
  grad.addColorStop(0, "rgba(8, 12, 18, 0.72)");
  grad.addColorStop(0.48, "rgba(8, 12, 18, 0.32)");
  grad.addColorStop(1, "rgba(8, 12, 18, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = reg.trackTexture(new THREE.CanvasTexture(canvas));
  return tex;
}

function createSunbeamTexture(reg: CinemaDisposableRegistry, tintHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const horiz = ctx.createLinearGradient(0, 0, 128, 0);
  horiz.addColorStop(0, "rgba(255,255,255,0)");
  horiz.addColorStop(0.35, `${tintHex}38`);
  horiz.addColorStop(0.5, "rgba(255,250,225,0.44)");
  horiz.addColorStop(0.65, `${tintHex}38`);
  horiz.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, 128, 256);

  ctx.globalCompositeOperation = "destination-in";
  const vert = ctx.createLinearGradient(0, 0, 0, 256);
  vert.addColorStop(0, "rgba(255,255,255,0.8)");
  vert.addColorStop(0.72, "rgba(255,255,255,0.34)");
  vert.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return reg.trackTexture(tex);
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

/**
 * Generates high-resolution realistic natural terrain PBR maps (albedo + linear bump + roughness map)
 * per biome: damp dark moss & slate soil (matching reference forest ground), alpine granite & frost,
 * weathered wet coastal sand, dark basalt volcanic rock, or deep twilight marble.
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

  const palette =
    islandId === "dragons_challenge"
      ? { base: "#241b17", mid: "#362720", moss: "#4d2f24", wet: "#140f0d" }
      : islandId === "crystal_mountain"
        ? { base: "#3b4656", mid: "#516075", moss: "#a8c1d9", wet: "#283240" }
        : islandId === "ocean_of_listening"
          ? { base: "#8b7755", mid: "#ab946c", moss: "#6e6147", wet: "#5c4e38" }
          : islandId === "sentence_castle"
            ? { base: "#394238", mid: "#4c5749", moss: "#5c6848", wet: "#262c24" }
            : islandId === "legendary_island"
              ? { base: "#22263c", mid: "#303656", moss: "#3e4666", wet: "#151828" }
              : { base: "#2d5a27", mid: "#3e7035", moss: "#568e4a", wet: "#1e401b" };

  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#7c7c7c";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#c8c8c8"; // ~0.78 roughness baseline
  rCtx.fillRect(0, 0, size, size);

  // Rich organic soil, moss patches & damp specular slate pools (for film-like ground realism)
  for (let i = 0; i < 320; i++) {
    const x = seededRand(i * 3.17) * size;
    const y = seededRand(i * 5.91) * size;
    const rad = 10 + seededRand(i * 7.3) * 32;
    const mode = i % 5;

    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    if (mode === 0) {
      g.addColorStop(0, palette.moss);
      g.addColorStop(1, "rgba(0,0,0,0)");
    } else if (mode === 1) {
      g.addColorStop(0, palette.wet);
      g.addColorStop(1, "rgba(0,0,0,0)");
    } else {
      g.addColorStop(0, palette.mid);
      g.addColorStop(1, "rgba(0,0,0,0)");
    }
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const bv = mode === 1 ? 72 : mode === 0 ? 168 : 132;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.beginPath();
    bCtx.arc(x, y, rad * 0.72, 0, Math.PI * 2);
    bCtx.fill();

    // Wet puddles & damp dark rock areas have low roughness (~0.25) so sunlight glints softly off the path
    const rv = mode === 1 ? 64 : 215;
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.42)`;
    rCtx.beginPath();
    rCtx.arc(x, y, rad * 0.65, 0, Math.PI * 2);
    rCtx.fill();
  }
  ctx.globalAlpha = 1;

  // Fine mineral grit, pine needles & root micro-detail
  for (let i = 0; i < 1600; i++) {
    const x = seededRand(i * 2.11 + 11) * size;
    const y = seededRand(i * 4.47 + 23) * size;
    const sz = 1 + seededRand(i * 8.1) * 2.5;
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.2)";
    ctx.fillRect(x, y, sz, sz);
    const bv = i % 2 === 0 ? 185 : 70;
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, sz, sz);
  }

  const finalize = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = reg.trackTexture(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 9);
    t.anisotropy = anisotropy;
    return t;
  };

  return {
    map: finalize(col, true),
    bumpMap: finalize(bump, false),
    roughnessMap: finalize(rough, false),
  };
}

function createRealisticRockGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.IcosahedronGeometry(radius, 2));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n1 = Math.sin(vx * 2.4 + seed) * Math.cos(vz * 2.1 - seed * 0.7);
    const n2 = Math.sin(vy * 3.8 + seed * 1.4) * 0.14;
    const factor = 0.86 + n1 * 0.22 + n2;
    pos.setXYZ(i, vx * factor, vy * factor * 0.72, vz * factor);
  }
  geo.computeVertexNormals();
  return geo;
}

function createOrganicFoliageClusterGeo(
  reg: CinemaDisposableRegistry,
  radius: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = reg.trackGeometry(new THREE.IcosahedronGeometry(radius, 2));
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const puff = 0.85 + 0.22 * Math.sin(vx * 3.1 + seed) * Math.cos(vy * 2.9 + vz * 2.7);
    pos.setXYZ(i, vx * puff, vy * puff * 0.78, vz * puff);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBeveledFlagstoneGeo(reg: CinemaDisposableRegistry): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const pts: Array<[number, number]> = [
    [-0.46, -0.32],
    [0.08, -0.4],
    [0.48, -0.22],
    [0.54, 0.14],
    [0.24, 0.4],
    [-0.28, 0.35],
    [-0.52, 0.05],
  ];
  shape.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i]![0], pts[i]![1]);
  shape.closePath();

  const geo = reg.trackGeometry(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.045,
      bevelThickness: 0.04,
    }),
  );
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function createGrassClusterGeo(reg: DisposableRegistry): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const blades = 5;
  for (let b = 0; b < blades; b++) {
    const yaw = (b / blades) * Math.PI * 2 + (b % 2) * 0.35;
    const ox = Math.cos(yaw) * 0.06;
    const oz = Math.sin(yaw) * 0.06;
    const h = 0.36 + (b % 3) * 0.12;
    const lean = 0.15 + (b % 2) * 0.08;
    const w0 = 0.048;
    const w1 = 0.024;
    const nx = -Math.sin(yaw);
    const nz = Math.cos(yaw);
    const lx = Math.cos(yaw) * lean;
    const lz = Math.sin(yaw) * lean;
    const base = positions.length / 3;

    positions.push(ox - nx * w0, 0, oz - nz * w0);
    uvs.push(0, 0);
    positions.push(ox + nx * w0, 0, oz + nz * w0);
    uvs.push(1, 0);
    positions.push(ox + lx * 0.45 - nx * w1, h * 0.55, oz + lz * 0.45 - nz * w1);
    uvs.push(0, 0.55);
    positions.push(ox + lx * 0.45 + nx * w1, h * 0.55, oz + lz * 0.45 + nz * w1);
    uvs.push(1, 0.55);
    positions.push(ox + lx, h, oz + lz);
    uvs.push(0.5, 1);

    indices.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geo = reg.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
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

function createFlaredTrunkGeo(
  reg: CinemaDisposableRegistry,
  baseR: number,
  topR: number,
  height: number,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(baseR * 1.55, 0),
    new THREE.Vector2(baseR * 1.15, height * 0.12),
    new THREE.Vector2(baseR * 0.88, height * 0.36),
    new THREE.Vector2((baseR + topR) * 0.52, height * 0.72),
    new THREE.Vector2(topR, height),
  ];
  const geo = reg.trackGeometry(new THREE.LatheGeometry(pts, 14));
  geo.computeVertexNormals();
  return geo;
}

function setCastAndReceive(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((ch) => {
    if ((ch as THREE.Mesh).isMesh) {
      ch.castShadow = cast;
      ch.receiveShadow = receive;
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
  };
  sceneryProps: Array<{
    group: THREE.Group;
    phase: number;
    swayAmp: number;
  }>;
  waterMeshes: Array<{ mesh: THREE.Mesh; texture: THREE.CanvasTexture; isLava: boolean }>;
  bridgeGroups: Map<string, { group: THREE.Group; locked: boolean }>;
  sunbeams: THREE.Mesh[];
  lexiRig: ExplorerFox3DRig;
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
): CinemaWorldHandles {
  const cfg = getCinemaIslandConfig(bp.islandId);
  const aniso = Math.max(1, Math.min(rendererAnisotropy || 4, quality.maxAnisotropy || 4));
  const matReg = asMaterialsDisposableReg(reg);
  const extraTextures: THREE.Texture[] = [];

  // ---- 1. CINEMA 3-POINT OUTDOOR LIGHTING & SOFT SHADOWS ----
  const sunTint =
    bp.islandId === "dragons_challenge"
      ? "#ffaa66"
      : bp.islandId === "crystal_mountain"
        ? "#e0e7ff"
        : bp.islandId === "legendary_island"
          ? "#fde68a"
          : "#fff4d9";

  const hemiSky =
    bp.islandId === "forest_of_words" || bp.islandId === "welcome_island" ? "#7dd3fc" : cfg.skyTop;
  const hemiGround =
    bp.islandId === "crystal_mountain"
      ? "#334155"
      : bp.islandId === "dragons_challenge"
        ? "#451a03"
        : "#1e261f";
  const hemiLight = new THREE.HemisphereLight(hemiSky, hemiGround, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(sunTint, 2.35);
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

  // Atmospheric backlight / rim light (creates crisp fur & edge highlights matching reference!)
  const rimLight = new THREE.DirectionalLight(cfg.rimTint, 1.05);
  rimLight.position.set(-16, 12, -22);
  scene.add(rimLight);

  // ---- 2. FAR HORIZON CINEMA PANORAMA SKY DOME (blended seamlessly with FogExp2) ----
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
    uSunIntensity: { value: cfg.vfxMode === "lava_embers" ? 0.28 : 0.2 },
  };

  const backdropGeom = reg.trackGeometry(new THREE.SphereGeometry(140, 64, 32));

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
        varying vec2 vUv;

        void main() {
          vec2 cropSize = uUvCrop.zw - uUvCrop.xy;
          float uCoord = fract(vUv.x * 2.0 + uParallax.x * 0.012);
          float vCoord = clamp(uUvCrop.y + vUv.y * cropSize.y + uParallax.y * 0.008, uUvCrop.y, uUvCrop.w);
          vec4 texCol = texture2D(uMap, vec2(uCoord, vCoord));
          float shaft = pow(max(0.0, sin(vUv.x * 10.0 + vUv.y * 4.0 - uTime * 0.2)), 5.0);
          vec3 col = texCol.rgb + uRimTint * shaft * uSunIntensity * smoothstep(0.15, 0.85, vUv.y);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const backdropMesh = new THREE.Mesh(backdropGeom, backdropMat);
  backdropMesh.position.set(0, 10, 0);
  scene.add(backdropMesh);

  new THREE.TextureLoader().load(cfg.backdropUrl, (loaded) => {
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.wrapS = THREE.RepeatWrapping;
    loaded.wrapT = THREE.ClampToEdgeWrapping;
    loaded.anisotropy = aniso;
    extraTextures.push(loaded);
    backdropUniforms.uMap.value = loaded;
  });

  // ---- 3. REALISTIC SCULPTED 3D TERRAIN + CLIFF SKIRT + WATER/LAVA CHANNELS ----
  const terrainRadius = bp.radius + 3.5;
  const terrainSize = terrainRadius * 2.1;
  const terrainSegs = quality.tier === "eco" ? 56 : 84;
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
    bp.islandId === "crystal_mountain" ? "#1e293b" : bp.islandId === "dragons_challenge" ? "#2a0a06" : "#1a2e1c",
  );
  const cPlain = new THREE.Color(
    bp.islandId === "crystal_mountain" ? "#475569" : bp.islandId === "dragons_challenge" ? "#7c2d12" : "#3f6212",
  );
  const cPeak = new THREE.Color(
    bp.islandId === "crystal_mountain" ? "#cbd5e1" : bp.islandId === "dragons_challenge" ? "#ea580c" : "#65a30d",
  );
  const cCliff = new THREE.Color(
    bp.islandId === "crystal_mountain" ? "#334155" : bp.islandId === "dragons_challenge" ? "#451a03" : "#334155",
  );

  for (let i = 0; i < tPos.count; i++) {
    const y = tPos.getY(i);
    const ny = tNorms.getY(i);
    const slopeFactor = THREE.MathUtils.clamp((ny - 0.65) / 0.35, 0, 1);
    const heightP = THREE.MathUtils.clamp((y + 1) / 4.5, 0, 1);
    vColor.copy(cValley).lerp(cPlain, heightP * 0.85);
    if (heightP > 0.6) {
      vColor.lerp(cPeak, (heightP - 0.6) / 0.4);
    }
    vColor.lerp(cCliff, (1.0 - slopeFactor) * 0.85);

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
      bumpScale: 0.12,
      roughnessMap: groundPBR.roughnessMap,
      roughness: 0.82,
      metalness: 0.05,
      vertexColors: true,
    }),
  );
  const groundMesh = new THREE.Mesh(terrainGeom, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Rocky cliff under-island crust so floating islands feel solid and grounded in 3D
  const cliffMaps = makeCobblestoneTextures(matReg, aniso, bp.palette.cliffStone);
  const cliffMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: cliffMaps.map,
      bumpMap: cliffMaps.bumpMap,
      bumpScale: 0.14,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );
  const cliffBase = new THREE.Mesh(
    reg.trackGeometry(new THREE.CylinderGeometry(bp.radius + 1.2, bp.radius * 0.45, 9.5, 28, 2)),
    cliffMat,
  );
  cliffBase.position.y = -5.2;
  cliffBase.receiveShadow = true;
  scene.add(cliffBase);

  // Realistic Water / Lava Rivers with animated ripples & wet specular sheen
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
        emissiveIntensity: isLava ? 1.15 : 0.42,
        roughness: isLava ? 0.35 : 0.06,
        metalness: isLava ? 0.08 : 0.45,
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

  // 3D Cascading Waterfalls plunging off island cliffs into the clouds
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
        emissiveIntensity: wf.isLava ? 1.25 : 0.68,
        roughness: 0.12,
        metalness: 0.15,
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

    const splashRing = new THREE.Mesh(
      reg.trackGeometry(new THREE.RingGeometry(wf.width * 0.4, wf.width * 1.15, 24)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: wf.isLava ? "#fdba74" : "#bae6fd",
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(wf.x, -wf.height * 0.92, wf.z);
    scene.add(splashRing);
  }

  // ---- 4. REALISTIC 3D STONE PATHWAY, BRIDGES & INSTANCED AUTUMN LEAVES + GRASS + PEBBLES ----
  const stoneTex = makeCobblestoneTextures(matReg, aniso, "#5b6068");
  const stoneMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.84,
      metalness: 0.05,
    }),
  );
  const woodMaps = makeWoodPlankTextures(matReg, aniso);
  const woodMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.05,
      roughness: 0.8,
      metalness: 0.04,
    }),
  );

  // Beveled mossy stepping flagstones along main trail (z = +18 to z = -20)
  const flagGeo = createBeveledFlagstoneGeo(reg);
  const flagCount = 26;
  const flagInst = new THREE.InstancedMesh(flagGeo, stoneMat, flagCount);
  flagInst.receiveShadow = true;
  flagInst.castShadow = true;
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < flagCount; i++) {
    const fz = 17.5 - i * 1.48;
    const fx = Math.sin(i * 0.85) * 0.72;
    const gy = groundHeightAt(bp.islandId, fx, fz, new Set());
    dummy.position.set(fx, Math.max(0.03, gy + 0.025), fz);
    dummy.rotation.set(0, (seededRand(i * 4.7) - 0.5) * 0.6, 0);
    const scF = 0.85 + seededRand(i * 6.3) * 0.55;
    dummy.scale.set(scF, 0.85, scF * 0.9);
    dummy.updateMatrix();
    flagInst.setMatrixAt(i, dummy.matrix);
    tmpColor.set("#94a3b8").lerp(new THREE.Color("#6b7c68"), seededRand(i * 9.1) * 0.45);
    flagInst.setColorAt(i, tmpColor);
  }
  flagInst.instanceMatrix.needsUpdate = true;
  if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
  scene.add(flagInst);

  // 3D Bridges across waterways
  const bridgeGroups: CinemaWorldHandles["bridgeGroups"] = new Map();
  for (const br of bp.bridges) {
    const bGroup = new THREE.Group();
    const bw = br.axis === "z" ? br.width : br.length;
    const bd = br.axis === "z" ? br.length : br.width;
    const deck = new THREE.Mesh(
      reg.trackGeometry(new THREE.BoxGeometry(bw, 0.24, bd)),
      br.requiresUnlock ? stoneMat : woodMat,
    );
    deck.position.set(br.x, 0.34, br.z);
    deck.castShadow = true;
    deck.receiveShadow = true;
    bGroup.add(deck);

    // Side posts / parapet stones
    for (const side of [-1, 1] as const) {
      const rail = new THREE.Mesh(
        reg.trackGeometry(
          new THREE.BoxGeometry(br.axis === "z" ? 0.18 : bd, 0.42, br.axis === "z" ? bd : 0.18),
        ),
        stoneMat,
      );
      rail.position.set(
        br.x + (br.axis === "z" ? side * (bw * 0.46) : 0),
        0.58,
        br.z + (br.axis === "z" ? 0 : side * (bd * 0.46)),
      );
      rail.castShadow = true;
      bGroup.add(rail);
    }
    scene.add(bGroup);
    bridgeGroups.set(br.id, { group: bGroup, locked: Boolean(br.requiresUnlock) });
  }

  // Scattered 3D Fallen Autumn Leaves & Natural River Stones on Terrain (from reference ground!)
  const leafCount = Math.round(140 * quality.foliageMultiplier);
  if (leafCount > 0) {
    const leafGeo = createFallenLeafGeo(reg);
    const leafMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.72,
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
        dummy.position.set(lx, gy + 0.02, lz);
        dummy.rotation.set(0, seededRand(i * 5.1) * Math.PI * 2, 0);
        dummy.scale.setScalar(0.85 + seededRand(i * 11.7) * 0.9);
      }
      dummy.updateMatrix();
      leafInst.setMatrixAt(i, dummy.matrix);
      const leafPalette =
        bp.islandId === "crystal_mountain"
          ? ["#cbd5e1", "#93c5fd", "#a5b4fc"]
          : bp.islandId === "dragons_challenge"
            ? ["#451a03", "#7c2d12", "#292524"]
            : ["#b45309", "#92400e", "#d97706", "#78350f"];
      tmpColor.set(leafPalette[i % leafPalette.length]!);
      leafInst.setColorAt(i, tmpColor);
    }
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    scene.add(leafInst);
  }

  // Instanced Realistic Grass / Fern Tufts
  const grassCount = Math.round(220 * quality.foliageMultiplier);
  if (grassCount > 0 && bp.islandId !== "dragons_challenge") {
    const grassGeo = createGrassClusterGeo(matReg);
    const grassMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    grassInst.receiveShadow = true;
    for (let i = 0; i < grassCount; i++) {
      const ang = seededRand(i * 8.17) * Math.PI * 2;
      const rad = 2.6 + Math.sqrt(seededRand(i * 4.33)) * (bp.radius - 2.2);
      const gx = Math.cos(ang) * rad;
      const gz = Math.sin(ang) * rad;
      const gy = groundHeightAt(bp.islandId, gx, gz, new Set());
      if (gy < 0 || Math.abs(gx) < 1.9) {
        dummy.position.set(0, -99, 0);
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(0, seededRand(i * 2.9) * Math.PI * 2, 0);
        const gs = 0.8 + seededRand(i * 9.3) * 0.75;
        dummy.scale.set(gs, gs, gs);
      }
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
      tmpColor.set(bp.islandId === "crystal_mountain" ? "#475569" : "#2f5233").lerp(
        new THREE.Color(bp.islandId === "ocean_of_listening" ? "#5f7a47" : "#4a6b3b"),
        seededRand(i * 3.7),
      );
      grassInst.setColorAt(i, tmpColor);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    scene.add(grassInst);
  }

  // ---- 5. REALISTIC 3D VOLUMETRIC SCENERY PROPS (Ancient Trees, Mossy Boulders, Crystals, Ruins) ----
  const barkMaps = makeBarkTextures(matReg, aniso, "#3f2a1d", "#24160e");
  const barkMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: barkMaps.map,
      bumpMap: barkMaps.bumpMap,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const darkFoliageMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: bp.islandId === "legendary_island" ? "#3b2c5c" : "#233d28",
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const pineFoliageMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: bp.islandId === "crystal_mountain" ? "#3b5258" : "#1d3b32",
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const mossyRockMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.1,
      color: "#6b766c",
      roughness: 0.92,
      metalness: 0.04,
    }),
  );
  const crystalMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#a855f7",
          emissive: "#6b21a8",
          emissiveIntensity: 0.45,
          roughness: 0.12,
          metalness: 0.1,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          transparent: true,
          opacity: 0.88,
        })
      : new THREE.MeshStandardMaterial({
          color: "#a855f7",
          emissive: "#6b21a8",
          emissiveIntensity: 0.45,
          roughness: 0.16,
          metalness: 0.15,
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

  // ---- 5A. CINEMATIC INTERACTIVE STAGE FEATURES (MATCHING REFERENCE POSTER) ----
  // 1. The Grand Ancient Rune Portal Arch at the road's destination (Picture 17)
  const portalArchGroup = new THREE.Group();
  const portalZ = -20.5;
  const portalGy = groundHeightAt(bp.islandId, 0, portalZ, new Set());
  portalArchGroup.position.set(0, portalGy, portalZ);

  // Carved stone portal pillars & lintel
  const archPillarGeo = reg.trackGeometry(new THREE.CylinderGeometry(0.55, 0.72, 5.8, 8));
  for (const pSide of [-1, 1] as const) {
    const archPillar = new THREE.Mesh(archPillarGeo, stoneMat);
    archPillar.position.set(pSide * 2.8, 2.9, 0);
    archPillar.castShadow = true;
    portalArchGroup.add(archPillar);

    const pillarCap = new THREE.Mesh(
      reg.trackGeometry(new THREE.BoxGeometry(1.4, 0.35, 1.4)),
      stoneMat,
    );
    pillarCap.position.set(pSide * 2.8, 5.8, 0);
    portalArchGroup.add(pillarCap);
  }

  const archLintel = new THREE.Mesh(
    reg.trackGeometry(new THREE.BoxGeometry(6.6, 0.7, 1.2)),
    stoneMat,
  );
  archLintel.position.set(0, 6.2, 0);
  archLintel.castShadow = true;
  portalArchGroup.add(archLintel);

  // Swirling Celestial Cosmic Vortex inside portal
  const portalCoreMat = reg.trackMaterial(
    new THREE.MeshBasicMaterial({
      color: bp.islandId === "dragons_challenge" ? "#ea580c" : "#38bdf8",
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  const portalEnergyCurtain = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(4.4, 5.2)),
    portalCoreMat,
  );
  portalEnergyCurtain.position.set(0, 2.9, 0);
  portalArchGroup.add(portalEnergyCurtain);

  const portalPointLight = new THREE.PointLight(
    bp.islandId === "dragons_challenge" ? "#ff7820" : "#38bdf8",
    1.8,
    14,
  );
  portalPointLight.position.set(0, 3.2, 1.2);
  portalArchGroup.add(portalPointLight);

  scene.add(portalArchGroup);

  // 2. Glowing Crystal Clusters & Point Lights lining the path (Pictures 5, 7, 12, 13, 17)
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

    const cMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: cData.col,
        emissive: cData.emissive,
        emissiveIntensity: 0.95,
        roughness: 0.15,
        metalness: 0.2,
      }),
    );
    for (let s = 0; s < 4; s++) {
      const sH = 1.4 + (s % 3) * 0.6;
      const shard = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0, 0.22, sH, 6)),
        cMat,
      );
      shard.position.set(Math.cos(s * 1.6) * 0.35, sH * 0.5, Math.sin(s * 1.6) * 0.35);
      shard.rotation.z = Math.cos(s * 1.6) * 0.2;
      shard.rotation.x = Math.sin(s * 1.6) * 0.2;
      cGroup.add(shard);
    }
    const cLight = new THREE.PointLight(cData.col, 0.9, 7);
    cLight.position.set(0, 1.2, 0);
    cGroup.add(cLight);
    scene.add(cGroup);
  }

  // 3. Floating Golden Treasure Coins spinning along the path (Picture 17)
  const coinMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#facc15",
      emissive: "#ca8a04",
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );
  const coinGeo = reg.trackGeometry(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16));
  coinGeo.rotateX(Math.PI / 2);
  const coinSpans = [13.5, 6.0, -2.5, -10.5];
  for (let cni = 0; cni < coinSpans.length; cni++) {
    const cz = coinSpans[cni]!;
    const cgy = groundHeightAt(bp.islandId, 0, cz, new Set());
    const coinGroup = new THREE.Group();
    coinGroup.position.set(0, cgy + 0.75, cz);

    const coinMesh = new THREE.Mesh(coinGeo, coinMat);
    coinGroup.add(coinMesh);

    // Glowing halo ring around coin
    const coinHalo = new THREE.Mesh(
      reg.trackGeometry(new THREE.RingGeometry(0.38, 0.52, 16)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: "#fef08a",
          transparent: true,
          opacity: 0.6,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    coinGroup.add(coinHalo);

    scene.add(coinGroup);
    sceneryProps.push({
      group: coinGroup,
      phase: cni * 1.5,
      swayAmp: 0.08,
    });
  }

  // ---- 5B. 3D CELESTIAL TWIN MOONS (CINEMATIC SKY BODIES MATCHING REFERENCES) ----
  const moonGroup = new THREE.Group();
  const mainMoon = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(12, 32, 24)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: cfg.vfxMode === "lava_embers" ? "#fed7aa" : "#e0e7ff",
      }),
    ),
  );
  mainMoon.position.set(-48, 62, -92);
  moonGroup.add(mainMoon);

  const moonHalo = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(36, 36)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: createSoftBokehTexture(reg),
        color: cfg.rimTint,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  moonHalo.position.set(-48, 62, -91.5);
  moonGroup.add(moonHalo);

  const subMoon = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(5.2, 24, 18)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: cfg.vfxMode === "lava_embers" ? "#f97316" : "#c7d2fe",
      }),
    ),
  );
  subMoon.position.set(-24, 48, -102);
  moonGroup.add(subMoon);
  scene.add(moonGroup);

  // ---- 5C. PROCEDURAL MULTI-PART SCULPTED OBSTACLES & STRUCTURES ----
  bp.obstacles.forEach((obs, idx) => {
    const gy = groundHeightAt(bp.islandId, obs.x, obs.z, new Set());
    const g = new THREE.Group();
    g.position.set(obs.x, gy, obs.z);
    const scMul = obs.scale ?? 1;

    // Soft grounding contact shadow so props sit firmly on terrain
    const contactShadow = new THREE.Mesh(
      reg.trackGeometry(new THREE.PlaneGeometry(obs.radius * 2.8 * scMul, obs.radius * 2.8 * scMul)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          map: createSoftContactShadowTex(reg),
          transparent: true,
          opacity: 0.54,
          depthWrite: false,
        }),
      ),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    g.add(contactShadow);

    if (obs.kind === "tree" || obs.kind === "pine") {
      const trunkH = Math.max(2.6, obs.height * 0.75 * scMul);
      const trunk = new THREE.Mesh(
        createFlaredTrunkGeo(reg, obs.radius * 0.34, obs.radius * 0.16, trunkH),
        barkMat,
      );
      g.add(trunk);

      // Organic root spurs spreading onto ground
      for (let r = 0; r < 3; r++) {
        const rAng = (r / 3) * Math.PI * 2 + idx * 0.7;
        const rootSpur = new THREE.Mesh(
          reg.trackGeometry(new THREE.ConeGeometry(obs.radius * 0.16, obs.radius * 0.75, 5)),
          barkMat,
        );
        rootSpur.rotation.x = Math.PI * 0.42;
        rootSpur.rotation.y = rAng;
        rootSpur.position.set(Math.cos(rAng) * obs.radius * 0.28, 0.08, Math.sin(rAng) * obs.radius * 0.28);
        g.add(rootSpur);
      }

      const canopyMat = obs.kind === "pine" ? pineFoliageMat : darkFoliageMat;
      const clusterCount = obs.kind === "pine" ? 4 : 5;
      for (let c = 0; c < clusterCount; c++) {
        const ang = (c / clusterCount) * Math.PI * 2 + idx;
        const rad = (obs.kind === "pine" ? 1.6 - c * 0.32 : 1.15) * scMul;
        const cl = new THREE.Mesh(createOrganicFoliageClusterGeo(reg, rad, idx * 3 + c), canopyMat);
        if (obs.kind === "pine") {
          cl.position.set(0, trunkH * 0.5 + c * 0.88 * scMul, 0);
        } else {
          cl.position.set(
            c === 0 ? 0 : Math.cos(ang) * 0.78 * scMul,
            trunkH * 0.84 + (c === 0 ? 0.65 : (c % 2) * 0.22) * scMul,
            c === 0 ? 0 : Math.sin(ang) * 0.78 * scMul,
          );
        }
        g.add(cl);
      }
    } else if (obs.kind === "rock") {
      const rock = new THREE.Mesh(createRealisticRockGeo(reg, obs.radius * 1.18 * scMul, idx * 4.1), mossyRockMat);
      rock.position.y = obs.radius * 0.45 * scMul;
      rock.rotation.y = idx * 1.1;
      g.add(rock);
      // Small companion pebble next to rock
      const pebble = new THREE.Mesh(createRealisticRockGeo(reg, obs.radius * 0.45 * scMul, idx * 2.3), mossyRockMat);
      pebble.position.set(obs.radius * 0.85 * scMul, obs.radius * 0.18 * scMul, obs.radius * 0.45 * scMul);
      g.add(pebble);
    } else if (obs.kind === "crystal_pillar") {
      // Sculpted multi-spire crystalline geode with glowing bloom
      const mainH = obs.height * scMul;
      const centerCrystal = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0, obs.radius * 0.48, mainH, 6)),
        crystalMat,
      );
      centerCrystal.position.y = mainH * 0.5;
      g.add(centerCrystal);

      // Surrounding satellite crystal shards
      const shardCount = 5;
      for (let s = 0; s < shardCount; s++) {
        const sAng = (s / shardCount) * Math.PI * 2 + idx;
        const sH = mainH * (0.45 + (s % 3) * 0.18);
        const sRad = obs.radius * (0.24 - (s % 2) * 0.06);
        const shard = new THREE.Mesh(
          reg.trackGeometry(new THREE.CylinderGeometry(0, sRad, sH, 6)),
          crystalMat,
        );
        const distOut = obs.radius * 0.55;
        shard.position.set(Math.cos(sAng) * distOut, sH * 0.48, Math.sin(sAng) * distOut);
        shard.rotation.z = Math.cos(sAng) * 0.28;
        shard.rotation.x = Math.sin(sAng) * 0.28;
        g.add(shard);
      }
    } else if (obs.kind === "mushroom") {
      const stemH = obs.height * 0.65 * scMul;
      const stem = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(obs.radius * 0.22, obs.radius * 0.34, stemH, 12)),
        reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#e7dfd3", roughness: 0.86 })),
      );
      stem.position.y = stemH * 0.5;
      g.add(stem);
      const cap = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(obs.radius * 0.95, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
        reg.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: idx % 2 === 0 ? "#8c2d3b" : "#5e3c6b",
            roughness: 0.68,
            emissive: idx % 2 === 0 ? "#450a0a" : "#3b0764",
            emissiveIntensity: 0.42,
          }),
        ),
      );
      cap.position.y = stemH * 0.88;
      g.add(cap);
    } else {
      // Multi-part sculpted stone tower / ruins
      const h = obs.height * scMul;
      const baseR = obs.radius * 0.92;
      const baseKeep = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(baseR * 0.9, baseR * 1.15, h, 8)),
        stoneMat,
      );
      baseKeep.position.y = h * 0.5;
      g.add(baseKeep);

      // Glowing arched castle window
      const winMesh = new THREE.Mesh(
        reg.trackGeometry(new THREE.BoxGeometry(baseR * 0.35, baseR * 0.65, baseR * 0.1)),
        reg.trackMaterial(
          new THREE.MeshBasicMaterial({ color: "#fef08a" }),
        ),
      );
      winMesh.position.set(0, h * 0.62, baseR * 0.92);
      g.add(winMesh);

      // Stone corbels / parapet overhang
      const parapet = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(baseR * 1.18, baseR * 0.98, h * 0.18, 8)),
        stoneMat,
      );
      parapet.position.y = h + h * 0.08;
      g.add(parapet);

      // Roof with peak finial
      if (obs.kind === "castle_tower") {
        const roof = new THREE.Mesh(
          reg.trackGeometry(new THREE.ConeGeometry(baseR * 1.25, h * 0.55, 8)),
          roofMat,
        );
        roof.position.y = h + h * 0.36;
        g.add(roof);

        const finial = new THREE.Mesh(
          reg.trackGeometry(new THREE.SphereGeometry(baseR * 0.18, 8, 8)),
          reg.trackMaterial(new THREE.MeshStandardMaterial({ color: "#eab308", metalness: 0.85, roughness: 0.25 })),
        );
        finial.position.y = h + h * 0.66;
        g.add(finial);
      }
    }

    setCastAndReceive(g, true, true);
    scene.add(g);
    sceneryProps.push({
      group: g,
      phase: idx * 1.37,
      swayAmp: obs.kind === "tree" || obs.kind === "pine" ? 0.015 : 0,
    });
  });

  // ---- 6. VOLUMETRIC FOREST SUNBEAMS ----
  const sunbeams: THREE.Mesh[] = [];
  if (quality.enableGodRays) {
    const beamTex = createSunbeamTexture(reg, cfg.rimTint);
    for (let i = 0; i < 4; i++) {
      const bm = new THREE.Mesh(
        reg.trackGeometry(new THREE.PlaneGeometry(5.5, 22)),
        reg.trackMaterial(
          new THREE.MeshBasicMaterial({
            map: beamTex,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        ),
      );
      bm.position.set(-14 + i * 9.5, 11, -8 + (i % 2) * 6);
      bm.renderOrder = 11;
      scene.add(bm);
      sunbeams.push(bm);
    }
  }

  // ---- 7. HERO LEXI: REAL 3D QUADRUPED EXPLORER FOX ----
  const lexiRig = createRealisticExplorerFox3D(reg, quality, aniso);
  lexiRig.root.position.set(bp.spawn.x, groundHeightAt(bp.islandId, bp.spawn.x, bp.spawn.z, new Set()), bp.spawn.z);
  lexiRig.root.rotation.y = Math.PI;
  scene.add(lexiRig.root);

  // ---- 8. REAL 3D COLLECTIBLES (Extruded Gold Coins, Faceted Crystals, Forged Brass Keys) ----
  const goldMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#f5b82e",
      emissive: "#78350f",
      emissiveIntensity: 0.25,
      roughness: 0.2,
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
      const shard = new THREE.Mesh(reg.trackGeometry(new THREE.OctahedronGeometry(0.36, 0)), crystalMat);
      shard.scale.set(0.75, 1.35, 0.75);
      cg.add(shard);
    } else {
      const bow = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.18, 0.045, 8, 16)), goldMat);
      bow.position.y = 0.22;
      cg.add(bow);
      const shaft = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.036, 0.036, 0.45, 10)), goldMat);
      shaft.position.y = -0.14;
      cg.add(shaft);
      const tooth = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.14, 0.1, 0.05)), goldMat);
      tooth.position.set(0.08, -0.28, 0);
      cg.add(tooth);
    }

    setCastAndReceive(cg, true, false);
    scene.add(cg);
    collectibleSprites.set(col.id, { group: cg, baseY, spinSpeed: col.kind === "crystal" ? 1.8 : 2.4 });
  }

  // ---- 9. REAL 3D OAK-AND-IRON TREASURE CHESTS ----
  const ironMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#333942", roughness: 0.42, metalness: 0.78 }),
  );
  const chestActors: CinemaWorldHandles["chestActors"] = new Map();
  for (const ch of bp.chests) {
    const gy = groundHeightAt(bp.islandId, ch.x, ch.z, new Set());
    const root = new THREE.Group();
    root.position.set(ch.x, gy, ch.z);

    const baseBox = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(1.42, 0.68, 0.92)), woodMat);
    baseBox.position.y = 0.34;
    root.add(baseBox);

    for (const sx of [-0.54, 0.54] as const) {
      const band = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.1, 0.7, 0.96)), ironMat);
      band.position.set(sx, 0.35, 0);
      root.add(band);
    }

    const clasp = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.22, 0.26, 0.1)), goldMat);
    clasp.position.set(0, 0.58, 0.48);
    root.add(clasp);

    // Articulated Hinged Lid Pivot at back top edge
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.68, -0.45);
    const lidMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.46, 0.46, 1.42, 14, 1, false, 0, Math.PI)),
      woodMat,
    );
    lidMesh.rotation.z = Math.PI / 2;
    lidMesh.position.set(0, 0, 0.45);
    lidPivot.add(lidMesh);
    root.add(lidPivot);

    const innerGlow = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.32, 10, 10)),
      reg.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: "#fef08a",
          emissive: "#fbbf24",
          emissiveIntensity: 1.6,
        }),
      ),
    );
    innerGlow.position.set(0, 0.62, 0);
    innerGlow.visible = false;
    root.add(innerGlow);

    const beamMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.75, 0.35, 3.6, 14, 1, true)),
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
    beamMesh.position.y = 2.1;
    root.add(beamMesh);

    setCastAndReceive(root, true, true);
    scene.add(root);
    chestActors.set(ch.id, { root, lidPivot, beamMesh, innerGlow, openAmount: 0 });
  }

  // ---- 10. REAL 3D CARVED STONE RUNE GATES ----
  const gateActors: CinemaWorldHandles["gateActors"] = new Map();
  for (const g of bp.gates) {
    const gy = groundHeightAt(bp.islandId, g.x, g.z, new Set());
    const root = new THREE.Group();
    root.position.set(g.x, gy, g.z);
    if (g.axis === "x") root.rotation.y = Math.PI / 2;

    const span = Math.max(2.6, g.width * 0.55);
    for (const side of [-1, 1] as const) {
      const pillar = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.76, 3.2, 0.86)), stoneMat);
      pillar.position.set(side * (span * 0.5), 1.6, 0);
      root.add(pillar);
    }
    const lintel = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(span + 1.1, 0.72, 0.96)), stoneMat);
    lintel.position.set(0, 3.35, 0);
    root.add(lintel);

    const keystoneMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#fbbf24",
        emissive: "#f59e0b",
        emissiveIntensity: 1.2,
        roughness: 0.25,
      }),
    );
    const keystone = new THREE.Mesh(reg.trackGeometry(new THREE.OctahedronGeometry(0.32, 0)), keystoneMat);
    keystone.position.set(0, 3.35, 0.45);
    root.add(keystone);

    const barrierMesh = new THREE.Mesh(
      reg.trackGeometry(new THREE.PlaneGeometry(span - 0.5, 2.9)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: "#fbbf24",
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
    barrierMesh.position.set(0, 1.5, 0);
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

  // ---- 12. REAL 3D ELEMENTAL CREATURES (Enemies) ----
  const enemyActors: CinemaWorldHandles["enemyActors"] = new Map();
  for (const en of bp.enemies) {
    const gy = groundHeightAt(bp.islandId, en.x, en.z, new Set());
    const root = new THREE.Group();
    root.position.set(en.x, gy, en.z);

    const coreMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: en.color || "#7c3aed",
        emissive: en.color || "#5b21b6",
        emissiveIntensity: 0.55,
        roughness: 0.32,
        metalness: 0.25,
      }),
    );
    const coreMesh = new THREE.Mesh(
      reg.trackGeometry(
        en.kind === "crab"
          ? new THREE.DodecahedronGeometry(0.55, 0)
          : new THREE.IcosahedronGeometry(0.48, 1),
      ),
      coreMat,
    );
    coreMesh.position.y = 0.72;
    root.add(coreMesh);

    // Expressive glowing eyes on 3D creature
    const eyeMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#fef08a", emissive: "#fde047", emissiveIntensity: 1.4 }),
    );
    for (const sx of [-0.18, 0.18] as const) {
      const eye = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.08, 8, 8)), eyeMat);
      eye.position.set(sx, 0.78, 0.42);
      root.add(eye);
    }

    const ringGroup = new THREE.Group();
    ringGroup.position.y = 0.75;
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2;
      const shard = new THREE.Mesh(reg.trackGeometry(new THREE.OctahedronGeometry(0.14, 0)), stoneMat);
      shard.position.set(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78);
      ringGroup.add(shard);
    }
    root.add(ringGroup);

    setCastAndReceive(root, true, true);
    scene.add(root);
    enemyActors.set(en.id, { root, coreMesh, ringGroup, coreMat, kind: en.kind });
  }

  // ---- 13. REAL 3D ARTICULATED DRAGON / TITAN BOSS ----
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
        emissiveIntensity: 0.32,
        roughness: 0.56,
        metalness: 0.25,
      }),
    );
    const hornMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({ color: "#fbbf24", roughness: 0.35, metalness: 0.65 }),
    );
    const wingMat = reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: isDragon ? "#b91c1c" : "#6366f1",
        emissive: isDragon ? "#ea580c" : "#818cf8",
        emissiveIntensity: 0.28,
        roughness: 0.6,
        side: THREE.DoubleSide,
      }),
    );

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 2.1;
    root.add(bodyPivot);

    const torso = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(1.2, 20, 16)), bodyMat);
    torso.scale.set(1.05, 1.25, 1.4);
    bodyPivot.add(torso);

    // Layered chest armor plates
    const chestPlate = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.65, 0.85, 1.2, 6)),
      hornMat,
    );
    chestPlate.position.set(0, -0.1, 0.75);
    chestPlate.rotation.x = 0.35;
    bodyPivot.add(chestPlate);

    // Dorsal spinal ridge crests along dragon back
    for (let sp = 0; sp < 5; sp++) {
      const spine = new THREE.Mesh(
        reg.trackGeometry(new THREE.ConeGeometry(0.12, 0.45 - sp * 0.05, 5)),
        hornMat,
      );
      spine.position.set(0, 0.75 + (sp % 2) * 0.08, -0.4 + sp * 0.35);
      spine.rotation.x = -0.25;
      bodyPivot.add(spine);
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.35, 1.05);
    bodyPivot.add(headPivot);

    const skull = new THREE.Mesh(reg.trackGeometry(new THREE.DodecahedronGeometry(0.72, 0)), bodyMat);
    skull.scale.set(0.95, 0.82, 1.25);
    headPivot.add(skull);

    // Dragon snout & lower jaw
    const snout = new THREE.Mesh(
      reg.trackGeometry(new THREE.BoxGeometry(0.52, 0.35, 0.78)),
      bodyMat,
    );
    snout.position.set(0, -0.08, 0.72);
    headPivot.add(snout);

    // Inner molten maw glow (glows during telegraph and attacks!)
    const mawGlow = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.18, 8, 8)),
      reg.trackMaterial(
        new THREE.MeshBasicMaterial({ color: isDragon ? "#ffedd5" : "#c7d2fe" }),
      ),
    );
    mawGlow.position.set(0, -0.05, 0.75);
    headPivot.add(mawGlow);

    for (const side of [-1, 1] as const) {
      // Primary sweeping horns
      const horn = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.15, 1.15, 8)), hornMat);
      horn.position.set(side * 0.42, 0.62, -0.22);
      horn.rotation.z = side * -0.45;
      horn.rotation.x = -0.42;
      headPivot.add(horn);

      // Secondary cheek spikes
      const cheekSpike = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.09, 0.45, 6)), hornMat);
      cheekSpike.position.set(side * 0.48, 0.12, 0.15);
      cheekSpike.rotation.z = side * -0.7;
      headPivot.add(cheekSpike);

      // Piercing dragon slit eyes
      const eye = new THREE.Mesh(
        reg.trackGeometry(new THREE.SphereGeometry(0.11, 8, 8)),
        reg.trackMaterial(
          new THREE.MeshStandardMaterial({ color: "#fef08a", emissive: isDragon ? "#f97316" : "#6366f1", emissiveIntensity: 2.5 }),
        ),
      );
      eye.position.set(side * 0.32, 0.18, 0.62);
      headPivot.add(eye);
    }

    const buildWing = (side: -1 | 1): THREE.Group => {
      const w = new THREE.Group();
      w.position.set(side * 0.95, 0.65, -0.25);

      // Main wing arm strut
      const armStrut = new THREE.Mesh(
        reg.trackGeometry(new THREE.CylinderGeometry(0.08, 0.12, 2.8, 6)),
        bodyMat,
      );
      armStrut.position.set(side * 1.35, 0.55, 0);
      armStrut.rotation.z = side * -0.75;
      w.add(armStrut);

      // Wing membrane shape
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.lineTo(side * 2.8, 1.35);
      wingShape.lineTo(side * 2.5, -0.95);
      wingShape.lineTo(side * 1.6, -0.65);
      wingShape.lineTo(side * 0.8, -0.85);
      wingShape.closePath();
      const wMesh = new THREE.Mesh(reg.trackGeometry(new THREE.ShapeGeometry(wingShape)), wingMat);
      w.add(wMesh);
      bodyPivot.add(w);
      return w;
    };
    const wingL = buildWing(1);
    const wingR = buildWing(-1);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.55, -1.2);
    const tail = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.42, 2.6, 10)), bodyMat);
    tail.rotation.x = -Math.PI * 0.45;
    tail.position.z = -1.1;
    tailPivot.add(tail);

    // Spiked tail mace tip
    const tailSpike = new THREE.Mesh(
      reg.trackGeometry(new THREE.OctahedronGeometry(0.32, 0)),
      hornMat,
    );
    tailSpike.position.set(0, 0, -2.35);
    tailPivot.add(tailSpike);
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
    stoneMat,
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
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  );
  portalVortex.position.y = 2.4;
  portalGroup.add(portalVortex);
  scene.add(portalGroup);

  // ---- 15. ATMOSPHERIC VFX PARTICLES & INTERACTION BURST SYSTEM ----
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
        size: cfg.vfxMode === "lava_embers" ? 0.55 : 0.44,
        transparent: true,
        opacity: 0.78,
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
        size: 0.6,
        transparent: true,
        opacity: 0.9,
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

  return {
    config: cfg,
    keyLight,
    backdropMesh,
    backdropUniforms,
    sceneryProps,
    waterMeshes,
    bridgeGroups,
    sunbeams,
    lexiRig,
    collectibleSprites,
    chestActors,
    gateActors,
    npcActors,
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
  animateRealisticExplorerFox3D(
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
