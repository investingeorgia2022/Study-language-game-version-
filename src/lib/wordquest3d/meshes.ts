// AAA Procedural Three.js 3D Assets: Sculpted Lexi the Fox Hero Rig, Smooth Multi-Biome
// Floating Island Terrains, Irregular Beveled Flagstones, Dense Instanced Stylized Foliage,
// Crafted Architecture for All 7 Worlds, Animated Water/Lava Shaders, Expressive Enemies & Bosses.
import * as THREE from "three";
import {
  createDisposableRegistry,
  makeBarkTextures,
  makeBiomeGroundTextures,
  makeCobblestoneTextures,
  makeFurTexture,
  makeLeatherTexture,
  makePortalVortexTexture,
  makeRoofShingleTextures,
  makeStarCoinTexture,
  makeWaterRippleTexture,
  makeWoodPlankTextures,
  resolveQualityProfile,
  type DisposableRegistry,
  type QualityProfile,
} from "./materials";
import type { LexiAnimState } from "./physics";
import { groundHeightAt, type Island3DBlueprint, type ObstacleSpec } from "./worldData";

export { createDisposableRegistry, type DisposableRegistry };

// ---- Procedural Geometry Builders (Beveled Shapes, Flagstones, Grass Tufts, Flowers) ----

function createRoundedBoxGeo(
  reg: DisposableRegistry,
  w: number,
  h: number,
  d: number,
  radius = 0.04,
): THREE.BufferGeometry {
  const hw = Math.max(0.01, w * 0.5 - radius);
  const hh = Math.max(0.01, h * 0.5 - radius);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - radius);
  shape.lineTo(hw, -hh - radius);
  shape.quadraticCurveTo(hw + radius, -hh - radius, hw + radius, -hh);
  shape.lineTo(hw + radius, hh);
  shape.quadraticCurveTo(hw + radius, hh + radius, hw, hh + radius);
  shape.lineTo(-hw, hh + radius);
  shape.quadraticCurveTo(-hw - radius, hh + radius, -hw - radius, hh);
  shape.lineTo(-hw - radius, -hh);
  shape.quadraticCurveTo(-hw - radius, -hh - radius, -hw, -hh - radius);

  const depth = Math.max(0.01, d - radius * 2);
  const geo = reg.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: radius,
      bevelThickness: radius,
    }),
  );
  geo.center();
  return geo;
}

