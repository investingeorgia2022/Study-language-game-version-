// True 3D PBR Articulated Cinema Characters for WordQuest:
// 1. Quadruped Explorer Fox (Lexi) modeled after the reference cinema aesthetic:
//    slender burnt-orange coat with PBR fur strands & sheen, white facial blaze & fluffy cheeks,
//    glossy emerald-hazel eyes with animated blinking eyelids, cerulean padded adventure collar,
//    charcoal buckled chest harness, crimson expedition backpack, dark lower-leg boots & paws,
//    and multi-segment bushy white-tipped tail with full quadruped gait kinematics.
// 2. Articulated 3D Fox Guardian NPCs (Mage, Samurai, Archer) with PBR fabrics & weapons.
import * as THREE from "three";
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

export interface ExplorerFox3DRig {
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
  bCtx.fillStyle = "#787878";
  bCtx.fillRect(0, 0, size, size);

  // Broad natural pelt shading variation
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "rgba(255,244,225,0.12)");
  grad.addColorStop(0.5, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(24,10,4,0.16)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Layered directional hair strands (both albedo & micro-bump for authentic cinema fur lighting)
  for (let i = 0; i < 6400; i++) {
    const x = seededRand(i * 1.13 + 3.1) * size;
    const y = seededRand(i * 2.71 + 9.7) * size;
    const len = 6 + seededRand(i * 4.19) * 20;
    const sway = (seededRand(i * 7.31) - 0.5) * 6;
    const isLight = seededRand(i * 5.47) > 0.44;
    const alpha = isLight ? 0.14 + seededRand(i * 8.3) * 0.25 : 0.1 + seededRand(i * 6.1) * 0.2;

    ctx.strokeStyle = isLight ? highlightHex : shadowHex;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.55 + seededRand(i * 3.33) * 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway * 0.45, y + len * 0.5, x + sway, y + len);
    ctx.stroke();

    const bv = isLight ? Math.round(168 + seededRand(i * 9.1) * 72) : Math.round(58 + seededRand(i * 2.9) * 44);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.globalAlpha = 0.35;
    bCtx.lineWidth = 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.quadraticCurveTo(x + sway * 0.45, y + len * 0.5, x + sway, y + len);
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

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const checker = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = checker ? highlightHex : "rgba(0,0,0,0.16)";
      ctx.globalAlpha = checker ? 0.14 : 0.18;
      ctx.fillRect(x, y, 3, 3);
      bCtx.fillStyle = checker ? "#b4b4b4" : "#565656";
      bCtx.fillRect(x, y, 3, 3);
    }
  }
  ctx.globalAlpha = 1;

  const map = reg.trackTexture(new THREE.CanvasTexture(col));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = anisotropy;

  const bumpMap = reg.trackTexture(new THREE.CanvasTexture(bump));
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function createCinemaEyeTexture(reg: FoxDisposableRegistry, irisHex = "#245542"): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // Warm ivory sclera edge
  ctx.fillStyle = "#f4f1eb";
  ctx.fillRect(0, 0, size, size);

  // Subtle sclera ambient shadow around rim
  const scleraShade = ctx.createRadialGradient(128, 128, 58, 128, 128, 126);
  scleraShade.addColorStop(0, "rgba(255,255,255,0)");
  scleraShade.addColorStop(0.85, "rgba(180,190,195,0.28)");
  scleraShade.addColorStop(1, "rgba(70,80,90,0.5)");
  ctx.fillStyle = scleraShade;
  ctx.fillRect(0, 0, size, size);

  // Rich forest-emerald / hazel cinema iris
  const irisGrad = ctx.createRadialGradient(128, 128, 14, 128, 128, 86);
  irisGrad.addColorStop(0, "#74a57f");
  irisGrad.addColorStop(0.45, irisHex);
  irisGrad.addColorStop(0.88, "#102820");
  irisGrad.addColorStop(1, "#091310");
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fiber striations
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(167, 214, 175, 0.28)" : "rgba(10, 26, 20, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 34, 128 + Math.sin(a) * 34);
    ctx.lineTo(128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
    ctx.stroke();
  }

  // Deep glossy black pupil
  ctx.fillStyle = "#06080b";
  ctx.beginPath();
  ctx.arc(128, 128, 44, 0, Math.PI * 2);
  ctx.fill();

  // Cinema key-light specular catchlights (makes eyes look genuinely alive!)
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.beginPath();
  ctx.ellipse(104, 102, 16, 12, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(224, 248, 255, 0.72)";
  ctx.beginPath();
  ctx.arc(154, 150, 7, 0, Math.PI * 2);
  ctx.fill();

  // Subtle sky reflection crescent across upper pupil
  ctx.fillStyle = "rgba(186, 230, 253, 0.35)";
  ctx.beginPath();
  ctx.ellipse(128, 114, 28, 14, 0, 0, Math.PI);
  ctx.fill();

  const tex = reg.trackTexture(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTaperedSplineTubeGeo(
  reg: FoxDisposableRegistry,
  points: THREE.Vector3[],
  radii: number[],
  radialSegs = 18,
  tubularSegs = 32,
  aspectX = 1.0,
  aspectY = 1.0,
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
      const nx = Math.cos(a) * radius * aspectX;
      const ny = Math.sin(a) * radius * aspectY;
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

function createExtrudedRoundedRectGeo(
  reg: FoxDisposableRegistry,
  w: number,
  h: number,
  d: number,
  r = 0.04,
): THREE.BufferGeometry {
  const hw = Math.max(0.01, w * 0.5 - r);
  const hh = Math.max(0.01, h * 0.5 - r);
  const s = new THREE.Shape();
  s.moveTo(-hw, -hh - r);
  s.lineTo(hw, -hh - r);
  s.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  s.lineTo(hw + r, hh);
  s.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  s.lineTo(-hw, hh + r);
  s.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  s.lineTo(-hw - r, -hh);
  s.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);

  const depth = Math.max(0.01, d - r * 2);
  const geo = reg.trackGeometry(
    new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: r,
      bevelThickness: r,
    }),
  );
  geo.center();
  return geo;
}

