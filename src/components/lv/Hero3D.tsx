import { useEffect, useRef, useState } from "react";
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Points,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Texture,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createProceduralEarthTextures } from "./globe/earthTexture";
import { buildGreatCircleArcPoints, LINGUISTIC_HUBS, latLonToVector3 } from "./globe/geoData";
import {
  createArcBridgeMaterial,
  createAtmosphereMaterial,
  createDepthOrbitMaterial,
  createInnerRimMaterial,
  createStarfieldMaterial,
} from "./globe/shaders";

const GLOBE_RADIUS = 1.68;
// Centers Europe, Mediterranean, Israel (35.2°E) & Georgia (44.8°E) prominently facing the viewer
const INITIAL_Y_ROTATION = -2.16;

interface OrbitSpec {
  radius: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  precessSpeed: number;
  travelSpeed: number;
  tubeRadius: number;
  opacity: number;
  color: string;
}

// Three luminous orbital rings with clear depth contrast (champagne gold & starlight)
const ORBIT_SPECS: OrbitSpec[] = [
  { radius: 1.98, tiltX: 1.32, tiltY: 0.16, tiltZ: 0.36, precessSpeed: 0.018, travelSpeed: 0.2, tubeRadius: 0.0048, opacity: 0.64, color: "#F7D98C" },
  { radius: 2.14, tiltX: 1.72, tiltY: -0.22, tiltZ: -0.34, precessSpeed: -0.014, travelSpeed: -0.16, tubeRadius: 0.004, opacity: 0.48, color: "#E8F0FF" },
  { radius: 2.29, tiltX: 1.05, tiltY: 0.38, tiltZ: -0.58, precessSpeed: 0.01, travelSpeed: 0.12, tubeRadius: 0.0034, opacity: 0.42, color: "#E3B965" },
];

interface OrbitTraveler {
  pivot: Group;
  angle: number;
  speed: number;
  radius: number;
  mesh: Mesh;
  coreMat: MeshBasicMaterial;
  haloMat: MeshBasicMaterial;
}

interface IntersectionPulse {
  pair: [number, number];
  radius: number;
  sign: 1 | -1;
  mesh: Mesh;
  haloMat: MeshBasicMaterial;
  coreMat: MeshBasicMaterial;
}

// Reusable module-scope math objects (zero GC allocations inside render loop)
const _vecA = new Vector3();
const _vecB = new Vector3();
const _cross = new Vector3();
const _worldPos = new Vector3();
const _camDir = new Vector3();
const _quat = new Quaternion();
const _localZ = new Vector3(0, 0, 1);

function detectReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function detectCompactDevice(): boolean {
  if (typeof window === "undefined") return false;
  const cores = typeof navigator !== "undefined" ? (navigator.hardwareConcurrency ?? 8) : 8;
  const mem = typeof navigator !== "undefined" ? ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) : 8;
  return window.innerWidth < 640 || cores <= 4 || mem <= 2;
}

function detectLowMemoryDevice(): boolean {
  if (typeof window === "undefined") return false;
  const cores = typeof navigator !== "undefined" ? (navigator.hardwareConcurrency ?? 8) : 8;
  const mem = typeof navigator !== "undefined" ? ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) : 8;
  return cores <= 2 || mem <= 2;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererName = String(gl.getParameter(param) ?? "");
    return /SwiftShader|llvmpipe|softpipe|Software|WARP|Basic Render/i.test(rendererName);
  } catch {
    return false;
  }
}