function createIrregularFlagstoneGeo(reg: DisposableRegistry): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const pts: Array<[number, number]> = [
    [-0.44, -0.28],
    [0.06, -0.38],
    [0.46, -0.22],
    [0.52, 0.14],
    [0.24, 0.38],
    [-0.28, 0.34],
    [-0.5, 0.06],
  ];
  shape.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i]![0], pts[i]![1]);
  }
  shape.closePath();

  const geo = reg.trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.04,
      bevelThickness: 0.035,
    }),
  );
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function createCrossedGrassTuftGeo(reg: DisposableRegistry): THREE.BufferGeometry {
  // 5 arched tapered grass blades in one merged BufferGeometry (zero draw-call overhead when instanced!)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const bladeCount = 5;

  for (let b = 0; b < bladeCount; b++) {
    const yaw = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.35;
    const ox = Math.cos(yaw) * 0.06;
    const oz = Math.sin(yaw) * 0.06;
    const h = 0.42 + (b % 3) * 0.14;
    const lean = 0.14 + (b % 2) * 0.09;
    const w0 = 0.065;
    const w1 = 0.038;

    const nx = -Math.sin(yaw);
    const nz = Math.cos(yaw);
    const lx = Math.cos(yaw) * lean;
    const lz = Math.sin(yaw) * lean;

    const baseIdx = positions.length / 3;
    // Root pair
    positions.push(ox - nx * w0, 0, oz - nz * w0);
    uvs.push(0, 0);
    positions.push(ox + nx * w0, 0, oz + nz * w0);
    uvs.push(1, 0);
    // Mid pair
    positions.push(ox + lx * 0.45 - nx * w1, h * 0.55, oz + lz * 0.45 - nz * w1);
    uvs.push(0, 0.55);
    positions.push(ox + lx * 0.45 + nx * w1, h * 0.55, oz + lz * 0.45 + nz * w1);
    uvs.push(1, 0.55);
    // Tip
    positions.push(ox + lx, h, oz + lz);
    uvs.push(0.5, 1);

    indices.push(baseIdx, baseIdx + 1, baseIdx + 3);
    indices.push(baseIdx, baseIdx + 3, baseIdx + 2);
    indices.push(baseIdx + 2, baseIdx + 3, baseIdx + 4);
  }

  const geo = reg.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWildflowerGeo(reg: DisposableRegistry): THREE.BufferGeometry {
  // Stylized 5-petal blossom crown + stem in a single low-overhead BufferGeometry
  const positions: number[] = [];
  const indices: number[] = [];

  // Triangular stem
  const sh = 0.34;
  positions.push(-0.025, 0, -0.02, 0.025, 0, -0.02, 0, 0, 0.025, 0, sh, 0);
  indices.push(0, 1, 3, 1, 2, 3, 2, 0, 3);

  // 5 angled petals fanning around bloom center
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const aL = a - 0.32;
    const aR = a + 0.32;
    const r = 0.16;
    const base = positions.length / 3;
    positions.push(
      0,
      sh,
      0,
      Math.cos(aL) * r * 0.65,
      sh + 0.04,
      Math.sin(aL) * r * 0.65,
      Math.cos(a) * r,
      sh + 0.06,
      Math.sin(a) * r,
      Math.cos(aR) * r * 0.65,
      sh + 0.04,
      Math.sin(aR) * r * 0.65,
    );
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const geo = reg.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createScallopedPineBoughGeo(
  reg: DisposableRegistry,
  radius: number,
  height: number,
): THREE.BufferGeometry {
  // Radial jagged pine skirt so evergreen trees have layered organic silhouettes, not flat cones
  const geo = reg.trackGeo(new THREE.ConeGeometry(radius, height, 16, 2));
  const pos = geo.attributes["position"]!;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const rad = Math.hypot(vx, vz);
    if (rad > 0.25) {
      const ang = Math.atan2(vz, vx);
      const wave = 0.84 + 0.24 * Math.sin(ang * 8);
      const droop = vy < 0 ? -0.14 * Math.max(0, Math.sin(ang * 8)) : 0;
      pos.setXYZ(i, vx * wave, vy + droop, vz * wave);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createFlaredTrunkGeo(
  reg: DisposableRegistry,
  baseR: number,
  topR: number,
  height: number,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(baseR * 1.45, 0),
    new THREE.Vector2(baseR * 1.12, height * 0.14),
    new THREE.Vector2(baseR * 0.9, height * 0.38),
    new THREE.Vector2((baseR + topR) * 0.5, height * 0.72),
    new THREE.Vector2(topR, height),
  ];
  const geo = reg.trackGeo(new THREE.LatheGeometry(pts, 12));
  geo.computeVertexNormals();
  return geo;
}


// Smooth tapered organic surface swept along a Catmull-Rom spine.
// Unlike stacked primitives, each section flows continuously into the next.
function createTaperedOrganicTube(
  reg: DisposableRegistry,
  points: THREE.Vector3[],
  radii: number[],
  radialSegments = 18,
  tubularSegments = 48,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const scaled = t * (radii.length - 1);
    const ri = Math.min(radii.length - 2, Math.floor(scaled));
    const radius = THREE.MathUtils.lerp(radii[ri]!, radii[ri + 1]!, scaled - ri);
    const center = curve.getPointAt(t);
    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const offset = frames.normals[i]!.clone().multiplyScalar(Math.cos(a) * radius)
        .addScaledVector(frames.binormals[i]!, Math.sin(a) * radius);
      positions.push(center.x + offset.x, center.y + offset.y, center.z + offset.z);
      if (i < tubularSegments && j < radialSegments) {
        const a0 = i * (radialSegments + 1) + j;
        const b0 = a0 + radialSegments + 1;
        indices.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
      }
    }
  }
  const geo = reg.trackGeo(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---- Lexi the Fox AAA 3D Articulated Hero Rig ----

export interface LexiFox3DRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  scarfTailA: THREE.Mesh;
  scarfTailB: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  pendantCore: THREE.Mesh;
  slashArc: THREE.Mesh;
  furMat: THREE.MeshStandardMaterial;
  shadowDisc: THREE.Mesh;
  pose: {
    bodyY: number;
    bodyPitch: number;
    bodyScaleY: number;
    headPitch: number;
    headRoll: number;
    armLx: number;
    armRx: number;
    armLz: number;
    armRz: number;
    legLx: number;
    legRx: number;
    tailYaw: number;
    tailPitch: number;
    slashOpacity: number;
  };
}

export function createLexiFox3D(
  reg: DisposableRegistry,
  quality: QualityProfile = resolveQualityProfile("auto", false, false),
): LexiFox3DRig {
  const root = new THREE.Group();
  root.name = "LexiFoxHero3D";

  const furTex = makeFurTexture(reg, "#ea580c", "#fb923c");
  const creamFurTex = makeFurTexture(reg, "#fff7ed", "#ffedd5");
  const leatherTex = makeLeatherTexture(reg);

  const furMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#f97316",
      map: furTex,
      roughness: 0.64,
      metalness: 0.04,
    }),
  );
  const creamMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fff7ed",
      map: creamFurTex,
      roughness: 0.68,
      metalness: 0.02,
    }),
  );
  const darkFurMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#431407", roughness: 0.76, metalness: 0.05 }),
  );
  const tunicMat = reg.trackMat(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#0284c7",
          roughness: 0.52,
          metalness: 0.1,
          sheen: 0.45,
          sheenColor: new THREE.Color("#7dd3fc"),
        })
      : new THREE.MeshStandardMaterial({ color: "#0284c7", roughness: 0.52, metalness: 0.1 }),
  );
  const trousersMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.72, metalness: 0.06 }),
  );
  const leatherMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ map: leatherTex, roughness: 0.68, metalness: 0.1 }),
  );
  const scarfMat = reg.trackMat(
    quality.enablePhysicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: "#dc2626",
          roughness: 0.48,
          sheen: 0.8,
          sheenColor: new THREE.Color("#fca5a5"),
        })
      : new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.5 }),
  );
  const goldMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fbbf24",
      emissive: "#92400e",
      emissiveIntensity: 0.25,
      roughness: 0.24,
      metalness: 0.85,
    }),
  );
  const pendantMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: "#0ea5e9",
      emissiveIntensity: 1.35,
      roughness: 0.12,
      metalness: 0.2,
    }),
  );
  const irisMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#d97706",
      emissive: "#b45309",
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.1,
    }),
  );
  const pupilMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.08 }),
  );
  const whiteGlossMat = reg.trackMat(
    new THREE.MeshBasicMaterial({ color: "#ffffff" }),
  );
  const earInnerMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#fed7aa", roughness: 0.72 }),
  );

  // Soft radial contact shadow directly beneath paws
  const sCanvas = document.createElement("canvas");
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext("2d")!;
  const sGrad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  sGrad.addColorStop(0, "rgba(0,0,0,0.52)");
  sGrad.addColorStop(1, "rgba(0,0,0,0)");
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 64, 64);
  const sTex = reg.trackTex(new THREE.CanvasTexture(sCanvas));
  const shadowDisc = new THREE.Mesh(
    reg.trackGeo(new THREE.PlaneGeometry(1.24, 1.24)),
    reg.trackMat(new THREE.MeshBasicMaterial({ map: sTex, transparent: true, depthWrite: false })),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  // Bipedal Heroic Character Pivot
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.56;
  root.add(bodyPivot);

  // Smooth sculpted adventure tunic: spline-refined profile removes the lathe's faceted silhouette.
  const tunicProfileControl = [
    new THREE.Vector2(0.01, -0.08),
    new THREE.Vector2(0.31, -0.07),
    new THREE.Vector2(0.30, -0.015),
    new THREE.Vector2(0.27, 0.075),
    new THREE.Vector2(0.235, 0.19),
    new THREE.Vector2(0.255, 0.36),
    new THREE.Vector2(0.24, 0.49),
    new THREE.Vector2(0.20, 0.56),
    new THREE.Vector2(0.01, 0.58),
  ];
  const tunicProfile = new THREE.SplineCurve(tunicProfileControl).getPoints(56);
  const tunicGeo = reg.trackGeo(new THREE.LatheGeometry(tunicProfile, 48));
  tunicGeo.computeVertexNormals();
  const tunicBody = new THREE.Mesh(tunicGeo, tunicMat);
  tunicBody.castShadow = true;
  tunicBody.receiveShadow = true;
  bodyPivot.add(tunicBody);

  // Gold embroidered lower tunic trim ring
  const tunicTrim = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.295, 0.018, 12, 40)), goldMat);
  tunicTrim.rotation.x = Math.PI / 2;
  tunicTrim.position.y = -0.04;
  bodyPivot.add(tunicTrim);

  // Layered sculpted cream chest ruff: curved tapered locks rather than separate round blobs.
  const ruffLocks = [
    { x: -0.145, y: 0.455, z: 0.145, spread: -0.035, radius: 0.070 },
    { x: -0.073, y: 0.485, z: 0.174, spread: -0.018, radius: 0.082 },
    { x: 0, y: 0.49, z: 0.184, spread: 0, radius: 0.088 },
    { x: 0.073, y: 0.485, z: 0.174, spread: 0.018, radius: 0.082 },
    { x: 0.145, y: 0.455, z: 0.145, spread: 0.035, radius: 0.070 },
  ];
  for (const lock of ruffLocks) {
    const tuft = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(lock.x, lock.y + 0.075, lock.z - 0.012),
      new THREE.Vector3(lock.x + lock.spread * 0.35, lock.y + 0.025, lock.z + 0.012),
      new THREE.Vector3(lock.x + lock.spread, lock.y - 0.045, lock.z + 0.004),
    ], [lock.radius * 0.72, lock.radius, 0.001], 16, 20), creamMat);
    tuft.castShadow = true;
    bodyPivot.add(tuft);
  }

  // Diagonal leather shoulder harness + utility belt + beveled gold buckle & hip pouches
  const strap = new THREE.Mesh(createRoundedBoxGeo(reg, 0.085, 0.54, 0.48, 0.025), leatherMat);
  strap.position.set(0.02, 0.34, 0.01);
  strap.rotation.z = 0.56;
  bodyPivot.add(strap);

  const belt = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.245, 0.255, 0.085, 18)), leatherMat);
  belt.position.y = 0.14;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(createRoundedBoxGeo(reg, 0.12, 0.1, 0.06, 0.02), goldMat);
  buckle.position.set(0, 0.14, 0.245);
  bodyPivot.add(buckle);

  for (const side of [-1, 1] as const) {
    const pouch = new THREE.Mesh(createRoundedBoxGeo(reg, 0.12, 0.15, 0.14, 0.03), leatherMat);
    pouch.position.set(side * 0.265, 0.1, 0.05);
    pouch.rotation.z = side * 0.14;
    const clasp = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.02, 6, 6)), goldMat);
    clasp.position.set(side * 0.31, 0.12, 0.1);
    bodyPivot.add(pouch, clasp);
  }

  // Glowing Blue Magical Star Pendant on chest
  const pendantBezel = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.084, 0.019, 10, 22)), goldMat);
  pendantBezel.position.set(0, 0.41, 0.262);
  bodyPivot.add(pendantBezel);

  const pendantCore = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.072, 0)), pendantMat);
  pendantCore.position.set(0, 0.41, 0.272);
  pendantCore.scale.set(1, 1.12, 0.58);
  bodyPivot.add(pendantCore);

  // Flowing Red Hero Scarf Collar + Curved TubeGeometry Ribbons!
  const scarfCollar = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.225, 0.078, 12, 24)), scarfMat);
  scarfCollar.rotation.x = Math.PI / 2 - 0.16;
  scarfCollar.position.set(0, 0.56, 0.03);
  scarfCollar.castShadow = true;
  bodyPivot.add(scarfCollar);

  const curveA = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.06, -0.05, -0.18),
    new THREE.Vector3(-0.12, -0.03, -0.36),
    new THREE.Vector3(-0.08, 0.04, -0.52),
  ]);
  const scarfTailA = new THREE.Mesh(reg.trackGeo(new THREE.TubeGeometry(curveA, 12, 0.052, 8, false)), scarfMat);
  scarfTailA.position.set(-0.1, 0.54, -0.14);
  scarfTailA.scale.set(1.45, 0.48, 1);
  scarfTailA.castShadow = true;
  bodyPivot.add(scarfTailA);

  const curveB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.05, -0.06, -0.15),
    new THREE.Vector3(0.09, -0.09, -0.31),
    new THREE.Vector3(0.05, -0.04, -0.44),
  ]);
  const scarfTailB = new THREE.Mesh(reg.trackGeo(new THREE.TubeGeometry(curveB, 10, 0.042, 8, false)), scarfMat);
  scarfTailB.position.set(0.08, 0.51, -0.14);
  scarfTailB.scale.set(1.35, 0.48, 1);
  scarfTailB.castShadow = true;
  bodyPivot.add(scarfTailB);

  // Beveled Explorer Backpack + Curved Leather Flap + Rolled Bedroll + Scroll Tube
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.34, -0.26);
  const packBody = new THREE.Mesh(createRoundedBoxGeo(reg, 0.36, 0.38, 0.21, 0.045), leatherMat);
  packBody.castShadow = true;
  const packFlap = new THREE.Mesh(createRoundedBoxGeo(reg, 0.37, 0.14, 0.22, 0.04), leatherMat);
  packFlap.position.set(0, 0.14, 0.01);
  const packBuckleL = new THREE.Mesh(createRoundedBoxGeo(reg, 0.055, 0.065, 0.04, 0.01), goldMat);
  packBuckleL.position.set(-0.1, 0.06, -0.11);
  const packBuckleR = new THREE.Mesh(createRoundedBoxGeo(reg, 0.055, 0.065, 0.04, 0.01), goldMat);
  packBuckleR.position.set(0.1, 0.06, -0.11);
  const bedroll = new THREE.Mesh(reg.trackGeo(new THREE.CapsuleGeometry(0.082, 0.28, 8, 12)), creamMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.25, 0);
  const scrollCase = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 10)), goldMat);
  scrollCase.rotation.z = Math.PI / 2;
  scrollCase.position.set(0, -0.17, -0.06);
  backpack.add(packBody, packFlap, packBuckleL, packBuckleR, bedroll, scrollCase);
  bodyPivot.add(backpack);

  // Expressive Sculpted Hero Fox Head Assembly (NO pointed cone snout!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.78, 0.04);
  bodyPivot.add(headPivot);

  // High-resolution sculpted fox cranium: deform a dense UV surface into a
  // broad cheek / tapered muzzle silhouette (not a stack of primitive balls).
  const craniumGeo = new THREE.SphereGeometry(0.32, 48, 36);
  const craniumPos = craniumGeo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < craniumPos.count; i++) {
    const x = craniumPos.getX(i);
    const y = craniumPos.getY(i);
    const z = craniumPos.getZ(i);
    const front = Math.max(0, z / 0.32);
    const cheekBand = Math.exp(-Math.pow((y + 0.085) / 0.15, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.17) / 0.12, 2));
    const taper = 1 - 0.20 * Math.pow(front, 1.65);
    craniumPos.setXYZ(
      i,
      x * 1.12 * taper * (1 + cheekBand * 0.10),
      y * 0.96 - 0.025 * front * front + cheekBand * 0.012,
      z + 0.105 * front * front,
    );
  }
  craniumGeo.computeVertexNormals();
  const cranium = new THREE.Mesh(reg.trackGeo(craniumGeo), furMat);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headPivot.add(cranium);

  // Fine sculpted fur silhouette: a single low-poly tuft mesh is instanced over
  // the cranium surface. This adds a soft, groomed edge in close camera shots
  // without hundreds of individual draw calls or changing the fox proportions.
  const furTuftGeo = reg.trackGeo(new THREE.ConeGeometry(0.024, 0.12, 5, 1));
  // A denser single-batch coat gives the head a softer, less plastic silhouette
  // while keeping the added fur to one draw call on mobile GPUs.
  const furTufts = new THREE.InstancedMesh(furTuftGeo, furMat, 192);
  furTufts.name = "LexiHeadGroomedFur";
  furTufts.castShadow = true;
  furTufts.receiveShadow = true;
  const furDummy = new THREE.Object3D();
  const furNormal = new THREE.Vector3();
  let furIndex = 0;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < 300 && furIndex < 192; i++) {
    const yUnit = 1 - (i / 179) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
    const theta = goldenAngle * i;
    const xUnit = Math.cos(theta) * ring;
    const zUnit = Math.sin(theta) * ring;
    // Keep the eye line and muzzle readable; groom the crown, temples and back.
    if (zUnit > 0.68 && yUnit < 0.52 && yUnit > -0.28 && Math.abs(xUnit) < 0.72) continue;
    furNormal.set(xUnit / 1.12, yUnit / 0.96, zUnit).normalize();
    furDummy.position.set(xUnit * 0.32, yUnit * 0.32, zUnit * 0.32);
    furDummy.position.addScaledVector(furNormal, 0.026);
    furDummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), furNormal);
    const tuftScale = 0.72 + ((i * 17) % 7) * 0.075;
    furDummy.scale.set(0.78, tuftScale, 0.78);
    furDummy.updateMatrix();
    furTufts.setMatrixAt(furIndex++, furDummy.matrix);
  }
  furTufts.count = furIndex;
  furTufts.instanceMatrix.needsUpdate = true;
  headPivot.add(furTufts);

  // Flowing forehead crest locks: tapered, swept-back sculpted fur instead of blobs.
  for (let f = 0; f < 3; f++) {
    const x = (f - 1) * 0.052;
    const crest = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(x * 0.72, 0.205, 0.105 - f * 0.018),
      new THREE.Vector3(x, 0.265, 0.145 - f * 0.018),
      new THREE.Vector3(x * 1.12, 0.315 - Math.abs(f - 1) * 0.012, 0.205 - f * 0.018),
      new THREE.Vector3(x * 1.28, 0.345 - Math.abs(f - 1) * 0.018, 0.245 - f * 0.018),
    ], [0.058, 0.052, 0.028, 0.001], 16, 22), furMat);
    crest.castShadow = true;
    headPivot.add(crest);
  }

  // Plush cream cheek silhouette built from six curved tapered locks.
  for (const side of [-1, 1] as const) {
    for (let t = 0; t < 3; t++) {
      const x = side * (0.17 + t * 0.057);
      const y = -0.045 + t * 0.018;
      const z = 0.155 - t * 0.035;
      const radius = 0.074 - t * 0.008;
      const cheekTuft = new THREE.Mesh(createTaperedOrganicTube(reg, [
        new THREE.Vector3(x - side * 0.045, y + 0.075, z - 0.018),
        new THREE.Vector3(x, y + 0.018, z + 0.018),
        new THREE.Vector3(x + side * 0.035, y - 0.045, z + 0.012),
        new THREE.Vector3(x + side * 0.078, y - 0.105, z - 0.012),
      ], [radius * 0.64, radius, radius * 0.68, 0.001], 18, 24), creamMat);
      cheekTuft.castShadow = true;
      cheekTuft.receiveShadow = true;
      headPivot.add(cheekTuft);
    }
  }

  // Rounded Sculpted Muzzle (nasal bridge + cream whisker pads + chin + glossy button nose)
  const muzzleBridge = new THREE.Mesh(
    createTaperedOrganicTube(reg, [
      new THREE.Vector3(0, -0.025, 0.17),
      new THREE.Vector3(0, -0.055, 0.235),
      new THREE.Vector3(0, -0.075, 0.305),
      new THREE.Vector3(0, -0.07, 0.365),
    ], [0.105, 0.092, 0.068, 0.035], 24, 32),
    creamMat,
  );
  muzzleBridge.castShadow = true;
  headPivot.add(muzzleBridge);

  for (const side of [-1, 1] as const) {
    const padGeo = new THREE.SphereGeometry(0.082, 28, 20);
    const padPos = padGeo.attributes["position"] as THREE.BufferAttribute;
    for (let i = 0; i < padPos.count; i++) {
      const x = padPos.getX(i);
      const y = padPos.getY(i);
      const z = padPos.getZ(i);
      // Slightly fuller forward-facing whisker cushions, tapered toward the nose.
      const taper = 1 - Math.max(0, z) * 0.13;
      padPos.setXYZ(i, x * taper, y * (1 + Math.max(0, -y) * 0.08), z * 1.08);
    }
    padGeo.computeVertexNormals();
    const whiskerPad = new THREE.Mesh(reg.trackGeo(padGeo), creamMat);
    whiskerPad.position.set(side * 0.055, -0.095, 0.305);
    whiskerPad.scale.set(1.05, 0.82, 1.12);
    whiskerPad.castShadow = true;
    headPivot.add(whiskerPad);
  }

  const chin = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.075, 24, 18)), creamMat);
  chin.position.set(0, -0.135, 0.28);
  chin.scale.set(1.1, 0.7, 1.05);
  chin.castShadow = true;
  headPivot.add(chin);

  // Soft triangular fox nose with a rounded bridge, subtle nostrils and wet highlight.
  const noseGeo = new THREE.SphereGeometry(0.046, 32, 24);
  const nosePos = noseGeo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < nosePos.count; i++) {
    const x = nosePos.getX(i);
    const y = nosePos.getY(i);
    const z = nosePos.getZ(i);
    const lowerTaper = 1 - Math.max(0, -y) * 0.34;
    nosePos.setXYZ(i, x * lowerTaper, y * 0.82, z * (1 - Math.max(0, y) * 0.18));
  }
  noseGeo.computeVertexNormals();
  const noseMat = reg.trackMat(new THREE.MeshPhysicalMaterial({
    color: "#21151a",
    roughness: 0.2,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  }));
  const nose = new THREE.Mesh(reg.trackGeo(noseGeo), noseMat);
  nose.position.set(0, -0.048, 0.39);
  nose.scale.set(1.18, 0.92, 0.92);
  nose.castShadow = true;
  headPivot.add(nose);

  const nostrilMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#120d12", roughness: 0.72 }));
  for (const side of [-1, 1] as const) {
    const nostril = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.007, 12, 8)), nostrilMat);
    nostril.position.set(side * 0.022, -0.052, 0.428);
    nostril.scale.set(1.35, 0.72, 0.42);
    headPivot.add(nostril);
  }
  const noseGlint = new THREE.Mesh(
    reg.trackGeo(new THREE.SphereGeometry(0.006, 12, 8)),
    whiteGlossMat,
  );
  noseGlint.position.set(-0.012, -0.031, 0.429);
  noseGlint.scale.set(1.1, 0.65, 0.35);
  headPivot.add(noseGlint);

  // Expressive layered eyes with sculpted lids, radial iris detail and swept brows.
  const makeEye = (side: -1 | 1) => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.145, 0.055, 0.265);
    eg.rotation.y = side * 0.24;

    const sclera = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.081, 32, 24)), whiteGlossMat);
    sclera.scale.set(1.04, 1.16, 0.58);
    const rim = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.075, 0.010, 12, 36)), creamMat);
    rim.position.z = 0.018;
    rim.scale.set(1.0, 1.12, 0.7);

    const iris = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.061, 28, 22)), irisMat);
    iris.position.set(0, -0.002, 0.034);
    iris.scale.set(1.0, 1.12, 0.58);
    const irisRing = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.049, 0.0045, 8, 32)), goldMat);
    irisRing.position.set(0, -0.002, 0.058);
    irisRing.scale.set(1.0, 1.12, 0.45);
    const pupil = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.034, 24, 18)), pupilMat);
    pupil.position.set(0, -0.002, 0.064);
    pupil.scale.set(0.94, 1.12, 0.55);

    const catchlightBig = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.019, 16, 12)), whiteGlossMat);
    catchlightBig.position.set(-0.021, 0.026, 0.087);
    const catchlightSmall = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.009, 12, 10)), whiteGlossMat);
    catchlightSmall.position.set(0.019, -0.018, 0.087);

    const upperLashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.078, 0.022, 0.034),
      new THREE.Vector3(-0.052, 0.073, 0.039),
      new THREE.Vector3(0, 0.086, 0.041),
      new THREE.Vector3(0.052, 0.068, 0.039),
      new THREE.Vector3(0.078, 0.018, 0.032),
    ]);
    const upperLash = new THREE.Mesh(reg.trackGeo(new THREE.TubeGeometry(upperLashCurve, 24, 0.009, 8, false)), darkFurMat);
    upperLash.castShadow = true;

    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.075, 0.115, 0.006),
      new THREE.Vector3(-0.035, 0.145, 0.018),
      new THREE.Vector3(0.025, 0.148, 0.018),
      new THREE.Vector3(0.082, 0.112, 0.004),
    ]);
    const brow = new THREE.Mesh(reg.trackGeo(new THREE.TubeGeometry(browCurve, 20, 0.014, 10, false)), darkFurMat);
    brow.rotation.z = side * -0.08;
    brow.castShadow = true;

    eg.add(sclera, rim, iris, irisRing, pupil, catchlightBig, catchlightSmall, upperLash, brow);
    headPivot.add(eg);
    return eg;
  };
  const eyeL = makeEye(-1);
  const eyeR = makeEye(1);

  // Sculpted fox ears: smooth lathed outer shell with inset, curved organic inner fur.
  const earProfileControl = [
    new THREE.Vector2(0.14, 0),
    new THREE.Vector2(0.132, 0.075),
    new THREE.Vector2(0.108, 0.17),
    new THREE.Vector2(0.073, 0.27),
    new THREE.Vector2(0.034, 0.365),
    new THREE.Vector2(0.004, 0.425),
  ];
  const earProfile = new THREE.SplineCurve(earProfileControl).getPoints(36);
  const earOuterGeo = reg.trackGeo(new THREE.LatheGeometry(earProfile, 32));
  const makeEar = (side: -1 | 1) => {
    const eg = new THREE.Group();
    eg.position.set(side * 0.21, 0.23, -0.01);
    eg.rotation.z = -side * 0.26;
    eg.rotation.y = side * 0.18;

    const outer = new THREE.Mesh(earOuterGeo, furMat);
    outer.scale.set(1.0, 1.0, 0.68);
    outer.castShadow = true;
    outer.receiveShadow = true;

    const inner = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(0, 0.035, 0.052),
      new THREE.Vector3(0, 0.105, 0.064),
      new THREE.Vector3(0, 0.195, 0.058),
      new THREE.Vector3(0, 0.285, 0.041),
      new THREE.Vector3(0, 0.355, 0.018),
    ], [0.068, 0.061, 0.047, 0.027, 0.004], 20, 28), earInnerMat);
    inner.scale.set(0.88, 1.0, 0.30);
    inner.castShadow = true;

    const darkTip = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(0, 0.325, 0.018),
      new THREE.Vector3(0, 0.365, 0.016),
      new THREE.Vector3(0, 0.405, 0.009),
      new THREE.Vector3(0, 0.425, 0.002),
    ], [0.038, 0.029, 0.014, 0.001], 16, 18), darkFurMat);
    darkTip.scale.set(0.92, 1.0, 0.30);

    eg.add(outer, inner, darkTip);
    headPivot.add(eg);
    return eg;
  };
  const earL = makeEar(-1);
  const earR = makeEar(1);

  // Articulated explorer arms: continuous tapered fur forms under tailored sleeves.
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.29, 0.45, 0.02);
    const sleeve = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.098, 24, 18)), tunicMat);
    sleeve.scale.set(1.02, 1.12, 1.02);
    sleeve.castShadow = true;
    const fore = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(0, -0.055, 0),
      new THREE.Vector3(side * 0.012, -0.13, 0.006),
      new THREE.Vector3(side * 0.018, -0.22, 0.018),
      new THREE.Vector3(side * 0.012, -0.29, 0.025),
    ], [0.067, 0.061, 0.052, 0.045], 16, 24), furMat);
    fore.castShadow = true;
    const glove = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(0, -0.255, 0.025),
      new THREE.Vector3(0, -0.30, 0.035),
      new THREE.Vector3(0, -0.355, 0.05),
    ], [0.065, 0.069, 0.052], 16, 18), leatherMat);
    const cuffRim = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.067, 0.012, 10, 20)), goldMat);
    cuffRim.rotation.x = Math.PI / 2;
    cuffRim.position.set(0, -0.245, 0.025);
    const hand = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.069, 20, 16)), darkFurMat);
    hand.position.set(0, -0.37, 0.055);
    hand.scale.set(0.92, 0.82, 1.05);
    arm.add(sleeve, fore, glove, cuffRim, hand);
    bodyPivot.add(arm);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Rounded tapered legs and sculpted boots retain the existing animation pivots.
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0, 0);
    const thigh = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(0, -0.045, 0),
      new THREE.Vector3(0, -0.12, 0.008),
      new THREE.Vector3(0, -0.205, 0.018),
    ], [0.085, 0.082, 0.072], 18, 22), trousersMat);
    thigh.castShadow = true;
    const bootShaft = new THREE.Mesh(createTaperedOrganicTube(reg, [
      new THREE.Vector3(0, -0.22, 0.015),
      new THREE.Vector3(0, -0.31, 0.025),
      new THREE.Vector3(0, -0.405, 0.035),
      new THREE.Vector3(0, -0.455, 0.05),
    ], [0.085, 0.09, 0.083, 0.09], 18, 24), leatherMat);
    bootShaft.castShadow = true;
    const bootCuff = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.087, 0.018, 10, 22)), leatherMat);
    bootCuff.position.set(0, -0.255, 0.02);
    bootCuff.rotation.x = Math.PI / 2;
    const bootSole = new THREE.Mesh(createRoundedBoxGeo(reg, 0.17, 0.052, 0.27, 0.025), darkFurMat);
    bootSole.position.set(0, -0.49, 0.07);
    const bootToe = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.09, 20, 16)), darkFurMat);
    bootToe.position.set(0, -0.46, 0.105);
    bootToe.scale.set(0.98, 0.68, 1.34);
    leg.add(thigh, bootShaft, bootCuff, bootSole, bootToe);
    bodyPivot.add(leg);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // One continuous plush S-curve tail with a softly tapered cream terminal plume.
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.09, -0.2);
  bodyPivot.add(tailPivot);
  const tailBody = new THREE.Mesh(createTaperedOrganicTube(reg, [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.09, -0.13),
    new THREE.Vector3(0.015, 0.20, -0.31),
    new THREE.Vector3(0.035, 0.30, -0.49),
    new THREE.Vector3(0.045, 0.35, -0.62),
  ], [0.09, 0.18, 0.245, 0.22, 0.15], 24, 48), furMat);
  tailBody.castShadow = true;
  const tailTip = new THREE.Mesh(createTaperedOrganicTube(reg, [
    new THREE.Vector3(0.045, 0.35, -0.56),
    new THREE.Vector3(0.04, 0.39, -0.68),
    new THREE.Vector3(0.025, 0.43, -0.81),
    new THREE.Vector3(0.01, 0.45, -0.94),
  ], [0.16, 0.14, 0.085, 0.008], 20, 30), creamMat);
  tailTip.castShadow = true;
  tailPivot.add(tailBody, tailTip);

  // Fine tactile whiskers and a small curved smile make the face read clearly
  // at close camera distance, rather than as a smooth toy-like sphere.
  const whiskerMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#78350f", roughness: 0.82, transparent: true, opacity: 0.72 }),
  );
  for (const side of [-1, 1] as const) {
    for (let w = 0; w < 3; w++) {
      const y = -0.105 + w * 0.035;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.095, y, 0.31),
        new THREE.Vector3(side * 0.19, y + (w - 1) * 0.018, 0.315),
        new THREE.Vector3(side * (0.29 + w * 0.012), y + (w - 1) * 0.045, 0.29),
      ]);
      const whisker = new THREE.Mesh(
        reg.trackGeo(new THREE.TubeGeometry(curve, 8, 0.0045, 5, false)),
        whiskerMat,
      );
      headPivot.add(whisker);
    }
  }
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.045, -0.145, 0.342),
    new THREE.Vector3(0, -0.19, 0.355),
    new THREE.Vector3(0.045, -0.145, 0.342),
  );
  const smile = new THREE.Mesh(
    reg.trackGeo(new THREE.TubeGeometry(smileCurve, 10, 0.009, 6, false)),
    darkFurMat,
  );
  headPivot.add(smile);

  // Golden-Cyan Dash Strike Slash Arc VFX (only visible when Lexi strikes!)
  const slashArc = new THREE.Mesh(
    reg.trackGeo(new THREE.RingGeometry(0.75, 1.38, 24, 1, -0.4, Math.PI * 0.95)),
    reg.trackMat(
      new THREE.MeshBasicMaterial({
        color: "#7dd3fc",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.set(0, 0.85, 0.55);
  root.add(slashArc);

  return {
    root,
    bodyPivot,
    headPivot,
    tailPivot,
    scarfTailA,
    scarfTailB,
    armL,
    armR,
    legL,
    legR,
    earL,
    earR,
    eyeL,
    eyeR,
    pendantCore,
    slashArc,
    furMat,
    shadowDisc,
    pose: {
      bodyY: 0.56,
      bodyPitch: 0,
      bodyScaleY: 1,
      headPitch: 0,
      headRoll: 0,
      armLx: 0,
      armRx: 0,
      armLz: -0.12,
      armRz: 0.12,
      legLx: 0,
      legRx: 0,
      tailYaw: 0,
      tailPitch: 0.18,
      slashOpacity: 0,
    },
  };
}

/**
 * Drives all 8 Lexi animation states with damped smooth blending across transitions,
 * natural ear flutter, billowing scarf ribbons, blinking, pendant shimmer, and dash strike arc.
 */
export function animateLexiFox3D(
  rig: LexiFox3DRig,
  state: LexiAnimState,
  elapsed: number,
  invulnTimer: number,
  dt = 1 / 60,
): void {
  if (invulnTimer > 0 && Math.floor(invulnTimer * 16) % 2 === 0) {
    rig.furMat.emissive.setHex(0x991b1b);
    rig.furMat.emissiveIntensity = 0.65;
  } else {
    rig.furMat.emissive.setHex(0x000000);
    rig.furMat.emissiveIntensity = 0;
  }

  // Pendant pulse, soft double-blinks, and tiny living eye movements.
  // A smooth envelope avoids the mechanical snap of a binary blink.
  const blinkWave = elapsed % 4.35;
  const blinkPulse = (start: number, duration: number) => {
    const t = (blinkWave - start) / duration;
    if (t <= 0 || t >= 1) return 0;
    return Math.sin(Math.PI * t) ** 1.7;
  };
  const blinkAmount = Math.max(
    blinkPulse(3.98, 0.22),
    blinkPulse(4.23, 0.12) * 0.72,
  );
  const eyeScaleY = 1 - blinkAmount * 0.91;
  rig.eyeL.scale.y = eyeScaleY;
  rig.eyeR.scale.y = eyeScaleY;
  const gazeX = Math.sin(elapsed * 0.72) * 0.012;
  const gazeY = Math.sin(elapsed * 0.51 + 0.8) * 0.009;
  rig.eyeL.rotation.x = gazeY;
  rig.eyeR.rotation.x = gazeY * 0.92;
  rig.eyeL.rotation.z = gazeX;
  rig.eyeR.rotation.z = gazeX * 0.82;
  rig.pendantCore.rotation.y = elapsed * 2.1;

  let targetBodyY = 0.56;
  let targetBodyPitch = 0;
  let targetBodyScaleY = 1;
  let targetHeadPitch = 0;
  let targetHeadRoll = 0;
  let targetArmLx = 0;
  let targetArmRx = 0;
  let targetArmLz = -0.14;
  let targetArmRz = 0.14;
  let targetLegLx = 0;
  let targetLegRx = 0;
  let tailWagSpeed = 3.0;
  let tailWagAmp = 0.28;
  let targetSlashOpacity = 0;
  let strideFreq = 0;

  switch (state) {
    case "idle":
      targetBodyY = 0.56 + Math.sin(elapsed * 2.4) * 0.024;
      targetHeadPitch = Math.sin(elapsed * 1.4) * 0.055;
      targetHeadRoll = Math.sin(elapsed * 0.9) * 0.045;
      break;
    case "walking": {
      strideFreq = 9.2;
      const swing = Math.sin(elapsed * strideFreq) * 0.64;
      targetBodyY = 0.56 + Math.abs(Math.sin(elapsed * strideFreq)) * 0.055;
      targetBodyPitch = 0.09;
      targetLegLx = swing;
      targetLegRx = -swing;
      targetArmLx = -swing * 0.85;
      targetArmRx = swing * 0.85;
      tailWagSpeed = 6.2;
      tailWagAmp = 0.36;
      break;
    }
    case "running": {
      strideFreq = 14.5;
      const swing = Math.sin(elapsed * strideFreq) * 0.94;
      targetBodyY = 0.58 + Math.abs(Math.sin(elapsed * strideFreq)) * 0.095;
      targetBodyPitch = 0.22;
      targetLegLx = swing;
      targetLegRx = -swing;
      targetArmLx = -swing * 0.9;
      targetArmRx = swing * 0.9;
      tailWagSpeed = 9.8;
      tailWagAmp = 0.45;
      break;
    }
    case "jumping":
      targetBodyY = 0.64;
      targetBodyPitch = -0.16;
      targetHeadPitch = -0.14;
      targetLegLx = -0.75;
      targetLegRx = 0.55;
      targetArmLx = -0.95;
      targetArmRx = -0.72;
      targetArmLz = -0.35;
      targetArmRz = 0.35;
      break;
    case "landing":
      targetBodyY = 0.48;
      targetBodyScaleY = 0.85;
      targetBodyPitch = 0.16;
      targetArmLz = -0.46;
      targetArmRz = 0.46;
      break;
    case "victory":
      targetBodyY = 0.62 + Math.abs(Math.sin(elapsed * 7.8)) * 0.24;
      targetBodyPitch = -0.1;
      targetHeadRoll = Math.sin(elapsed * 6) * 0.14;
      targetArmLx = -2.35;
      targetArmRx = -2.35;
      targetArmLz = -0.25;
      targetArmRz = 0.25;
      tailWagSpeed = 12.5;
      tailWagAmp = 0.68;
      break;
    case "damage":
      targetBodyY = 0.52;
      targetBodyPitch = -0.28;
      targetHeadRoll = Math.sin(elapsed * 24) * 0.24;
      break;
    case "interaction":
      targetBodyY = 0.56 + Math.sin(elapsed * 12) * 0.04;
      targetBodyPitch = 0.2;
      targetHeadPitch = 0.12;
      targetArmRx = -1.35 + Math.sin(elapsed * 18) * 0.45;
      targetArmLx = 0.45;
      targetSlashOpacity = 0.72;
      rig.slashArc.rotation.z = Math.sin(elapsed * 16) * 0.65;
      tailWagSpeed = 9;
      tailWagAmp = 0.5;
      break;
  }

  const p = rig.pose;
  const blend = 16;
  const safeDt = Math.min(0.05, Math.max(0.001, dt));
  p.bodyY = THREE.MathUtils.damp(p.bodyY, targetBodyY, blend, safeDt);
  p.bodyPitch = THREE.MathUtils.damp(p.bodyPitch, targetBodyPitch, blend, safeDt);
  p.bodyScaleY = THREE.MathUtils.damp(p.bodyScaleY, targetBodyScaleY, blend, safeDt);
  p.headPitch = THREE.MathUtils.damp(p.headPitch, targetHeadPitch, blend, safeDt);
  p.headRoll = THREE.MathUtils.damp(p.headRoll, targetHeadRoll, blend, safeDt);
  p.armLx = THREE.MathUtils.damp(p.armLx, targetArmLx, blend, safeDt);
  p.armRx = THREE.MathUtils.damp(p.armRx, targetArmRx, blend, safeDt);
  p.armLz = THREE.MathUtils.damp(p.armLz, targetArmLz, blend, safeDt);
  p.armRz = THREE.MathUtils.damp(p.armRz, targetArmRz, blend, safeDt);
  p.legLx = THREE.MathUtils.damp(p.legLx, targetLegLx, blend, safeDt);
  p.legRx = THREE.MathUtils.damp(p.legRx, targetLegRx, blend, safeDt);
  p.tailYaw = THREE.MathUtils.damp(p.tailYaw, Math.sin(elapsed * tailWagSpeed) * tailWagAmp, 12, safeDt);
  p.tailPitch = THREE.MathUtils.damp(
    p.tailPitch,
    0.16 + Math.cos(elapsed * (tailWagSpeed * 0.55)) * 0.08,
    12,
    safeDt,
  );
  p.slashOpacity = THREE.MathUtils.damp(p.slashOpacity, targetSlashOpacity, 22, safeDt);

  rig.bodyPivot.position.y = p.bodyY;
  rig.bodyPivot.rotation.x = p.bodyPitch;
  rig.bodyPivot.scale.set(1, p.bodyScaleY, 1);
  rig.headPivot.rotation.x = p.headPitch;
  rig.headPivot.rotation.z = p.headRoll;
  rig.armL.rotation.x = p.armLx;
  rig.armR.rotation.x = p.armRx;
  rig.armL.rotation.z = p.armLz;
  rig.armR.rotation.z = p.armRz;
  rig.legL.rotation.x = p.legLx;
  rig.legR.rotation.x = p.legRx;
  (rig.slashArc.material as THREE.MeshBasicMaterial).opacity = p.slashOpacity;

  // Secondary motion gives the fox a more alive, layered performance:
  // ears react independently, the tail has a soft follow-through, and the scarf
  // ribbons lag behind locomotion instead of moving like rigid hinges.
  const locomotion = strideFreq > 0 ? Math.min(1, strideFreq / 14.5) : 0;
  const alertBeat = state === "interaction" ? Math.sin(elapsed * 10) : 0;
  const idleEarTilt = state === "idle" ? Math.sin(elapsed * 0.82) * 0.035 : 0;
  // Ears communicate the current emotion: perk up when curious or victorious,
  // angle back during damage, and settle with soft independent follow-through.
  const earAlert = state === "interaction" || state === "jumping" ? 0.16
    : state === "victory" ? 0.22
      : state === "damage" ? -0.2 : 0;
  const earRunFold = state === "running" ? -0.075 : state === "walking" ? -0.025 : 0;
  const earSwayL = Math.sin(elapsed * (2.1 + locomotion * 3.2)) * (0.045 + locomotion * 0.035);
  const earSwayR = Math.cos(elapsed * (2.4 + locomotion * 2.8) + 0.6) * (0.05 + locomotion * 0.04);
  const earBlend = 13;
  rig.earL.rotation.x = THREE.MathUtils.damp(rig.earL.rotation.x, earSwayL + earRunFold - earAlert * 0.28, earBlend, safeDt);
  rig.earR.rotation.x = THREE.MathUtils.damp(rig.earR.rotation.x, earSwayR + earRunFold * 0.8 - earAlert * 0.22, earBlend, safeDt);
  rig.earL.rotation.z = THREE.MathUtils.damp(rig.earL.rotation.z, -0.035 + idleEarTilt - alertBeat * 0.025 - earAlert, earBlend, safeDt);
  rig.earR.rotation.z = THREE.MathUtils.damp(rig.earR.rotation.z, 0.035 - idleEarTilt + alertBeat * 0.025 + earAlert * 0.72, earBlend, safeDt);

  // Tail roll adds a visible third axis of motion and a small delayed counter-sway.
  rig.tailPivot.rotation.y = p.tailYaw;
  rig.tailPivot.rotation.x = p.tailPitch + Math.sin(elapsed * (tailWagSpeed * 0.5) - 0.7) * tailWagAmp * 0.12;
  rig.tailPivot.rotation.z = Math.sin(elapsed * (tailWagSpeed * 0.72) - 0.9) * tailWagAmp * 0.16;

  const scarfPhase = elapsed * (5.2 + locomotion * 5.5) + strideFreq * 0.2;
  rig.scarfTailA.rotation.y = Math.sin(scarfPhase) * (0.2 + locomotion * 0.16);
  rig.scarfTailA.rotation.x = Math.cos(scarfPhase * 0.72) * (0.08 + locomotion * 0.13);
  rig.scarfTailB.rotation.y = Math.cos(scarfPhase * 0.91 + 0.8) * (0.18 + locomotion * 0.15);
  rig.scarfTailB.rotation.x = Math.sin(scarfPhase * 0.67 + 0.5) * (0.07 + locomotion * 0.12);

  // Tiny gaze drift prevents the face from feeling frozen between actions.
  const gaze = state === "idle" ? Math.sin(elapsed * 0.63) * 0.035 : alertBeat * 0.018;
  rig.eyeL.rotation.y = gaze;
  rig.eyeR.rotation.y = gaze;
}

// ---- Sculpted Floating Island World Assembly (7 Distinct Biomes + AAA Foliage & Architecture) ----

export interface DynamicWorldRefs {
  group: THREE.Group;
  clouds: Array<{ mesh: THREE.Group; speed: number; baseZ: number }>;
  waterfallTextures: THREE.CanvasTexture[];
  waterTextures: THREE.CanvasTexture[];
  waterWaveMaterials: THREE.Material[];
  flickerFlames: THREE.Mesh[];
  sailboat: { mesh: THREE.Group; baseY: number } | null;
  portalVortex: THREE.Mesh;
  astrolabeRings: THREE.Mesh[];
  windFoliage: THREE.InstancedMesh | null;
  ambientPoints: THREE.Points;
  ambientBaseY: Float32Array;
  collectibleMeshes: Map<string, THREE.Group>;
  chestMeshes: Map<string, { root: THREE.Group; lidPivot: THREE.Group; glow: THREE.Mesh; beam: THREE.Mesh }>;
  gateMeshes: Map<string, { root: THREE.Group; bars: THREE.Group; runeCrystal: THREE.Mesh }>;
  bridgeMeshes: Map<string, { mesh: THREE.Object3D; baseY: number }>;
  npcMeshes: Map<string, { root: THREE.Group; marker: THREE.Mesh }>;
  enemyMeshes: Map<string, { root: THREE.Group; body: THREE.Object3D }>;
  bossRig: {
    root: THREE.Group;
    body: THREE.Group;
    telegraphRing: THREE.Mesh;
    wings?: [THREE.Mesh, THREE.Mesh];
    rings?: THREE.Mesh[];
    breathCone?: THREE.Mesh;
  } | null;
  portalMesh: THREE.Group;
  particles: {
    points: THREE.Points;
    positions: Float32Array;
    velocities: Float32Array;
    ages: Float32Array;
    spawnBurst: (x: number, y: number, z: number, count?: number) => void;
    update: (dt: number) => void;
  };
}

function createTerrainMesh(
  bp: Island3DBlueprint,
  reg: DisposableRegistry,
  groundTextures: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  cobbleMap: THREE.CanvasTexture,
  cobbleBump: THREE.CanvasTexture,
  quality: QualityProfile,
  flickerFlames: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  const radius = bp.radius;
  const rings = 64;
  const sectors = 112;
  const vertices: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cGrassA = new THREE.Color(bp.palette.grassPrimary);
  const cGrassB = new THREE.Color(bp.palette.grassSecondary);
  const cStone = new THREE.Color(bp.palette.cliffStone);
  const cPathDirt = new THREE.Color(
    bp.islandId === "dragons_challenge"
      ? "#29201c"
      : bp.islandId === "legendary_island"
        ? "#312e81"
        : bp.islandId === "crystal_mountain"
          ? "#334155"
          : "#8d7453",
  );
  const cBeachSand = new THREE.Color("#f3d79b");
  const cSnow = new THREE.Color("#f1f5f9");
  const tmpC = new THREE.Color();

  const centerH = groundHeightAt(bp.islandId, 0, 0);
  vertices.push(0, centerH, 0);
  uvs.push(0.5, 0.5);
  colors.push(cGrassA.r, cGrassA.g, cGrassA.b);

  for (let r = 1; r <= rings; r++) {
    const rad = (r / rings) * radius;
    for (let s = 0; s < sectors; s++) {
      const theta = (s / sectors) * Math.PI * 2;
      const x = Math.cos(theta) * rad;
      const z = Math.sin(theta) * rad;
      const baseY = groundHeightAt(bp.islandId, x, z);
      // Fine-scale organic relief breaks up the perfectly smooth procedural surface.
      // Keep displacement subtle so collision and traversal heights remain authoritative.
      const edgeFade = Math.max(0, 1 - Math.pow(rad / radius, 5));
      const microRelief = (Math.sin(x * 1.7 + Math.cos(z * 1.15)) * Math.cos(z * 1.55 - x * 0.42)) * 0.055 * edgeFade;
      const y = baseY + microRelief;
      vertices.push(x, y, z);
      uvs.push(x / (radius * 2) + 0.5, z / (radius * 2) + 0.5);

      const cliffRimFade = Math.max(0, (rad - (radius - 2.9)) / 2.9);
      const pathCenterX = Math.sin(z * 0.16) * 1.4;
      const distFromPath = Math.abs(x - pathCenterX);
      const onPathCorridor = z >= bp.portal.z + 1.5 && z <= bp.spawn.z + 1.5 && distFromPath < 2.6;

      if (y < 0.08) {
        tmpC.copy(cStone).lerp(bp.islandId === "ocean_of_listening" ? cBeachSand : cGrassA, 0.25);
      } else if (bp.islandId === "ocean_of_listening" && y < 0.92) {
        tmpC.copy(cBeachSand).lerp(cGrassB, Math.max(0, (y - 0.52) * 1.6));
      } else if (y > 2.2) {
        tmpC.copy(cGrassB).lerp(cStone, Math.min(0.62, (y - 2.2) * 0.17));
        if (bp.islandId === "crystal_mountain" && y > 3.1) {
          tmpC.lerp(cSnow, Math.min(0.85, (y - 3.1) * 0.45));
        }
      } else {
        const organic = 0.5 + 0.5 * Math.sin(x * 0.24 + Math.cos(z * 0.21)) * Math.cos(z * 0.22);
        tmpC.copy(cGrassA).lerp(cGrassB, organic * 0.58);
      }

      if (onPathCorridor && y >= 0.08) {
        const pathT = Math.max(0, 1 - distFromPath / 2.6);
        tmpC.lerp(cPathDirt, pathT * 0.68);
      }
      if (cliffRimFade > 0) {
        tmpC.lerp(cStone, cliffRimFade * 0.88);
      }
      colors.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }

  for (let s = 0; s < sectors; s++) {
    const next = (s + 1) % sectors;
    indices.push(0, 1 + next, 1 + s);
  }
  for (let r = 1; r < rings; r++) {
    const rowA = 1 + (r - 1) * sectors;
    const rowB = 1 + r * sectors;
    for (let s = 0; s < sectors; s++) {
      const next = (s + 1) % sectors;
      const a0 = rowA + s;
      const a1 = rowA + next;
      const b0 = rowB + s;
      const b1 = rowB + next;
      indices.push(a0, a1, b1);
      indices.push(a0, b1, b0);
    }
  }

  const terrainGeo = reg.trackGeo(new THREE.BufferGeometry());
  terrainGeo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  terrainGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  terrainGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();

  // Smooth painterly terrain surface (NO harsh low-poly flatShading triangles!)
  const terrainMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: groundTextures.map,
      bumpMap: groundTextures.bumpMap,
      bumpScale: 0.14,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.03,
      flatShading: false,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  g.add(terrainMesh);

  // Irregular Individual Beveled Flagstones along Winding Adventure Trail (InstancedMesh!)
  const flagstoneGeo = createIrregularFlagstoneGeo(reg);
  const flagstoneMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: cobbleMap,
      bumpMap: cobbleBump,
      bumpScale: 0.09,
      roughness: 0.74,
      metalness: 0.08,
    }),
  );

  const stoneTransforms: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; tilt: number; tone: string }> = [];
  const stoneTones =
    bp.islandId === "legendary_island"
      ? ["#fef3c7", "#fde68a", "#e2e8f0"]
      : bp.islandId === "dragons_challenge"
        ? ["#57534e", "#44403c", "#78716c"]
        : bp.islandId === "crystal_mountain"
          ? ["#cbd5e1", "#bae6fd", "#94a3b8"]
          : ["#d6d3d1", "#a8a29e", "#c7bfb3", "#b8b0a4"];

  let stoneIdx = 0;
  for (let z = bp.spawn.z - 0.5; z >= bp.portal.z + 2; z -= 0.92) {
    const bridgeOver = bp.bridges.some((b) => Math.abs(z - b.z) < b.length * 0.48 && b.axis === "z");
    if (bridgeOver) continue;
    const xCurve = Math.sin(z * 0.16) * 1.4;
    const rowCount = stoneIdx % 2 === 0 ? 3 : 2;
    for (let c = 0; c < rowCount; c++) {
      const offsetX = rowCount === 3 ? (c - 1) * 0.88 : (c - 0.5) * 0.96;
      const sxPos = xCurve + offsetX + Math.sin(stoneIdx * 3.7 + c) * 0.12;
      const szPos = z + Math.cos(stoneIdx * 2.3 + c) * 0.14;
      const py = groundHeightAt(bp.islandId, sxPos, szPos);
      if (py < 0.05) continue;
      stoneTransforms.push({
        x: sxPos,
        y: py + 0.035,
        z: szPos,
        sx: 0.75 + ((stoneIdx + c) % 3) * 0.18,
        sy: 0.85,
        sz: 0.72 + ((stoneIdx * 2 + c) % 3) * 0.14,
        yaw: ((stoneIdx * 1.7 + c * 2.1) % (Math.PI * 2)),
        tilt: (Math.sin(stoneIdx + c) * 0.04),
        tone: stoneTones[(stoneIdx + c) % stoneTones.length]!,
      });
    }
    stoneIdx++;
  }

  if (stoneTransforms.length > 0) {
    const flagstones = new THREE.InstancedMesh(flagstoneGeo, flagstoneMat, stoneTransforms.length);
    flagstones.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    for (let i = 0; i < stoneTransforms.length; i++) {
      const st = stoneTransforms[i]!;
      dummy.position.set(st.x, st.y, st.z);
      dummy.rotation.set(st.tilt, st.yaw, st.tilt * 0.5);
      dummy.scale.set(st.sx, st.sy, st.sz);
      dummy.updateMatrix();
      flagstones.setMatrixAt(i, dummy.matrix);
      tmpCol.set(st.tone);
      flagstones.setColorAt(i, tmpCol);
    }
    flagstones.instanceMatrix.needsUpdate = true;
    if (flagstones.instanceColor) flagstones.instanceColor.needsUpdate = true;
    flagstones.computeBoundingSphere();
    g.add(flagstones);
  }

  // Warm Glowing Trail Lantern Posts flanking the path every ~11m
  const lanternStoneMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: cobbleMap, roughness: 0.78 }));
  const lanternFlameMat = reg.trackMat(
    new THREE.MeshBasicMaterial({
      color: bp.islandId === "crystal_mountain" || bp.islandId === "ocean_of_listening" ? "#7dd3fc" : "#fde047",
    }),
  );
  for (let lz = bp.spawn.z - 5; lz >= bp.portal.z + 7; lz -= 11) {
    const bridgeOver = bp.bridges.some((b) => Math.abs(lz - b.z) < b.length * 0.65 && b.axis === "z");
    if (bridgeOver) continue;
    const side = Math.round(lz) % 2 === 0 ? 1 : -1;
    const lx = Math.sin(lz * 0.16) * 1.4 + side * 2.55;
    const ly = groundHeightAt(bp.islandId, lx, lz);
    if (ly < 0.15) continue;

    const post = new THREE.Group();
    post.position.set(lx, ly, lz);
    const ped = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.2, 0.28, 1.15, 8)), lanternStoneMat);
    ped.position.y = 0.57;
    ped.castShadow = true;
    const cap = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(0.32, 0.28, 6)), lanternStoneMat);
    cap.position.y = 1.6;
    const flame = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.16, 0)), lanternFlameMat);
    flame.position.y = 1.32;
    flickerFlames.push(flame);
    post.add(ped, cap, flame);
    g.add(post);
  }

  // Sculpted Rugged Floating Island Underside + Multi-Tier Rim Cliff Buttresses (InstancedMesh!)
  const underGeo = reg.trackGeo(new THREE.ConeGeometry(radius * 0.99, radius * 0.62, 32, 6));
  const posAttr = underGeo.attributes["position"]!;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    if (py < radius * 0.24) {
      const jitter = 0.8 + 0.28 * Math.sin(px * 0.31 + pz * 0.27) * Math.cos(py * 0.25);
      posAttr.setXYZ(i, px * jitter, py, pz * jitter);
    }
  }
  underGeo.computeVertexNormals();
  const underMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: bp.palette.cliffStone,
      map: cobbleMap,
      bumpMap: cobbleBump,
      bumpScale: 0.22,
      roughness: 0.92,
      flatShading: true,
    }),
  );
  const underside = new THREE.Mesh(underGeo, underMat);
  underside.rotation.x = Math.PI;
  underside.position.y = -radius * 0.31;
  g.add(underside);

  // Rugged Cliff-Rim Crag Buttresses wrapping around the outer edge
  const cragCount = quality.tier === "eco" ? 20 : 32;
  const cragGeo = reg.trackGeo(new THREE.DodecahedronGeometry(2.1, 1));
  const cragMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: bp.palette.cliffStone,
      bumpMap: cobbleBump,
      bumpScale: 0.18,
      roughness: 0.9,
      flatShading: true,
    }),
  );
  const crags = new THREE.InstancedMesh(cragGeo, cragMat, cragCount);
  const cDummy = new THREE.Object3D();
  for (let i = 0; i < cragCount; i++) {
    const a = (i / cragCount) * Math.PI * 2;
    const rx = Math.cos(a) * (radius - 0.65);
    const rz = Math.sin(a) * (radius - 0.65);
    const ry = groundHeightAt(bp.islandId, rx * 0.94, rz * 0.94);
    cDummy.position.set(rx, ry - 1.35 - (i % 3) * 0.45, rz);
    cDummy.rotation.set((i % 5) * 0.25, a, (i % 3) * 0.2);
    cDummy.scale.set(1.1 + (i % 3) * 0.25, 1.45 + (i % 4) * 0.38, 0.95);
    cDummy.updateMatrix();
    crags.setMatrixAt(i, cDummy.matrix);
  }
  crags.instanceMatrix.needsUpdate = true;
  crags.computeBoundingSphere();
  g.add(crags);

  // Hanging Cliff Roots & Sub-Island Rock Spires
  const vineMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#15803d", roughness: 0.85 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    const spire = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(2.6 + (i % 2) * 1.1, 9.2, 7)), underMat);
    spire.rotation.x = Math.PI;
    spire.position.set(Math.cos(a) * (radius * 0.74), -4.8, Math.sin(a) * (radius * 0.74));
    g.add(spire);
    if (bp.islandId === "welcome_island" || bp.islandId === "forest_of_words" || bp.islandId === "ocean_of_listening") {
      const vine = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.08, 0.04, 6.2, 5)), vineMat);
      vine.position.set(Math.cos(a + 0.2) * (radius - 0.4), -3.2, Math.sin(a + 0.2) * (radius - 0.4));
      g.add(vine);
    }
  }

  return g;
}

