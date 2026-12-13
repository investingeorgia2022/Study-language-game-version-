import * as THREE from "three";

import foxFurPhotoUrl from "@/assets/images/fox_fur_texture_1796996729652.jpg";
import oakBarkPhotoUrl from "@/assets/images/oak_bark_texture_1796996731942.jpg";
import mossyGranitePhotoUrl from "@/assets/images/mossy_granite_texture_1796996731093.jpg";
import meadowGroundPhotoUrl from "@/assets/images/meadow_ground_texture_1796996730708.jpg";
import treeFoliagePhotoUrl from "@/assets/images/tree_foliage_branch_1796996731113.jpg";
import tallGrassPhotoUrl from "@/assets/images/tall_meadow_grass_clump_1796996731304.jpg";
import pineBoughPhotoUrl from "@/assets/images/pine_bough_cutout_1796997717944.jpg";
import forestCanopyPhotoUrl from "@/assets/images/forest_canopy_leaves_1796997717812.jpg";
import wildflowerCloverPhotoUrl from "@/assets/images/wildflower_clover_meadow_1796997718312.jpg";
import oakCanopyClusterPhotoUrl from "@/assets/images/oak_canopy_cluster_cutout_1796998291313.jpg";
import sprucePineClusterPhotoUrl from "@/assets/images/spruce_pine_cluster_cutout_1796998291667.jpg";
import riverWaterPhotoUrl from "@/assets/images/river_water_surface_1797151716621.jpg";
import woodlandBushPhotoUrl from "@/assets/images/woodland_bush_cutout_1797151716704.jpg";

export const WORDQUEST_PHOTO_URLS = {
  foxFur: foxFurPhotoUrl,
  oakBark: oakBarkPhotoUrl,
  mossyGranite: mossyGranitePhotoUrl,
  meadowGround: meadowGroundPhotoUrl,
  treeFoliage: treeFoliagePhotoUrl,
  tallGrass: tallGrassPhotoUrl,
  pineBough: pineBoughPhotoUrl,
  forestCanopy: forestCanopyPhotoUrl,
  wildflowerClover: wildflowerCloverPhotoUrl,
  oakCluster: oakCanopyClusterPhotoUrl,
  spruceCluster: sprucePineClusterPhotoUrl,
  riverWater: riverWaterPhotoUrl,
  woodlandBush: woodlandBushPhotoUrl,
} as const;

export type BotanicalBiomeVariant = "green" | "teal" | "lavender" | "frost";

const loadedImageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadPhotoElement(url: string): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined" || typeof Image === "undefined") {
    return Promise.resolve(null);
  }
  const existing = loadedImageCache.get(url);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  loadedImageCache.set(url, promise);
  return promise;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

/**
 * Upgrades an opaque PBR texture set (`map`, `bumpMap`, optional `roughnessMap`) in-place
 * once the real photograph decodes, synthesizing high-frequency bump & roughness directly
 * from the photo's real luminance while calibrating albedo so Three.js vertexColors never double-darken.
 */
