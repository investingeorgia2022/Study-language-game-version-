import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from "three";
import { CONTINENT_POLYGONS, INLAND_SEAS, LINGUISTIC_HUBS, type LonLatPolygon } from "./geoData";

export interface EarthTextureBundle {
  map: CanvasTexture;
  normalMap: DataTexture;
  roughnessMap: CanvasTexture;
  metalnessMap: CanvasTexture;
  emissiveMap: CanvasTexture;
  dispose: () => void;
}

function projectPoly(ctx: CanvasRenderingContext2D, poly: LonLatPolygon, w: number, h: number) {
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const pt = poly[i];
    if (!pt) continue;
    const [lon, lat] = pt;
    const x = ((lon + 180) / 360) * w;
    const y = ((90 - lat) / 180) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPolygons(ctx: CanvasRenderingContext2D, polys: ReadonlyArray<LonLatPolygon>, w: number, h: number) {
  for (const poly of polys) {
    projectPoly(ctx, poly, w, h);
    ctx.fill();
  }
}

function strokePolygons(ctx: CanvasRenderingContext2D, polys: ReadonlyArray<LonLatPolygon>, w: number, h: number) {
  for (const poly of polys) {
    projectPoly(ctx, poly, w, h);
    ctx.stroke();
  }
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function configureCanvasTexture(canvas: HTMLCanvasElement, anisotropy: number, srgb: boolean): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  if (srgb) {
    tex.colorSpace = SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic 2D value noise for crisp brushed-metal grain & fine mountain ridge relief. */
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, periodX: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const a = hash2(x0, iy);
  const b = hash2(x1, iy);
  const c = hash2(x0, iy + 1);
  const d = hash2(x1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Fine-scale ridged topography (highlands & mountain veins without large cloudy blobs).
 */
function fineRidgeFbm(u: number, v: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 20;
  for (let o = 0; o < 4; o++) {
    const raw = smoothNoise(u * freq, v * (freq * 0.5), freq);
    const ridge = 1.0 - Math.abs(raw * 2.0 - 1.0);
    sum += amp * ridge * ridge;
    freq *= 2;
    amp *= 0.48;
  }
  return sum;
}

/**
 * Generates synchronized procedural PBR Earth maps:
 * - Albedo (`map`, sRGB): deep midnight-navy oceans & refined brushed champagne-gold continents
 *   with crisp mountain ridge relief and zero large cloudy blobs
 * - Tangent-space Sobel `normalMap` (linear): sharp coastal bevels & fine terrain relief
 * - `roughnessMap` (linear): balanced ocean sheen vs satin brushed-gold continents
 * - `metalnessMap` (linear): dielectric navy water vs champagne-gold alloy continents
 * - `emissiveMap` (sRGB): subtle coastline rim & linguistic hub highlights
 */
export function createProceduralEarthTextures(options: {
  lightweight: boolean;
  anisotropy: number;
}): EarthTextureBundle {
  const width = options.lightweight ? 1024 : 2048;
  const height = options.lightweight ? 512 : 1024;
  const scale = width / 2048;

  // Build crisp land-vs-sea mask canvas so terrain & PBR maps align 1:1
  const maskCanvas = makeCanvas(width, height);
  const mCtx = maskCanvas.getContext("2d")!;
  mCtx.fillStyle = "#000000";
  mCtx.fillRect(0, 0, width, height);
  mCtx.fillStyle = "#FFFFFF";
  drawPolygons(mCtx, CONTINENT_POLYGONS, width, height);
  mCtx.fillStyle = "#000000";
  drawPolygons(mCtx, INLAND_SEAS, width, height);
  const maskPixels = mCtx.getImageData(0, 0, width, height).data;

  // Tight coastal shelf distance blur (4px at 2048w) so narrow straits/seas stay sharp
  const shelfCanvas = makeCanvas(width, height);
  const sCtx = shelfCanvas.getContext("2d")!;
  sCtx.fillStyle = "#000000";
  sCtx.fillRect(0, 0, width, height);
  sCtx.filter = `blur(${Math.max(2, Math.round(4.5 * scale))}px)`;
  sCtx.drawImage(maskCanvas, 0, 0);
  sCtx.filter = "none";
  const shelfPixels = sCtx.getImageData(0, 0, width, height).data;

  // 1. Albedo, Roughness, Metalness, and Elevation Heightfield buffers
  const albedoCanvas = makeCanvas(width, height);
  const ctx = albedoCanvas.getContext("2d")!;
  const albedoImg = ctx.createImageData(width, height);
  const aData = albedoImg.data;

  const roughCanvas = makeCanvas(width, height);
  const rCtx = roughCanvas.getContext("2d")!;
  const roughImg = rCtx.createImageData(width, height);
  const rData = roughImg.data;

  const metalCanvas = makeCanvas(width, height);
  const metCtx = metalCanvas.getContext("2d")!;
  const metalImg = metCtx.createImageData(width, height);
  const metData = metalImg.data;

  const heightField = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const latFactor = Math.sin(v * Math.PI);
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p4 = idx * 4;
      const u = x / width;
      const land = (maskPixels[p4] ?? 0) / 255;
      const shelf = (shelfPixels[p4] ?? 0) / 255;
      const ridge = fineRidgeFbm(u, v);
      // Anisotropic fine brushed-metal grain (horizontal directional hairline streaks)
      const grain = smoothNoise(u * 220, v * 460, 220);

      if (land > 0.45) {
        // Uniformly refined satin champagne-gold with crisp mountain ridge veins & brushed metal grain
        const relief = Math.max(0, ridge - 0.36) * 0.65;
        const coastalBevel = Math.max(0, 1 - Math.abs(shelf - 0.5) * 3.4);
        const brush = (grain - 0.5) * 0.045;
        const shade = 0.94 + relief * 0.14 + coastalBevel * 0.07 + brush;

        const r = Math.min(222, Math.round((176 + relief * 24 + coastalBevel * 14) * shade));
        const g = Math.min(186, Math.round((145 + relief * 20 + coastalBevel * 12) * shade));
        const b = Math.min(120, Math.round((86 + relief * 13 + coastalBevel * 8) * shade));
        aData[p4] = r;
        aData[p4 + 1] = g;
        aData[p4 + 2] = b;
        aData[p4 + 3] = 255;

        // Calibrated brushed satin-gold roughness (0.35 - 0.44) prevents blown-out specular glare
        const roughByte = Math.max(82, Math.min(118, Math.round((0.41 - relief * 0.05 - coastalBevel * 0.04 + brush * 0.35) * 255)));
        rData[p4] = roughByte;
        rData[p4 + 1] = roughByte;
        rData[p4 + 2] = roughByte;
        rData[p4 + 3] = 255;

        // Rich metallic champagne-gold alloy (0.76 – 0.86)
        const metalByte = Math.max(190, Math.min(224, Math.round((0.78 + coastalBevel * 0.06 + relief * 0.03) * 255)));
        metData[p4] = metalByte;
        metData[p4 + 1] = metalByte;
        metData[p4 + 2] = metalByte;
        metData[p4 + 3] = 255;

        heightField[idx] = 0.46 + relief * 0.46 + coastalBevel * 0.14 + grain * 0.025;
      } else {
        // Deep midnight navy-blue ocean with nuanced coastal shelves & subtle bathymetry
        const shelfGlow = Math.pow(shelf, 1.5) * 0.78;
        const depthVar = (ridge - 0.45) * 9 + (grain - 0.5) * 3;
        const r = Math.max(4, Math.min(40, Math.round(5 + shelfGlow * 18 + latFactor * 3 + depthVar * 0.3)));
        const g = Math.max(10, Math.min(72, Math.round(14 + shelfGlow * 36 + latFactor * 7 + depthVar * 0.5)));
        const b = Math.max(24, Math.min(118, Math.round(35 + shelfGlow * 58 + latFactor * 13 + depthVar * 0.85)));
        aData[p4] = r;
        aData[p4 + 1] = g;
        aData[p4 + 2] = b;
        aData[p4 + 3] = 255;

        // Smooth satin-gloss ocean reflections (0.28 - 0.34)
        const oceanRough = Math.max(68, Math.min(92, Math.round((0.31 - shelfGlow * 0.04 + (grain - 0.5) * 0.03) * 255)));
        rData[p4] = oceanRough;
        rData[p4 + 1] = oceanRough;
        rData[p4 + 2] = oceanRough;
        rData[p4 + 3] = 255;

        // Dielectric water
        const oceanMetal = 14;
        metData[p4] = oceanMetal;
        metData[p4 + 1] = oceanMetal;
        metData[p4 + 2] = oceanMetal;
        metData[p4 + 3] = 255;

        heightField[idx] = 0.03 + ridge * 0.04 + shelfGlow * 0.08 + grain * 0.01;
      }
    }
  }
  ctx.putImageData(albedoImg, 0, 0);
  rCtx.putImageData(roughImg, 0, 0);
  metCtx.putImageData(metalImg, 0, 0);

  // Subtle cartographic graticule lines over ocean
  ctx.save();
  ctx.strokeStyle = "rgba(232, 199, 131, 0.04)";
  ctx.lineWidth = Math.max(0.55, 0.8 * scale);
  for (let lon = -150; lon <= 180; lon += 30) {
    const gx = ((lon + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const gy = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp, fine champagne-gold coastlines & inland seas (thin enough to preserve narrow Adriatic/Aegean/Bosphorus)
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(244, 223, 172, 0.72)";
  ctx.lineWidth = Math.max(0.7, 1.15 * scale);
  strokePolygons(ctx, CONTINENT_POLYGONS, width, height);
  strokePolygons(ctx, INLAND_SEAS, width, height);
  ctx.restore();

  rCtx.save();
  rCtx.strokeStyle = "#404040";
  rCtx.lineWidth = Math.max(0.85, 1.5 * scale);
  rCtx.lineJoin = "round";
  strokePolygons(rCtx, CONTINENT_POLYGONS, width, height);
  strokePolygons(rCtx, INLAND_SEAS, width, height);
  rCtx.restore();

  metCtx.save();
  metCtx.strokeStyle = "#E4E4E4";
  metCtx.lineWidth = Math.max(0.85, 1.6 * scale);
  metCtx.lineJoin = "round";
  strokePolygons(metCtx, CONTINENT_POLYGONS, width, height);
  strokePolygons(metCtx, INLAND_SEAS, width, height);
  metCtx.restore();

  // Subtle pinpoint golden glow at primary linguistic hubs
  for (const hub of LINGUISTIC_HUBS) {
    if (!hub.primary) continue;
    const hx = ((hub.lon + 180) / 360) * width;
    const hy = ((90 - hub.lat) / 180) * height;
    const hr = 14 * scale;
    const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
    hg.addColorStop(0, "rgba(255, 246, 214, 0.92)");
    hg.addColorStop(0.45, "rgba(232, 199, 131, 0.32)");
    hg.addColorStop(1, "rgba(232, 199, 131, 0)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Sobel Tangent-Space Normal Map from heightField (linear)
  const normalData = new Uint8Array(width * height * 4);
  const strength = options.lightweight ? 3.0 : 4.2;
  for (let y = 0; y < height; y++) {
    const ym1 = Math.max(0, y - 1);
    const yp1 = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const xm1 = (x - 1 + width) % width;
      const xp1 = (x + 1) % width;

      const tl = heightField[ym1 * width + xm1]!;
      const t = heightField[ym1 * width + x]!;
      const tr = heightField[ym1 * width + xp1]!;
      const l = heightField[y * width + xm1]!;
      const r = heightField[y * width + xp1]!;
      const bl = heightField[yp1 * width + xm1]!;
      const b = heightField[yp1 * width + x]!;
      const br = heightField[yp1 * width + xp1]!;

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const p4 = (y * width + x) * 4;
      normalData[p4] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;
    }
  }
  const normalMap = new DataTexture(normalData, width, height, RGBAFormat, UnsignedByteType);
  normalMap.flipY = true;
  normalMap.wrapS = RepeatWrapping;
  normalMap.wrapT = RepeatWrapping;
  normalMap.minFilter = LinearMipmapLinearFilter;
  normalMap.magFilter = LinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.anisotropy = Math.max(1, Math.min(8, options.anisotropy));
  normalMap.needsUpdate = true;

  // 3. Emissive Map (Restrained coastline definition & hub beacons)
  const emissiveCanvas = makeCanvas(width, height);
  const eCtx = emissiveCanvas.getContext("2d")!;
  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, width, height);
  eCtx.lineJoin = "round";
  eCtx.strokeStyle = "rgba(218, 182, 108, 0.2)";
  eCtx.lineWidth = Math.max(0.75, 1.15 * scale);
  strokePolygons(eCtx, CONTINENT_POLYGONS, width, height);
  strokePolygons(eCtx, INLAND_SEAS, width, height);

  for (const hub of LINGUISTIC_HUBS) {
    const hx = ((hub.lon + 180) / 360) * width;
    const hy = ((90 - hub.lat) / 180) * height;
    const hr = (hub.primary ? 16 : 8) * scale;
    const hg = eCtx.createRadialGradient(hx, hy, 0, hx, hy, hr);
    hg.addColorStop(0, "rgba(255, 240, 198, 0.85)");
    hg.addColorStop(0.45, "rgba(232, 199, 131, 0.3)");
    hg.addColorStop(1, "rgba(0, 0, 0, 0)");
    eCtx.fillStyle = hg;
    eCtx.beginPath();
    eCtx.arc(hx, hy, hr, 0, Math.PI * 2);
    eCtx.fill();
  }

  const map = configureCanvasTexture(albedoCanvas, options.anisotropy, true);
  const roughnessMap = configureCanvasTexture(roughCanvas, options.anisotropy, false);
  const metalnessMap = configureCanvasTexture(metalCanvas, options.anisotropy, false);
  const emissiveMap = configureCanvasTexture(emissiveCanvas, options.anisotropy, true);

  return {
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    emissiveMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
      emissiveMap.dispose();
    },
  };
}