// ---- Detailed Landmark Obstacles & Architectural Craft ----

function createObstacleMesh(
  obs: ObstacleSpec,
  bp: Island3DBlueprint,
  reg: DisposableRegistry,
  cobble: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  bark: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  shingle: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
): THREE.Group {
  const g = new THREE.Group();
  const y = groundHeightAt(bp.islandId, obs.x, obs.z);
  g.position.set(obs.x, y, obs.z);

  const barkMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: bark.map,
      bumpMap: bark.bumpMap,
      bumpScale: 0.14,
      roughness: 0.9,
    }),
  );
  const stoneMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: bp.palette.cliffStone,
      map: cobble.map,
      bumpMap: cobble.bumpMap,
      bumpScale: 0.15,
      roughness: 0.86,
      flatShading: true,
    }),
  );

  if (obs.kind === "tree" || obs.kind === "pine") {
    const isOcean = bp.islandId === "ocean_of_listening";
    if (isOcean) {
      // Sculpted Curved Segmented Palm Tree + Coconut Cluster + Arched Palm Fronds
      const segs = 4;
      const segH = (obs.height * 0.84) / segs;
      let curX = 0;
      let curY = 0;
      for (let s = 0; s < segs; s++) {
        const lean = 0.08 + s * 0.065;
        const rBot = 0.34 - s * 0.045;
        const rTop = 0.29 - s * 0.045;
        const seg = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(rTop, rBot, segH + 0.06, 9)), barkMat);
        seg.position.set(curX + Math.sin(lean) * segH * 0.35, curY + segH * 0.5, 0);
        seg.rotation.z = -lean;
        seg.castShadow = true;
        g.add(seg);
        curX += Math.sin(lean) * segH * 0.72;
        curY += Math.cos(lean) * segH;
      }

      const cocoMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#451a03", roughness: 0.78 }));
      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2;
        const coco = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), cocoMat);
        coco.position.set(curX + Math.cos(ang) * 0.22, curY - 0.12, Math.sin(ang) * 0.22);
        g.add(coco);
      }

      const frondMat = reg.trackMat(
        new THREE.MeshStandardMaterial({ color: "#16a34a", roughness: 0.62, side: THREE.DoubleSide }),
      );
      const frondCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.95, 0.32, 0),
        new THREE.Vector3(2.05, -0.15, 0),
        new THREE.Vector3(2.85, -0.78, 0),
      ]);
      const frondGeo = reg.trackGeo(new THREE.TubeGeometry(frondCurve, 10, 0.18, 5, false));
      frondGeo.scale(1, 0.28, 1.85);
      for (let f = 0; f < 8; f++) {
        const frond = new THREE.Mesh(frondGeo, frondMat);
        frond.position.set(curX, curY, 0);
        frond.rotation.y = (f / 8) * Math.PI * 2;
        frond.castShadow = true;
        g.add(frond);
      }
    } else if (obs.kind === "pine") {
      // Sculpted Flared Pine Trunk + 5 Scalloped Drooping Bough Skirts (+ Snow Caps on Crystal Mountain!)
      const trunk = new THREE.Mesh(createFlaredTrunkGeo(reg, 0.36, 0.16, obs.height * 0.55), barkMat);
      trunk.castShadow = true;
      g.add(trunk);

      const leafColor = bp.islandId === "crystal_mountain" ? "#0f766e" : "#15803d";
      const leafMat = reg.trackMat(
        new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.72, flatShading: true }),
      );
      const snowMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.58 }));

      for (let t = 0; t < 5; t++) {
        const boughR = 2.15 - t * 0.33;
        const boughH = 1.65 - t * 0.1;
        const bough = new THREE.Mesh(createScallopedPineBoughGeo(reg, boughR, boughH), leafMat);
        bough.position.y = obs.height * 0.3 + t * 0.92;
        bough.rotation.y = t * 0.55;
        bough.castShadow = true;
        bough.receiveShadow = true;
        g.add(bough);

        if (bp.islandId === "crystal_mountain" && t >= 2) {
          const cap = new THREE.Mesh(createScallopedPineBoughGeo(reg, boughR * 0.72, boughH * 0.55), snowMat);
          cap.position.y = bough.position.y + boughH * 0.24;
          cap.rotation.y = bough.rotation.y;
          g.add(cap);
        }
      }
    } else {
      // Gnarled Fantasy Tree: Flared Trunk + Forked Limbs + Multi-Scale Canopy Clusters + Blossoms
      const trunk = new THREE.Mesh(createFlaredTrunkGeo(reg, 0.44, 0.24, obs.height * 0.48), barkMat);
      trunk.castShadow = true;
      g.add(trunk);

      const branchConfigs: Array<{ pos: [number, number, number]; rot: [number, number, number]; len: number; rad: number }> = [
        { pos: [-0.45, obs.height * 0.44, 0.15], rot: [0.2, 0, 0.65], len: 1.45, rad: 1.25 },
        { pos: [0.48, obs.height * 0.46, -0.2], rot: [-0.25, 0, -0.62], len: 1.5, rad: 1.3 },
        { pos: [0.08, obs.height * 0.48, 0.48], rot: [0.58, 0, -0.15], len: 1.25, rad: 1.1 },
      ];

      const leafColorA =
        bp.islandId === "forest_of_words"
          ? "#10b981"
          : bp.islandId === "welcome_island"
            ? "#22c55e"
            : "#059669";
      const leafColorB = bp.islandId === "forest_of_words" ? "#34d399" : "#4ade80";
      const leafMatA = reg.trackMat(new THREE.MeshStandardMaterial({ color: leafColorA, roughness: 0.72 }));
      const leafMatB = reg.trackMat(new THREE.MeshStandardMaterial({ color: leafColorB, roughness: 0.7 }));

      const crownTop = new THREE.Mesh(reg.trackGeo(new THREE.IcosahedronGeometry(1.58, 2)), leafMatA);
      crownTop.position.set(0, obs.height * 0.68, 0);
      crownTop.scale.set(1.12, 0.88, 1.08);
      crownTop.castShadow = true;
      crownTop.receiveShadow = true;
      g.add(crownTop);

      // Layered canopy lobes create a broad, storybook tree silhouette instead of one simple blob.
      for (let l = 0; l < 7; l++) {
        const a = (l / 7) * Math.PI * 2;
        const lobe = new THREE.Mesh(
          reg.trackGeo(new THREE.IcosahedronGeometry(0.82 + (l % 3) * 0.1, 1)),
          l % 2 === 0 ? leafMatB : leafMatA,
        );
        lobe.position.set(Math.cos(a) * 1.05, obs.height * 0.59 + (l % 3) * 0.22, Math.sin(a) * 1.05);
        lobe.scale.set(1.08, 0.86 + (l % 2) * 0.12, 0.98);
        lobe.rotation.set((l % 3) * 0.12, a, (l % 2 ? 1 : -1) * 0.1);
        lobe.castShadow = true;
        g.add(lobe);
      }

      // Exposed root buttresses visually anchor the trunk into the island soil.
      for (let r = 0; r < 5; r++) {
        const a = (r / 5) * Math.PI * 2;
        const root = new THREE.Mesh(
          reg.trackGeo(new THREE.CylinderGeometry(0.055, 0.19, 1.05, 7)),
          barkMat,
        );
        root.position.set(Math.cos(a) * 0.48, 0.22, Math.sin(a) * 0.48);
        root.rotation.z = Math.cos(a) * 0.72;
        root.rotation.x = -Math.sin(a) * 0.72;
        root.castShadow = true;
        g.add(root);
      }

      for (let i = 0; i < branchConfigs.length; i++) {
        const bc = branchConfigs[i]!;
        const limb = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.11, 0.19, bc.len, 8)), barkMat);
        limb.position.set(bc.pos[0], bc.pos[1], bc.pos[2]);
        limb.rotation.set(bc.rot[0], bc.rot[1], bc.rot[2]);
        limb.castShadow = true;
        g.add(limb);

        const cluster = new THREE.Mesh(
          reg.trackGeo(new THREE.IcosahedronGeometry(bc.rad, 2)),
          i % 2 === 0 ? leafMatB : leafMatA,
        );
        cluster.position.set(bc.pos[0] * 2.1, obs.height * 0.56 + (i % 2) * 0.16, bc.pos[2] * 2.1);
        cluster.scale.set(1.1, 0.82, 1.05);
        cluster.castShadow = true;
        g.add(cluster);
      }

      // Glowing blossoms / magical fruit accents
      const blossomMat = reg.trackMat(
        new THREE.MeshStandardMaterial({
          color: bp.islandId === "forest_of_words" ? "#7dd3fc" : "#fb7185",
          emissive: bp.islandId === "forest_of_words" ? "#0284c7" : "#be123c",
          emissiveIntensity: 0.35,
          roughness: 0.45,
        }),
      );
      for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2;
        const bl = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.16, 8, 8)), blossomMat);
        bl.position.set(Math.cos(ang) * 1.25, obs.height * 0.6 + (b % 2) * 0.32, Math.sin(ang) * 1.25);
        g.add(bl);
      }
    }
  } else if (obs.kind === "mushroom") {
    const stemProfile = [
      new THREE.Vector2(0.42, 0),
      new THREE.Vector2(0.28, 0.6),
      new THREE.Vector2(0.24, 1.15),
      new THREE.Vector2(0.35, 1.48),
    ];
    const stem = new THREE.Mesh(
      reg.trackGeo(new THREE.LatheGeometry(stemProfile, 12)),
      reg.trackMat(new THREE.MeshStandardMaterial({ color: "#fef3c7", roughness: 0.72 })),
    );
    stem.castShadow = true;
    const cap = new THREE.Mesh(
      reg.trackGeo(new THREE.SphereGeometry(1.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)),
      reg.trackMat(
        new THREE.MeshStandardMaterial({
          color: "#10b981",
          emissive: "#0ea5e9",
          emissiveIntensity: 0.52,
          roughness: 0.32,
        }),
      ),
    );
    cap.position.y = 1.42;
    cap.castShadow = true;
    const spotMat = reg.trackMat(
      new THREE.MeshBasicMaterial({ color: "#bae6fd" }),
    );
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2;
      const spot = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.14, 8, 6)), spotMat);
      spot.position.set(Math.cos(a) * 0.72, 1.88 + (s % 2) * 0.14, Math.sin(a) * 0.72);
      spot.scale.y = 0.45;
      g.add(spot);
    }
    g.add(stem, cap);
  } else if (obs.kind === "crystal_pillar") {
    // Sharp Faceted Multi-Shard Quartz Spire Cluster with Frost Stone Collar
    const isLegendary = bp.islandId === "legendary_island";
    const cryMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: isLegendary ? "#fde047" : "#38bdf8",
        emissive: isLegendary ? "#ca8a04" : "#6366f1",
        emissiveIntensity: 0.56,
        roughness: 0.12,
        metalness: 0.38,
        flatShading: true,
      }),
    );
    const secMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: isLegendary ? "#fbbf24" : "#a855f7",
        emissive: isLegendary ? "#b45309" : "#7e22ce",
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.3,
        flatShading: true,
      }),
    );

    const makeCrystalSpire = (rad: number, h: number, mat: THREE.Material) => {
      const profile = [
        new THREE.Vector2(rad * 0.92, 0),
        new THREE.Vector2(rad * 0.78, h * 0.72),
        new THREE.Vector2(0.02, h),
      ];
      return new THREE.Mesh(reg.trackGeo(new THREE.LatheGeometry(profile, 6)), mat);
    };

    const mainShard = makeCrystalSpire(obs.radius * 0.86, obs.height, cryMat);
    mainShard.castShadow = true;
    g.add(mainShard);

    const subShards: Array<{ x: number; z: number; h: number; rx: number; rz: number }> = [
      { x: 0.62, z: 0.25, h: obs.height * 0.62, rx: 0.22, rz: -0.34 },
      { x: -0.58, z: 0.32, h: obs.height * 0.52, rx: 0.24, rz: 0.38 },
      { x: 0.12, z: -0.6, h: obs.height * 0.44, rx: -0.35, rz: 0.1 },
    ];
    for (let i = 0; i < subShards.length; i++) {
      const sh = subShards[i]!;
      const shard = makeCrystalSpire(obs.radius * 0.44, sh.h, i % 2 === 0 ? secMat : cryMat);
      shard.position.set(sh.x, 0, sh.z);
      shard.rotation.set(sh.rx, i * 0.8, sh.rz);
      shard.castShadow = true;
      g.add(shard);
    }

    const baseCollar = new THREE.Mesh(reg.trackGeo(new THREE.DodecahedronGeometry(obs.radius * 0.95, 0)), stoneMat);
    baseCollar.scale.set(1.15, 0.45, 1.15);
    baseCollar.position.y = 0.2;
    g.add(baseCollar);
  } else if (obs.kind === "castle_tower") {
    // Detailed Fantasy Castle Tower: Stone Buttresses + Corbelled Battlements + Stained Glass + Shingled Roof
    const twMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        map: cobble.map,
        bumpMap: cobble.bumpMap,
        bumpScale: 0.14,
        roughness: 0.76,
      }),
    );
    const roofMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        map: shingle.map,
        bumpMap: shingle.bumpMap,
        bumpScale: 0.1,
        roughness: 0.52,
      }),
    );
    const goldMat = reg.trackMat(
      new THREE.MeshStandardMaterial({ color: "#fbbf24", metalness: 0.8, roughness: 0.25 }),
    );
    const windowGlowMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#fef08a",
        emissive: "#f59e0b",
        emissiveIntensity: 0.95,
      }),
    );

    const plinth = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(obs.radius * 1.08, obs.radius * 1.22, 1.3, 14)), twMat);
    plinth.position.y = 0.65;
    plinth.castShadow = true;
    const body = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(obs.radius * 0.88, obs.radius * 0.98, obs.height, 16)), twMat);
    body.position.y = obs.height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(plinth, body);

    // 4 vertical stone buttress ribs & glowing arched windows
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * Math.PI * 2;
      const rib = new THREE.Mesh(createRoundedBoxGeo(reg, 0.38, obs.height * 0.9, 0.45, 0.04), twMat);
      rib.position.set(Math.cos(a) * obs.radius * 0.92, obs.height * 0.46, Math.sin(a) * obs.radius * 0.92);
      rib.rotation.y = -a;
      g.add(rib);

      const wa = a + Math.PI / 4;
      const win = new THREE.Mesh(createRoundedBoxGeo(reg, 0.42, 0.95, 0.18, 0.06), windowGlowMat);
      win.position.set(Math.cos(wa) * obs.radius * 0.89, obs.height * 0.64, Math.sin(wa) * obs.radius * 0.89);
      win.rotation.y = -wa + Math.PI / 2;
      g.add(win);
    }

    // Corbelled parapet crown + 8 merlons
    const crownRing = new THREE.Mesh(
      reg.trackGeo(new THREE.CylinderGeometry(obs.radius * 1.1, obs.radius * 0.92, 0.72, 16)),
      twMat,
    );
    crownRing.position.y = obs.height;
    g.add(crownRing);

    for (let m = 0; m < 8; m++) {
      const ma = (m / 8) * Math.PI * 2;
      const merlon = new THREE.Mesh(createRoundedBoxGeo(reg, 0.48, 0.5, 0.34, 0.04), twMat);
      merlon.position.set(Math.cos(ma) * obs.radius * 1.0, obs.height + 0.55, Math.sin(ma) * obs.radius * 1.0);
      merlon.rotation.y = -ma + Math.PI / 2;
      g.add(merlon);
    }

    const roof = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(obs.radius * 1.24, 3.8, 16)), roofMat);
    roof.position.y = obs.height + 2.15;
    roof.castShadow = true;
    const spire = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.38, 0)), goldMat);
    spire.position.y = obs.height + 4.25;
    g.add(roof, spire);
  } else if (obs.kind === "ruin_wall") {
    // Carved Mossy Ancient Ruin Archway + Fallen Columns + Glowing Rune Moss!
    const runeMat = reg.trackMat(
      new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0284c7", emissiveIntensity: 0.95 }),
    );
    const mossMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#15803d", roughness: 0.85 }));

    for (const side of [-1, 1] as const) {
      const col = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.36, 0.44, obs.height, 10)), stoneMat);
      col.position.set(side * 1.25, obs.height * 0.5, 0);
      col.castShadow = true;
      const base = new THREE.Mesh(createRoundedBoxGeo(reg, 1.05, 0.45, 1.05, 0.05), stoneMat);
      base.position.set(side * 1.25, 0.22, 0);
      g.add(col, base);
    }
    const lintel = new THREE.Mesh(createRoundedBoxGeo(reg, 3.4, 0.62, 0.95, 0.06), stoneMat);
    lintel.position.set(0, obs.height + 0.15, 0);
    lintel.rotation.z = -0.06;
    lintel.castShadow = true;
    const mossPad = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.75, 10, 8)), mossMat);
    mossPad.position.set(-0.6, obs.height + 0.42, 0.1);
    mossPad.scale.set(1.4, 0.35, 0.85);
    const rune = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.24, 0)), runeMat);
    rune.position.set(0, obs.height * 0.55, 0.48);
    g.add(lintel, mossPad, rune);
  } else if (obs.kind === "pillar") {
    const isGold = bp.islandId === "legendary_island";
    const isLava = bp.islandId === "dragons_challenge";
    const pMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: isGold ? "#f8fafc" : isLava ? "#292524" : "#cbd5e1",
        map: cobble.map,
        bumpMap: cobble.bumpMap,
        bumpScale: 0.1,
        roughness: 0.52,
        metalness: 0.14,
      }),
    );
    const capMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: isGold ? "#fbbf24" : isLava ? "#f97316" : "#94a3b8",
        emissive: isLava ? "#ea580c" : isGold ? "#b45309" : "#000000",
        emissiveIntensity: isLava ? 0.55 : isGold ? 0.25 : 0,
        metalness: 0.65,
        roughness: 0.28,
      }),
    );
    const plinth = new THREE.Mesh(createRoundedBoxGeo(reg, 1.55, 0.48, 1.55, 0.06), pMat);
    plinth.position.y = 0.24;
    const col = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.52, 0.66, obs.height, 14)), pMat);
    col.position.y = obs.height * 0.5;
    col.castShadow = true;
    const cap = new THREE.Mesh(createRoundedBoxGeo(reg, 1.68, 0.48, 1.68, 0.06), capMat);
    cap.position.y = obs.height;
    g.add(plinth, col, cap);
  } else {
    // Multi-Lobe Sculpted Boulder Cluster (Mossy or Cracked Magma Veins!)
    const offsets: Array<[number, number, number, number]> = [
      [0, obs.height * 0.34, 0, obs.radius * 0.92],
      [-obs.radius * 0.55, obs.height * 0.22, obs.radius * 0.35, obs.radius * 0.62],
      [obs.radius * 0.48, obs.height * 0.24, -obs.radius * 0.38, obs.radius * 0.58],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy, oz, rad] = offsets[i]!;
      const rk = new THREE.Mesh(reg.trackGeo(new THREE.DodecahedronGeometry(rad, 1)), stoneMat);
      rk.position.set(ox, oy, oz);
      rk.scale.set(1.14, obs.height / Math.max(1.2, obs.radius * 1.9), 0.96);
      rk.rotation.set(i * 0.4, i * 1.1, 0);
      rk.castShadow = true;
      rk.receiveShadow = true;
      g.add(rk);
    }
    if (bp.islandId === "dragons_challenge") {
      const magmaMat = reg.trackMat(
        new THREE.MeshBasicMaterial({ color: "#fb923c" }),
      );
      const vein = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(obs.radius * 0.68, 0.055, 6, 12)), magmaMat);
      vein.rotation.x = Math.PI * 0.42;
      vein.position.y = obs.height * 0.34;
      g.add(vein);
    }
  }

  return g;
}

