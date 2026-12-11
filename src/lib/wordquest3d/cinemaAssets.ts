// Cinema 3D visual asset registry, per-island atmospheric presets, and edge-flood alpha cutout helpers
// for WordQuest — replacing geometric-primitive visuals with cinematic 3D artwork & characters.
import type { IslandId } from "@/lib/wordquest";

export type CinemaVfxMode =
  | "sunbeams"
  | "fireflies"
  | "aurora_snow"
  | "ocean_mist"
  | "royal_petals"
  | "lava_embers"
  | "cosmic_stardust";

export interface CinemaIslandSceneConfig {
  islandId: IslandId;
  backdropUrl: string;
  altBackdropUrl: string;
  /** [uMin, vMin, uMax, vMax] in standard WebGL UV coordinates (0=bottom, 1=top) */
  uvCrop: [number, number, number, number];
  altUvCrop: [number, number, number, number];
  isEquirectangular: boolean;
  vfxMode: CinemaVfxMode;
  skyTop: string;
  skyHorizon: string;
  rimTint: string;
  ambientTint: string;
  bossPortraitUrl?: string;
  npcPortraitUrls: string[];
  cutsceneKa: string;
  cutsceneEn: string;
  cutsceneHe: string;
}

export const CINEMA_CHARACTERS = {
  lexiHeroCutout: "/assets/aistudio/1796929848859_1a38b342.jpg",
  lexiExplorer: "/assets/aistudio/1796929853401_3e3d8746.jpg",
  mageFox: "/assets/aistudio/1796929850953_512a8895.jpg",
  samuraiFox: "/assets/aistudio/1796929862205_a889920e.jpg",
  archerFox: "/assets/aistudio/1796929858264_fe57bb69.jpg",
  showcaseBanner: "/assets/aistudio/file_000000006c4482108f87dbe065c23ba3_215d251d.png",
  storyboardSheet: "/assets/aistudio/file_0000000043688210b38d4abc126cf523_a5c5fbad.png",
} as const;

export const CINEMA_AVATAR_PORTRAITS: Record<string, string> = {
  fox_scout: CINEMA_CHARACTERS.lexiExplorer,
  owl_sage: CINEMA_CHARACTERS.mageFox,
  dragon_rider: CINEMA_CHARACTERS.samuraiFox,
  star_knight: CINEMA_CHARACTERS.archerFox,
};