export default function Hero3D() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(detectReducedMotion);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: WebGLRenderer;
    try {
      const probeCanvas = document.createElement("canvas");
      const probeCtx = probeCanvas.getContext("webgl2") ?? probeCanvas.getContext("webgl");
      if (!probeCtx) {
        setWebglFailed(true);
        return;
      }
      const isSoftwareGl = detectSoftwareWebGL(probeCtx);
      probeCtx.getExtension("WEBGL_lose_context")?.loseContext();

      // Use isSoftwareGl ONLY for rendering cost (DPR, AA, frame pacing); keep scene content identical.
      const compactTexture = detectCompactDevice();
      const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, compactTexture ? 1.5 : 2);

      renderer = new WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: compactTexture ? "default" : "high-performance",
      });
      renderer.setPixelRatio(dpr);
      renderer.outputColorSpace = SRGBColorSpace;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.setClearColor(0x000000, 0);

      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new Scene();
      const camera = new PerspectiveCamera(38, width / height, 0.1, 45);
      camera.position.set(0, 0.08, 6.85);

      const disposables: {
        geometries: BufferGeometry[];
        materials: Material[];
        textures: Texture[];
      } = { geometries: [], materials: [], textures: [] };

      const trackGeo = <T extends BufferGeometry>(g: T): T => {
        disposables.geometries.push(g);
        return g;
      };
      const trackMat = <T extends Material>(m: T): T => {
        disposables.materials.push(m);
        return m;
      };

      // Studio environment reflections (PMREM RoomEnvironment) for balanced brushed gold & ocean sheen
      const pmrem = new PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.44;
      roomEnv.dispose();
      pmrem.dispose();

      // Calibrated 3-point cinema lighting rig: avoids overexposing Central Africa while sculpting relief
      const hemi = new HemisphereLight("#9EC3FF", "#060F22", 0.42);
      scene.add(hemi);

      const keyLight = new DirectionalLight("#FFE6BA", 1.65);
      keyLight.position.set(4.2, 3.8, 3.2);
      scene.add(keyLight);

      const rimLight = new DirectionalLight("#3D7EE8", 1.25);
      rimLight.position.set(-4.8, -1.5, -2.8);
      scene.add(rimLight);

      const goldRimAccent = new PointLight("#E8C783", 1.15, 11, 1.5);
      goldRimAccent.position.set(2.8, 1.7, -2.4);
      scene.add(goldRimAccent);

      // Subtle, sparse distant starfield (~52 crisp stars — restrained luxury depth)
      const starCount = 52;
      const starGeo = trackGeo(new BufferGeometry());
      const starPos = new Float32Array(starCount * 3);
      const starSize = new Float32Array(starCount);
      const starPhase = new Float32Array(starCount);
      const starSpeed = new Float32Array(starCount);
      const starColor = new Float32Array(starCount * 3);
      const warmGold = new Color("#F7E4B6");
      const coolIce = new Color("#C8DEFF");
      const tmpColor = new Color();

      for (let i = 0; i < starCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 7.4 + Math.random() * 5.0;
        starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        starPos[i * 3 + 1] = r * Math.cos(phi) * 0.72;
        starPos[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 1.5;
        starSize[i] = 1.15 + Math.random() * 1.45;
        starPhase[i] = Math.random() * Math.PI * 2;
        starSpeed[i] = 0.55 + Math.random() * 1.05;
        tmpColor.copy(i % 3 === 0 ? warmGold : coolIce);
        starColor[i * 3] = tmpColor.r;
        starColor[i * 3 + 1] = tmpColor.g;
        starColor[i * 3 + 2] = tmpColor.b;
      }
      starGeo.setAttribute("position", new BufferAttribute(starPos, 3));
      starGeo.setAttribute("aSize", new BufferAttribute(starSize, 1));
      starGeo.setAttribute("aPhase", new BufferAttribute(starPhase, 1));
      starGeo.setAttribute("aSpeed", new BufferAttribute(starSpeed, 1));
      starGeo.setAttribute("aColor", new BufferAttribute(starColor, 3));

      const starMat = trackMat(createStarfieldMaterial(dpr));
      const stars = new Points(starGeo, starMat);
      scene.add(stars);

      // Root interactive pivot for pointer/touch tilt
      const interactionPivot = new Group();
      scene.add(interactionPivot);

      // Realistic axial tilt framing Mediterranean, Europe, Israel & Georgia cleanly
      const axialTiltGroup = new Group();
      axialTiltGroup.rotation.z = 0.14;
      axialTiltGroup.rotation.x = 0.34;
      interactionPivot.add(axialTiltGroup);

      // Smoothly rotating Earth assembly
      const earthSpinner = new Group();
      earthSpinner.rotation.y = INITIAL_Y_ROTATION;
      axialTiltGroup.add(earthSpinner);

      // Synchronized PBR Earth texture maps (2048x1024 on standard phones/desktop for sharp Med coastlines)
      const textures = createProceduralEarthTextures({
        lightweight: detectLowMemoryDevice(),
        anisotropy: renderer.capabilities.getMaxAnisotropy(),
      });
      disposables.textures.push(
        textures.map,
        textures.normalMap,
        textures.roughnessMap,
        textures.metalnessMap,
        textures.emissiveMap,
      );

      const earthGeo = trackGeo(new SphereGeometry(GLOBE_RADIUS, 64, 48));
      earthGeo.computeTangents();
      const earthMat = trackMat(
        new MeshPhysicalMaterial({
          map: textures.map,
          normalMap: textures.normalMap,
          normalScale: new Vector2(0.72, 0.72),
          roughnessMap: textures.roughnessMap,
          roughness: 1.0,
          metalnessMap: textures.metalnessMap,
          metalness: 1.0,
          emissive: new Color("#D4AF63"),
          emissiveMap: textures.emissiveMap,
          emissiveIntensity: 0.14,
          clearcoat: 0.1,
          clearcoatRoughness: 0.46,
          envMapIntensity: 0.78,
        }),
      );
      const earthMesh = new Mesh(earthGeo, earthMat);
      earthSpinner.add(earthMesh);

      // Inner atmospheric horizon scatter
      const lightDir = keyLight.position.clone().normalize();
      const innerRimGeo = trackGeo(new SphereGeometry(GLOBE_RADIUS * 1.012, 64, 48));
      const innerRimMat = trackMat(createInnerRimMaterial(lightDir));
      interactionPivot.add(new Mesh(innerRimGeo, innerRimMat));

      // Outer Fresnel atmospheric halo
      const atmoGeo = trackGeo(new SphereGeometry(GLOBE_RADIUS * 1.084, 64, 48));
      const atmoMat = trackMat(createAtmosphereMaterial(lightDir));
      interactionPivot.add(new Mesh(atmoGeo, atmoMat));

      // Surface pinpoint markers & tangent-aligned anchor rings (Georgia & Israel + key hubs)
      const primaryPinGeo = trackGeo(new SphereGeometry(0.02, 12, 12));
      const secondaryPinGeo = trackGeo(new SphereGeometry(0.012, 10, 10));
      const primaryRingGeo = trackGeo(new RingGeometry(0.032, 0.043, 28));
      const primaryPinMat = trackMat(new MeshBasicMaterial({ color: "#FFF8E4" }));
      const primaryRingMat = trackMat(
        new MeshBasicMaterial({
          color: "#E8C783",
          transparent: true,
          opacity: 0.72,
        }),
      );
      const secondaryPinMat = trackMat(new MeshBasicMaterial({ color: "#E8C783", transparent: true, opacity: 0.68 }));

      for (const hub of LINGUISTIC_HUBS) {
        const normal = latLonToVector3(hub.lat, hub.lon, 1).normalize();
        const pin = new Mesh(hub.primary ? primaryPinGeo : secondaryPinGeo, hub.primary ? primaryPinMat : secondaryPinMat);
        pin.position.copy(normal).multiplyScalar(GLOBE_RADIUS + 0.011);
        earthSpinner.add(pin);

        if (hub.primary) {
          const anchorRing = new Mesh(primaryRingGeo, primaryRingMat);
          anchorRing.position.copy(normal).multiplyScalar(GLOBE_RADIUS + 0.008);
          anchorRing.quaternion.setFromUnitVectors(_localZ, normal);
          earthSpinner.add(anchorRing);
        }
      }

      // Refined golden linguistic bridge arc linking Georgia <-> Israel with proper depth occlusion
      const georgiaHub = LINGUISTIC_HUBS[0]!;
      const israelHub = LINGUISTIC_HUBS[1]!;
      const bridgePts = buildGreatCircleArcPoints(georgiaHub, israelHub, GLOBE_RADIUS + 0.012, 42, 0.14);
      const bridgeCurve = new CatmullRomCurve3(bridgePts);
      const bridgeGeo = trackGeo(new TubeGeometry(bridgeCurve, 42, 0.0042, 6, false));
      const bridgeMat = trackMat(createArcBridgeMaterial("#F5DFAD", 0.56));
      earthSpinner.add(new Mesh(bridgeGeo, bridgeMat));

      const bridgeSparkMat = trackMat(
        new MeshBasicMaterial({
          color: "#FFF9E8",
          transparent: true,
          opacity: 0.92,
          depthTest: true,
        }),
      );
      const bridgeSpark = new Mesh(trackGeo(new SphereGeometry(0.017, 10, 10)), bridgeSparkMat);
      const bridgeSparkHaloMat = trackMat(
        new MeshBasicMaterial({
          color: "#E8C783",
          transparent: true,
          opacity: 0.38,
          blending: AdditiveBlending,
          depthTest: true,
          depthWrite: false,
        }),
      );
      bridgeSpark.add(new Mesh(trackGeo(new SphereGeometry(0.04, 10, 10)), bridgeSparkHaloMat));
      earthSpinner.add(bridgeSpark);

      // 3 refined depth-aware orbital paths + 1 calm luminous particle per path
      const orbitPivots: { group: Group; speed: number }[] = [];
      const orbitTravelers: OrbitTraveler[] = [];
      const travelerCoreGeo = trackGeo(new SphereGeometry(0.018, 12, 12));
      const travelerHaloGeo = trackGeo(new SphereGeometry(0.044, 12, 12));

      ORBIT_SPECS.forEach((spec, idx) => {
        const pivot = new Group();
        pivot.rotation.set(spec.tiltX, spec.tiltY, spec.tiltZ);
        interactionPivot.add(pivot);

        const torusGeo = trackGeo(new TorusGeometry(spec.radius, spec.tubeRadius, 10, 144));
        const torusMat = trackMat(createDepthOrbitMaterial(spec.color, spec.opacity, spec.radius));
        pivot.add(new Mesh(torusGeo, torusMat));
        orbitPivots.push({ group: pivot, speed: spec.precessSpeed });

        const coreMat = trackMat(
          new MeshBasicMaterial({
            color: idx === 1 ? "#F5F8FF" : "#FFFDF5",
            transparent: true,
            opacity: 0.92,
            depthTest: true,
          }),
        );
        const haloMat = trackMat(
          new MeshBasicMaterial({
            color: spec.color,
            transparent: true,
            opacity: 0.4,
            blending: AdditiveBlending,
            depthTest: true,
            depthWrite: false,
          }),
        );
        const node = new Mesh(travelerCoreGeo, coreMat);
        node.add(new Mesh(travelerHaloGeo, haloMat));
        pivot.add(node);
        orbitTravelers.push({
          pivot,
          angle: idx * 2.15 + 0.4,
          speed: spec.travelSpeed,
          radius: spec.radius,
          mesh: node,
          coreMat,
          haloMat,
        });
      });

      // Subtle, restrained front-side light pulses where primary orbital paths cross
      const intersectionPulses: IntersectionPulse[] = [];
      const pulseCoreGeo = trackGeo(new SphereGeometry(0.016, 10, 10));
      const pulseHaloGeo = trackGeo(new SphereGeometry(0.048, 12, 12));
      const pulsePairs: Array<[number, number, number]> = [
        [0, 1, (ORBIT_SPECS[0]!.radius + ORBIT_SPECS[1]!.radius) * 0.5],
        [1, 2, (ORBIT_SPECS[1]!.radius + ORBIT_SPECS[2]!.radius) * 0.5],
      ];
      for (const [a, b, r] of pulsePairs) {
        for (const sign of [1, -1] as const) {
          const coreMat = trackMat(
            new MeshBasicMaterial({
              color: "#FFF6DB",
              transparent: true,
              opacity: 0,
              blending: AdditiveBlending,
              depthTest: true,
              depthWrite: false,
            }),
          );
          const haloMat = trackMat(
            new MeshBasicMaterial({
              color: "#E8C783",
              transparent: true,
              opacity: 0,
              blending: AdditiveBlending,
              depthTest: true,
              depthWrite: false,
            }),
          );
          const mesh = new Mesh(pulseCoreGeo, coreMat);
          mesh.add(new Mesh(pulseHaloGeo, haloMat));
          interactionPivot.add(mesh);
          intersectionPulses.push({ pair: [a, b], radius: r, sign, mesh, haloMat, coreMat });
        }
      }

      // Pre-compile shaders cleanly on GPU devices
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Smooth pointer parallax + click-drag yaw (desktop) & non-blocking horizontal touch drag (mobile)
      let targetPointerX = 0;
      let targetPointerY = 0;
      let currentTiltX = 0;
      let currentTiltY = 0;
      let targetDragYaw = 0;
      let currentDragYaw = 0;
      let isPointerDragging = false;
      let dragLastX = 0;
      let isTouchDragging = false;
      let touchStartX = 0;
      let touchStartY = 0;
      let touchLastX = 0;

      const updatePointerNormalized = (clientX: number, clientY: number) => {
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
        targetPointerX = Math.max(-1, Math.min(1, nx));
        targetPointerY = Math.max(-1, Math.min(1, ny));
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        isPointerDragging = true;
        dragLastX = e.clientX;
      };
      const onPointerMove = (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        updatePointerNormalized(e.clientX, e.clientY);
        if (isPointerDragging) {
          const dx = e.clientX - dragLastX;
          dragLastX = e.clientX;
          targetDragYaw += dx * 0.0065;
        }
      };
      const onPointerUp = () => {
        isPointerDragging = false;
      };
      const onPointerLeave = () => {
        isPointerDragging = false;
        targetPointerX = 0;
        targetPointerY = 0;
      };

      const onTouchStart = (e: TouchEvent) => {
        const touch = e.touches[0];
        if (!touch) return;
        isTouchDragging = true;
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        touchLastX = touch.clientX;
      };
      const onTouchMove = (e: TouchEvent) => {
        if (!isTouchDragging) return;
        const touch = e.touches[0];
        if (!touch) return;
        const absDx = Math.abs(touch.clientX - touchStartX);
        const absDy = Math.abs(touch.clientY - touchStartY);
        // Only apply globe spin when gesture is predominantly horizontal so vertical scroll stays smooth
        if (absDx > absDy && absDx > 6) {
          const stepDx = touch.clientX - touchLastX;
          targetDragYaw += stepDx * 0.007;
        }
        touchLastX = touch.clientX;
        const dx = (touch.clientX - touchStartX) / Math.max(120, container.clientWidth * 0.45);
        const dy = (touch.clientY - touchStartY) / Math.max(120, container.clientHeight * 0.45);
        targetPointerX = Math.max(-1, Math.min(1, dx));
        targetPointerY = Math.max(-1, Math.min(1, dy));
      };
      const onTouchEnd = () => {
        isTouchDragging = false;
        targetPointerX = 0;
        targetPointerY = 0;
      };

      container.addEventListener("pointerdown", onPointerDown, { passive: true });
      container.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerup", onPointerUp, { passive: true });
      container.addEventListener("pointerleave", onPointerLeave, { passive: true });
      container.addEventListener("touchstart", onTouchStart, { passive: true });
      container.addEventListener("touchmove", onTouchMove, { passive: true });
      container.addEventListener("touchend", onTouchEnd, { passive: true });
      container.addEventListener("touchcancel", onTouchEnd, { passive: true });

      // Frustum-exact responsive camera fit so globe & orbital paths frame cleanly without clipping
      const updateCameraFit = (w: number, h: number) => {
        const aspect = w / Math.max(1, h);
        camera.aspect = aspect;
        const halfFovRad = (38 * Math.PI) / 360;
        const tanHalfFov = Math.tan(halfFovRad);
        const neededHalfExtent = 2.38;
        const fitZ = neededHalfExtent / (tanHalfFov * Math.min(1, aspect));
        camera.position.z = Math.max(6.75, Math.min(8.5, fitZ));
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      updateCameraFit(width, height);

      const resizeObserver =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver((entries) => {
              const entry = entries[0];
              if (!entry) return;
              const nw = Math.max(1, Math.round(entry.contentRect.width));
              const nh = Math.max(1, Math.round(entry.contentRect.height));
              updateCameraFit(nw, nh);
            })
          : null;
      resizeObserver?.observe(container);

      let isVisible = true;
      const intersectionObserver =
        typeof IntersectionObserver !== "undefined"
          ? new IntersectionObserver(
              (entries) => {
                isVisible = entries[0]?.isIntersecting ?? true;
              },
              { threshold: 0.05 },
            )
          : null;
      intersectionObserver?.observe(container);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglFailed(true);
      };
      renderer.domElement.addEventListener("webglcontextlost", onContextLost);

      // Animation loop with software-WebGL afterDraw pacing
      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();
      let elapsed = 0;
      let autoYaw = INITIAL_Y_ROTATION;
      let isReduced = detectReducedMotion();
      const motionMq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
      const onMotionChange = () => {
        isReduced = Boolean(motionMq?.matches);
      };
      motionMq?.addEventListener("change", onMotionChange);

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === "function") {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 80);
        }
      };

      const updateFrame = (delta: number) => {
        if (!isReduced) {
          elapsed += delta;
          autoYaw += delta * 0.1;
        }

        // Smooth drag yaw blending so user spins integrate naturally
        currentDragYaw = MathUtils.damp(currentDragYaw, targetDragYaw, 6.5, delta);
        earthSpinner.rotation.y = autoYaw + currentDragYaw;

        // Subtle dynamic key-light variation for natural 3D contour & terminator shading
        const lightAngle = elapsed * 0.22;
        keyLight.position.set(
          4.2 * Math.cos(lightAngle * 0.16) + 0.3,
          3.75 + Math.sin(elapsed * 0.26) * 0.24,
          3.25 + Math.sin(lightAngle * 0.16) * 0.4,
        );
        keyLight.intensity = 1.62 + Math.sin(elapsed * 0.38) * 0.1;
        _vecA.copy(keyLight.position).normalize();
        atmoMat.uniforms["uLightDir"]!.value.copy(_vecA);
        atmoMat.uniforms["uTime"]!.value = elapsed;
        innerRimMat.uniforms["uLightDir"]!.value.copy(_vecA);

        starMat.uniforms["uTime"]!.value = isReduced ? 0.5 : elapsed;

        _camDir.copy(camera.position).normalize();

        // Smooth orbital rotation & depth-weighted particle visibility
        for (const op of orbitPivots) {
          if (!isReduced) {
            op.group.rotation.z += delta * op.speed;
          }
        }
        for (const ot of orbitTravelers) {
          if (!isReduced) {
            ot.angle += delta * ot.speed;
          }
          ot.mesh.position.set(Math.cos(ot.angle) * ot.radius, Math.sin(ot.angle) * ot.radius, 0);
          _worldPos.copy(ot.mesh.position).applyQuaternion(ot.pivot.quaternion).applyQuaternion(interactionPivot.quaternion);
          const depthFactor = MathUtils.smoothstep(_worldPos.dot(_camDir), -ot.radius * 0.65, ot.radius * 0.55);
          ot.coreMat.opacity = 0.14 + depthFactor * 0.82;
          ot.haloMat.opacity = 0.04 + depthFactor * 0.34;
        }

        // Gentle traveling spark along Georgia <-> Israel bridge
        const bridgeT = isReduced ? 0.5 : 0.5 - 0.5 * Math.cos(elapsed * 0.62);
        bridgeCurve.getPointAt(bridgeT, bridgeSpark.position);

        // Restrained light pulses only where primary front-facing orbital paths intersect
        for (const ip of intersectionPulses) {
          const pA = orbitPivots[ip.pair[0]]!.group;
          const pB = orbitPivots[ip.pair[1]]!.group;
          _vecA.copy(_localZ).applyQuaternion(_quat.copy(pA.quaternion)).normalize();
          _vecB.copy(_localZ).applyQuaternion(_quat.copy(pB.quaternion)).normalize();
          _cross.crossVectors(_vecA, _vecB);
          if (_cross.lengthSq() < 1e-4) {
            ip.coreMat.opacity = 0;
            ip.haloMat.opacity = 0;
            continue;
          }
          _cross.normalize().multiplyScalar(ip.radius * ip.sign);
          ip.mesh.position.copy(_cross);

          const frontVis = MathUtils.smoothstep(_cross.dot(_camDir), -0.15, 1.0);
          let proximity = 0;
          if (!isReduced && frontVis > 0.05) {
            for (const ot of orbitTravelers) {
              _worldPos.copy(ot.mesh.position).applyQuaternion(ot.pivot.quaternion);
              const d = _worldPos.distanceTo(_cross);
              if (d < 0.55) {
                proximity = Math.max(proximity, 1 - d / 0.55);
              }
            }
          }
          const pulseStrength = (isReduced ? 0.05 : Math.pow(proximity, 2.0) * 0.36) * frontVis;
          const s = 0.78 + pulseStrength * 0.55;
          ip.mesh.scale.set(s, s, s);
          ip.coreMat.opacity = pulseStrength * 0.75;
          ip.haloMat.opacity = pulseStrength * 0.3;
        }

        // Smooth damped pointer / touch parallax (returns gently to neutral)
        const goalX = isReduced ? 0 : targetPointerY * 0.13;
        const goalY = isReduced ? 0 : targetPointerX * 0.18;
        currentTiltX = MathUtils.damp(currentTiltX, goalX, 4.2, delta);
        currentTiltY = MathUtils.damp(currentTiltY, goalY, 4.2, delta);
        interactionPivot.rotation.x = currentTiltX;
        interactionPivot.rotation.y = currentTiltY;
        camera.position.x = MathUtils.damp(camera.position.x, isReduced ? 0 : targetPointerX * 0.16, 3.6, delta);
        camera.position.y = MathUtils.damp(camera.position.y, isReduced ? 0.08 : 0.08 - targetPointerY * 0.12, 3.6, delta);
        camera.lookAt(0, 0, 0);
      };

      // Render first frame immediately
      updateFrame(0.016);
      renderer.render(scene, camera);

      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (isVisible && document.visibilityState !== "hidden") {
          updateFrame(delta);
          renderer.render(scene, camera);
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = window.requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        motionMq?.removeEventListener("change", onMotionChange);
        resizeObserver?.disconnect();
        intersectionObserver?.disconnect();
        container.removeEventListener("pointerdown", onPointerDown);
        container.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        container.removeEventListener("pointerleave", onPointerLeave);
        container.removeEventListener("touchstart", onTouchStart);
        container.removeEventListener("touchmove", onTouchMove);
        container.removeEventListener("touchend", onTouchEnd);
        container.removeEventListener("touchcancel", onTouchEnd);
        renderer.domElement.removeEventListener("webglcontextlost", onContextLost);

        disposables.geometries.forEach((g) => g.dispose());
        disposables.materials.forEach((m) => m.dispose());
        disposables.textures.forEach((t) => t.dispose());
        envRT.dispose();
        renderer.dispose();
      };
    } catch {
      setWebglFailed(true);
      return;
    }
  }, []);

  return (
    <div
      dir="ltr"
      data-testid="hero-globe"
      className="relative h-full w-full select-none overflow-hidden rounded-3xl border border-primary/25 bg-[radial-gradient(circle_at_50%_46%,#13264D_0%,#0A1328_58%,#060B18_100%)] shadow-[0_24px_56px_-22px_rgba(7,12,28,0.65)] dark:border-primary/20"
      style={{ touchAction: "pan-y" }}
      aria-label="LinguaVision interactive 3D language globe connecting Hebrew and Georgian"
    >
      {/* Deep-sapphire cosmic nebula & champagne-gold atmospheric glow behind Earth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(44,96,184,0.34)_0%,rgba(16,32,68,0.28)_46%,rgba(5,9,20,0.45)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(245,214,142,0.2)_0%,transparent_72%)] sm:h-72 sm:w-72"
      />

      {/* Isolated WebGL mount OR clean SVG fallback */}
      {webglFailed ? (
        <FallbackGlobeSVG reducedMotion={reducedMotion} />
      ) : (
        <div ref={mountRef} className="relative z-10 h-full w-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Subtle singular light filament connecting Hebrew and Georgian labels around Earth's perimeter */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      >
        <defs>
          <linearGradient id="lv-stream-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E8C783" stopOpacity="0.08" />
            <stop offset="50%" stopColor="#F5DFAD" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#E8C783" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="lv-pulse-beam" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#E8C783" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFF7DC" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#E8C783" stopOpacity="0" />
          </linearGradient>
        </defs>

        <path
          d="M 76 34 C 254 10, 384 126, 332 364"
          fill="none"
          stroke="url(#lv-stream-grad)"
          strokeWidth="0.9"
          opacity="0.58"
        />
        {!reducedMotion && (
          <path
            d="M 76 34 C 254 10, 384 126, 332 364"
            fill="none"
            stroke="url(#lv-pulse-beam)"
            strokeWidth="1.35"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="12 88"
            className="lv-light-stream"
          />
        )}
      </svg>

      {/* Glass-like dark luxury language labels positioned cleanly at outer corners */}
      <div className="pointer-events-none absolute inset-0 z-30">
        {/* Hebrew Language Label */}
        <div
          data-testid="globe-label-he"
          className={`absolute left-2.5 top-2.5 sm:left-4 sm:top-4 ${reducedMotion ? "" : "lv-float-a"}`}
        >
          <div className="relative flex items-center gap-2 rounded-xl border border-[#E8C783]/35 bg-[linear-gradient(155deg,rgba(25,31,49,0.88),rgba(13,17,29,0.94))] px-2.5 py-1 shadow-[inset_0_1px_0_rgba(255,245,214,0.16),0_10px_24px_-8px_rgba(0,0,0,0.7),0_0_20px_-6px_rgba(232,199,131,0.22)] sm:rounded-2xl sm:px-3.5 sm:py-2">
            <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-gradient-to-b from-[#F5DFAD] to-[#C9A96E]" />
            <span
              dir="rtl"
              lang="he"
              className="font-read text-xs font-semibold tracking-wide text-[#FAF5E9] sm:text-base"
            >
              עברית
            </span>
          </div>
        </div>

        {/* Georgian Language Label */}
        <div
          data-testid="globe-label-ka"
          className={`absolute bottom-2.5 right-2.5 sm:bottom-4 sm:right-4 ${reducedMotion ? "" : "lv-float-b"}`}
        >
          <div className="relative flex items-center gap-2 rounded-xl border border-[#E8C783]/35 bg-[linear-gradient(155deg,rgba(25,31,49,0.88),rgba(13,17,29,0.94))] px-2.5 py-1 shadow-[inset_0_1px_0_rgba(255,245,214,0.16),0_10px_24px_-8px_rgba(0,0,0,0.7),0_0_20px_-6px_rgba(232,199,131,0.22)] sm:rounded-2xl sm:px-3.5 sm:py-2">
            <span
              dir="ltr"
              lang="ka"
              className="font-sans text-xs font-semibold tracking-[0.03em] text-[#FAF5E9] sm:text-sm"
            >
              ქართული
            </span>
            <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-gradient-to-b from-[#F5DFAD] to-[#C9A96E]" />
          </div>
        </div>
      </div>
    </div>
  );
}

function FallbackGlobeSVG({ reducedMotion: _reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div className="relative z-10 grid h-full w-full place-items-center">
      <svg
        viewBox="0 0 320 320"
        className="h-[82%] w-[82%] max-h-[340px] max-w-[340px]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="lv-fb-ocean" cx="38%" cy="34%" r="68%">
            <stop offset="0%" stopColor="#1B3C74" />
            <stop offset="56%" stopColor="#0D1F40" />
            <stop offset="100%" stopColor="#060F22" />
          </radialGradient>
          <radialGradient id="lv-fb-halo" cx="50%" cy="50%" r="50%">
            <stop offset="76%" stopColor="#E8C783" stopOpacity="0" />
            <stop offset="93%" stopColor="#E8C783" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#2D68C4" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="160" cy="160" r="142" fill="url(#lv-fb-halo)" />
        <circle cx="160" cy="160" r="106" fill="url(#lv-fb-ocean)" stroke="#E8C783" strokeOpacity="0.52" strokeWidth="1.4" />

        <ellipse cx="160" cy="160" rx="106" ry="38" fill="none" stroke="#E8C783" strokeOpacity="0.12" />
        <ellipse cx="160" cy="160" rx="52" ry="106" fill="none" stroke="#E8C783" strokeOpacity="0.12" />
        {/* Stylized Mediterranean, Europe, Caucasus & Africa silhouette */}
        <path
          d="M114 96 Q138 84 166 94 T206 112 Q218 130 198 144 Q182 146 172 138 Q154 146 142 136 Q128 142 118 128 Z"
          fill="#CFAF70"
          fillOpacity="0.78"
          stroke="#F7E3B2"
          strokeWidth="1"
        />
        <path
          d="M120 148 Q144 144 162 152 Q178 166 170 192 Q160 222 146 226 Q130 212 126 184 Q114 164 120 148 Z"
          fill="#C5A261"
          fillOpacity="0.72"
          stroke="#F7E3B2"
          strokeWidth="1"
        />
        <path
          d="M174 128 Q196 122 212 136 Q220 156 198 168 Q182 158 174 142 Z"
          fill="#DEC082"
          fillOpacity="0.74"
          stroke="#F7E3B2"
          strokeWidth="1"
        />

        <ellipse
          cx="160"
          cy="160"
          rx="132"
          ry="42"
          transform="rotate(-22 160 160)"
          fill="none"
          stroke="#F7D98C"
          strokeOpacity="0.68"
          strokeWidth="1.2"
        />
        <ellipse
          cx="160"
          cy="160"
          rx="142"
          ry="48"
          transform="rotate(28 160 160)"
          fill="none"
          stroke="#DCE8FF"
          strokeOpacity="0.46"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