// ---- Signature Biome Landmarks (Cottages, Harbor Pier & Sailboat, Grand Keep, Celestial Pagoda) ----

function buildCottage(
  reg: DisposableRegistry,
  cobble: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  plank: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  shingle: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  x: number,
  y: number,
  z: number,
  rotY: number,
): THREE.Group {
  const c = new THREE.Group();
  c.position.set(x, y, z);
  c.rotation.y = rotY;

  const stoneMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.12, roughness: 0.82 }));
  const plasterMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#fef3c7", roughness: 0.85 }));
  const timberMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: plank.map, roughness: 0.78 }));
  const roofMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: shingle.map, bumpMap: shingle.bumpMap, bumpScale: 0.12, roughness: 0.56 }));
  const winGlow = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#fef08a", emissive: "#f59e0b", emissiveIntensity: 0.92 }),
  );

  const plinth = new THREE.Mesh(createRoundedBoxGeo(reg, 4.4, 0.85, 3.8, 0.06), stoneMat);
  plinth.position.y = 0.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const body = new THREE.Mesh(createRoundedBoxGeo(reg, 4.0, 2.3, 3.4, 0.05), plasterMat);
  body.position.y = 1.95;
  body.castShadow = true;

  // Timber frame corner beams
  for (const sx of [-1.96, 1.96]) {
    for (const sz of [-1.66, 1.66]) {
      const beam = new THREE.Mesh(createRoundedBoxGeo(reg, 0.22, 2.35, 0.22, 0.02), timberMat);
      beam.position.set(sx, 1.95, sz);
      c.add(beam);
    }
  }

  // Pitched Fantasy Roof
  const roof = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(3.45, 2.35, 4)), roofMat);
  roof.position.y = 4.25;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;

  // Stone Chimney
  const chimney = new THREE.Mesh(createRoundedBoxGeo(reg, 0.65, 2.1, 0.65, 0.05), stoneMat);
  chimney.position.set(1.25, 4.35, -0.75);
  chimney.castShadow = true;

  // Cozy Wooden Door + Warm Glowing Windows
  const door = new THREE.Mesh(createRoundedBoxGeo(reg, 0.95, 1.55, 0.14, 0.04), timberMat);
  door.position.set(0, 1.5, 1.72);
  for (const wx of [-1.15, 1.15]) {
    const win = new THREE.Mesh(createRoundedBoxGeo(reg, 0.62, 0.68, 0.14, 0.04), winGlow);
    win.position.set(wx, 2.1, 1.72);
    c.add(win);
  }

  c.add(plinth, body, roof, chimney, door);
  return c;
}

