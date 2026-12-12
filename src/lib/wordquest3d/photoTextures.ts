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
  mode: "fur" | "fur_cream" | "bark" | "granite" | "ground" | "ground_lava" | "canopy";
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
        // Luminous sunlit deeply-furrowed grey-brown oak bark with crisp crevice contrast
        r = clampByte(r0 * 0.9 + 46);
        g = clampByte(g0 * 0.88 + 40);
        b = clampByte(b0 * 0.86 + 34);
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
        r = clampByte(r0 * 0.84 + 34);
        g = clampByte(g0 * 0.86 + 38);
        b = clampByte(b0 * 0.82 + 28);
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
      }

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;

      if (bumpData) {
        const bVal = clampByte(
          opts.mode === "fur" || opts.mode === "fur_cream"
            ? THREE.MathUtils.clamp((lumNorm - 0.18) * 310, 12, 252)
            : opts.mode === "bark"
              ? 14 + lumNorm * 234
              : 32 + lumNorm * 218,
        );
        bumpData[i] = bVal;
        bumpData[i + 1] = bVal;
        bumpData[i + 2] = bVal;
        bumpData[i + 3] = 255;
      }

      if (roughData) {
        const rVal = clampByte(
          opts.mode === "fur" || opts.mode === "fur_cream"
            ? 240 - lumNorm * 82
            : 238 - lumNorm * 42,
        );
        roughData[i] = rVal;
        roughData[i + 1] = rVal;
        roughData[i + 2] = rVal;
        roughData[i + 3] = 255;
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
 * woodland ferns & clover) isolated on `#FFFFFF` studio background with zero white halo.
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
      if (minC > 236 && sat < 18 && distWhite < 28) {
        alpha = 0;
      } else if (minC > 206 && sat < 36 && distWhite < 70) {
        const t = THREE.MathUtils.clamp((distWhite - 28) / 42, 0, 1);
        alpha = clampByte(t * 255);
        const denom = Math.max(0.32, t);
        r = clampByte((r - 255 * (1 - t)) / denom);
        g = clampByte((g - 255 * (1 - t)) / denom);
        b = clampByte((b - 255 * (1 - t)) / denom);
      }

      if (alpha > 0 && opts.variant === "green") {
        // Gentle warm sunlit chartreuse-emerald vibrancy matching natural forest canopy
        r = clampByte(r * 1.04 + 4);
        g = clampByte(g * 1.07 + 6);
        b = clampByte(b * 0.94);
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

    // Dilate neighboring leaf/needle RGB outward into transparent studio texels so mipmapping
    // and bilinear filtering never bleed studio white onto foliage silhouettes.
    const valid = new Uint8Array(size * size);
    for (let p = 0; p < size * size; p++) {
      if (d[p * 4 + 3]! >= 96) valid[p] = 1;
    }
    for (let pass = 0; pass < 4; pass++) {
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