function createFurMat(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  maps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  sheenHex: string,
  roughness = 0.84,
): THREE.MeshStandardMaterial {
  const mat = quality.enablePhysicalMaterials
    ? reg.trackMaterial(
        new THREE.MeshPhysicalMaterial({
          map: maps.map,
          bumpMap: maps.bumpMap,
          bumpScale: 0.024,
          roughness,
          metalness: 0.02,
          sheen: 0.95,
          sheenRoughness: 0.55,
          sheenColor: new THREE.Color(sheenHex),
        }),
      )
    : reg.trackMaterial(
        new THREE.MeshStandardMaterial({
          map: maps.map,
          bumpMap: maps.bumpMap,
          bumpScale: 0.018,
          roughness,
          metalness: 0.02,
        }),
      );

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(sheenHex) };
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
      #include <dithering_fragment>
      vec3 viewD = normalize(vViewPosition);
      vec3 norm = normalize(vNormal);
      float rimDot = 1.0 - max(0.0, dot(norm, viewD));
      float rimFactor = pow(rimDot, 3.2);
      gl_FragColor.rgb += vec3(1.0, 0.88, 0.65) * rimFactor * 0.28;
      `,
    );
  };

  return mat;
}

function createContactShadowTex(reg: FoxDisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, "rgba(6, 9, 16, 0.72)");
  grad.addColorStop(0.55, "rgba(6, 9, 16, 0.34)");
  grad.addColorStop(1, "rgba(6, 9, 16, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = reg.trackTexture(new THREE.CanvasTexture(canvas));
  return tex;
}

function createSlashArcTex(reg: FoxDisposableRegistry): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 46, 128, 128, 122);
  grad.addColorStop(0, "rgba(56,189,248,0)");
  grad.addColorStop(0.65, "rgba(253,224,71,0.92)");
  grad.addColorStop(0.86, "rgba(56,189,248,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 24;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(128, 128, 92, -Math.PI * 0.72, -Math.PI * 0.12);
  ctx.stroke();
  const tex = reg.trackTexture(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function enableShadowsRecursive(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/**
 * Builds the 3D Cinema Explorer Fox (Lexi) matching the quadruped backpack explorer fox reference:
 * local +Z = nose forward, local -Z = tail back, local +Y = up, feet resting flush on y=0.
 */
export function createRealisticExplorerFox3D(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  anisotropy = 4,
): ExplorerFox3DRig {
  const orangeMaps = createCinemaFurMaps(reg, "#ea580c", "#fb923c", "#7c2d12", anisotropy, 2.2);
  const creamMaps = createCinemaFurMaps(reg, "#fffbeb", "#ffffff", "#fef3c7", anisotropy, 2);
  const bootMaps = createWovenFabricMaps(reg, "#2f343c", "#525864", anisotropy);
  const scarfMaps = createWovenFabricMaps(reg, "#1c8ae0", "#5bb5ff", anisotropy);
  const packMaps = createWovenFabricMaps(reg, "#b91c1c", "#ef4444", anisotropy);

  const orangeFurMat = createFurMat(reg, quality, orangeMaps, "#ffedd5", 0.8);
  const creamFurMat = createFurMat(reg, quality, creamMaps, "#ffffff", 0.85);
  const earInnerMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#dcb8a2", roughness: 0.9, metalness: 0 }),
  );
  const earTipMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#3d1e12", roughness: 0.86, metalness: 0.02 }),
  );
  const bootMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: bootMaps.map,
      bumpMap: bootMaps.bumpMap,
      bumpScale: 0.015,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const harnessMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#333945", roughness: 0.68, metalness: 0.14 }),
  );
  const buckleMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#5f6878", roughness: 0.34, metalness: 0.72 }),
  );
  const scarfMat = reg.trackMaterial(
    new THREE.MeshPhysicalMaterial({
      map: scarfMaps.map,
      bumpMap: scarfMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.74,
      metalness: 0.02,
      sheen: 0.65,
      sheenColor: new THREE.Color("#7dd3fc"),
    }),
  );
  const packMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: packMaps.map,
      bumpMap: packMaps.bumpMap,
      bumpScale: 0.024,
      roughness: 0.76,
      metalness: 0.04,
    }),
  );
  const goldTrimMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#eab308", roughness: 0.38, metalness: 0.45 }),
  );
  const noseMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#111317",
          roughness: 0.14,
          metalness: 0.05,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      : new THREE.MeshStandardMaterial({ color: "#111317", roughness: 0.16, metalness: 0.08 }),
  );
  const eyeTex = createCinemaEyeTexture(reg, "#245844");
  const eyeMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          map: eyeTex,
          roughness: 0.06,
          metalness: 0.02,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
        })
      : new THREE.MeshStandardMaterial({ map: eyeTex, roughness: 0.08, metalness: 0.05 }),
  );

  const root = new THREE.Group();
  root.name = "RealisticExplorerFox3D";

  const shadowMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(1.45, 1.85)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: createContactShadowTex(reg),
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    ),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  // Body Pivot (center of torso at natural quadruped shoulder/hip height)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.76, 0);
  root.add(bodyPivot);

  // Slender athletic quadruped spine + chest
  const torsoGeo = createTaperedSplineTubeGeo(
    reg,
    [
      new THREE.Vector3(0, -0.05, -0.38),
      new THREE.Vector3(0, -0.02, -0.16),
      new THREE.Vector3(0, 0.02, 0.08),
      new THREE.Vector3(0, 0.11, 0.27),
      new THREE.Vector3(0, 0.27, 0.34),
    ],
    [0.09, 0.175, 0.185, 0.195, 0.135],
    20,
    28,
    0.92,
    1.04,
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, orangeFurMat);
  bodyPivot.add(torsoMesh);

  // Cream chest fur ruff & underbelly tuft
  const chestRuffGeo = createTaperedSplineTubeGeo(
    reg,
    [
      new THREE.Vector3(0, -0.11, -0.02),
      new THREE.Vector3(0, -0.05, 0.18),
      new THREE.Vector3(0, 0.08, 0.32),
      new THREE.Vector3(0, 0.24, 0.36),
    ],
    [0.06, 0.125, 0.148, 0.095],
    14,
    18,
    0.85,
    0.85,
  );
  const chestRuff = new THREE.Mesh(chestRuffGeo, creamFurMat);
  bodyPivot.add(chestRuff);

  // Royal Blue Contoured Explorer Collar + Gold Trail Medallion + Flowing Red Scarf (Reference Poster)
  const scarfGroup = new THREE.Group();
  scarfGroup.position.set(0, 0.23, 0.28);
  scarfGroup.rotation.x = 0.38;

  // Sleek contoured neck collar
  const collarMain = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.145, 0.034, 14, 28)),
    scarfMat,
  );
  collarMain.rotation.x = Math.PI / 2;
  collarMain.scale.set(1.02, 0.72, 1.08);
  scarfGroup.add(collarMain);

  // Gold Brooch Medallion at center of collar
  const collarBrooch = new THREE.Mesh(
    createExtrudedRoundedRectGeo(reg, 0.052, 0.052, 0.018, 0.008),
    goldTrimMat,
  );
  collarBrooch.position.set(0, -0.015, 0.165);
  collarBrooch.rotation.x = -0.3;
  scarfGroup.add(collarBrooch);

  // Red Adventure Scarf fluttering behind Lexi's shoulder in the breeze (Signature reference detail)
  const redScarfMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      color: "#dc2626",
      roughness: 0.62,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  const scarfKnot = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.042, 10, 10)),
    redScarfMat,
  );
  scarfKnot.position.set(0.065, 0.02, -0.05);
  scarfGroup.add(scarfKnot);

  const scarfTailGeo1 = createTaperedSplineTubeGeo(
    reg,
    [
      new THREE.Vector3(0.065, 0.02, -0.05),
      new THREE.Vector3(0.12, 0.07, -0.2),
      new THREE.Vector3(0.16, 0.11, -0.38),
      new THREE.Vector3(0.2, 0.08, -0.54),
    ],
    [0.034, 0.038, 0.03, 0.01],
    8,
    14,
    1.6,
    0.35,
  );
  const scarfTail1 = new THREE.Mesh(scarfTailGeo1, redScarfMat);
  scarfGroup.add(scarfTail1);

  const scarfTailGeo2 = createTaperedSplineTubeGeo(
    reg,
    [
      new THREE.Vector3(0.045, -0.01, -0.05),
      new THREE.Vector3(0.09, 0.03, -0.16),
      new THREE.Vector3(0.13, 0.04, -0.3),
      new THREE.Vector3(0.15, 0.01, -0.42),
    ],
    [0.028, 0.032, 0.024, 0.008],
    8,
    12,
    1.5,
    0.35,
  );
  const scarfTail2 = new THREE.Mesh(scarfTailGeo2, redScarfMat);
  scarfGroup.add(scarfTail2);
  bodyPivot.add(scarfGroup);

  // Charcoal Grey Tactical Chest Harness + Buckles
  const harnessGroup = new THREE.Group();
  const girthStrap = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.192, 0.022, 10, 26)),
    harnessMat,
  );
  girthStrap.position.set(0, 0.01, 0.06);
  girthStrap.scale.set(0.98, 1.12, 1.0);
  harnessGroup.add(girthStrap);

  const chestStrap = new THREE.Mesh(
    createTaperedSplineTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0.17, 0.34),
        new THREE.Vector3(0, 0.02, 0.32),
        new THREE.Vector3(0, -0.14, 0.16),
        new THREE.Vector3(0, -0.15, 0.04),
      ],
      [0.032, 0.038, 0.034, 0.028],
      10,
      14,
      1.3,
      0.55,
    ),
    harnessMat,
  );
  harnessGroup.add(chestStrap);

  // Front Harness Buckle Clasp
  const frontBuckle = new THREE.Mesh(
    createExtrudedRoundedRectGeo(reg, 0.088, 0.092, 0.03, 0.01),
    buckleMat,
  );
  frontBuckle.position.set(0, 0.06, 0.335);
  frontBuckle.rotation.x = -0.22;
  harnessGroup.add(frontBuckle);

  for (const side of [-1, 1] as const) {
    const sideStrap = new THREE.Mesh(
      createTaperedSplineTubeGeo(
        reg,
        [
          new THREE.Vector3(side * 0.04, 0.14, 0.33),
          new THREE.Vector3(side * 0.18, 0.14, 0.2),
          new THREE.Vector3(side * 0.16, 0.21, 0.02),
        ],
        [0.024, 0.024, 0.022],
        8,
        12,
        1.2,
        0.5,
      ),
      harnessMat,
    );
    harnessGroup.add(sideStrap);
  }
  bodyPivot.add(harnessGroup);

  // Crimson-Red Expedition Backpack on Back
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.24, -0.11);
  backpack.rotation.x = -0.18;

  const packMain = new THREE.Mesh(
    createExtrudedRoundedRectGeo(reg, 0.34, 0.38, 0.24, 0.055),
    packMat,
  );
  backpack.add(packMain);

  const packLid = new THREE.Mesh(
    createExtrudedRoundedRectGeo(reg, 0.355, 0.12, 0.255, 0.045),
    packMat,
  );
  packLid.position.set(0, 0.15, 0);
  backpack.add(packLid);

  const packPocket = new THREE.Mesh(
    createExtrudedRoundedRectGeo(reg, 0.26, 0.18, 0.08, 0.03),
    packMat,
  );
  packPocket.position.set(0, -0.06, -0.12);
  backpack.add(packPocket);

  // Pack compression straps & top loop
  const packStrap = new THREE.Mesh(
    createExtrudedRoundedRectGeo(reg, 0.365, 0.042, 0.262, 0.008),
    harnessMat,
  );
  packStrap.position.set(0, 0.02, 0);
  backpack.add(packStrap);

  const packLoop = new THREE.Mesh(
    reg.trackGeometry(new THREE.TorusGeometry(0.048, 0.014, 8, 16, Math.PI)),
    buckleMat,
  );
  packLoop.position.set(0, 0.21, 0.02);
  backpack.add(packLoop);

  // Gold & Blue trail badge on side of red backpack
  for (const side of [-1, 1] as const) {
    const badge = new THREE.Mesh(
      createExtrudedRoundedRectGeo(reg, 0.022, 0.085, 0.085, 0.008),
      goldTrimMat,
    );
    badge.position.set(side * 0.172, -0.09, -0.03);
    backpack.add(badge);
  }
  bodyPivot.add(backpack);

  // ---- SCULPTED EXPRESSIVE HEAD & BLINKING EYES ----
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.34, 0.34);
  bodyPivot.add(headPivot);

  // Cranium (warm rust-orange fur)
  const skullMesh = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.255, 24, 20)), orangeFurMat);
  skullMesh.scale.set(1.06, 0.96, 1.02);
  skullMesh.position.set(0, 0.12, -0.01);
  headPivot.add(skullMesh);

  // Fluffy cheek puffs (wide cinema silhouette)
  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.155, 18, 14)), creamFurMat);
    cheek.scale.set(1.18, 0.78, 0.96);
    cheek.position.set(side * 0.15, 0.025, 0.055);
    cheek.rotation.z = side * -0.25;
    headPivot.add(cheek);

    // Outer cheek fur tuft spikes for fluffy silhouette
    for (let t = 0; t < 2; t++) {
      const tuft = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.048, 0.11, 8)), creamFurMat);
      tuft.position.set(side * (0.27 + t * 0.01), 0.01 + t * 0.045, 0.02 - t * 0.03);
      tuft.rotation.z = side * -(Math.PI * 0.52 - t * 0.22);
      headPivot.add(tuft);
    }
  }

  // Tapered Cream Chin & Upper Orange-to-White Muzzle
  const muzzleBase = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.12, 18, 14)), creamFurMat);
  muzzleBase.scale.set(1.05, 0.76, 1.38);
  muzzleBase.position.set(0, 0.015, 0.2);
  headPivot.add(muzzleBase);

  const muzzleBridge = new THREE.Mesh(
    reg.trackGeometry(new THREE.SphereGeometry(0.082, 16, 12)),
    orangeFurMat,
  );
  muzzleBridge.scale.set(0.85, 0.65, 1.35);
  muzzleBridge.position.set(0, 0.058, 0.215);
  muzzleBridge.rotation.x = 0.22;
  headPivot.add(muzzleBridge);

  // White Facial Forehead Blaze (iconic vertical stripe between eyes from reference!)
  const blaze = new THREE.Mesh(
    createTaperedSplineTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0.04, 0.24),
        new THREE.Vector3(0, 0.14, 0.23),
        new THREE.Vector3(0, 0.27, 0.15),
        new THREE.Vector3(0, 0.34, 0.03),
      ],
      [0.055, 0.042, 0.048, 0.022],
      12,
      14,
      1.15,
      0.45,
    ),
    creamFurMat,
  );
  headPivot.add(blaze);

  // Cute Crown Fur Tuft between ears
  for (let c = -1; c <= 1; c++) {
    const spike = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.025, 0.085, 7)), orangeFurMat);
    spike.position.set(c * 0.028, 0.36 - Math.abs(c) * 0.015, 0.01 - Math.abs(c) * 0.02);
    spike.rotation.z = -c * 0.26;
    spike.rotation.x = -0.15;
    headPivot.add(spike);
  }

  // Glossy Wet Black Fox Nose
  const nose = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.042, 14, 12)), noseMat);
  nose.scale.set(1.18, 0.85, 1.05);
  nose.position.set(0, 0.052, 0.335);
  headPivot.add(nose);

  // Expressive Gentle Smile Line
  const smileGeo = createTaperedSplineTubeGeo(
    reg,
    [
      new THREE.Vector3(-0.075, 0.005, 0.265),
      new THREE.Vector3(-0.035, -0.006, 0.295),
      new THREE.Vector3(0, 0.002, 0.305),
      new THREE.Vector3(0.035, -0.006, 0.295),
      new THREE.Vector3(0.075, 0.005, 0.265),
    ],
    [0.005, 0.006, 0.006, 0.006, 0.005],
    6,
    12,
  );
  headPivot.add(new THREE.Mesh(smileGeo, noseMat));

  // Large Glossy Cinema Eyes + Animated Blinking Eyelids
  const buildEye = (side: -1 | 1): THREE.Mesh => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.105, 0.135, 0.195);
    eyeSocket.rotation.y = side * 0.26;
    eyeSocket.rotation.x = -0.05;

    const eyeBall = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.068, 18, 16)), eyeMat);
    // Align sphere texture front (+Z) cleanly toward viewer: SphereGeometry UV center u=0.5 faces +X by default
    eyeBall.rotation.y = -Math.PI / 2;
    eyeBall.scale.set(0.95, 1.04, 1.02);
    eyeSocket.add(eyeBall);

    // Dark upper lash rim
    const lash = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.064, 0.011, 8, 18, Math.PI * 0.92)),
      noseMat,
    );
    lash.position.set(0, 0.01, 0.01);
    lash.rotation.z = 0.14;
    eyeSocket.add(lash);

    // Animated Eyelid Hood for natural blinking
    const lid = new THREE.Mesh(
      reg.trackGeometry(new THREE.SphereGeometry(0.073, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      orangeFurMat,
    );
    lid.rotation.x = -Math.PI * 0.48; // open resting angle
    eyeSocket.add(lid);

    headPivot.add(eyeSocket);
    return lid;
  };
  const eyelidL = buildEye(1);
  const eyelidR = buildEye(-1);

  // Large Pointed Tufted Fox Ears
  const buildEar = (side: -1 | 1): THREE.Group => {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.145, 0.295, -0.02);
    earPivot.rotation.z = side * -0.28;
    earPivot.rotation.x = 0.12;
    earPivot.rotation.y = side * -0.18;

    const outer = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.115, 0.3, 16)), orangeFurMat);
    outer.position.y = 0.14;
    outer.scale.set(1.05, 1, 0.65);
    earPivot.add(outer);

    const tip = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.044, 0.095, 12)), earTipMat);
    tip.position.y = 0.255;
    tip.scale.set(1.05, 1, 0.65);
    earPivot.add(tip);

    const inner = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.076, 0.21, 14)), earInnerMat);
    inner.position.set(0, 0.115, 0.028);
    inner.scale.set(0.92, 1, 0.45);
    earPivot.add(inner);

    // Cream ear fluff tuft at inner ear opening
    const fluff = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.036, 0.11, 8)), creamFurMat);
    fluff.position.set(-side * 0.03, 0.055, 0.05);
    fluff.rotation.z = side * 0.55;
    earPivot.add(fluff);

    headPivot.add(earPivot);
    return earPivot;
  };
  const earL = buildEar(1);
  const earR = buildEar(-1);

  // ---- 4 ARTICULATED QUADRUPED LEGS (Upper Fur -> Dark Hiking Boots -> 3-Toed Sculpted Paws) ----
  const buildQuadrupedLeg = (side: -1 | 1, isFront: boolean): LegJoints => {
    const hip = new THREE.Group();
    hip.position.set(side * (isFront ? 0.135 : 0.14), isFront ? 0.04 : 0.01, isFront ? 0.22 : -0.25);
    bodyPivot.add(hip);

    const upperLen = isFront ? 0.36 : 0.38;
    const upperGeo = createTaperedSplineTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(0, -upperLen * 0.48, isFront ? 0.01 : -0.045),
        new THREE.Vector3(0, -upperLen, isFront ? 0.02 : -0.07),
      ],
      [isFront ? 0.085 : 0.115, isFront ? 0.068 : 0.085, 0.052],
      14,
      14,
    );
    hip.add(new THREE.Mesh(upperGeo, orangeFurMat));

    const knee = new THREE.Group();
    knee.position.set(0, -upperLen, isFront ? 0.02 : -0.07);
    hip.add(knee);

    // Dark charcoal lower-leg boot/sock (exact visual signature of reference fox!)
    const lowerLen = isFront ? 0.34 : 0.31;
    const bootTopRim = new THREE.Mesh(
      reg.trackGeometry(new THREE.CylinderGeometry(0.055, 0.052, 0.032, 14)),
      bootMat,
    );
    bootTopRim.position.y = -0.01;
    knee.add(bootTopRim);

    const lowerGeo = createTaperedSplineTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -lowerLen * 0.5, isFront ? 0.0 : 0.035),
        new THREE.Vector3(0, -lowerLen, isFront ? 0.01 : 0.065),
      ],
      [0.048, 0.043, 0.045],
      12,
      12,
    );
    knee.add(new THREE.Mesh(lowerGeo, bootMat));

    const paw = new THREE.Group();
    paw.position.set(0, -lowerLen, isFront ? 0.01 : 0.065);
    knee.add(paw);

    // Sculpted 3-toed dark paw resting at ground level
    const pawPad = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.058, 12, 10)), bootMat);
    pawPad.scale.set(1.05, 0.62, 1.48);
    pawPad.position.set(0, -0.02, 0.042);
    paw.add(pawPad);

    for (const toeIdx of [-1, 0, 1] as const) {
      const toe = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.022, 8, 8)), bootMat);
      toe.scale.set(0.9, 0.85, 1.3);
      toe.position.set(toeIdx * 0.026, -0.026, 0.115 - Math.abs(toeIdx) * 0.012);
      paw.add(toe);
    }

    return { hip, knee, paw };
  };

  const frontL = buildQuadrupedLeg(1, true);
  const frontR = buildQuadrupedLeg(-1, true);
  const backL = buildQuadrupedLeg(1, false);
  const backR = buildQuadrupedLeg(-1, false);

  // ---- MULTI-SEGMENT BUSHY WHITE-TIPPED TAIL ----
  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, -0.04, -0.37);
  bodyPivot.add(tailSeg1);

  const tailProximalGeo = createTaperedSplineTubeGeo(
    reg,
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.08, -0.18),
      new THREE.Vector3(0, -0.12, -0.36),
    ],
    [0.065, 0.125, 0.155],
    14,
    14,
  );
  tailSeg1.add(new THREE.Mesh(tailProximalGeo, orangeFurMat));

  const tailSeg2 = new THREE.Group();
  tailSeg2.position.set(0, -0.12, -0.34);
  tailSeg1.add(tailSeg2);

  const tailDistalGeo = createTaperedSplineTubeGeo(
    reg,
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.01, -0.16),
      new THREE.Vector3(0, 0.05, -0.3),
    ],
    [0.148, 0.125, 0.028],
    14,
    14,
  );
  tailSeg2.add(new THREE.Mesh(tailDistalGeo, creamFurMat));

  // Word-Strike Energy Slash Ring around Fox
  const slashMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(3.2, 3.2)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: createSlashArcTex(reg),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  );
  slashMesh.rotation.x = -Math.PI / 2;
  slashMesh.position.set(0, 0.88, 0.35);
  root.add(slashMesh);

  enableShadowsRecursive(bodyPivot);

  return {
    root,
    shadowMesh,
    bodyPivot,
    headPivot,
    earL,
    earR,
    eyelidL,
    eyelidR,
    tailSeg1,
    tailSeg2,
    backpack,
    frontL,
    frontR,
    backL,
    backR,
    slashMesh,
    furMaterials: [orangeFurMat, creamFurMat],
    stridePhase: 0,
    blinkTimer: 0,
    nextBlinkAt: 2.8,
    landingBounce: 0,
  };
}

/**
 * Full 3D quadruped locomotion & cinema expressiveness animator for Lexi.
 */
export function animateRealisticExplorerFox3D(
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
  // Smooth yaw alignment (+Z forward = sin(yaw), cos(yaw))
  let diff = playerYaw - rig.root.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  rig.root.rotation.y += diff * Math.min(1, dt * 14);

  // Advance quadruped gait cycle proportional to movement speed
  if (moveSpeedNorm > 0.04) {
    rig.stridePhase += dt * (7.2 + moveSpeedNorm * 6.8);
  }

  // Natural blinking cycle
  rig.blinkTimer += dt;
  let blinkClosed = 0;
  if (rig.blinkTimer >= rig.nextBlinkAt) {
    const over = rig.blinkTimer - rig.nextBlinkAt;
    if (over < 0.14) {
      blinkClosed = Math.sin((over / 0.14) * Math.PI);
    } else {
      rig.blinkTimer = 0;
      rig.nextBlinkAt = 2.6 + ((Math.sin(elapsed * 3.7) + 1) * 1.4);
    }
  }
  const lidAngle = THREE.MathUtils.lerp(-Math.PI * 0.48, 0.18, blinkClosed);
  rig.eyelidL.rotation.x = lidAngle;
  rig.eyelidR.rotation.x = lidAngle;

  if (animState === "landing") {
    rig.landingBounce = Math.min(1, rig.landingBounce + dt * 12);
  } else {
    rig.landingBounce = Math.max(0, rig.landingBounce - dt * 8);
  }

  // Quadruped Kinematics:
  // - Walk/Trot: Diagonal pairs (frontL + backR vs frontR + backL)
  // - Fast Run/Gallop: Bounding sync (front pair vs rear pair) blended with speedNorm
  const s = rig.stridePhase;
  const gallopBlend = THREE.MathUtils.smoothstep(moveSpeedNorm, 0.55, 0.95);
  const diagFL = Math.sin(s);
  const diagFR = Math.sin(s + Math.PI);
  const diagBL = Math.sin(s + Math.PI);
  const diagBR = Math.sin(s);

  const boundF = Math.sin(s);
  const boundB = Math.sin(s + Math.PI * 0.82);

  const pFL = THREE.MathUtils.lerp(diagFL, boundF, gallopBlend);
  const pFR = THREE.MathUtils.lerp(diagFR, boundF + 0.25, gallopBlend);
  const pBL = THREE.MathUtils.lerp(diagBL, boundB, gallopBlend);
  const pBR = THREE.MathUtils.lerp(diagBR, boundB + 0.25, gallopBlend);

  const swingAmp = moveSpeedNorm * 0.56;
  const isAir = animState === "jumping";
  const isVictory = animState === "victory";
  const isInteract = animState === "interaction";

  const applyLegPose = (leg: LegJoints, phase: number, isFront: boolean, extraLift = 0) => {
    if (isAir) {
      leg.hip.rotation.x = isFront ? -0.58 : 0.62;
      leg.knee.rotation.x = isFront ? 0.52 : -0.45;
      leg.paw.rotation.x = isFront ? 0.28 : 0.35;
      return;
    }
    const swing = phase * swingAmp;
    const kneeFlex = Math.max(0, -phase) * moveSpeedNorm * (isFront ? 0.62 : 0.55) + rig.landingBounce * 0.42;
    leg.hip.rotation.x = swing - extraLift * 0.65;
    leg.knee.rotation.x = isFront ? kneeFlex + extraLift * 0.4 : -kneeFlex * 0.75;
    leg.paw.rotation.x = -swing * 0.45 - kneeFlex * 0.35;
  };

  const waveLift = isInteract ? Math.max(0, Math.sin(elapsed * 10)) * 0.85 : 0;
  applyLegPose(rig.frontL, pFL, true, waveLift);
  applyLegPose(rig.frontR, pFR, true, 0);
  applyLegPose(rig.backL, pBL, false, 0);
  applyLegPose(rig.backR, pBR, false, 0);

  // Spine bob, pitch & breathing
  const breath = Math.sin(elapsed * 2.7) * 0.014;
  const runBounce = Math.abs(Math.sin(s)) * 0.075 * moveSpeedNorm;
  const victoryHop = isVictory ? Math.abs(Math.sin(elapsed * 8.5)) * 0.22 : 0;
  const crouchY = -rig.landingBounce * 0.11;

  rig.bodyPivot.position.y = 0.76 + breath + runBounce + victoryHop + crouchY;
  rig.bodyPivot.rotation.x =
    (isAir ? -0.22 : isVictory ? -0.18 : 0) +
    Math.cos(s) * 0.08 * gallopBlend +
    (strikeActive ? 0.24 : 0);
  rig.bodyPivot.rotation.z = Math.sin(s) * 0.035 * moveSpeedNorm;

  // Organic squash & stretch and chest breathing scale
  if (isAir) {
    rig.bodyPivot.scale.set(0.96, 1.05, 1.04);
  } else if (rig.landingBounce > 0.05) {
    rig.bodyPivot.scale.set(1.08, 0.91, 1.05);
  } else {
    rig.bodyPivot.scale.set(1.0 + breath * 1.8, 1.0 + breath * 1.2, 1.0);
  }

  // Backpack subtle bounce lag
  rig.backpack.rotation.x = -0.18 - runBounce * 1.1;
  rig.backpack.position.y = 0.24 + Math.sin(s - 0.5) * 0.015 * moveSpeedNorm;

  // Expressive Head Look & Curious Tilt + Ear Flick
  rig.headPivot.rotation.y =
    moveSpeedNorm < 0.12 ? Math.sin(elapsed * 1.15) * 0.18 : Math.sin(s) * 0.05 * moveSpeedNorm;
  rig.headPivot.rotation.z =
    (moveSpeedNorm < 0.12 ? Math.sin(elapsed * 0.85) * 0.07 : 0) + (isInteract ? 0.12 : 0);
  rig.headPivot.rotation.x =
    0.04 + Math.sin(elapsed * 2.7) * 0.025 - (isVictory ? 0.16 : 0) + (strikeActive ? 0.14 : 0);

  const earFlick = Math.pow(Math.max(0, Math.sin(elapsed * 2.1)), 10) * 0.22;
  rig.earL.rotation.z = -0.28 - earFlick - moveSpeedNorm * 0.08;
  rig.earR.rotation.z = 0.28 + earFlick * 0.45 + moveSpeedNorm * 0.08;
  rig.earL.rotation.x = 0.12 - moveSpeedNorm * 0.22;
  rig.earR.rotation.x = 0.12 - moveSpeedNorm * 0.22;

  // Multi-Segment Bushy Tail Wagging
  const wagFreq = 4.2 + moveSpeedNorm * 5.0 + (isVictory ? 5.0 : 0);
  const wagAmp = 0.24 + moveSpeedNorm * 0.18 + (isVictory ? 0.2 : 0);
  rig.tailSeg1.rotation.y = Math.sin(elapsed * wagFreq) * wagAmp;
  rig.tailSeg1.rotation.x = 0.14 + moveSpeedNorm * 0.22 + (isVictory ? 0.35 : 0);
  rig.tailSeg2.rotation.y = Math.sin(elapsed * wagFreq - 0.85) * wagAmp * 0.9;
  rig.tailSeg2.rotation.x = 0.18 + Math.cos(elapsed * wagFreq) * 0.08;

  // Contact shadow responds dynamically to jump height
  const airGap = Math.max(0, playerY - groundY);
  const shadowScale = Math.max(0.42, 1 - airGap * 0.14);
  rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);

  // Damage flash tint + Word Strike arc
  const dmgFlash = invulnTimer > 0 ? Math.abs(Math.sin(elapsed * 22)) : 0;
  for (const fm of rig.furMaterials) {
    fm.emissive.setRGB(dmgFlash * 0.7, 0.06 * dmgFlash, 0.06 * dmgFlash);
  }
  const slashMat = rig.slashMesh.material as THREE.MeshBasicMaterial;
  slashMat.opacity = strikeActive ? 0.94 : Math.max(0, slashMat.opacity - dt * 6);
  rig.slashMesh.rotation.z = elapsed * 14;
}

/**
 * Builds an articulated 3D Guardian Fox NPC (Mage, Samurai, or Archer) in rich PBR clothing
 * so island mentors feel like living 3D cinema characters alongside Lexi.
 */
export function createGuardianFox3D(
  reg: FoxDisposableRegistry,
  quality: QualityProfile,
  robeHex: string,
  accentHex: string,
  role: "mage" | "samurai" | "archer",
  anisotropy = 4,
): GuardianFox3DRig {
  const orangeMaps = createCinemaFurMaps(reg, "#c95620", "#f29656", "#5e1e08", anisotropy, 2);
  const creamMaps = createCinemaFurMaps(reg, "#efe9e0", "#ffffff", "#d2c5b5", anisotropy, 1.5);
  const robeMaps = createWovenFabricMaps(reg, robeHex, accentHex, anisotropy);

  const furMat = createFurMat(reg, quality, orangeMaps, "#ffd6b0", 0.84);
  const creamMat = createFurMat(reg, quality, creamMaps, "#fff8ee", 0.88);
  const robeMat = reg.trackMaterial(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          map: robeMaps.map,
          bumpMap: robeMaps.bumpMap,
          bumpScale: 0.025,
          roughness: 0.78,
          metalness: 0.04,
          sheen: 0.7,
          sheenColor: new THREE.Color(accentHex),
        })
      : new THREE.MeshStandardMaterial({
          map: robeMaps.map,
          bumpMap: robeMaps.bumpMap,
          bumpScale: 0.02,
          roughness: 0.78,
        }),
  );
  const leatherMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#3b2416", roughness: 0.65, metalness: 0.12 }),
  );
  const metalMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.28, metalness: 0.75 }),
  );
  const eyeMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({
      map: createCinemaEyeTexture(reg, "#4b3822"),
      roughness: 0.08,
      metalness: 0.05,
    }),
  );
  const noseMat = reg.trackMaterial(
    new THREE.MeshStandardMaterial({ color: "#111317", roughness: 0.16, metalness: 0.08 }),
  );

  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    reg.trackGeometry(new THREE.PlaneGeometry(1.75, 1.75)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: createContactShadowTex(reg),
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    ),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  const haloMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.RingGeometry(0.95, 1.25, 36)),
    reg.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  haloMesh.rotation.x = -Math.PI / 2;
  haloMesh.position.y = 0.05;
  root.add(haloMesh);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.92;
  root.add(bodyPivot);

  // Flowing sculpted tunic / hakama robe
  const robePoints = [
    new THREE.Vector2(0.01, -0.9),
    new THREE.Vector2(0.46, -0.84),
    new THREE.Vector2(0.36, -0.35),
    new THREE.Vector2(0.28, 0.05),
    new THREE.Vector2(0.31, 0.36),
    new THREE.Vector2(0.16, 0.48),
  ];
  const robeMesh = new THREE.Mesh(reg.trackGeometry(new THREE.LatheGeometry(robePoints, 18)), robeMat);
  bodyPivot.add(robeMesh);

  // Belt sash & medallion
  const belt = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.29, 0.05, 10, 22)), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.02;
  bodyPivot.add(belt);

  const clasp = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 14)), metalMat);
  clasp.rotation.x = Math.PI / 2;
  clasp.position.set(0, 0.02, 0.3);
  bodyPivot.add(clasp);

  // Sculpted Boots peeking under robe
  for (const side of [-1, 1] as const) {
    const boot = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.11, 12, 10)), leatherMat);
    boot.scale.set(0.9, 0.72, 1.5);
    boot.position.set(side * 0.16, -0.84, 0.14);
    bodyPivot.add(boot);
  }

  // Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.64, 0.03);
  bodyPivot.add(headPivot);

  const skull = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.27, 20, 16)), furMat);
  skull.scale.set(1.06, 0.95, 1.0);
  headPivot.add(skull);

  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.15, 14, 12)), creamMat);
    cheek.scale.set(1.15, 0.75, 0.92);
    cheek.position.set(side * 0.16, -0.07, 0.08);
    headPivot.add(cheek);

    const ear = new THREE.Mesh(reg.trackGeometry(new THREE.ConeGeometry(0.1, 0.28, 12)), furMat);
    ear.position.set(side * 0.15, 0.28, -0.02);
    ear.rotation.z = side * -0.22;
    headPivot.add(ear);

    const eye = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.056, 14, 12)), eyeMat);
    eye.rotation.y = -Math.PI / 2;
    eye.position.set(side * 0.1, 0.04, 0.22);
    headPivot.add(eye);
  }

  const snout = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.11, 14, 12)), creamMat);
  snout.scale.set(1.0, 0.72, 1.35);
  snout.position.set(0, -0.06, 0.22);
  headPivot.add(snout);

  const nose = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.036, 10, 10)), noseMat);
  nose.position.set(0, -0.02, 0.36);
  headPivot.add(nose);

  // Arms
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 0.32, 0.04);
    const sleeve = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.085, 0.065, 0.48, 12)), furMat);
    sleeve.position.y = -0.22;
    arm.add(sleeve);
    const bracer = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.072, 0.062, 0.18, 12)), leatherMat);
    bracer.position.y = -0.36;
    arm.add(bracer);
    const paw = new THREE.Mesh(reg.trackGeometry(new THREE.SphereGeometry(0.072, 10, 10)), creamMat);
    paw.position.y = -0.49;
    arm.add(paw);
    bodyPivot.add(arm);
    return arm;
  };
  const armL = buildArm(1);
  const armR = buildArm(-1);

  // Role-specific Gear & Weapon
  let weaponGlow: THREE.Mesh | null = null;
  if (role === "mage") {
    const staff = new THREE.Mesh(reg.trackGeometry(new THREE.CylinderGeometry(0.025, 0.022, 1.65, 10)), leatherMat);
    staff.position.set(0, -0.2, 0.22);
    staff.rotation.x = 0.25;
    armR.add(staff);

    const ring = new THREE.Mesh(reg.trackGeometry(new THREE.TorusGeometry(0.18, 0.028, 10, 24)), metalMat);
    ring.position.set(0, 0.65, 0.44);
    armR.add(ring);

    weaponGlow = new THREE.Mesh(
      reg.trackGeometry(new THREE.OctahedronGeometry(0.1, 0)),
      reg.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: "#fef08a",
          emissive: accentHex,
          emissiveIntensity: 1.5,
          roughness: 0.15,
        }),
      ),
    );
    weaponGlow.position.set(0, 0.65, 0.44);
    armR.add(weaponGlow);
  } else if (role === "samurai") {
    for (const side of [-1, 1] as const) {
      const pauldron = new THREE.Mesh(
        createExtrudedRoundedRectGeo(reg, 0.24, 0.18, 0.22, 0.04),
        metalMat,
      );
      pauldron.position.set(side * 0.36, 0.38, 0);
      pauldron.rotation.z = side * -0.3;
      bodyPivot.add(pauldron);
    }
    const blade = new THREE.Mesh(reg.trackGeometry(new THREE.BoxGeometry(0.03, 1.05, 0.07)), metalMat);
    blade.position.set(0, -0.1, 0.48);
    blade.rotation.x = 0.7;
    armR.add(blade);
  } else {
    const bow = new THREE.Mesh(
      reg.trackGeometry(new THREE.TorusGeometry(0.55, 0.024, 8, 22, Math.PI * 1.15)),
      leatherMat,
    );
    bow.position.set(0, -0.3, 0.25);
    bow.rotation.z = -Math.PI * 0.55;
    armL.add(bow);
  }

  // Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.45, -0.28);
  const tail = new THREE.Mesh(
    createTaperedSplineTubeGeo(
      reg,
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.06, -0.32),
        new THREE.Vector3(0, 0.28, -0.52),
      ],
      [0.08, 0.16, 0.04],
      12,
      14,
    ),
    furMat,
  );
  tailPivot.add(tail);
  bodyPivot.add(tailPivot);

  // Floating 3D Quest Crystal Indicator overhead
  const markerMesh = new THREE.Mesh(
    reg.trackGeometry(new THREE.OctahedronGeometry(0.18, 0)),
    reg.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: "#fde047",
        emissive: "#f59e0b",
        emissiveIntensity: 1.1,
        roughness: 0.18,
        metalness: 0.35,
      }),
    ),
  );
  markerMesh.position.y = 2.45;
  root.add(markerMesh);

  enableShadowsRecursive(bodyPivot);

  return {
    root,
    bodyPivot,
    headPivot,
    armR,
    armL,
    tailPivot,
    weaponGlow,
    haloMesh,
    markerMesh,
  };
}