function buildCelestialPagoda(
  reg: DisposableRegistry,
  cobble: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  x: number,
  y: number,
  z: number,
): THREE.Group {
  const p = new THREE.Group();
  p.position.set(x, y, z);

  const marbleMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#f8fafc", map: cobble.map, roughness: 0.42 }));
  const goldMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#fbbf24", emissive: "#b45309", emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.22 }),
  );
  const shrineGlowMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#fef08a", emissive: "#fbbf24", emissiveIntensity: 1.0 }),
  );

  // Sweeping upturned pagoda roof profile via LatheGeometry
  const eaveProfile = [
    new THREE.Vector2(4.2, 0.32),
    new THREE.Vector2(3.6, 0.05),
    new THREE.Vector2(2.2, 0.65),
    new THREE.Vector2(0.8, 1.35),
    new THREE.Vector2(0.05, 1.6),
  ];
  const eaveGeo = reg.trackGeo(new THREE.LatheGeometry(eaveProfile, 8));

  const podium = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(4.2, 4.6, 0.95, 8)), marbleMat);
  podium.position.y = 0.48;
  podium.receiveShadow = true;
  p.add(podium);

  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2;
    const col = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 3.2, 10)), marbleMat);
    col.position.set(Math.cos(a) * 2.75, 2.5, Math.sin(a) * 2.75);
    col.castShadow = true;
    p.add(col);
  }

  const sanctumCore = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(1.1, 1.2, 2.6, 8)), shrineGlowMat);
  sanctumCore.position.y = 2.3;
  const roof1 = new THREE.Mesh(eaveGeo, goldMat);
  roof1.position.y = 3.95;
  roof1.castShadow = true;
  const roof2 = new THREE.Mesh(eaveGeo, goldMat);
  roof2.position.y = 5.45;
  roof2.scale.set(0.7, 0.8, 0.7);
  roof2.castShadow = true;
  const finial = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.55, 0)), shrineGlowMat);
  finial.position.y = 7.2;

  p.add(sanctumCore, roof1, roof2, finial);
  return p;
}