export const CINEMA_ISLAND_SCENES: Record<IslandId, CinemaIslandSceneConfig> = {
  welcome_island: {
    islandId: "welcome_island",
    backdropUrl: "/assets/aistudio/1796929818077_7aef7c6a.jpg",
    altBackdropUrl: "/assets/aistudio/1796929835133_ff6b5ff5.jpg",
    uvCrop: [0.02, 0.02, 0.98, 0.98],
    altUvCrop: [0.0, 0.0, 1.0, 1.0],
    isEquirectangular: false,
    vfxMode: "sunbeams",
    skyTop: "#1e3a8a",
    skyHorizon: "#fbbf24",
    rimTint: "#fde68a",
    ambientTint: "#fff7ed",
    npcPortraitUrls: [CINEMA_CHARACTERS.lexiExplorer, CINEMA_CHARACTERS.archerFox],
    cutsceneKa: "კეთილი იყოს შენი მობრძანება მისალმების კუნძულზე — ლექსი ოქროს ხიდზე გადის!",
    cutsceneEn: "Welcome to Welcome Island — Lexi steps onto the sunlit stone bridge!",
    cutsceneHe: "ברוכים הבאים לאי הברכה — לקסי צועדת אל גשר האבן המוזהב!",
  },
  forest_of_words: {
    islandId: "forest_of_words",
    backdropUrl: "/assets/aistudio/1796929832353_1c6bfdd4.jpg",
    altBackdropUrl: "/assets/aistudio/1796929853401_3e3d8746.jpg",
    uvCrop: [0.0, 0.0, 1.0, 1.0],
    altUvCrop: [0.0, 0.0, 1.0, 1.0],
    isEquirectangular: false,
    vfxMode: "fireflies",
    skyTop: "#064e3b",
    skyHorizon: "#34d399",
    rimTint: "#6ee7b7",
    ambientTint: "#a7f3d0",
    npcPortraitUrls: [CINEMA_CHARACTERS.archerFox, CINEMA_CHARACTERS.samuraiFox],
    cutsceneKa: "სიტყვების ტყე იღვიძებს — მანათობელი ციცინათელები ძველ ბილიკებს ანათებენ.",
    cutsceneEn: "The Forest of Words awakens as glowing fireflies drift across the enchanted stream.",
    cutsceneHe: "יער המילים מתעורר כשגחליליות זוהרות מאירות את הנחל הקסום.",
  },
  crystal_mountain: {
    islandId: "crystal_mountain",
    backdropUrl: "/assets/aistudio/1796929837730_ec6f550b.jpg",
    altBackdropUrl: "/assets/aistudio/1796929824098_f4b155e3.jpg",
    uvCrop: [0.0, 0.0, 1.0, 1.0],
    // Crop away bottom-right artist stamp slightly while preserving crystals and dragon
    altUvCrop: [0.0, 0.07, 0.93, 1.0],
    isEquirectangular: false,
    vfxMode: "aurora_snow",
    skyTop: "#1e1b4b",
    skyHorizon: "#a855f7",
    rimTint: "#c084fc",
    ambientTint: "#e9d5ff",
    bossPortraitUrl: "/assets/aistudio/1796929824098_f4b155e3.jpg",
    npcPortraitUrls: [CINEMA_CHARACTERS.mageFox, CINEMA_CHARACTERS.samuraiFox],
    cutsceneKa: "კრისტალების მთის ყინულოვანი მწვერვალები იასამნისფერი პრიზმებით ანათებს!",
    cutsceneEn: "Amethyst prisms blaze along the frozen peaks of Crystal Mountain!",
    cutsceneHe: "פסגות הר הבדולח זוהרות באור סגול של גבישים עתיקים!",
  },
  ocean_of_listening: {
    islandId: "ocean_of_listening",
    backdropUrl: "/assets/aistudio/1796929840295_f2722140.jpg",
    altBackdropUrl: "/assets/aistudio/1796929826778_8999e096.jpg",
    uvCrop: [0.0, 0.0, 1.0, 1.0],
    altUvCrop: [0.0, 0.0, 1.0, 1.0],
    isEquirectangular: true,
    vfxMode: "ocean_mist",
    skyTop: "#0369a1",
    skyHorizon: "#38bdf8",
    rimTint: "#7dd3fc",
    ambientTint: "#e0f2fe",
    npcPortraitUrls: [CINEMA_CHARACTERS.lexiExplorer, CINEMA_CHARACTERS.archerFox],
    cutsceneKa: "მოსმენის ოკეანის 360° პანორამა — ლაჟვარდოვან ტალღებზე მცურავი კუნძულები ტივტივებს.",
    cutsceneEn: "360° Horizon of the Ocean of Listening — floating islands drift above turquoise waves.",
    cutsceneHe: "אופק 360° של אוקיינוס ההקשבה — איים מרחפים מעל גלי הטורקיז.",
  },
  sentence_castle: {
    islandId: "sentence_castle",
    backdropUrl: "/assets/aistudio/1796929835133_ff6b5ff5.jpg",
    altBackdropUrl: "/assets/aistudio/1796929842671_db4a56a3.jpg",
    uvCrop: [0.0, 0.0, 1.0, 1.0],
    // Crop out bottom parchment caption bar cleanly
    altUvCrop: [0.0, 0.24, 1.0, 1.0],
    isEquirectangular: false,
    vfxMode: "royal_petals",
    skyTop: "#1d4ed8",
    skyHorizon: "#f59e0b",
    rimTint: "#fde047",
    ambientTint: "#fef3c7",
    npcPortraitUrls: [CINEMA_CHARACTERS.mageFox, CINEMA_CHARACTERS.samuraiFox],
    cutsceneKa: "წინადადების ციხესიმაგრე — ცაში დაკიდებული ჩანჩქერები და სამეფო გუმბათები!",
    cutsceneEn: "Sentence Castle rises in the clouds with cascading waterfalls and golden domes!",
    cutsceneHe: "טירת המשפטים נישאת בעננים עם מפלים שוצפים וכיפות זהב!",
  },
  dragons_challenge: {
    islandId: "dragons_challenge",
    backdropUrl: "/assets/aistudio/1796929821834_d161d354.jpg",
    altBackdropUrl: "/assets/aistudio/1796929821834_d161d354.jpg",
    uvCrop: [0.0, 0.0, 1.0, 1.0],
    altUvCrop: [0.06, 0.06, 0.94, 0.94],
    isEquirectangular: false,
    vfxMode: "lava_embers",
    skyTop: "#450a0a",
    skyHorizon: "#ea580c",
    rimTint: "#fb923c",
    ambientTint: "#fed7aa",
    bossPortraitUrl: "/assets/aistudio/1796929821834_d161d354.jpg",
    npcPortraitUrls: [CINEMA_CHARACTERS.samuraiFox, CINEMA_CHARACTERS.mageFox],
    cutsceneKa: "ცეცხლოვანი დრაკონი იგნისი ლავის არენას ანგრევს — მოემზადე სიტყვების შეტევისთვის!",
    cutsceneEn: "Ignis the Fire Dragon roars across the magma arena — ready your Word Strike!",
    cutsceneHe: "איגניס דרקון האש שואג בזירת הלבה — התכוננו למכת המילים!",
  },
  legendary_island: {
    islandId: "legendary_island",
    backdropUrl: "/assets/aistudio/1796929815696_5e3367c0.jpg",
    altBackdropUrl: "/assets/aistudio/1796929845165_9a01460e.jpg",
    uvCrop: [0.0, 0.0, 1.0, 1.0],
    altUvCrop: [0.0, 0.0, 1.0, 1.0],
    isEquirectangular: false,
    vfxMode: "cosmic_stardust",
    skyTop: "#2e1065",
    skyHorizon: "#f472b6",
    rimTint: "#f9a8d4",
    ambientTint: "#fce7f3",
    bossPortraitUrl: "/assets/aistudio/1796929845165_9a01460e.jpg",
    npcPortraitUrls: [CINEMA_CHARACTERS.mageFox, CINEMA_CHARACTERS.samuraiFox],
    cutsceneKa: "ლეგენდარული კუნძული — ორი მთვარის ქვეშ მოლივლივე ჩანჩქერები და ვარსკვლავური ტაძარი.",
    cutsceneEn: "Legendary Island — twin moons shine over iridescent waterfalls and the Star Sanctuary.",
    cutsceneHe: "האי האגדי — שני ירחים מאירים מעל מפלי האור ומקדש הכוכבים.",
  },
};