export function enhanceOpaquePBRFromPhoto(opts: {
  photoUrl: string;
  colCanvas: HTMLCanvasElement;
  colTex: THREE.CanvasTexture;
  bumpCanvas?: HTMLCanvasElement;
  bumpTex?: THREE.CanvasTexture;
  roughCanvas?: HTMLCanvasElement;
  roughTex?: THREE.CanvasTexture;
  mode:
    | "fur"
    | "fur_cream"
    | "bark"
    | "granite"
    | "ground"
    | "ground_lava"
    | "canopy"
    | "water"
    | "water_gold"
    | "riverbed";
  baseHex?: string;
  variant?: BotanicalBiomeVariant;
}): void {
  void loadPhotoElement(opts.photoUrl).then((img) => {
    if (!img) return;
    const size = opts.colCanvas.width;
    const ctx = opts.colCanvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);

    let imgData: ImageData;
    try {
      imgData = ctx.getImageData(0, 0, size, size);
    } catch {
      return;
    }

    const data = imgData.data;
    const len = data.length;

    const bumpData = opts.bumpCanvas ? new Uint8ClampedArray(len) : null;
    const roughData = opts.roughCanvas ? new Uint8ClampedArray(len) : null;
    const tint = opts.baseHex ? new THREE.Color(opts.baseHex) : null;

    for (let i = 0; i < len; i += 4) {
      const r0 = data[i]!;
      const g0 = data[i + 1]!;
      const b0 = data[i + 2]!;
      const lum = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      const lumNorm = lum / 255;

      let r = r0;
      let g = g0;
      let b = b0;

      if (opts.mode === "fur") {
        // Preserve individual photographic guard hairs & dark root depth calibrated for vertexColor multiplication
        const crispLum = THREE.MathUtils.clamp((lumNorm - 0.45) * 1.18 + 0.72, 0.44, 1.0);
        const warmShift = (r0 - b0) / 255;
        r = clampByte(crispLum * (252 + warmShift * 10));
        g = clampByte(crispLum * (242 + warmShift * 4));
        b = clampByte(crispLum * (232 - warmShift * 8));
      } else if (opts.mode === "fur_cream") {
        // Real sunlit ivory-cream guard hair photography with delicate individual hair shadows
        const tr = tint ? tint.r : 0.97;
        const tg = tint ? tint.g : 0.94;
        const tb = tint ? tint.b : 0.89;
        const hairTone = THREE.MathUtils.clamp(0.58 + (lumNorm - 0.35) * 0.68, 0.52, 1.0);
        r = clampByte(hairTone * tr * 255);
        g = clampByte(hairTone * tg * 255);
        b = clampByte(hairTone * tb * 255);
      } else if (opts.mode === "bark") {
        // Rich deeply-furrowed oak bark with crisp crevice contrast and warm sunlit ridges
        const barkContrast = THREE.MathUtils.clamp((lumNorm - 0.32) * 1.18 + 0.42, 0.14, 0.98);
        const warmBias = (r0 - b0) / 255;
        r = clampByte(barkContrast * 218 + warmBias * 38 + 20);
        g = clampByte(barkContrast * 188 + warmBias * 18 + 16);
        b = clampByte(barkContrast * 156 - warmBias * 10 + 12);
      } else if (opts.mode === "granite") {
        // Natural sunlit medium-grey granite (never crushed black in foliage shade)
        r = clampByte(r0 * 0.52 + 122);
        g = clampByte(g0 * 0.52 + 124);
        b = clampByte(b0 * 0.52 + 122);
      } else if (opts.mode === "ground") {
        r = clampByte(r0 * 0.66 + 90);
        g = clampByte(g0 * 0.66 + 94);
        b = clampByte(b0 * 0.66 + 84);
      } else if (opts.mode === "ground_lava") {
        const ash = lum * 0.72 + 46;
        r = clampByte(ash * 1.12);
        g = clampByte(ash * 0.92);
        b = clampByte(ash * 0.88);
      } else if (opts.mode === "canopy") {
        r = clampByte(r0 * 0.88 + 24);
        g = clampByte(g0 * 0.92 + 30);
        b = clampByte(b0 * 0.82 + 20);
        if (opts.variant === "teal") {
          r = clampByte(r * 0.74);
          g = clampByte(g * 1.03);
          b = clampByte(Math.min(255, b * 1.18 + 20));
        } else if (opts.variant === "lavender") {
          const l2 = 0.299 * r + 0.587 * g + 0.114 * b;
          r = clampByte(l2 * 0.88 + 30);
          g = clampByte(l2 * 0.66 + 16);
          b = clampByte(Math.min(255, l2 * 1.16 + 44));
        } else if (opts.variant === "frost") {
          const l2 = 0.299 * r + 0.587 * g + 0.114 * b;
          r = clampByte(l2 * 0.78 + 24);
          g = clampByte(l2 * 0.96 + 32);
          b = clampByte(Math.min(255, l2 * 1.12 + 42));
        }
      } else if (opts.mode === "water") {
        // Real crystal mountain river & frothy sun-dappled wave surface
        r = clampByte(r0 * 0.84 + 26);
        g = clampByte(g0 * 0.94 + 34);
        b = clampByte(Math.min(255, b0 * 1.0 + 42));
      } else if (opts.mode === "water_gold") {
        // Sunlit golden river reflections preserving photographic caustic detail
        r = clampByte(Math.min(255, lum * 0.88 + 68));
        g = clampByte(Math.min(255, lum * 0.78 + 46));
        b = clampByte(lum * 0.42 + 18);
      } else if (opts.mode === "riverbed") {
        // Submerged wet river pebbles with crisp contrast & rich deep emerald-slate saturation
        const contrast = THREE.MathUtils.clamp((lumNorm - 0.34) * 1.24 + 0.44, 0.14, 0.95);
        const warmTint = (r0 - b0) / 255;
        r = clampByte(contrast * 145 + warmTint * 36 + 14);
        g = clampByte(contrast * 168 + warmTint * 16 + 22);
        b = clampByte(contrast * 150 - warmTint * 18 + 22);
      }

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;

      if (bumpData) {
        const bVal = clampByte(
          opts.mode === "fur" || opts.mode === "fur_cream"
            ? THREE.MathUtils.clamp((lumNorm - 0.14) * 335, 8, 255)
            : opts.mode === "bark"
              ? THREE.MathUtils.clamp((lumNorm - 0.1) * 285, 6, 255)
              : 28 + lumNorm * 224,
        );
        bumpData[i] = bVal;
        bumpData[i + 1] = bVal;
        bumpData[i + 2] = bVal;
        bumpData[i + 3] = 255;
      }

      if (roughData) {
        const rVal = clampByte(
          opts.mode === "fur" || opts.mode === "fur_cream"
            ? 242 - lumNorm * 88
            : opts.mode === "water"
              ? 42 + (1 - lumNorm) * 48
              : 238 - lumNorm * 46,
        );
        roughData[i] = rVal;
        roughData[i + 1] = rVal;
        roughData[i + 2] = rVal;
        roughData[i + 3] = 255;
      }
    }

    // Subtle photographic micro-contrast unsharp pass for close-up guard hairs, bark crevices & river ripples
    if (
      opts.mode === "fur" ||
      opts.mode === "fur_cream" ||
      opts.mode === "bark" ||
      opts.mode === "water" ||
      opts.mode === "granite" ||
      opts.mode === "riverbed"
    ) {
      const snap = new Uint8ClampedArray(data);
      const sharpStrength = opts.mode === "bark" ? 0.42 : opts.mode === "water" ? 0.32 : 0.36;
      for (let y = 1; y < size - 1; y++) {
        const row = y * size;
        for (let x = 1; x < size - 1; x++) {
          const p = (row + x) * 4;
          for (let c = 0; c < 3; c++) {
            const avg =
              (snap[p - 4 + c]! +
                snap[p + 4 + c]! +
                snap[p - size * 4 + c]! +
                snap[p + size * 4 + c]!) *
              0.25;
            data[p + c] = clampByte(snap[p + c]! + (snap[p + c]! - avg) * sharpStrength);
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    opts.colTex.needsUpdate = true;

    if (opts.bumpCanvas && opts.bumpTex && bumpData) {
      const bCtx = opts.bumpCanvas.getContext("2d");
      if (bCtx) {
        const bImg = bCtx.createImageData(size, size);
        bImg.data.set(bumpData);
        bCtx.putImageData(bImg, 0, 0);
        opts.bumpTex.needsUpdate = true;
      }
    }

    if (opts.roughCanvas && opts.roughTex && roughData) {
      const rCtx = opts.roughCanvas.getContext("2d");
      if (rCtx) {
        const rImg = rCtx.createImageData(size, size);
        rImg.data.set(roughData);
        rCtx.putImageData(rImg, 0, 0);
        opts.roughTex.needsUpdate = true;
      }
    }
  });
}

/**
 * Extracts crisp alpha-cutout botanical sprites (oak branch, pine bough, tall meadow grass,
 * woodland ferns & clover) isolated on `#FFFFFF` studio background with aggressive defringing
 * and crisp leaf-vein micro-contrast for close-up camera clarity.
 */
export function enhanceBotanicalCutoutFromPhoto(opts: {
  photoUrl: string;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  variant: BotanicalBiomeVariant;
}): void {
  void loadPhotoElement(opts.photoUrl).then((img) => {
    if (!img) return;
    const size = opts.canvas.width;
    const ctx = opts.canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);

    let imgData: ImageData;
    try {
      imgData = ctx.getImageData(0, 0, size, size);
    } catch {
      return;
    }

    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i]!;
      let g = d[i + 1]!;
      let b = d[i + 2]!;

      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      const sat = maxC - minC;
      const distWhite = Math.hypot(255 - r, 255 - g, 255 - b);

      let alpha = 255;
      if (minC > 222 && sat < 28 && distWhite < 48) {
        alpha = 0;
      } else if (minC > 184 && sat < 48 && distWhite < 96) {
        const t = THREE.MathUtils.clamp((distWhite - 48) / 48, 0, 1);
        alpha = clampByte(t * 255);
        // Un-premultiply studio white so mipmapped alpha edges stay rich green, never white-haloed
        const denom = Math.max(0.28, t);
        r = clampByte((r - 255 * (1 - t)) / denom);
        g = clampByte((g - 255 * (1 - t)) / denom);
        b = clampByte((b - 255 * (1 - t)) / denom);
      }

      if (alpha > 0 && opts.variant === "green") {
        // Rich deep sunlit chlorophyll contrast (preserve leaf veins & deep interior leaf shadow)
        r = clampByte(r * 0.96);
        g = clampByte(g * 1.04 + 1);
        b = clampByte(b * 0.88);
      }

      if (alpha > 0 && opts.variant !== "green") {
        if (opts.variant === "teal") {
          r = clampByte(r * 0.72);
          g = clampByte(g * 1.04);
          b = clampByte(Math.min(255, b * 1.18 + 26));
        } else if (opts.variant === "lavender") {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = clampByte(lum * 0.88 + 34);
          g = clampByte(lum * 0.64 + 14);
          b = clampByte(Math.min(255, lum * 1.18 + 52));
        } else if (opts.variant === "frost") {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          r = clampByte(lum * 0.78 + 24);
          g = clampByte(lum * 0.96 + 34);
          b = clampByte(Math.min(255, lum * 1.12 + 46));
        }
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = alpha;
    }

    // Subtle crisp leaf/needle vein sharpen on solid foliage pixels prior to RGB dilation
    const snap = new Uint8ClampedArray(d);
    for (let y = 1; y < size - 1; y++) {
      const row = y * size;
      for (let x = 1; x < size - 1; x++) {
        const p = (row + x) * 4;
        if (snap[p + 3]! < 160) continue;
        if (
          snap[p - 4 + 3]! < 120 ||
          snap[p + 4 + 3]! < 120 ||
          snap[p - size * 4 + 3]! < 120 ||
          snap[p + size * 4 + 3]! < 120
        ) {
          continue;
        }
        for (let c = 0; c < 3; c++) {
          const avg =
            (snap[p - 4 + c]! +
              snap[p + 4 + c]! +
              snap[p - size * 4 + c]! +
              snap[p + size * 4 + c]!) *
            0.25;
          d[p + c] = clampByte(snap[p + c]! + (snap[p + c]! - avg) * 0.34);
        }
      }
    }

    // Dilate neighboring leaf/needle RGB outward 6 passes into transparent studio texels so
    // hardware mipmapping and bilinear filtering never bleed pale fringe on close-up foliage.
    const valid = new Uint8Array(size * size);
    for (let p = 0; p < size * size; p++) {
      if (d[p * 4 + 3]! >= 112) valid[p] = 1;
    }
    for (let pass = 0; pass < 6; pass++) {
      const nextValid = new Uint8Array(valid);
      for (let y = 0; y < size; y++) {
        const rowOff = y * size;
        for (let x = 0; x < size; x++) {
          const p = rowOff + x;
          if (valid[p]) continue;
          let sumR = 0;
          let sumG = 0;
          let sumB = 0;
          let count = 0;
          if (x > 0 && valid[p - 1]) {
            const ni = (p - 1) * 4;
            sumR += d[ni]!;
            sumG += d[ni + 1]!;
            sumB += d[ni + 2]!;
            count++;
          }
          if (x + 1 < size && valid[p + 1]) {
            const ni = (p + 1) * 4;
            sumR += d[ni]!;
            sumG += d[ni + 1]!;
            sumB += d[ni + 2]!;
            count++;
          }
          if (y > 0 && valid[p - size]) {
            const ni = (p - size) * 4;
            sumR += d[ni]!;
            sumG += d[ni + 1]!;
            sumB += d[ni + 2]!;
            count++;
          }
          if (y + 1 < size && valid[p + size]) {
            const ni = (p + size) * 4;
            sumR += d[ni]!;
            sumG += d[ni + 1]!;
            sumB += d[ni + 2]!;
            count++;
          }
          if (count > 0) {
            const pi = p * 4;
            d[pi] = Math.round(sumR / count);
            d[pi + 1] = Math.round(sumG / count);
            d[pi + 2] = Math.round(sumB / count);
            nextValid[p] = 1;
          }
        }
      }
      valid.set(nextValid);
    }

    ctx.putImageData(imgData, 0, 0);
    opts.tex.needsUpdate = true;
  });
}