export function buildIslandWorld3D(
  scene: THREE.Scene,
  bp: Island3DBlueprint,
  reg: DisposableRegistry,
  quality: QualityProfile = resolveQualityProfile("auto", false, false),
): DynamicWorldRefs {
  const group = new THREE.Group();
  scene.add(group);

  const cobble = makeCobblestoneTextures(reg, quality.maxAnisotropy);
  const plank = makeWoodPlankTextures(reg, quality.maxAnisotropy);
  const biomeGround = makeBiomeGroundTextures(reg, bp.islandId, quality.maxAnisotropy);
  const bark = makeBarkTextures(reg, quality.maxAnisotropy);
  const shingleColor =
    bp.islandId === "sentence_castle"
      ? ["#4338ca", "#818cf8"]
      : bp.islandId === "welcome_island"
        ? ["#9a3412", "#ea580c"]
        : ["#0f766e", "#2dd4bf"];
  const shingle = makeRoofShingleTextures(reg, quality.maxAnisotropy, shingleColor[0]!, shingleColor[1]!);
  const coinTex = makeStarCoinTexture(reg);

  const waterWaveMaterials: THREE.Material[] = [];
  const flickerFlames: THREE.Mesh[] = [];
  let sailboat: DynamicWorldRefs["sailboat"] = null;

  // Sky background & clean atmospheric depth fog
  scene.background = new THREE.Color(bp.palette.skyTop);
  scene.fog = new THREE.FogExp2(bp.palette.fogColor, bp.palette.fogDensity * 0.72);

  // Multi-stop Sky Gradient Dome + Celestial Sun / Moon
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const sCtx = skyCanvas.getContext("2d")!;
  const grad = sCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, bp.palette.skyTop);
  grad.addColorStop(0.58, bp.palette.skyBottom);
  grad.addColorStop(1, bp.palette.fogColor);
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 4, 256);
  const skyTex = reg.trackTex(new THREE.CanvasTexture(skyCanvas));
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    reg.trackGeo(new THREE.SphereGeometry(165, 28, 18)),
    reg.trackMat(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })),
  );
  group.add(skyDome);

  // Art-directed distant vistas: use the existing AI Studio concept paintings as
  // far-horizon matte paintings, while the playable terrain, props, enemies and Lexi
  // remain real Three.js geometry in front of them. Four overlapping panels keep the
  // horizon populated as the player orbits the camera on mobile.
  const backdropAssets: Record<Island3DBlueprint["islandId"], readonly string[]> = {
    welcome_island: [
      "/assets/aistudio/1796929815696_5e3367c0.jpg",
      "/assets/aistudio/1796929835133_ff6b5ff5.jpg",
      "/assets/aistudio/1796929840295_f2722140.jpg",
    ],
    forest_of_words: [
      "/assets/aistudio/1796929818077_7aef7c6a.jpg",
      "/assets/aistudio/1796929815696_5e3367c0.jpg",
      "/assets/aistudio/1796929840295_f2722140.jpg",
    ],
    crystal_mountain: [
      "/assets/aistudio/1796929837730_ec6f550b.jpg",
      "/assets/aistudio/1796929824098_f4b155e3.jpg",
      "/assets/aistudio/1796929842671_db4a56a3.jpg",
    ],
    ocean_of_listening: [
      "/assets/aistudio/1796929840295_f2722140.jpg",
      "/assets/aistudio/1796929826778_8999e096.jpg",
      "/assets/aistudio/1796929835133_ff6b5ff5.jpg",
    ],
    sentence_castle: [
      "/assets/aistudio/1796929842671_db4a56a3.jpg",
      "/assets/aistudio/1796929815696_5e3367c0.jpg",
      "/assets/aistudio/1796929835133_ff6b5ff5.jpg",
    ],
    dragons_challenge: [
      "/assets/aistudio/1796929821834_d161d354.jpg",
      "/assets/aistudio/1796929845165_9a01460e.jpg",
      "/assets/aistudio/1796929837730_ec6f550b.jpg",
    ],
    legendary_island: [
      "/assets/aistudio/1796929845165_9a01460e.jpg",
      "/assets/aistudio/1796929815696_5e3367c0.jpg",
      "/assets/aistudio/1796929829342_55770fd6.jpg",
    ],
    emerald_sanctuary: [
      "/assets/aistudio/1796929826778_8999e096.jpg",
      "/assets/aistudio/1796929840295_f2722140.jpg",
      "/assets/aistudio/1796929815696_5e3367c0.jpg",
    ],
    sky_citadel: [
      "/assets/aistudio/1796929842671_db4a56a3.jpg",
      "/assets/aistudio/1796929835133_ff6b5ff5.jpg",
      "/assets/aistudio/1796929818077_7aef7c6a.jpg",
    ],
    celestial_nexus: [
      "/assets/aistudio/1796929845165_9a01460e.jpg",
      "/assets/aistudio/1796929815696_5e3367c0.jpg",
      "/assets/aistudio/1796929837730_ec6f550b.jpg",
    ],
  };
  const vistaGroup = new THREE.Group();
  vistaGroup.name = "ArtDirectedDistantWorldVistas";
  const vistaLoader = new THREE.TextureLoader();
  const vistaPaths = backdropAssets[bp.islandId];
  for (let panelIndex = 0; panelIndex < 4; panelIndex++) {
    const texture = reg.trackTex(vistaLoader.load(vistaPaths[panelIndex % vistaPaths.length]!));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = quality.maxAnisotropy;
    const material = reg.trackMat(
      new THREE.MeshBasicMaterial({
        map: texture,
        color: "#ffffff",
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: true,
      }),
    );
    const panel = new THREE.Mesh(
      reg.trackGeo(new THREE.PlaneGeometry(208, 117)),
      material,
    );
    const angle = (panelIndex / 4) * Math.PI * 2;
    panel.position.set(Math.sin(angle) * 110, 28, -Math.cos(angle) * 110);
    panel.rotation.y = -angle;
    panel.renderOrder = -1;
    panel.frustumCulled = false;
    vistaGroup.add(panel);
  }
  group.add(vistaGroup);

  const sunOrb = new THREE.Mesh(
    reg.trackGeo(new THREE.SphereGeometry(6.8, 18, 12)),
    reg.trackMat(new THREE.MeshBasicMaterial({ color: bp.palette.sunColor, fog: false })),
  );
  sunOrb.position.set(44, 50, -72);
  group.add(sunOrb);

  if (quality.enableGodRays) {
    const rayMat = reg.trackMat(
      new THREE.MeshBasicMaterial({
        color: bp.palette.sunColor,
        transparent: true,
        opacity: bp.islandId === "legendary_island" ? 0.12 : 0.06,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    for (let r = 0; r < 3; r++) {
      const cone = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(6.5 + r * 2, 34, 16, 1, true)), rayMat);
      cone.position.set(-8 + r * 9, 15, -10 - r * 5);
      cone.rotation.z = -0.26;
      cone.rotation.x = 0.15;
      group.add(cone);
    }
  }

  // Distant Floating Neighboring Archipelago Islands + Detailed Silhouette Spires
  const neighborMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: bp.palette.cliffStone, map: cobble.map, roughness: 0.9, flatShading: true }),
  );
  const neighborTopMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: bp.palette.grassPrimary, map: biomeGround.map, roughness: 0.82 }),
  );
  for (let i = 0; i < 6; i++) {
    const ang = i * 1.05 + 0.45;
    const dist = 74 + (i % 2) * 18;
    const isl = new THREE.Group();
    isl.position.set(Math.cos(ang) * dist, 5 + (i % 3) * 4.5, Math.sin(ang) * dist);
    const rock = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(9.8, 13, 10)), neighborMat);
    rock.rotation.x = Math.PI;
    rock.position.y = -6.5;
    const top = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(10.2, 9.4, 1.8, 12)), neighborTopMat);
    isl.add(rock, top);
    if (i % 2 === 0) {
      const spire = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.95, 1.35, 6.2, 10)), neighborMat);
      spire.position.y = 3.5;
      const cap = new THREE.Mesh(
        reg.trackGeo(new THREE.ConeGeometry(1.65, 2.8, 10)),
        reg.trackMat(new THREE.MeshStandardMaterial({ map: shingle.map, roughness: 0.5 })),
      );
      cap.position.y = 7.6;
      isl.add(spire, cap);
    } else {
      // Distant glowing pine / crystal tree silhouette
      const tuft = new THREE.Mesh(reg.trackGeo(new THREE.IcosahedronGeometry(2.4, 1)), neighborTopMat);
      tuft.position.y = 2.8;
      isl.add(tuft);
    }
    group.add(isl);
  }

  // Moving Soft 3D Clouds
  const clouds: DynamicWorldRefs["clouds"] = [];
  const cloudMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: bp.islandId === "dragons_challenge" ? "#78350f" : "#ffffff",
      roughness: 0.96,
      transparent: true,
      opacity: 0.88,
    }),
  );
  for (let i = 0; i < 9; i++) {
    const cg = new THREE.Group();
    for (let p = 0; p < 5; p++) {
      const puff = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(2.4 - p * 0.28, 12, 10)), cloudMat);
      puff.position.set((p - 2) * 1.85, p === 1 || p === 2 ? 0.65 : 0, (p % 2) * 0.75);
      puff.scale.y = 0.72;
      cg.add(puff);
    }
    const baseZ = -56 + i * 14;
    cg.position.set(-50 + i * 12, 18 + (i % 3) * 4.5, baseZ);
    group.add(cg);
    clouds.push({ mesh: cg, speed: 1.2 + (i % 3) * 0.55, baseZ });
  }

  // Sculpted Smooth Terrain + Irregular Beveled Flagstone Path + Trail Lanterns + Cliff Buttresses
  group.add(createTerrainMesh(bp, reg, biomeGround, cobble.map, cobble.bumpMap, quality, flickerFlames));

  // Signature Non-Blocking Landmarks Per Island Biome
  if (bp.islandId === "welcome_island") {
    // Cozy Harbor & Meadow Village Cottages + Wooden Fences + Stone Well
    group.add(
      buildCottage(reg, cobble, plank, shingle, -21, groundHeightAt(bp.islandId, -21, 17), 17, 0.58),
      buildCottage(reg, cobble, plank, shingle, 22, groundHeightAt(bp.islandId, 22, 16), 16, -0.64),
    );
    // Stone Wishing Well beside path
    const wellY = groundHeightAt(bp.islandId, -6.5, 16.5);
    const wellG = new THREE.Group();
    wellG.position.set(-6.5, wellY, 16.5);
    const wellBase = new THREE.Mesh(
      reg.trackGeo(new THREE.CylinderGeometry(0.95, 1.05, 0.85, 12)),
      reg.trackMat(new THREE.MeshStandardMaterial({ map: cobble.map, roughness: 0.8 })),
    );
    wellBase.position.y = 0.42;
    wellBase.castShadow = true;
    const wellRoof = new THREE.Mesh(
      reg.trackGeo(new THREE.ConeGeometry(1.25, 1.05, 6)),
      reg.trackMat(new THREE.MeshStandardMaterial({ map: shingle.map, roughness: 0.55 })),
    );
    wellRoof.position.y = 2.15;
    wellG.add(wellBase, wellRoof);
    for (const sx of [-0.75, 0.75]) {
      const post = new THREE.Mesh(
        reg.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.65, 6)),
        reg.trackMat(new THREE.MeshStandardMaterial({ map: plank.map, roughness: 0.8 })),
      );
      post.position.set(sx, 1.15, 0);
      wellG.add(post);
    }
    group.add(wellG);
  } else if (bp.islandId === "forest_of_words") {
    // Ancient Elder Trees & Cozy Woodland Cottage overlooking the grove
    group.add(
      buildCottage(reg, cobble, plank, shingle, 21, groundHeightAt(bp.islandId, 21, 14), 14, -0.78),
    );
  } else if (bp.islandId === "ocean_of_listening") {
    // Wooden Harbor Pier + Gently Bobbing Fantasy Sailboat!
    const pierMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: plank.map, bumpMap: plank.bumpMap, bumpScale: 0.08, roughness: 0.78 }));
    const pierG = new THREE.Group();
    pierG.position.set(-10.5, -0.08, 12.2);
    const pierDeck = new THREE.Mesh(createRoundedBoxGeo(reg, 2.4, 0.22, 6.2, 0.04), pierMat);
    pierDeck.receiveShadow = true;
    pierDeck.castShadow = true;
    pierG.add(pierDeck);
    for (const pz of [-2.4, 0, 2.4]) {
      for (const px of [-0.95, 0.95]) {
        const piling = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 1.8, 8)), pierMat);
        piling.position.set(px, -0.45, pz);
        pierG.add(piling);
      }
    }
    group.add(pierG);

    const boat = new THREE.Group();
    const boatY = -0.34;
    boat.position.set(-14.2, boatY, 9.8);
    boat.rotation.y = 0.45;
    const hull = new THREE.Mesh(
      reg.trackGeo(new THREE.CylinderGeometry(0.75, 0.35, 3.2, 10, 1, false, 0, Math.PI)),
      pierMat,
    );
    hull.rotation.z = Math.PI / 2;
    hull.rotation.x = Math.PI;
    hull.scale.set(1.2, 1.0, 0.85);
    hull.castShadow = true;
    const mast = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 3.1, 8)), pierMat);
    mast.position.y = 1.55;
    const sailMat = reg.trackMat(
      new THREE.MeshStandardMaterial({ color: "#fef3c7", roughness: 0.6, side: THREE.DoubleSide }),
    );
    const sail = new THREE.Mesh(reg.trackGeo(new THREE.PlaneGeometry(1.7, 2.1, 6, 4)), sailMat);
    sail.position.set(0.35, 1.75, 0);
    sail.rotation.y = Math.PI / 2;
    boat.add(hull, mast, sail);
    group.add(boat);
    sailboat = { mesh: boat, baseY: boatY };
  } else if (bp.islandId === "crystal_mountain") {
    // Jagged Snow-Capped Alpine Peaks ringing the outer perimeter
    const peakStone = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.88, flatShading: true }));
    const peakSnow = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.55 }));
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2 + 0.3;
      if (Math.abs(Math.cos(a)) < 0.28) continue; // Keep front/portal view open
      const px = Math.cos(a) * (bp.radius - 4.5);
      const pz = Math.sin(a) * (bp.radius - 4.5);
      const py = groundHeightAt(bp.islandId, px, pz);
      const pkH = 7.5 + (p % 3) * 2.4;
      const cone = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(4.2, pkH, 7)), peakStone);
      cone.position.set(px, py + pkH * 0.42, pz);
      cone.castShadow = true;
      const snowCap = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(1.9, pkH * 0.42, 7)), peakSnow);
      snowCap.position.set(px, py + pkH * 0.72, pz);
      group.add(cone, snowCap);
    }
  } else if (bp.islandId === "dragons_challenge") {
    // Jagged Volcanic Obsidian Spires + Glowing Magma Fissure Pools
    const obsidianMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#1c1917", roughness: 0.85, flatShading: true }));
    const emberMat = reg.trackMat(new THREE.MeshBasicMaterial({ color: "#f97316" }));
    for (let v = 0; v < 10; v++) {
      const a = (v / 10) * Math.PI * 2 + 0.25;
      if (Math.abs(Math.cos(a)) < 0.22) continue;
      const vx = Math.cos(a) * (bp.radius - 5.2);
      const vz = Math.sin(a) * (bp.radius - 5.2);
      const vy = groundHeightAt(bp.islandId, vx, vz);
      const vh = 6.2 + (v % 3) * 2.5;
      const spike = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(2.1, vh, 6)), obsidianMat);
      spike.position.set(vx, vy + vh * 0.44, vz);
      spike.rotation.z = (v % 2 === 0 ? 1 : -1) * 0.16;
      spike.castShadow = true;
      const crack = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.18, 0.35, vh * 0.55, 5)), emberMat);
      crack.position.set(vx * 0.96, vy + vh * 0.25, vz * 0.96);
      group.add(spike, crack);
    }
  }

  // Signature Celestial Astrolabe Rings + Tiered Golden Temple Pagodas & Golden Sky-Waterfalls on Legendary Island
  const astrolabeRings: THREE.Mesh[] = [];
  if (bp.islandId === "legendary_island") {
    const ringGoldMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#fde047",
        emissive: "#ca8a04",
        emissiveIntensity: 0.45,
        metalness: 0.85,
        roughness: 0.2,
      }),
    );
    for (let r = 0; r < 2; r++) {
      const aRing = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(24 + r * 5, 0.38, 12, 52)), ringGoldMat);
      aRing.position.set(0, 14 + r * 3, -10);
      aRing.rotation.x = Math.PI * 0.38 + r * 0.25;
      group.add(aRing);
      astrolabeRings.push(aRing);
    }
    // Flanking Golden Pagoda Shrines
    group.add(
      buildCelestialPagoda(reg, cobble, -20, groundHeightAt(bp.islandId, -20, -4), -4),
      buildCelestialPagoda(reg, cobble, 20, groundHeightAt(bp.islandId, 20, -4), -4),
    );
  }

  // Animated Shader Water & Molten Lava Zones (Vertex Waves + Caustic Sheen!)
  const waterTextures: THREE.CanvasTexture[] = [];
  for (const wz of bp.waterZones) {
    const isLava = wz.kind === "lava";
    const tex = makeWaterRippleTexture(reg, isLava ? "lava" : "ocean", quality.maxAnisotropy);
    waterTextures.push(tex);
    const wMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        transparent: !isLava,
        opacity: isLava ? 0.98 : 0.82,
        emissive: isLava ? "#ea580c" : "#0284c7",
        emissiveIntensity: isLava ? 0.85 : 0.26,
        roughness: isLava ? 0.28 : 0.1,
        metalness: isLava ? 0.12 : 0.38,
      }),
    );
    wMat.onBeforeCompile = (shader) => {
      shader.uniforms["uTime"] = { value: 0 };
      wMat.userData["shader"] = shader;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         float wave = sin(position.x * 0.55 + uTime * 2.3) * 0.08 + cos(position.y * 0.75 + uTime * 1.9) * 0.06;
         transformed.z += wave;`,
      );
    };
    waterWaveMaterials.push(wMat);

    const wMesh = new THREE.Mesh(reg.trackGeo(new THREE.PlaneGeometry(wz.width, wz.depth, 28, 12)), wMat);
    wMesh.rotation.x = -Math.PI / 2;
    wMesh.position.set(wz.x, wz.y, wz.z);
    group.add(wMesh);

    if (bp.islandId === "ocean_of_listening") {
      const coralColors = ["#fb7185", "#f97316", "#a855f7", "#2dd4bf"];
      for (let c = 0; c < 8; c++) {
        const cMat = reg.trackMat(
          new THREE.MeshStandardMaterial({
            color: coralColors[c % coralColors.length]!,
            emissive: coralColors[c % coralColors.length]!,
            emissiveIntensity: 0.25,
          }),
        );
        const coralG = new THREE.Group();
        coralG.position.set(wz.x - 18 + c * 5.2, wz.y - 0.45, wz.z + (c % 2 === 0 ? -1.4 : 1.4));
        for (let b = 0; b < 3; b++) {
          const branch = new THREE.Mesh(reg.trackGeo(new THREE.CapsuleGeometry(0.14, 0.55, 6, 8)), cMat);
          branch.position.set((b - 1) * 0.22, 0.22, 0);
          branch.rotation.z = (b - 1) * 0.38;
          coralG.add(branch);
        }
        group.add(coralG);
      }
    }
  }

  // Animated 3D Waterfalls (+ Golden Celestial Cascades on Legendary Island) + Foam Plumes
  const waterfallTextures: THREE.CanvasTexture[] = [];
  const foamMat = reg.trackMat(
    new THREE.MeshBasicMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.68 }),
  );
  const activeWaterfalls =
    bp.islandId === "legendary_island"
      ? [
          { id: "lg_gfall_l", x: -24, yTop: 4.5, yBottom: -4, z: -6, width: 3.4, rotY: Math.PI / 2 },
          { id: "lg_gfall_r", x: 24, yTop: 4.5, yBottom: -4, z: -6, width: 3.4, rotY: -Math.PI / 2 },
        ]
      : bp.waterfalls;

  for (const wf of activeWaterfalls) {
    const isGoldFall = bp.islandId === "legendary_island";
    const tex = makeWaterRippleTexture(reg, isGoldFall ? "gold" : "waterfall", quality.maxAnisotropy);
    waterfallTextures.push(tex);
    const h = wf.yTop - wf.yBottom;
    const wfMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        color: isGoldFall ? "#fef08a" : "#bae6fd",
        emissive: isGoldFall ? "#f59e0b" : "#0ea5e9",
        emissiveIntensity: isGoldFall ? 0.65 : 0.38,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    const wfMesh = new THREE.Mesh(reg.trackGeo(new THREE.PlaneGeometry(wf.width, h, 8, 8)), wfMat);
    wfMesh.position.set(wf.x, wf.yBottom + h * 0.5, wf.z);
    wfMesh.rotation.y = wf.rotY;
    group.add(wfMesh);

    for (let f = 0; f < 4; f++) {
      const foam = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.7 + (f % 2) * 0.22, 10, 8)), foamMat);
      foam.position.set(wf.x + (f - 1.5) * 0.85, wf.yBottom + 0.18, wf.z);
      foam.scale.set(1.25, 0.52, 1.25);
      group.add(foam);
    }
  }

  // Carved Stone Cave Grotto Archway + Interior Glowing Crystal Cluster
  if (bp.cave) {
    const caveG = new THREE.Group();
    const cy = groundHeightAt(bp.islandId, bp.cave.x, bp.cave.z);
    caveG.position.set(bp.cave.x, cy, bp.cave.z);
    caveG.rotation.y = bp.cave.yaw;
    const archMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: bp.palette.cliffStone,
        map: cobble.map,
        bumpMap: cobble.bumpMap,
        bumpScale: 0.18,
        roughness: 0.9,
        flatShading: true,
      }),
    );
    const arch = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(3.35, 1.38, 10, 18, Math.PI)), archMat);
    arch.position.y = 0.2;
    arch.castShadow = true;
    const backWall = new THREE.Mesh(
      reg.trackGeo(new THREE.SphereGeometry(3.75, 14, 10, 0, Math.PI, 0, Math.PI * 0.58)),
      archMat,
    );
    backWall.position.z = -1.6;
    backWall.rotation.y = Math.PI;
    const lantern = new THREE.Mesh(
      reg.trackGeo(new THREE.OctahedronGeometry(0.52, 0)),
      reg.trackMat(new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#38bdf8", emissiveIntensity: 1.1 })),
    );
    lantern.position.set(0, 2.55, -0.4);
    caveG.add(arch, backWall, lantern);
    group.add(caveG);
  }

  // Sentence Castle Grand Courtyard Walls + Crenelated Battlements + Arched Keep & Stained Glass!
  if (bp.castle) {
    const wallMat = reg.trackMat(
      new THREE.MeshStandardMaterial({ map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.12, roughness: 0.78 }),
    );
    const bannerMat = reg.trackMat(
      new THREE.MeshStandardMaterial({ color: "#9333ea", emissive: "#581c87", emissiveIntensity: 0.3, side: THREE.DoubleSide }),
    );
    const roofMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: shingle.map, roughness: 0.5 }));
    const roseMat = reg.trackMat(
      new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#818cf8", emissiveIntensity: 0.85 }),
    );
    const cy = groundHeightAt(bp.islandId, bp.castle.x, bp.castle.z);

    const wallBack = new THREE.Mesh(createRoundedBoxGeo(reg, bp.castle.width, 5.2, 1.5, 0.08), wallMat);
    wallBack.position.set(bp.castle.x, cy + 2.4, bp.castle.z - bp.castle.depth * 0.55);
    wallBack.castShadow = true;
    wallBack.receiveShadow = true;
    group.add(wallBack);

    // Battlement merlons along back wall
    for (let mx = -bp.castle.width * 0.42; mx <= bp.castle.width * 0.42; mx += 1.6) {
      const merlon = new THREE.Mesh(createRoundedBoxGeo(reg, 0.85, 0.72, 1.55, 0.05), wallMat);
      merlon.position.set(bp.castle.x + mx, cy + 5.25, bp.castle.z - bp.castle.depth * 0.55);
      merlon.castShadow = true;
      group.add(merlon);
    }

    // Grand Central Royal Keep Keep behind Portal
    const keepBody = new THREE.Mesh(createRoundedBoxGeo(reg, 6.2, 8.8, 4.5, 0.1), wallMat);
    keepBody.position.set(bp.castle.x, cy + 4.2, bp.castle.z - bp.castle.depth * 0.75);
    keepBody.castShadow = true;
    const keepRoof = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(4.4, 5.2, 8)), roofMat);
    keepRoof.position.set(bp.castle.x, cy + 11.1, bp.castle.z - bp.castle.depth * 0.75);
    keepRoof.castShadow = true;
    const roseWin = new THREE.Mesh(reg.trackGeo(new THREE.CircleGeometry(1.15, 16)), roseMat);
    roseWin.position.set(bp.castle.x, cy + 5.8, bp.castle.z - bp.castle.depth * 0.75 + 2.28);
    group.add(keepBody, keepRoof, roseWin);

    for (const side of [-1, 1] as const) {
      const sideWall = new THREE.Mesh(createRoundedBoxGeo(reg, 1.5, 4.7, bp.castle.depth, 0.08), wallMat);
      sideWall.position.set(bp.castle.x + side * bp.castle.width * 0.52, cy + 2.15, bp.castle.z);
      sideWall.castShadow = true;
      const banner = new THREE.Mesh(reg.trackGeo(new THREE.PlaneGeometry(1.15, 2.5)), bannerMat);
      banner.position.set(bp.castle.x + side * (bp.castle.width * 0.42), cy + 3.2, bp.castle.z - bp.castle.depth * 0.46);
      group.add(sideWall, banner);
    }
  }

  // Crafted Landmark Obstacles
  for (const obs of bp.obstacles) {
    group.add(createObstacleMesh(obs, bp, reg, cobble, bark, shingle));
  }

  // Dense Wind-Reactive Stylized Grass Tufts + Wildflowers + Mossy Pebbles (All InstancedMesh!)
  let windFoliage: THREE.InstancedMesh | null = null;
  const grassCount = Math.round(720 * quality.foliageMultiplier);
  if (grassCount > 0) {
    const bladeGeo = createCrossedGrassTuftGeo(reg);
    const bladeMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.62,
        side: THREE.DoubleSide,
      }),
    );
    bladeMat.onBeforeCompile = (shader) => {
      shader.uniforms["uTime"] = { value: 0 };
      bladeMat.userData["shader"] = shader;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         float sway = sin(uTime * 2.5 + instanceMatrix[3][0] * 0.65 + instanceMatrix[3][2] * 0.55) * 0.16 * position.y;
         transformed.x += sway;
         transformed.z += sway * 0.65;`,
      );
    };

    windFoliage = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const tuftPalette =
      bp.islandId === "dragons_challenge"
        ? ["#78350f", "#dc2626", "#f97316"]
        : bp.islandId === "crystal_mountain"
          ? ["#38bdf8", "#a855f7", "#e0f2fe"]
          : bp.islandId === "legendary_island"
            ? ["#fbbf24", "#818cf8", "#fde047"]
            : bp.islandId === "ocean_of_listening"
              ? ["#14b8a6", "#2dd4bf", "#4ade80"]
              : ["#22c55e", "#4ade80", "#16a34a", "#86efac"];

    let placed = 0;
    for (let i = 0; i < grassCount * 3 && placed < grassCount; i++) {
      const ang = i * 2.39996;
      const rad = 2.8 + ((i * 7.13) % (bp.radius - 4.2));
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;
      const fy = groundHeightAt(bp.islandId, fx, fz);
      if (fy < 0.14) continue;
      if (Math.abs(fx - Math.sin(fz * 0.16) * 1.4) < 2.15) continue;

      dummy.position.set(fx, fy - 0.03, fz);
      const s = 0.8 + ((i * 17) % 10) * 0.065;
      dummy.scale.set(s, s, s);
      dummy.rotation.y = (i * 1.1) % (Math.PI * 2);
      dummy.updateMatrix();
      windFoliage.setMatrixAt(placed, dummy.matrix);
      tmpCol.set(tuftPalette[placed % tuftPalette.length]!);
      windFoliage.setColorAt(placed, tmpCol);
      placed++;
    }
    windFoliage.count = placed;
    windFoliage.instanceMatrix.needsUpdate = true;
    if (windFoliage.instanceColor) windFoliage.instanceColor.needsUpdate = true;
    windFoliage.computeBoundingSphere();
    group.add(windFoliage);
  }

  // Wildflower Clusters (InstancedMesh)
  const flowerCount = Math.round(210 * quality.foliageMultiplier);
  if (flowerCount > 0 && bp.islandId !== "dragons_challenge") {
    const flGeo = createWildflowerGeo(reg);
    const flMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45, side: THREE.DoubleSide }));
    const flowers = new THREE.InstancedMesh(flGeo, flMat, flowerCount);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const flColors =
      bp.islandId === "crystal_mountain"
        ? ["#7dd3fc", "#e0f2fe", "#c084fc"]
        : bp.islandId === "legendary_island"
          ? ["#fde047", "#fbbf24", "#c7d2fe"]
          : ["#fb7185", "#facc15", "#ffffff", "#60a5fa", "#f472b6"];

    let placed = 0;
    for (let i = 0; i < flowerCount * 3 && placed < flowerCount; i++) {
      const ang = i * 2.39996 + 0.8;
      const rad = 3.2 + ((i * 5.31) % (bp.radius - 4.8));
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;
      const fy = groundHeightAt(bp.islandId, fx, fz);
      if (fy < 0.2) continue;
      if (Math.abs(fx - Math.sin(fz * 0.16) * 1.4) < 2.0) continue;

      dummy.position.set(fx, fy - 0.02, fz);
      const s = 0.78 + ((i * 13) % 7) * 0.08;
      dummy.scale.set(s, s, s);
      dummy.rotation.y = (i * 0.9) % (Math.PI * 2);
      dummy.updateMatrix();
      flowers.setMatrixAt(placed, dummy.matrix);
      tmpCol.set(flColors[placed % flColors.length]!);
      flowers.setColorAt(placed, tmpCol);
      placed++;
    }
    flowers.count = placed;
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    flowers.computeBoundingSphere();
    group.add(flowers);
  }

  // Scattered Ground Pebbles & Border Stones (InstancedMesh)
  const pebbleCount = Math.round(150 * quality.foliageMultiplier);
  if (pebbleCount > 0) {
    const pebGeo = reg.trackGeo(new THREE.DodecahedronGeometry(0.24, 0));
    const pebMat = reg.trackMat(
      new THREE.MeshStandardMaterial({ color: bp.palette.cliffStone, roughness: 0.88, flatShading: true }),
    );
    const pebbles = new THREE.InstancedMesh(pebGeo, pebMat, pebbleCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < pebbleCount * 3 && placed < pebbleCount; i++) {
      const ang = i * 1.91;
      const rad = 2.5 + ((i * 4.77) % (bp.radius - 3.8));
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      const py = groundHeightAt(bp.islandId, px, pz);
      if (py < 0.1) continue;
      dummy.position.set(px, py + 0.02, pz);
      dummy.rotation.set(i * 0.5, i * 1.2, 0);
      dummy.scale.set(1.2, 0.58, 0.95);
      dummy.updateMatrix();
      pebbles.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    pebbles.count = placed;
    pebbles.instanceMatrix.needsUpdate = true;
    pebbles.computeBoundingSphere();
    group.add(pebbles);
  }

  // Arched Masonry / Timber Bridges with Stone Piers & Glowing Fire Braziers!
  const bridgeMeshes = new Map<string, { mesh: THREE.Object3D; baseY: number }>();
  const stoneBridgeMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.1, roughness: 0.78 }),
  );
  const timberBridgeMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ map: plank.map, bumpMap: plank.bumpMap, bumpScale: 0.08, roughness: 0.74 }),
  );
  const magicTintMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: cobble.map,
      color: "#7dd3fc",
      emissive: "#0284c7",
      emissiveIntensity: 0.25,
      roughness: 0.55,
    }),
  );
  const brazierFlameMat = reg.trackMat(new THREE.MeshBasicMaterial({ color: "#fb923c" }));

  for (const br of bp.bridges) {
    const brGroup = new THREE.Group();
    brGroup.position.set(br.x, br.y - 0.14, br.z);
    const w = br.axis === "z" ? br.width : br.length;
    const d = br.axis === "z" ? br.length : br.width;
    const deckMat = br.requiresUnlock ? magicTintMat : timberBridgeMat;

    // Main bridge deck (walkable surface!)
    const deck = new THREE.Mesh(createRoundedBoxGeo(reg, w, 0.32, d, 0.05), deckMat);
    deck.receiveShadow = true;
    deck.castShadow = true;
    brGroup.add(deck);

    // Carved masonry arch girders beneath deck + stone river piers
    for (const side of [-1, 1] as const) {
      const archBeam = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(d * 0.42, 0.24, 8, 18, Math.PI)), stoneBridgeMat);
      archBeam.rotation.y = Math.PI / 2;
      archBeam.position.set(side * (w * 0.44), -0.85, 0);
      brGroup.add(archBeam);

      // Stone balustrade parapet + end pillars with glowing fire braziers
      const parapet = new THREE.Mesh(createRoundedBoxGeo(reg, 0.26, 0.44, d, 0.04), stoneBridgeMat);
      parapet.position.set(side * (w * 0.47), 0.34, 0);
      parapet.castShadow = true;
      brGroup.add(parapet);

      for (const endZ of [-1, 1] as const) {
        const endPost = new THREE.Mesh(createRoundedBoxGeo(reg, 0.46, 0.92, 0.46, 0.05), stoneBridgeMat);
        endPost.position.set(side * (w * 0.47), 0.54, endZ * (d * 0.45));
        endPost.castShadow = true;
        const bowl = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.24, 0.14, 0.18, 8)), stoneBridgeMat);
        bowl.position.set(side * (w * 0.47), 1.04, endZ * (d * 0.45));
        const flame = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(0.16, 0.38, 7)), brazierFlameMat);
        flame.position.set(side * (w * 0.47), 1.24, endZ * (d * 0.45));
        flickerFlames.push(flame);
        brGroup.add(endPost, bowl, flame);
      }
    }

    group.add(brGroup);
    bridgeMeshes.set(br.id, { mesh: brGroup, baseY: br.y - 0.14 });
  }

  // Ornate Magical Rune Gates
  const gateMeshes = new Map<string, { root: THREE.Group; bars: THREE.Group; runeCrystal: THREE.Mesh }>();
  const gatePostMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.1, roughness: 0.65 }));
  const gateBarMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fbbf24",
      emissive: "#d97706",
      emissiveIntensity: 0.55,
      metalness: 0.78,
      roughness: 0.22,
    }),
  );
  const keystoneMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0284c7", emissiveIntensity: 1.1 }),
  );
  for (const gate of bp.gates) {
    const gr = new THREE.Group();
    const gy = groundHeightAt(bp.islandId, gate.x, gate.z);
    gr.position.set(gate.x, gy, gate.z);
    if (gate.axis === "x") gr.rotation.y = Math.PI / 2;

    for (const side of [-1, 1] as const) {
      const plinth = new THREE.Mesh(createRoundedBoxGeo(reg, 1.25, 0.55, 1.25, 0.06), gatePostMat);
      plinth.position.set(side * (gate.width * 0.52), 0.27, 0);
      const pillar = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.42, 0.55, 4.2, 10)), gatePostMat);
      pillar.position.set(side * (gate.width * 0.52), 2.1, 0);
      pillar.castShadow = true;
      gr.add(plinth, pillar);
    }
    const topBeam = new THREE.Mesh(createRoundedBoxGeo(reg, gate.width + 1.5, 0.78, 1.15, 0.08), gatePostMat);
    topBeam.position.y = 4.15;
    gr.add(topBeam);

    const runeCrystal = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.46, 0)), keystoneMat);
    runeCrystal.position.set(0, 4.82, 0);
    gr.add(runeCrystal);

    const bars = new THREE.Group();
    for (let bx = -1.8; bx <= 1.8; bx += 0.9) {
      const bar = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 3.6, 8)), gateBarMat);
      bar.position.set(bx, 1.8, 0);
      bars.add(bar);
    }
    gr.add(bars);
    group.add(gr);
    gateMeshes.set(gate.id, { root: gr, bars, runeCrystal });
  }

  // Collectibles (Star-Embossed Gold Coins, Glowing Gems, Golden Keys)
  const collectibleMeshes = new Map<string, THREE.Group>();
  const coinGeo = reg.trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 20));
  const crystalGeo = reg.trackGeo(new THREE.OctahedronGeometry(0.48, 0));
  const coinMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: coinTex,
      color: "#fde047",
      emissive: "#d97706",
      emissiveIntensity: 0.42,
      metalness: 0.78,
      roughness: 0.2,
    }),
  );
  const cryMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: "#0ea5e9",
      emissiveIntensity: 0.85,
      metalness: 0.25,
      roughness: 0.12,
    }),
  );
  const keyMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: "#fef08a",
      emissive: "#f59e0b",
      emissiveIntensity: 0.82,
      metalness: 0.85,
      roughness: 0.16,
    }),
  );

  for (const col of bp.collectibles) {
    const cg = new THREE.Group();
    const cy = groundHeightAt(bp.islandId, col.x, col.z) + (col.yOffset ?? 0.95);
    cg.position.set(col.x, cy, col.z);

    if (col.kind === "coin") {
      const m = new THREE.Mesh(coinGeo, coinMat);
      m.rotation.z = Math.PI / 2;
      cg.add(m);
    } else if (col.kind === "crystal") {
      const m = new THREE.Mesh(crystalGeo, cryMat);
      m.scale.set(0.88, 1.4, 0.88);
      cg.add(m);
    } else {
      const ring = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(0.25, 0.06, 8, 18)), keyMat);
      ring.position.y = 0.26;
      const shaft = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.58, 8)), keyMat);
      shaft.position.y = -0.1;
      const tooth = new THREE.Mesh(reg.trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.08)), keyMat);
      tooth.position.set(0.13, -0.3, 0);
      cg.add(ring, shaft, tooth);
    }
    group.add(cg);
    collectibleMeshes.set(col.id, cg);
  }

  // Ornate Fantasy Treasure Chests (Beveled Wood + Gold Trim + Gem Lock + Light Beam)
  const chestMeshes = new Map<string, { root: THREE.Group; lidPivot: THREE.Group; glow: THREE.Mesh; beam: THREE.Mesh }>();
  const chestWoodMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#581c87", roughness: 0.55, metalness: 0.16 }));
  const chestGoldMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#fbbf24", emissive: "#b45309", emissiveIntensity: 0.25, metalness: 0.85, roughness: 0.22 }),
  );
  for (const ch of bp.chests) {
    const root = new THREE.Group();
    root.position.set(ch.x, groundHeightAt(bp.islandId, ch.x, ch.z), ch.z);
    const base = new THREE.Mesh(createRoundedBoxGeo(reg, 1.42, 0.72, 0.96, 0.06), chestWoodMat);
    base.position.y = 0.36;
    base.castShadow = true;
    const trim = new THREE.Mesh(createRoundedBoxGeo(reg, 1.46, 0.14, 1.0, 0.03), chestGoldMat);
    trim.position.y = 0.66;
    const gemLock = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.16, 0)), keystoneMat);
    gemLock.position.set(0, 0.56, 0.52);
    root.add(base, trim, gemLock);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.72, -0.48);
    const lid = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.48, 0.48, 1.44, 12, 1, false, 0, Math.PI)), chestGoldMat);
    lid.rotation.z = Math.PI / 2;
    lid.position.set(0, 0, 0.48);
    lidPivot.add(lid);
    root.add(lidPivot);

    const glow = new THREE.Mesh(
      reg.trackGeo(new THREE.SphereGeometry(0.55, 12, 8)),
      reg.trackMat(new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0 })),
    );
    glow.position.y = 0.88;
    const beam = new THREE.Mesh(
      reg.trackGeo(new THREE.CylinderGeometry(0.75, 0.35, 4.2, 12, 1, true)),
      reg.trackMat(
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
    beam.position.y = 2.6;
    root.add(glow, beam);
    group.add(root);
    chestMeshes.set(ch.id, { root, lidPivot, glow, beam });
  }

  // Sculpted Fantasy NPC Companions (Cloak + Scarf + Eyes + Staff/Satchel + Quest Crystal Marker)
  const npcMeshes = new Map<string, { root: THREE.Group; marker: THREE.Mesh }>();
  const markerMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#fde047", emissive: "#f59e0b", emissiveIntensity: 0.95 }),
  );
  const npcEyeMat = reg.trackMat(new THREE.MeshBasicMaterial({ color: "#0f172a" }));
  for (const npc of bp.npcs) {
    const root = new THREE.Group();
    root.position.set(npc.x, groundHeightAt(bp.islandId, npc.x, npc.z), npc.z);
    const cloakMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: npc.color, roughness: 0.56 }));
    const accMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: npc.accentColor, roughness: 0.38 }));

    const robeProfile = [
      new THREE.Vector2(0.56, 0),
      new THREE.Vector2(0.45, 0.55),
      new THREE.Vector2(0.28, 1.15),
      new THREE.Vector2(0.22, 1.38),
    ];
    const robe = new THREE.Mesh(reg.trackGeo(new THREE.LatheGeometry(robeProfile, 14)), cloakMat);
    robe.castShadow = true;
    const head = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.33, 14, 12)), accMat);
    head.position.y = 1.56;
    head.castShadow = true;
    const hat = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(0.46, 0.58, 12)), cloakMat);
    hat.position.y = 1.98;

    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.055, 8, 8)), npcEyeMat);
      eye.position.set(side * 0.12, 1.58, 0.29);
      root.add(eye);
    }

    const halo = new THREE.Mesh(
      reg.trackGeo(new THREE.RingGeometry(0.68, 0.78, 24)),
      reg.trackMat(new THREE.MeshBasicMaterial({ color: npc.accentColor, transparent: true, opacity: 0.45, side: THREE.DoubleSide })),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.04;
    const marker = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.24, 0)), markerMat);
    marker.position.y = 2.65;
    root.add(robe, head, hat, halo, marker);
    group.add(root);
    npcMeshes.set(npc.id, { root, marker });
  }

  // Detailed Multi-Part Enemies (Slimes with Inner Core, Rune Wisps with Rings, Jointed Crabs, Winged Horned Imps)
  const enemyMeshes = new Map<string, { root: THREE.Group; body: THREE.Object3D }>();
  for (const en of bp.enemies) {
    const root = new THREE.Group();
    root.position.set(en.x, groundHeightAt(bp.islandId, en.x, en.z), en.z);
    const eMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: en.color,
        emissive: en.color,
        emissiveIntensity: 0.25,
        roughness: en.kind === "slime" ? 0.16 : 0.35,
        metalness: en.kind === "crab" ? 0.2 : 0.1,
        transparent: en.kind === "slime",
        opacity: en.kind === "slime" ? 0.86 : 1,
      }),
    );

    const body = new THREE.Group();
    body.position.y = 0.65;

    if (en.kind === "crab") {
      const shell = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.62, 14, 10)), eMat);
      shell.scale.set(1.22, 0.65, 0.96);
      shell.castShadow = true;
      body.add(shell);
      for (const side of [-1, 1] as const) {
        const claw = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), eMat);
        claw.position.set(side * 0.78, 0.08, 0.46);
        claw.scale.set(0.85, 0.75, 1.35);
        body.add(claw);
        for (let l = 0; l < 3; l++) {
          const leg = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 6)), eMat);
          leg.position.set(side * 0.68, -0.25, -0.25 + l * 0.25);
          leg.rotation.z = side * 0.7;
          body.add(leg);
        }
      }
    } else if (en.kind === "wisp") {
      const core = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.48, 0)), eMat);
      core.castShadow = true;
      const ring = new THREE.Mesh(
        reg.trackGeo(new THREE.TorusGeometry(0.75, 0.06, 8, 22)),
        reg.trackMat(new THREE.MeshStandardMaterial({ color: "#fef08a", emissive: en.color, emissiveIntensity: 0.85 })),
      );
      ring.rotation.x = Math.PI / 3;
      body.add(core, ring);
    } else if (en.kind === "imp") {
      const torso = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.56, 14, 12)), eMat);
      torso.scale.set(1, 1.12, 0.92);
      torso.castShadow = true;
      body.add(torso);
      const hornMat = reg.trackMat(new THREE.MeshStandardMaterial({ color: "#fde047", roughness: 0.3 }));
      for (const side of [-1, 1] as const) {
        const horn = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(0.11, 0.44, 6)), hornMat);
        horn.position.set(side * 0.28, 0.62, 0.12);
        horn.rotation.z = -side * 0.34;
        const wing = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(0.32, 0.65, 4)), eMat);
        wing.position.set(side * 0.56, 0.22, -0.22);
        wing.rotation.z = -side * 0.9;
        wing.scale.z = 0.25;
        body.add(horn, wing);
      }
    } else {
      // Translucent Jelly Slime + Inner Glowing Core
      const outer = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.66, 16, 12)), eMat);
      outer.scale.set(1.08, 0.86, 1.08);
      outer.castShadow = true;
      const inner = new THREE.Mesh(
        reg.trackGeo(new THREE.SphereGeometry(0.34, 10, 8)),
        reg.trackMat(new THREE.MeshBasicMaterial({ color: "#fef08a" })),
      );
      body.add(outer, inner);
    }

    const eyeM = reg.trackMat(new THREE.MeshBasicMaterial({ color: "#fef08a" }));
    for (const side of [-1, 1] as const) {
      const e = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.1, 8, 8)), eyeM);
      e.position.set(side * 0.21, 0.12, 0.52);
      body.add(e);
    }

    root.add(body);
    group.add(root);
    enemyMeshes.set(en.id, { root, body });
  }

  // Spectacular Multi-Part 3D Boss Rigs (Crystal Golem, Ignis the Fire Dragon, Grand Star Guardian)
  let bossRig: DynamicWorldRefs["bossRig"] = null;
  if (bp.boss) {
    const b = bp.boss;
    const root = new THREE.Group();
    root.position.set(b.x, groundHeightAt(bp.islandId, b.x, b.z), b.z);
    const body = new THREE.Group();
    root.add(body);

    const mainMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: b.color,
        emissive: b.color,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.45,
        flatShading: true,
      }),
    );
    const accMat = reg.trackMat(
      new THREE.MeshStandardMaterial({
        color: b.accentColor,
        emissive: b.accentColor,
        emissiveIntensity: 0.78,
        roughness: 0.18,
      }),
    );

    let wings: [THREE.Mesh, THREE.Mesh] | undefined;
    let rings: THREE.Mesh[] | undefined;
    let breathCone: THREE.Mesh | undefined;

    if (b.kind === "crystal_golem") {
      const torso = new THREE.Mesh(reg.trackGeo(new THREE.DodecahedronGeometry(1.65, 1)), mainMat);
      torso.position.y = 2.15;
      torso.castShadow = true;
      const core = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.7, 0)), accMat);
      core.position.set(0, 2.2, 1.25);
      const head = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.88, 0)), accMat);
      head.position.y = 3.95;
      for (const side of [-1, 1] as const) {
        const pauldron = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(0.68, 1.6, 6)), accMat);
        pauldron.position.set(side * 1.65, 3.25, 0);
        pauldron.rotation.z = -side * 0.48;
        const arm = new THREE.Mesh(createRoundedBoxGeo(reg, 0.85, 2.4, 0.85, 0.12), mainMat);
        arm.position.set(side * 2.1, 2.0, 0.25);
        arm.castShadow = true;
        body.add(pauldron, arm);
      }
      body.add(torso, core, head);
    } else if (b.kind === "fire_dragon") {
      // Ignis: continuous sculpted silhouette built from tapered organic skin surfaces.
      // Torso, shoulder and tail root now flow as one mesh instead of capsule segments.
      const torso = new THREE.Mesh(createTaperedOrganicTube(reg, [
        new THREE.Vector3(0, 1.72, -2.45),
        new THREE.Vector3(0, 1.98, -1.72),
        new THREE.Vector3(0, 2.18, -0.82),
        new THREE.Vector3(0, 2.22, 0.05),
        new THREE.Vector3(0, 2.45, 0.82),
        new THREE.Vector3(0, 2.92, 1.34),
      ], [0.12, 0.46, 0.86, 0.94, 0.7, 0.42], 24, 64), mainMat);
      torso.castShadow = true;
      torso.receiveShadow = true;

      const magmaChest = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.82, 24, 18)), accMat);
      magmaChest.position.set(0, 2.22, 0.72);
      magmaChest.scale.set(0.9, 1.12, 0.58);

      const neck = new THREE.Mesh(createTaperedOrganicTube(reg, [
        new THREE.Vector3(0, 2.7, 0.92),
        new THREE.Vector3(0, 3.08, 1.28),
        new THREE.Vector3(0, 3.48, 1.62),
        new THREE.Vector3(0, 3.72, 1.98),
      ], [0.48, 0.42, 0.34, 0.29], 20, 40), mainMat);
      neck.castShadow = true;

      // Rounded skull and a tapered muzzle replace the old block-shaped jaws.
      const dragonSkull = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.48, 28, 22)), mainMat);
      dragonSkull.position.set(0, 3.78, 2.0);
      dragonSkull.scale.set(1.08, 0.82, 1.12);
      dragonSkull.castShadow = true;
      const upperJaw = new THREE.Mesh(createTaperedOrganicTube(reg, [
        new THREE.Vector3(0, 3.68, 2.16),
        new THREE.Vector3(0, 3.57, 2.48),
        new THREE.Vector3(0, 3.48, 2.78),
      ], [0.28, 0.23, 0.12], 16, 24), mainMat);
      const lowerJaw = new THREE.Mesh(createTaperedOrganicTube(reg, [
        new THREE.Vector3(0, 3.38, 2.2),
        new THREE.Vector3(0, 3.34, 2.48),
        new THREE.Vector3(0, 3.38, 2.7),
      ], [0.19, 0.16, 0.07], 14, 20), mainMat);

      const crest = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.22, 18, 14)), accMat);
      crest.position.set(0, 4.13, 1.82);
      crest.scale.set(0.8, 1.35, 0.8);

      for (const side of [-1, 1] as const) {
        const horn = new THREE.Mesh(reg.trackGeo(new THREE.ConeGeometry(0.19, 1.15, 7)), accMat);
        horn.position.set(side * 0.45, 4.55, 1.2);
        horn.rotation.set(-0.55, 0, -side * 0.35);
        const eye = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.15, 8, 8)), accMat);
        eye.position.set(side * 0.42, 4.05, 2.15);
        const leg = new THREE.Mesh(reg.trackGeo(new THREE.CapsuleGeometry(0.36, 1.1, 6, 8)), mainMat);
        leg.position.set(side * 1.1, 0.9, -0.35);
        body.add(horn, eye, leg);
      }

      // Long tapered tail continues organically from the rear of the torso.
      const tailTip = new THREE.Mesh(createTaperedOrganicTube(reg, [
        new THREE.Vector3(0, 1.72, -2.18),
        new THREE.Vector3(0.12, 1.42, -2.72),
        new THREE.Vector3(0.3, 1.08, -3.28),
        new THREE.Vector3(0.48, 0.88, -3.82),
        new THREE.Vector3(0.62, 0.94, -4.25),
      ], [0.3, 0.24, 0.16, 0.09, 0.012], 16, 42), mainMat);
      tailTip.castShadow = true;
      const tailFlare = new THREE.Mesh(reg.trackGeo(new THREE.SphereGeometry(0.2, 18, 14)), accMat);
      tailFlare.position.set(0.62, 0.94, -4.2);
      tailFlare.scale.set(0.55, 0.7, 1.8);

      // Curved, scalloped wing membrane: swept outer edge and concave trailing edge.
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(1.1, 1.55, 4.05, 1.92);
      wingShape.quadraticCurveTo(3.92, 1.08, 3.45, 0.18);
      wingShape.quadraticCurveTo(3.05, 0.62, 2.78, -0.52);
      wingShape.quadraticCurveTo(2.28, 0.12, 1.88, -0.96);
      wingShape.quadraticCurveTo(1.2, -0.22, 0, -0.32);
      wingShape.closePath();
      const wingGeo = reg.trackGeo(new THREE.ShapeGeometry(wingShape, 18));
      const wingMat = reg.trackMat(
        new THREE.MeshStandardMaterial({
          color: "#b91c1c",
          emissive: "#f97316",
          emissiveIntensity: 0.45,
          roughness: 0.42,
          side: THREE.DoubleSide,
        }),
      );
      const wingL = new THREE.Mesh(wingGeo, wingMat);
      wingL.position.set(-0.6, 2.95, -0.2);
      wingL.scale.x = -1;
      const wingR = new THREE.Mesh(wingGeo, wingMat);
      wingR.position.set(0.6, 2.95, -0.2);
      wings = [wingL, wingR];

      breathCone = new THREE.Mesh(
        reg.trackGeo(new THREE.ConeGeometry(1.18, 4.4, 14, 1, true)),
        reg.trackMat(
          new THREE.MeshBasicMaterial({
            color: "#fb923c",
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        ),
      );
      breathCone.rotation.x = -Math.PI * 0.55;
      breathCone.position.set(0, 2.6, 3.9);

      body.add(torso, magmaChest, neck, dragonSkull, upperJaw, lowerJaw, crest, tailTip, tailFlare, wingL, wingR, breathCone);
    } else {
      const core = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(1.6, 1)), mainMat);
      core.position.y = 2.75;
      core.castShadow = true;
      const ringA = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(2.4, 0.17, 12, 36)), accMat);
      ringA.position.y = 2.75;
      const ringB = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(2.95, 0.15, 12, 36)), mainMat);
      ringB.position.y = 2.75;
      ringB.rotation.x = Math.PI / 3;
      rings = [ringA, ringB];
      body.add(core, ringA, ringB);
    }

    const telegraphRing = new THREE.Mesh(
      reg.trackGeo(new THREE.RingGeometry(2.65, 3.55, 36)),
      reg.trackMat(
        new THREE.MeshBasicMaterial({
          color: "#ef4444",
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
        }),
      ),
    );
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.08;
    root.add(telegraphRing);

    group.add(root);
    bossRig = {
      root,
      body,
      telegraphRing,
      ...(wings ? { wings } : {}),
      ...(rings ? { rings } : {}),
      ...(breathCone ? { breathCone } : {}),
    };
  }

  // Monumental Glowing Sky Portal Archway
  const portalMesh = new THREE.Group();
  const py = groundHeightAt(bp.islandId, bp.portal.x, bp.portal.z);
  portalMesh.position.set(bp.portal.x, py, bp.portal.z);
  const pStoneMat = reg.trackMat(new THREE.MeshStandardMaterial({ map: cobble.map, bumpMap: cobble.bumpMap, bumpScale: 0.1, roughness: 0.7 }));
  const pGoldMat = reg.trackMat(
    new THREE.MeshStandardMaterial({ color: "#fbbf24", emissive: "#b45309", emissiveIntensity: 0.3, metalness: 0.85, roughness: 0.2 }),
  );
  const portalStep = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.38, 16)), pStoneMat);
  portalStep.position.y = 0.18;
  portalStep.receiveShadow = true;
  portalMesh.add(portalStep);

  for (const side of [-1, 1] as const) {
    const pCol = new THREE.Mesh(reg.trackGeo(new THREE.CylinderGeometry(0.44, 0.56, 4.5, 12)), pStoneMat);
    pCol.position.set(side * 2.35, 2.25, 0);
    pCol.castShadow = true;
    const pFinial = new THREE.Mesh(reg.trackGeo(new THREE.OctahedronGeometry(0.42, 0)), pGoldMat);
    pFinial.position.set(side * 2.35, 4.82, 0);
    portalMesh.add(pCol, pFinial);
  }
  const pFrame = new THREE.Mesh(reg.trackGeo(new THREE.TorusGeometry(2.28, 0.26, 12, 34)), pGoldMat);
  pFrame.position.y = 2.45;
  const portalTex = makePortalVortexTexture(reg);
  const pVortex = new THREE.Mesh(
    reg.trackGeo(new THREE.CircleGeometry(2.04, 30)),
    reg.trackMat(
      new THREE.MeshBasicMaterial({
        map: portalTex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      }),
    ),
  );
  pVortex.position.y = 2.45;
  portalMesh.add(pFrame, pVortex);
  group.add(portalMesh);

  // Ambient Drifting World Motes (Fireflies, Snowflakes, Lava Embers, Stardust)
  const ambCount = quality.ambientParticleCount;
  const ambPos = new Float32Array(ambCount * 3);
  const ambBaseY = new Float32Array(ambCount);
  for (let i = 0; i < ambCount; i++) {
    const a = (i * 2.3999) % (Math.PI * 2);
    const rad = 3 + ((i * 5.7) % (bp.radius - 3));
    ambPos[i * 3] = Math.cos(a) * rad;
    const baseY = 1.4 + ((i * 1.9) % 8.5);
    ambPos[i * 3 + 1] = baseY;
    ambBaseY[i] = baseY;
    ambPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const ambGeo = reg.trackGeo(new THREE.BufferGeometry());
  ambGeo.setAttribute("position", new THREE.BufferAttribute(ambPos, 3));
  const ambColor =
    bp.islandId === "dragons_challenge"
      ? "#fb923c"
      : bp.islandId === "crystal_mountain"
        ? "#e0f2fe"
        : bp.islandId === "forest_of_words"
          ? "#bef264"
          : bp.islandId === "legendary_island" || bp.islandId === "celestial_nexus"
            ? "#fde047"
            : bp.islandId === "emerald_sanctuary"
              ? "#5eead4"
              : "#bae6fd";
  const ambPoints = new THREE.Points(
    ambGeo,
    reg.trackMat(
      new THREE.PointsMaterial({
        color: ambColor,
        size: bp.islandId === "crystal_mountain" ? 0.24 : 0.28,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  ambPoints.frustumCulled = false;
  group.add(ambPoints);

  // Burst Particle System Pool
  const MAX_PARTICLES = quality.burstPoolSize;
  const pPositions = new Float32Array(MAX_PARTICLES * 3);
  const pVelocities = new Float32Array(MAX_PARTICLES * 3);
  const pAges = new Float32Array(MAX_PARTICLES);
  pAges.fill(99);
  const pGeo = reg.trackGeo(new THREE.BufferGeometry());
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
  const pMat = reg.trackMat(
    new THREE.PointsMaterial({
      color: "#fde047",
      size: 0.38,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  group.add(points);

  let cursor = 0;
  const spawnBurst = (x: number, y: number, z: number, count = 16) => {
    for (let i = 0; i < count; i++) {
      const idx = cursor % MAX_PARTICLES;
      cursor++;
      pPositions[idx * 3] = x;
      pPositions[idx * 3 + 1] = y;
      pPositions[idx * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.8;
      pVelocities[idx * 3] = Math.cos(a) * spd;
      pVelocities[idx * 3 + 1] = 2.6 + Math.random() * 4.6;
      pVelocities[idx * 3 + 2] = Math.sin(a) * spd;
      pAges[idx] = 0;
    }
    pGeo.attributes["position"]!.needsUpdate = true;
  };

  const updateParticles = (dt: number) => {
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (pAges[i]! > 0.78) {
        pPositions[i * 3 + 1] = -999;
        continue;
      }
      anyActive = true;
      pAges[i]! += dt;
      pVelocities[i * 3 + 1]! -= 12 * dt;
      pPositions[i * 3]! += pVelocities[i * 3]! * dt;
      pPositions[i * 3 + 1]! += pVelocities[i * 3 + 1]! * dt;
      pPositions[i * 3 + 2]! += pVelocities[i * 3 + 2]! * dt;
    }
    if (anyActive) {
      pGeo.attributes["position"]!.needsUpdate = true;
    }
  };

  return {
    group,
    clouds,
    waterfallTextures,
    waterTextures,
    waterWaveMaterials,
    flickerFlames,
    sailboat,
    portalVortex: pVortex,
    astrolabeRings,
    windFoliage,
    ambientPoints: ambPoints,
    ambientBaseY: ambBaseY,
    collectibleMeshes,
    chestMeshes,
    gateMeshes,
    bridgeMeshes,
    npcMeshes,
    enemyMeshes,
    bossRig,
    portalMesh,
    particles: {
      points,
      positions: pPositions,
      velocities: pVelocities,
      ages: pAges,
      spawnBurst,
      update: updateParticles,
    },
  };
}