export function getCinemaIslandConfig(islandId: IslandId): CinemaIslandSceneConfig {
  return CINEMA_ISLAND_SCENES[islandId] ?? CINEMA_ISLAND_SCENES.welcome_island;
}

/**
 * Edge-flood-fill alpha cutout converter: removes pure/near-white studio background from
 * Cinema 3D character portraits (like Lexi Hero T-pose) without touching cream cheeks or eyes.
 */
export function createEdgeMattedCharacterCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const maxDim = 768;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 512) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 512) * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const isBgLike = (idx: number) => {
    const r = data[idx]!;
    const g = data[idx + 1]!;
    const b = data[idx + 2]!;
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC > 224 && maxC - minC < 28;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    if (!isBgLike(pos * 4)) return;
    visited[pos] = 1;
    queue[tail++] = pos;
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++]!;
    const px = pos % w;
    const py = (pos - px) / w;
    data[pos * 4 + 3] = 0;

    if (px > 0) enqueue(px - 1, py);
    if (px < w - 1) enqueue(px + 1, py);
    if (py > 0) enqueue(px, py - 1);
    if (py < h - 1) enqueue(px, py + 1);
  }

  // Soft 1-pixel anti-alias fringe feathering around cutout boundary
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const pos = y * w + x;
      if (visited[pos]) continue;
      let bgNeighbors = 0;
      if (visited[pos - 1]) bgNeighbors++;
      if (visited[pos + 1]) bgNeighbors++;
      if (visited[pos - w]) bgNeighbors++;
      if (visited[pos + w]) bgNeighbors++;
      if (bgNeighbors > 0) {
        const i = pos * 4;
        const lum = (data[i]! + data[i + 1]! + data[i + 2]!) / 3;
        if (lum > 205) {
          data[i + 3] = Math.max(40, Math.round(255 * (1 - bgNeighbors * 0.2)));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
