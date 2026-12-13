// Complete spatial blueprints for all 10 WordQuest 3D floating islands, terrain heightmaps,
// bridges, caves, waterfalls, NPCs, collectibles, locked gates, enemies, and 3D bosses.
import type { GameModeId, IslandId } from "@/lib/wordquest";

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface BridgeSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  length: number;
  y: number;
  axis: "x" | "z";
  requiresUnlock?: boolean;
  missionId?: string;
}

export interface GateSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  axis: "x" | "z";
  unlockType: "key" | "challenge";
  keyId?: string;
  missionId?: string;
  labelKey: string;
}

export interface CollectibleSpec {
  id: string;
  kind: "coin" | "crystal" | "key";
  x: number;
  z: number;
  yOffset?: number;
  value: number;
  secret?: boolean;
}

export interface ChestSpec {
  id: string;
  x: number;
  z: number;
  rewardCoins: number;
  rewardXp: number;
  requiresChallenge?: boolean;
  missionId?: string;
  secret?: boolean;
  labelKey: string;
}

export interface WordRuneSpec {
  id: string;
  x: number;
  z: number;
  yOffset?: number;
  difficulty: "easy" | "medium" | "hard";
  ka: string;
  en: string;
  he: string;
  hePointed: string;
  phoneticKa?: string;
  phoneticEn?: string;
  distractorsKa: string[];
  distractorsEn: string[];
  distractorsHe: string[];
  rewardXp: number;
  rewardCoins: number;
  labelKey: string;
}

export interface NpcSpec {
  id: string;
  nameKey: string;
  roleKey: string;
  x: number;
  z: number;
  color: string;
  accentColor: string;
  greetingKa: string;
  greetingEn: string;
  greetingHe: string;
  missionId: string;
  mode: GameModeId;
}

export interface EnemySpec {
  id: string;
  kind: "slime" | "wisp" | "crab" | "imp";
  nameKey: string;
  x: number;
  z: number;
  patrolRadius: number;
  speed: number;
  maxHp: number;
  color: string;
}

export interface BossSpec {
  id: string;
  kind: "crystal_golem" | "fire_dragon" | "star_guardian";
  nameKey: string;
  x: number;
  z: number;
  maxHp: number;
  missionId: string;
  color: string;
  accentColor: string;
}

export interface ObstacleSpec {
  id: string;
  kind: "tree" | "pine" | "rock" | "crystal_pillar" | "castle_tower" | "mushroom" | "pillar" | "ruin_wall";
  x: number;
  z: number;
  radius: number;
  height: number;
  scale?: number;
}

export interface WaterZoneSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  y: number;
  kind: "river" | "pond" | "lava";
}

export interface WaterfallSpec {
  id: string;
  x: number;
  yTop: number;
  yBottom: number;
  z: number;
  width: number;
  rotY: number;
}

export interface Island3DBlueprint {
  islandId: IslandId;
  radius: number;
  spawn: Vec3Tuple;
  portal: { x: number; z: number; targetIslandId: IslandId };
  palette: {
    skyTop: string;
    skyBottom: string;
    fogColor: string;
    fogDensity: number;
    grassPrimary: string;
    grassSecondary: string;
    cliffStone: string;
    sunColor: string;
    hemiSky: string;
    hemiGround: string;
  };
  hills: Array<{ x: number; z: number; radius: number; height: number }>;
  plateaus: Array<{ x: number; z: number; radius: number; height: number }>;
  riverCuts: Array<{ x: number; z: number; width: number; depth: number; cut: number }>;
  cave?: { x: number; z: number; radius: number; yaw: number };
  castle?: { x: number; z: number; width: number; depth: number; yaw: number };
  waterZones: WaterZoneSpec[];
  waterfalls: WaterfallSpec[];
  bridges: BridgeSpec[];
  gates: GateSpec[];
  collectibles: CollectibleSpec[];
  chests: ChestSpec[];
  npcs: NpcSpec[];
  enemies: EnemySpec[];
  boss?: BossSpec;
  obstacles: ObstacleSpec[];
  wordRunes: WordRuneSpec[];
}

export const ISLAND_BLUEPRINTS: Record<IslandId, Island3DBlueprint> = {
  welcome_island: {
    islandId: "welcome_island",
    radius: 34,
    spawn: { x: 0, y: 1.5, z: 19 },
    portal: { x: 0, z: -23, targetIslandId: "forest_of_words" },
    palette: {
      skyTop: "#13315c",
      skyBottom: "#8ecae6",
      fogColor: "#6fb3d2",
      fogDensity: 0.0085,
      grassPrimary: "#4ea855",
      grassSecondary: "#7bc96f",
      cliffStone: "#6d594a",
      sunColor: "#fff1c1",
      hemiSky: "#b9e6ff",
      hemiGround: "#3b5249",
    },
    hills: [
      { x: -16, z: 6, radius: 10, height: 3.4 },
      { x: 18, z: -6, radius: 11, height: 4.1 },
      { x: 0, z: -22, radius: 9, height: 2.2 },
    ],
    plateaus: [
      { x: -19, z: -13, radius: 6.2, height: 2.5 }, // Secret shrine ledge reachable via hillside jump
    ],
    riverCuts: [
      { x: 0, z: 3, width: 64, depth: 5.5, cut: -1.45 },
    ],
    cave: { x: -16, z: 6, radius: 4.5, yaw: 0.45 },
    waterZones: [
      { id: "w_river", x: 0, z: 3, width: 62, depth: 5.6, y: -0.55, kind: "river" },
    ],
    waterfalls: [
      { id: "w_fall_1", x: 24.5, yTop: 4.4, yBottom: -0.5, z: -2, width: 3.2, rotY: -Math.PI / 2 },
    ],
    bridges: [
      { id: "bridge_welcome_main", x: 0, z: 3, width: 4.2, length: 8.6, y: 0.45, axis: "z" },
    ],
    gates: [
      {
        id: "gate_welcome_sun",
        x: 0,
        z: -14,
        width: 5.2,
        axis: "z",
        unlockType: "challenge",
        missionId: "welcome_hunt",
        labelKey: "მზის კარიბჭე",
      },
    ],
    collectibles: [
      { id: "wi_c1", kind: "coin", x: -3.2, z: 14, value: 5 },
      { id: "wi_c2", kind: "coin", x: 3.2, z: 12, value: 5 },
      { id: "wi_c3", kind: "coin", x: 0, z: 3, yOffset: 0.85, value: 5 },
      { id: "wi_c4", kind: "crystal", x: -14, z: -11, value: 1 },
      { id: "wi_c5", kind: "coin", x: 11, z: -4, value: 5 },
      { id: "wi_key_cave", kind: "key", x: -16, z: 6, value: 1, secret: true },
      { id: "wi_secret_crystal", kind: "crystal", x: -19, z: -13, value: 2, secret: true },
    ],
    chests: [
      {
        id: "wi_chest_harbor",
        x: 13,
        z: 14,
        rewardCoins: 25,
        rewardXp: 20,
        requiresChallenge: false,
        labelKey: "პორტის საგანძური",
      },
      {
        id: "wi_chest_secret",
        x: -19,
        z: -15,
        rewardCoins: 45,
        rewardXp: 35,
        requiresChallenge: true,
        missionId: "welcome_memory",
        secret: true,
        labelKey: "საიდუმლო ბორცვის სკივრი",
      },
    ],
    npcs: [
      {
        id: "npc_owl_harbor",
        nameKey: "ბრძენი ბუ ორიონი",
        roleKey: "მისალმების კუნძულის მცველი",
        x: 4.5,
        z: 14.5,
        color: "#60a5fa",
        accentColor: "#fbbf24",
        greetingKa: "გამარჯობა, ლექსი! გადაკვეთე ხიდი, იპოვე გამოქვაბულის გასაღები და გახსენი მზის კარიბჭე!",
        greetingEn: "Welcome, Lexi! Cross the bridge, explore the cave, and unlock the Sun Gate!",
        greetingHe: "ברוכה הבאה לקסי! חצי את הגשר, חקרי את המערה ופתחי את שער השמש!",
        missionId: "welcome_hunt",
        mode: "word_hunt",
      },
      {
        id: "npc_bard_waterfall",
        nameKey: "მომღერალი ლირა",
        roleKey: "ჩანჩქერის მელოდიების ოსტატი",
        x: 16,
        z: -2,
        color: "#34d399",
        accentColor: "#fef08a",
        greetingKa: "მოუსმინე ჩანჩქერის ხმებს და გამოსცადე შენი სმენა პორტის ქვესტში!",
        greetingEn: "Listen closely to the waterfall echoes and test your ear!",
        greetingHe: "הקשיבי לצלילי המפל ובחני את השמיעה שלך!",
        missionId: "welcome_listen",
        mode: "listening",
      },
    ],
    enemies: [
      {
        id: "wi_slime_1",
        kind: "slime",
        nameKey: "ღრუბლის სლაიმი",
        x: -8,
        z: -6,
        patrolRadius: 4.2,
        speed: 2.3,
        maxHp: 2,
        color: "#38bdf8",
      },
    ],
    obstacles: [
      { id: "wi_t1", kind: "tree", x: -10, z: 16, radius: 1.1, height: 5.2 },
      { id: "wi_t2", kind: "tree", x: 11, z: 18, radius: 1.1, height: 5.0 },
      { id: "wi_t3", kind: "tree", x: -23, z: 1, radius: 1.2, height: 5.5 },
      { id: "wi_t4", kind: "tree", x: 21, z: 10, radius: 1.2, height: 5.4 },
      { id: "wi_t5", kind: "tree", x: 13, z: -16, radius: 1.1, height: 5.1 },
      { id: "wi_r1", kind: "rock", x: -9, z: 9, radius: 1.4, height: 2.1 },
      { id: "wi_r2", kind: "rock", x: 20, z: -13, radius: 1.8, height: 2.8 },
      { id: "wi_p1", kind: "pillar", x: -3.2, z: -14, radius: 0.75, height: 4.4 },
      { id: "wi_p2", kind: "pillar", x: 3.2, z: -14, radius: 0.75, height: 4.4 },
    ],
    wordRunes: [
      {
        id: "wr_wi_1",
        x: 0,
        z: 13,
        difficulty: "easy",
        ka: "გამარჯობა",
        en: "hello",
        he: "שלום",
        hePointed: "שָׁלוֹם",
        phoneticKa: "ჰელოუ",
        phoneticEn: "gamarjoba",
        distractorsKa: ["მადლობა", "ნახვამდის", "დილა მშვიდობისა"],
        distractorsEn: ["thank you", "goodbye", "good morning"],
        distractorsHe: ["תודה", "להתראות", "בוקר טוב"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "მისალმების რუნა",
      },
      {
        id: "wr_wi_2",
        x: -1.5,
        z: 7.5,
        difficulty: "easy",
        ka: "წყალი",
        en: "water",
        he: "מים",
        hePointed: "מַיִם",
        phoneticKa: "ვოთერ",
        phoneticEn: "ts'q'ali",
        distractorsKa: ["პური", "ცეცხლი", "ყავა"],
        distractorsEn: ["bread", "fire", "coffee"],
        distractorsHe: ["לחם", "אש", "קפה"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "მდინარის რუნა",
      },
      {
        id: "wr_wi_3",
        x: 0,
        z: 0.5,
        difficulty: "medium",
        ka: "ხიდი",
        en: "bridge",
        he: "גשר",
        hePointed: "גֶּשֶׁר",
        phoneticKa: "ბრიჯ",
        phoneticEn: "khidi",
        distractorsKa: ["გზა", "ტალღა", "ციხე"],
        distractorsEn: ["road", "wave", "castle"],
        distractorsHe: ["דרך", "גל", "מבצר"],
        rewardXp: 30,
        rewardCoins: 15,
        labelKey: "ქვის ხიდის რუნა",
      },
      {
        id: "wr_wi_4",
        x: 4.5,
        z: -5.5,
        difficulty: "medium",
        ka: "მზე",
        en: "sun",
        he: "שמש",
        hePointed: "שֶׁמֶשׁ",
        phoneticKa: "სან",
        phoneticEn: "mze",
        distractorsKa: ["მთვარე", "ვარსკვლავი", "ცა"],
        distractorsEn: ["moon", "star", "sky"],
        distractorsHe: ["ירח", "כוכב", "שמיים"],
        rewardXp: 30,
        rewardCoins: 15,
        labelKey: "მზის ნათების რუნა",
      },
      {
        id: "wr_wi_5",
        x: 0,
        z: -11,
        difficulty: "hard",
        ka: "კარიბჭე",
        en: "gateway",
        he: "שער",
        hePointed: "שַׁעַר",
        phoneticKa: "გეითვეი",
        phoneticEn: "k'aribch'e",
        distractorsKa: ["გასაღები", "კედელი", "კოშკი"],
        distractorsEn: ["key", "wall", "tower"],
        distractorsHe: ["מפתח", "חומה", "מגדל"],
        rewardXp: 45,
        rewardCoins: 25,
        labelKey: "კარიბჭის ძველი რუნა",
      },
      {
        id: "wr_wi_6",
        x: 0,
        z: -18,
        difficulty: "hard",
        ka: "მოგზაური",
        en: "traveler",
        he: "נוסע",
        hePointed: "נוֹסֵעַ",
        phoneticKa: "თრეველერ",
        phoneticEn: "mogzauri",
        distractorsKa: ["მეგობარი", "მეომარი", "მმართველი"],
        distractorsEn: ["friend", "warrior", "ruler"],
        distractorsHe: ["חבר", "לוחם", "שליט"],
        rewardXp: 50,
        rewardCoins: 30,
        labelKey: "მოგზაურის რუნა",
      },
    ],
  },

  forest_of_words: {
    islandId: "forest_of_words",
    radius: 36,
    spawn: { x: 0, y: 1.5, z: 22 },
    portal: { x: 0, z: -25, targetIslandId: "crystal_mountain" },
    palette: {
      skyTop: "#064e3b",
      skyBottom: "#6ee7b7",
      fogColor: "#2b7a61",
      fogDensity: 0.011,
      grassPrimary: "#2e8b57",
      grassSecondary: "#4ade80",
      cliffStone: "#4b3d33",
      sunColor: "#d9f99d",
      hemiSky: "#a7f3d0",
      hemiGround: "#1b4332",
    },
    hills: [
      { x: -17, z: -4, radius: 11, height: 3.8 },
      { x: 17, z: 4, radius: 10, height: 3.5 },
    ],
    plateaus: [{ x: 19, z: -16, radius: 6.5, height: 2.8 }],
    riverCuts: [{ x: 0, z: -2, width: 68, depth: 5.2, cut: -1.4 }],
    cave: { x: -17, z: -4, radius: 4.5, yaw: 0.9 },
    waterZones: [{ id: "f_river", x: 0, z: -2, width: 66, depth: 5.4, y: -0.5, kind: "river" }],
    waterfalls: [{ id: "f_fall", x: -24, yTop: 4.2, yBottom: -0.5, z: -2, width: 3.4, rotY: Math.PI / 2 }],
    bridges: [
      {
        id: "bridge_forest_vines",
        x: 0,
        z: -2,
        width: 4.2,
        length: 8.6,
        y: 0.45,
        axis: "z",
        requiresUnlock: true,
        missionId: "forest_hunt",
      },
    ],
    gates: [
      {
        id: "gate_forest_ancient",
        x: 0,
        z: -16,
        width: 5.0,
        axis: "z",
        unlockType: "key",
        keyId: "fo_key_grove",
        labelKey: "უძველესი ტყის კარი",
      },
    ],
    collectibles: [
      { id: "fo_c1", kind: "coin", x: -4, z: 15, value: 8 },
      { id: "fo_c2", kind: "coin", x: 5, z: 12, value: 8 },
      { id: "fo_c3", kind: "crystal", x: -15, z: -12, value: 1 },
      { id: "fo_key_grove", kind: "key", x: -17, z: -4, value: 1, secret: true },
      { id: "fo_c4", kind: "crystal", x: 19, z: -16, value: 2, secret: true },
    ],
    chests: [
      {
        id: "fo_chest_shroom",
        x: -11,
        z: 10,
        rewardCoins: 35,
        rewardXp: 30,
        requiresChallenge: true,
        missionId: "forest_memory",
        labelKey: "სოკოების სკივრი",
      },
      {
        id: "fo_chest_echo",
        x: 19,
        z: -18,
        rewardCoins: 55,
        rewardXp: 45,
        requiresChallenge: false,
        secret: true,
        labelKey: "ტყის ექოს საგანძური",
      },
    ],
    npcs: [
      {
        id: "npc_forest_ranger",
        nameKey: "ტყის მცველი სილვა",
        roleKey: "ფოთლების ბიბლიოთეკარი",
        x: 4.5,
        z: 14,
        color: "#10b981",
        accentColor: "#fde047",
        greetingKa: "მწვანე ხიდი ჩაკეტილია! გაიარე ტყის სიტყვების ქვესტი მის გასახსნელად.",
        greetingEn: "The Emerald Bridge is sealed! Solve the Forest Word Quest to extend it.",
        greetingHe: "גשר האזמרגד נעול! השלימי את משימת המילים כדי לפרוש אותו.",
        missionId: "forest_hunt",
        mode: "word_hunt",
      },
      {
        id: "npc_forest_parrot",
        nameKey: "თუთიყუში ექო",
        roleKey: "ხმოვანი გზამკვლევი",
        x: -11,
        z: -12,
        color: "#f59e0b",
        accentColor: "#38bdf8",
        greetingKa: "გამიმეორე ტყის სიტყვები ხმამაღლა და მიიღე ბონუს ვარსკვლავები!",
        greetingEn: "Speak the forest words aloud with me to earn bonus stars!",
        greetingHe: "אמרי בקול את מילות היער כדי לזכות בכוכבי בונוס!",
        missionId: "forest_speak",
        mode: "speaking",
      },
    ],
    enemies: [
      { id: "fo_slime_1", kind: "slime", nameKey: "ხავსის სლაიმი", x: -7, z: 7, patrolRadius: 4.5, speed: 2.7, maxHp: 3, color: "#10b981" },
      { id: "fo_wisp_1", kind: "wisp", nameKey: "ტყის აჩრდილი", x: 9, z: -10, patrolRadius: 5, speed: 3.1, maxHp: 3, color: "#a3e635" },
    ],
    obstacles: [
      { id: "fo_t1", kind: "pine", x: -14, z: 18, radius: 1.2, height: 6.4 },
      { id: "fo_t2", kind: "pine", x: 14, z: 17, radius: 1.2, height: 6.2 },
      { id: "fo_t3", kind: "mushroom", x: -9, z: 13, radius: 1.0, height: 2.4 },
      { id: "fo_t4", kind: "mushroom", x: 10, z: 6, radius: 1.1, height: 2.6 },
      { id: "fo_t5", kind: "pine", x: -20, z: -16, radius: 1.3, height: 6.6 },
      { id: "fo_t6", kind: "pine", x: 16, z: -11, radius: 1.2, height: 6.0 },
      { id: "fo_r1", kind: "rock", x: 7, z: -7, radius: 1.6, height: 2.3 },
    ],
    wordRunes: [
      {
        id: "wr_fow_1",
        x: 0,
        z: 15,
        difficulty: "easy",
        ka: "ტყე",
        en: "forest",
        he: "יער",
        hePointed: "יַעַר",
        phoneticKa: "ფორესთ",
        phoneticEn: "t'q'e",
        distractorsKa: ["ბაღი", "მინდორი", "მდინარე"],
        distractorsEn: ["garden", "field", "river"],
        distractorsHe: ["גן", "שדה", "נהר"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ტყის რუნა",
      },
      {
        id: "wr_fow_2",
        x: 4,
        z: 9,
        difficulty: "easy",
        ka: "ხე",
        en: "tree",
        he: "עץ",
        hePointed: "עֵץ",
        phoneticKa: "თრი",
        phoneticEn: "khe",
        distractorsKa: ["ფოთოლი", "ყვავილი", "ბალახი"],
        distractorsEn: ["leaf", "flower", "grass"],
        distractorsHe: ["עלה", "פרח", "דשא"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "მუხის რუნა",
      },
      {
        id: "wr_fow_3",
        x: 0,
        z: -4,
        difficulty: "medium",
        ka: "ციცინათელა",
        en: "firefly",
        he: "גחלילית",
        hePointed: "גַּחְלִילִית",
        phoneticKa: "ფაიერფლაი",
        phoneticEn: "tsitsinatela",
        distractorsKa: ["პეპელა", "ფუტკარი", "ჩიტი"],
        distractorsEn: ["butterfly", "bee", "bird"],
        distractorsHe: ["פרפר", "דבורה", "ציפור"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "ციცინათელების რუნა",
      },
      {
        id: "wr_fow_4",
        x: -8,
        z: -10,
        difficulty: "medium",
        ka: "სოკო",
        en: "mushroom",
        he: "פטריה",
        hePointed: "פִּטְרִיָּה",
        phoneticKa: "მაშრუმ",
        phoneticEn: "sok'o",
        distractorsKa: ["კენკრა", "ხილი", "ძირი"],
        distractorsEn: ["berry", "fruit", "root"],
        distractorsHe: ["גרגיר", "פרי", "שורש"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "მანათობელი სოკოს რუნა",
      },
      {
        id: "wr_fow_5",
        x: 7,
        z: -16,
        difficulty: "hard",
        ka: "სიბრძნე",
        en: "wisdom",
        he: "חוכמה",
        hePointed: "חָכְמָה",
        phoneticKa: "ვიზდომ",
        phoneticEn: "sibrdzne",
        distractorsKa: ["ძალა", "სიჩქარე", "სიმდიდრე"],
        distractorsEn: ["strength", "speed", "wealth"],
        distractorsHe: ["כוח", "מהירות", "עושר"],
        rewardXp: 50,
        rewardCoins: 25,
        labelKey: "სიბრძნის რუნა",
      },
      {
        id: "wr_fow_6",
        x: 0,
        z: -21,
        difficulty: "hard",
        ka: "იდუმალი",
        en: "mysterious",
        he: "מסתורי",
        hePointed: "מִסְתּוֹרִי",
        phoneticKa: "მისთირიას",
        phoneticEn: "idumali",
        distractorsKa: ["ნათელი", "მარტივი", "ხმაურიანი"],
        distractorsEn: ["bright", "simple", "noisy"],
        distractorsHe: ["בהיר", "פשוט", "רועש"],
        rewardXp: 55,
        rewardCoins: 30,
        labelKey: "იდუმალი პორტალის რუნა",
      },
    ],
  },

  crystal_mountain: {
    islandId: "crystal_mountain",
    radius: 36,
    spawn: { x: 0, y: 1.5, z: 22 },
    portal: { x: 0, z: -26, targetIslandId: "ocean_of_listening" },
    palette: {
      skyTop: "#0f172a",
      skyBottom: "#38bdf8",
      fogColor: "#1d4ed8",
      fogDensity: 0.0095,
      grassPrimary: "#475569",
      grassSecondary: "#38bdf8",
      cliffStone: "#1e293b",
      sunColor: "#e0f2fe",
      hemiSky: "#7dd3fc",
      hemiGround: "#1e1b4b",
    },
    hills: [
      { x: -18, z: 5, radius: 12, height: 5.5 },
      { x: 18, z: 5, radius: 12, height: 5.2 },
      { x: 0, z: -15, radius: 13, height: 3.4 },
    ],
    plateaus: [{ x: 0, z: -14, radius: 11, height: 2.4 }],
    riverCuts: [],
    cave: { x: -18, z: 5, radius: 4.8, yaw: 0.6 },
    waterZones: [{ id: "cm_pool", x: 12, z: 14, width: 9, depth: 7, y: -0.25, kind: "pond" }],
    waterfalls: [{ id: "cm_fall", x: 18, yTop: 5.4, yBottom: -0.2, z: 11, width: 3.0, rotY: -0.6 }],
    bridges: [{ id: "cm_bridge", x: 0, z: 2, width: 4.6, length: 9, y: 1.3, axis: "z" }],
    gates: [
      {
        id: "cm_gate_vault",
        x: 0,
        z: -5,
        width: 5.2,
        axis: "z",
        unlockType: "challenge",
        missionId: "crystal_sentence",
        labelKey: "კრისტალის ხიდის კარიბჭე",
      },
    ],
    collectibles: [
      { id: "cm_c1", kind: "crystal", x: -6, z: 15, value: 1 },
      { id: "cm_c2", kind: "crystal", x: 6, z: 15, value: 1 },
      { id: "cm_c3", kind: "coin", x: 0, z: 6, value: 12 },
      { id: "cm_key", kind: "key", x: -18, z: 5, value: 1, secret: true },
    ],
    chests: [
      {
        id: "cm_chest_1",
        x: -14,
        z: -14,
        rewardCoins: 60,
        rewardXp: 50,
        requiresChallenge: false,
        labelKey: "პრიზმის სკივრი",
      },
    ],
    npcs: [
      {
        id: "npc_alchemist",
        nameKey: "ალქიმიკოსი ზაფირი",
        roleKey: "მთის პრიზმების ოსტატი",
        x: -5,
        z: 16,
        color: "#38bdf8",
        accentColor: "#f472b6",
        greetingKa: "ზემოთ კრისტალის გოლემი იცავს მწვერვალს! მოემზადე სიტყვების ძალით დასამარცხებლად.",
        greetingEn: "The Crystal Golem guards the summit! Sharpen your vocabulary to shatter its shield.",
        greetingHe: "גולם הבדולח שומר על הפסגה! חדדי את אוצר המילים שלך כדי לנצח.",
        missionId: "crystal_hunt",
        mode: "word_hunt",
      },
    ],
    enemies: [
      { id: "cm_wisp_1", kind: "wisp", nameKey: "პრიზმის სული", x: 10, z: 5, patrolRadius: 4.5, speed: 3.0, maxHp: 3, color: "#38bdf8" },
    ],
    boss: {
      id: "boss_crystal_golem",
      kind: "crystal_golem",
      nameKey: "კრისტალის გოლემი",
      x: 0,
      z: -15,
      maxHp: 100,
      missionId: "crystal_boss",
      color: "#0284c7",
      accentColor: "#67e8f9",
    },
    obstacles: [
      { id: "cm_cp1", kind: "crystal_pillar", x: -9, z: 9, radius: 1.3, height: 5.0 },
      { id: "cm_cp2", kind: "crystal_pillar", x: 9, z: 9, radius: 1.3, height: 5.2 },
      { id: "cm_cp3", kind: "crystal_pillar", x: -11, z: -18, radius: 1.5, height: 6.4 },
      { id: "cm_cp4", kind: "crystal_pillar", x: 11, z: -18, radius: 1.5, height: 6.4 },
      { id: "cm_r1", kind: "rock", x: -14, z: 16, radius: 1.6, height: 2.5 },
    ],
    wordRunes: [
      {
        id: "wr_cm_1",
        x: 0,
        z: 16,
        difficulty: "easy",
        ka: "მთა",
        en: "mountain",
        he: "הר",
        hePointed: "הַר",
        phoneticKa: "მაუნთინ",
        phoneticEn: "mta",
        distractorsKa: ["ველი", "ტბა", "ხეობა"],
        distractorsEn: ["valley", "lake", "gorge"],
        distractorsHe: ["עמק", "אגם", "נקיק"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "მთის რუნა",
      },
      {
        id: "wr_cm_2",
        x: 4,
        z: 8,
        difficulty: "easy",
        ka: "ყინული",
        en: "ice",
        he: "קרח",
        hePointed: "קֶרַח",
        phoneticKa: "აის",
        phoneticEn: "q'inuli",
        distractorsKa: ["თოვლი", "ქარი", "წვიმა"],
        distractorsEn: ["snow", "wind", "rain"],
        distractorsHe: ["שלג", "רוח", "גשם"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ყინულის რუნა",
      },
      {
        id: "wr_cm_3",
        x: 0,
        z: -3,
        difficulty: "medium",
        ka: "კრისტალი",
        en: "crystal",
        he: "גביש",
        hePointed: "גָּבִישׁ",
        phoneticKa: "ქრისტალ",
        phoneticEn: "k'rist'ali",
        distractorsKa: ["ალმასი", "მარგალიტი", "ოქრო"],
        distractorsEn: ["diamond", "pearl", "gold"],
        distractorsHe: ["יהלום", "פנינה", "זהב"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "ამეთვისტოს რუნა",
      },
      {
        id: "wr_cm_4",
        x: -7,
        z: -9,
        difficulty: "medium",
        ka: "მწვერვალი",
        en: "summit",
        he: "פסגה",
        hePointed: "פִּסְגָּה",
        phoneticKa: "სამით",
        phoneticEn: "mts'vervali",
        distractorsKa: ["ძირი", "ბილიკი", "გამოქვაბული"],
        distractorsEn: ["base", "path", "cave"],
        distractorsHe: ["בסיס", "שביל", "מערה"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "მწვერვალის რუნა",
      },
      {
        id: "wr_cm_5",
        x: 6,
        z: -16,
        difficulty: "hard",
        ka: "ნათება",
        en: "radiance",
        he: "זוהר",
        hePointed: "זֹהַר",
        phoneticKa: "რეიდიენს",
        phoneticEn: "nateba",
        distractorsKa: ["სიბნელე", "ჩრდილი", "ნისლი"],
        distractorsEn: ["darkness", "shadow", "fog"],
        distractorsHe: ["חושך", "צל", "ערפל"],
        rewardXp: 50,
        rewardCoins: 25,
        labelKey: "პოლარული ნათების რუნა",
      },
      {
        id: "wr_cm_6",
        x: 0,
        z: -21,
        difficulty: "hard",
        ka: "გამძლეობა",
        en: "endurance",
        he: "עמידות",
        hePointed: "עֲמִידוּת",
        phoneticKa: "ენდიურენს",
        phoneticEn: "gamdzleoba",
        distractorsKa: ["სისუსტე", "შიში", "ეჭვი"],
        distractorsEn: ["weakness", "fear", "doubt"],
        distractorsHe: ["חולשה", "פחד", "ספק"],
        rewardXp: 55,
        rewardCoins: 30,
        labelKey: "გამძლეობის რუნა",
      },
    ],
  },

  ocean_of_listening: {
    islandId: "ocean_of_listening",
    radius: 36,
    spawn: { x: 0, y: 1.5, z: 22 },
    portal: { x: 0, z: -25, targetIslandId: "sentence_castle" },
    palette: {
      skyTop: "#082f49",
      skyBottom: "#22d3ee",
      fogColor: "#0e7490",
      fogDensity: 0.0085,
      grassPrimary: "#e2c07d",
      grassSecondary: "#14b8a6",
      cliffStone: "#334155",
      sunColor: "#fef9c3",
      hemiSky: "#a5f3fc",
      hemiGround: "#164e63",
    },
    hills: [
      { x: -18, z: 10, radius: 9, height: 2.6 },
      { x: 18, z: -10, radius: 9, height: 3.1 },
    ],
    plateaus: [
      { x: 0, z: 0, radius: 8.5, height: 1.5 },
      { x: 0, z: -18, radius: 9.0, height: 1.8 },
    ],
    riverCuts: [
      { x: 0, z: 10, width: 70, depth: 6.2, cut: -1.6 },
      { x: 0, z: -9, width: 70, depth: 6.2, cut: -1.6 },
    ],
    waterZones: [
      { id: "oc_ch1", x: 0, z: 10, width: 68, depth: 6.5, y: -0.5, kind: "river" },
      { id: "oc_ch2", x: 0, z: -9, width: 68, depth: 6.5, y: -0.5, kind: "river" },
    ],
    waterfalls: [
      { id: "oc_fall_l", x: -23, yTop: 4.0, yBottom: -0.5, z: 10, width: 4, rotY: Math.PI / 2 },
      { id: "oc_fall_r", x: 23, yTop: 4.0, yBottom: -0.5, z: -9, width: 4, rotY: -Math.PI / 2 },
    ],
    bridges: [
      { id: "oc_b1", x: 0, z: 10, width: 4.2, length: 9.2, y: 0.5, axis: "z" },
      { id: "oc_b2", x: 0, z: -9, width: 4.2, length: 9.2, y: 0.65, axis: "z", requiresUnlock: true, missionId: "ocean_listen" },
    ],
    gates: [],
    collectibles: [
      { id: "oc_c1", kind: "coin", x: -6, z: 18, value: 12 },
      { id: "oc_c2", kind: "crystal", x: 6, z: 0, value: 1 },
      { id: "oc_c3", kind: "crystal", x: -16, z: 10, value: 2, secret: true },
    ],
    chests: [
      {
        id: "oc_chest_pearl",
        x: 15,
        z: -18,
        rewardCoins: 75,
        rewardXp: 60,
        requiresChallenge: true,
        missionId: "ocean_memory",
        labelKey: "მარგალიტის სკივრი",
      },
    ],
    npcs: [
      {
        id: "npc_siren",
        nameKey: "სირენა მელოდია",
        roleKey: "მოსმენის ოკეანის მომღერალი",
        x: 4.5,
        z: 1.5,
        color: "#06b6d4",
        accentColor: "#fef08a",
        greetingKa: "მოუსმინე ტალღების სიმღერას და გახსენი მეორე მარგალიტის ხიდი!",
        greetingEn: "Hear the song of the ocean waves to raise the Pearl Bridge!",
        greetingHe: "הקשיבי לשירת הגלים כדי להרים את גשר הפנינים!",
        missionId: "ocean_listen",
        mode: "listening",
      },
      {
        id: "npc_diver",
        nameKey: "კაპიტანი ნავიგატორი",
        roleKey: "ხმოვანი ექსპედიციის ლიდერი",
        x: -5,
        z: 17,
        color: "#0284c7",
        accentColor: "#f97316",
        greetingKa: "გაიმეორე ზღვის ფრაზები და მიიღე ოქროს ჯილდოები!",
        greetingEn: "Repeat the ocean phrases aloud for golden rewards!",
        greetingHe: "חזרי בקול על משפטי הים לזכייה במטבעות זהב!",
        missionId: "ocean_speak",
        mode: "speaking",
      },
    ],
    enemies: [
      { id: "oc_crab_1", kind: "crab", nameKey: "მარჯნის კიბორჩხალა", x: -7, z: 1, patrolRadius: 4, speed: 2.9, maxHp: 3, color: "#f97316" },
      { id: "oc_crab_2", kind: "crab", nameKey: "ტალღის მცველი", x: 8, z: -18, patrolRadius: 4.5, speed: 3.1, maxHp: 4, color: "#06b6d4" },
    ],
    obstacles: [
      { id: "oc_p1", kind: "pillar", x: -8, z: 16, radius: 0.9, height: 3.8 },
      { id: "oc_p2", kind: "pillar", x: 8, z: 16, radius: 0.9, height: 3.8 },
      { id: "oc_r1", kind: "rock", x: -16, z: -15, radius: 1.6, height: 2.2 },
    ],
    wordRunes: [
      {
        id: "wr_ool_1",
        x: 0,
        z: 15,
        difficulty: "easy",
        ka: "ზღვა",
        en: "sea",
        he: "ים",
        hePointed: "יָם",
        phoneticKa: "სი",
        phoneticEn: "zghva",
        distractorsKa: ["ოკეანე", "ტბა", "მდინარე"],
        distractorsEn: ["ocean", "lake", "river"],
        distractorsHe: ["אוקיינוס", "אגם", "נהר"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ზღვის რუნა",
      },
      {
        id: "wr_ool_2",
        x: -5,
        z: 8,
        difficulty: "easy",
        ka: "ტალღა",
        en: "wave",
        he: "גל",
        hePointed: "גַּל",
        phoneticKa: "ვეივ",
        phoneticEn: "t'algha",
        distractorsKa: ["ქარი", "ქვიშა", "ნავი"],
        distractorsEn: ["wind", "sand", "boat"],
        distractorsHe: ["רוח", "חול", "סירה"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ტალღის რუნა",
      },
      {
        id: "wr_ool_3",
        x: 0,
        z: -4,
        difficulty: "medium",
        ka: "მოსმენა",
        en: "listening",
        he: "הקשבה",
        hePointed: "הַקְשָׁבָה",
        phoneticKa: "ლისენინგ",
        phoneticEn: "mosmena",
        distractorsKa: ["ყურება", "ლაპარაკი", "კითხვა"],
        distractorsEn: ["watching", "speaking", "reading"],
        distractorsHe: ["צפייה", "דיבור", "קריאה"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "მოსმენის რუნა",
      },
      {
        id: "wr_ool_4",
        x: 7,
        z: -10,
        difficulty: "medium",
        ka: "ჩანჩქერი",
        en: "waterfall",
        he: "מפל",
        hePointed: "מַפָּל",
        phoneticKa: "ვოთერფოლ",
        phoneticEn: "chanchkeri",
        distractorsKa: ["შადრევანი", "წვიმა", "წყარო"],
        distractorsEn: ["fountain", "rain", "spring"],
        distractorsHe: ["מזרקה", "גשם", "מעיין"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "ჩანჩქერის რუნა",
      },
      {
        id: "wr_ool_5",
        x: -7,
        z: -16,
        difficulty: "hard",
        ka: "ჰორიზონტი",
        en: "horizon",
        he: "אופק",
        hePointed: "אֹפֶק",
        phoneticKa: "ჰორაიზნ",
        phoneticEn: "horizont'i",
        distractorsKa: ["სანაპირო", "კუნძული", "ზეცა"],
        distractorsEn: ["coast", "island", "heaven"],
        distractorsHe: ["חוף", "אי", "רקיע"],
        rewardXp: 50,
        rewardCoins: 25,
        labelKey: "ჰორიზონტის რუნა",
      },
      {
        id: "wr_ool_6",
        x: 0,
        z: -21,
        difficulty: "hard",
        ka: "სიღრმე",
        en: "depth",
        he: "עומק",
        hePointed: "עֹמֶק",
        phoneticKa: "დეპთ",
        phoneticEn: "sighrme",
        distractorsKa: ["სიმაღლე", "სიგანე", "სიგრძე"],
        distractorsEn: ["height", "width", "length"],
        distractorsHe: ["גובה", "רוחב", "אורך"],
        rewardXp: 55,
        rewardCoins: 30,
        labelKey: "ოკეანის სიღრმის რუნა",
      },
    ],
  },

  sentence_castle: {
    islandId: "sentence_castle",
    radius: 37,
    spawn: { x: 0, y: 1.5, z: 24 },
    portal: { x: 0, z: -26, targetIslandId: "dragons_challenge" },
    palette: {
      skyTop: "#2e1065",
      skyBottom: "#a855f7",
      fogColor: "#581c87",
      fogDensity: 0.0085,
      grassPrimary: "#4c1d95",
      grassSecondary: "#8b5cf6",
      cliffStone: "#3b3b54",
      sunColor: "#f5d0fe",
      hemiSky: "#ddd6fe",
      hemiGround: "#1e1b4b",
    },
    hills: [
      { x: -20, z: 0, radius: 10, height: 3.2 },
      { x: 20, z: 0, radius: 10, height: 3.2 },
    ],
    plateaus: [{ x: 0, z: -14, radius: 12, height: 2.0 }],
    riverCuts: [{ x: 0, z: 4, width: 72, depth: 5.5, cut: -1.4 }],
    castle: { x: 0, z: -14, width: 16, depth: 12, yaw: 0 },
    waterZones: [{ id: "sc_moat", x: 0, z: 4, width: 70, depth: 5.8, y: -0.45, kind: "river" }],
    waterfalls: [],
    bridges: [
      {
        id: "sc_drawbridge",
        x: 0,
        z: 4,
        width: 4.8,
        length: 9.0,
        y: 0.55,
        axis: "z",
        requiresUnlock: true,
        missionId: "castle_builder",
      },
    ],
    gates: [
      {
        id: "sc_castle_gate",
        x: 0,
        z: -5,
        width: 5.2,
        axis: "z",
        unlockType: "challenge",
        missionId: "castle_hunt",
        labelKey: "სამეფო კარიბჭე",
      },
    ],
    collectibles: [
      { id: "sc_c1", kind: "coin", x: -7, z: 16, value: 15 },
      { id: "sc_c2", kind: "coin", x: 7, z: 16, value: 15 },
      { id: "sc_c3", kind: "crystal", x: 0, z: -14, value: 2 },
      { id: "sc_key", kind: "key", x: 18, z: 14, value: 1, secret: true },
    ],
    chests: [
      {
        id: "sc_chest_royal",
        x: -10,
        z: -16,
        rewardCoins: 90,
        rewardXp: 75,
        requiresChallenge: false,
        labelKey: "სამეფო ხაზინა",
      },
    ],
    npcs: [
      {
        id: "npc_scribe",
        nameKey: "სამეფო მწიგნობარი",
        roleKey: "წინადადებების არქიტექტორი",
        x: 5,
        z: 14,
        color: "#a855f7",
        accentColor: "#fde047",
        greetingKa: "ააწყვე სწორი წინადადება ხიდის დასაშვებად და შედი სამეფო ეზოში!",
        greetingEn: "Build the royal sentence to lower the castle drawbridge!",
        greetingHe: "בני את המשפט המלכותי כדי להוריד את גשר הטירה!",
        missionId: "castle_builder",
        mode: "sentence_builder",
      },
    ],
    enemies: [
      { id: "sc_wisp_1", kind: "wisp", nameKey: "ციხის რუნა", x: -9, z: -10, patrolRadius: 4, speed: 3.2, maxHp: 4, color: "#c084fc" },
      { id: "sc_wisp_2", kind: "wisp", nameKey: "კოშკის აჩრდილი", x: 9, z: -10, patrolRadius: 4, speed: 3.2, maxHp: 4, color: "#818cf8" },
    ],
    obstacles: [
      { id: "sc_tw1", kind: "castle_tower", x: -8.5, z: -6, radius: 2.0, height: 8.5 },
      { id: "sc_tw2", kind: "castle_tower", x: 8.5, z: -6, radius: 2.0, height: 8.5 },
      { id: "sc_tw3", kind: "castle_tower", x: -8.5, z: -21, radius: 2.0, height: 9.2 },
      { id: "sc_tw4", kind: "castle_tower", x: 8.5, z: -21, radius: 2.0, height: 9.2 },
      { id: "sc_rw1", kind: "ruin_wall", x: -13, z: 12, radius: 1.8, height: 3.0 },
    ],
    wordRunes: [
      {
        id: "wr_sc_1",
        x: 0,
        z: 16,
        difficulty: "easy",
        ka: "სახლი",
        en: "house",
        he: "בית",
        hePointed: "בַּיִת",
        phoneticKa: "ჰაუს",
        phoneticEn: "sakhli",
        distractorsKa: ["კარი", "ოთახი", "ეზო"],
        distractorsEn: ["door", "room", "yard"],
        distractorsHe: ["דלת", "חדר", "חצר"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "სახლის რუნა",
      },
      {
        id: "wr_sc_2",
        x: 5,
        z: 9,
        difficulty: "easy",
        ka: "წიგნი",
        en: "book",
        he: "ספר",
        hePointed: "סֵפֶר",
        phoneticKa: "ბუქ",
        phoneticEn: "ts'igni",
        distractorsKa: ["რვეული", "კალამი", "წერილობა"],
        distractorsEn: ["notebook", "pen", "letter"],
        distractorsHe: ["מחברת", "עט", "מכתב"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "წიგნის რუნა",
      },
      {
        id: "wr_sc_3",
        x: 0,
        z: -3,
        difficulty: "medium",
        ka: "ციხესიმაგრე",
        en: "fortress",
        he: "מבצר",
        hePointed: "מִבְצָר",
        phoneticKa: "ფორთრეს",
        phoneticEn: "tsikhesimagre",
        distractorsKa: ["სასახლე", "კოშკი", "ქალაქი"],
        distractorsEn: ["palace", "tower", "city"],
        distractorsHe: ["ארמון", "מגדל", "עיר"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "ციხესიმაგრის რუნა",
      },
      {
        id: "wr_sc_4",
        x: -6,
        z: -10,
        difficulty: "medium",
        ka: "წინადადება",
        en: "sentence",
        he: "משפט",
        hePointed: "מִשְׁפָּט",
        phoneticKa: "სენთენს",
        phoneticEn: "ts'inadadeba",
        distractorsKa: ["სიტყვა", "ასო", "ზღაპარი"],
        distractorsEn: ["word", "letter", "tale"],
        distractorsHe: ["מילה", "אות", "אגדה"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "წინადადების რუნა",
      },
      {
        id: "wr_sc_5",
        x: 7,
        z: -16,
        difficulty: "hard",
        ka: "საგანძური",
        en: "treasure",
        he: "אוצר",
        hePointed: "אוֹצָר",
        phoneticKa: "თრეჟერ",
        phoneticEn: "sagandzuri",
        distractorsKa: ["მონეტა", "გვირგვინი", "ოქრო"],
        distractorsEn: ["coin", "crown", "gold"],
        distractorsHe: ["מטבע", "כתר", "זהב"],
        rewardXp: 50,
        rewardCoins: 25,
        labelKey: "სამეფო საგანძურის რუნა",
      },
      {
        id: "wr_sc_6",
        x: 0,
        z: -21,
        difficulty: "hard",
        ka: "დიდებულება",
        en: "majesty",
        he: "הוד",
        hePointed: "הוֹד",
        phoneticKa: "მაჯესთი",
        phoneticEn: "didebuleba",
        distractorsKa: ["დიდება", "პატივი", "მადლი"],
        distractorsEn: ["glory", "honor", "grace"],
        distractorsHe: ["תהילה", "כבוד", "חן"],
        rewardXp: 55,
        rewardCoins: 30,
        labelKey: "დიდებულების რუნა",
      },
    ],
  },

  dragons_challenge: {
    islandId: "dragons_challenge",
    radius: 38,
    spawn: { x: 0, y: 1.5, z: 24 },
    portal: { x: 0, z: -27, targetIslandId: "legendary_island" },
    palette: {
      skyTop: "#1f0707",
      skyBottom: "#ea580c",
      fogColor: "#7c2d12",
      fogDensity: 0.01,
      grassPrimary: "#3f2e26",
      grassSecondary: "#991b1b",
      cliffStone: "#1c1917",
      sunColor: "#fdba74",
      hemiSky: "#fb923c",
      hemiGround: "#29100b",
    },
    hills: [
      { x: -20, z: 6, radius: 11, height: 5.5 },
      { x: 20, z: 6, radius: 11, height: 5.5 },
    ],
    plateaus: [{ x: 0, z: -14, radius: 12.5, height: 2.4 }],
    riverCuts: [{ x: 0, z: 3, width: 72, depth: 6, cut: -1.6 }],
    cave: { x: 19, z: 8, radius: 4.5, yaw: -0.7 },
    waterZones: [{ id: "dc_lava", x: 0, z: 3, width: 70, depth: 6.2, y: -0.45, kind: "lava" }],
    waterfalls: [],
    bridges: [{ id: "dc_bridge", x: 0, z: 3, width: 4.6, length: 9.2, y: 0.65, axis: "z" }],
    gates: [
      {
        id: "dc_gate",
        x: 0,
        z: -5,
        width: 5.4,
        axis: "z",
        unlockType: "challenge",
        missionId: "dragon_builder",
        labelKey: "ცეცხლოვანი კარიბჭე",
      },
    ],
    collectibles: [
      { id: "dc_c1", kind: "crystal", x: -6, z: 16, value: 2 },
      { id: "dc_c2", kind: "coin", x: 6, z: 16, value: 20 },
      { id: "dc_key", kind: "key", x: 19, z: 8, value: 1, secret: true },
    ],
    chests: [
      {
        id: "dc_chest_shield",
        x: -14,
        z: -16,
        rewardCoins: 110,
        rewardXp: 90,
        requiresChallenge: true,
        missionId: "dragon_listen",
        labelKey: "დრაკონის ფარის სკივრი",
      },
    ],
    npcs: [
      {
        id: "npc_tamer",
        nameKey: "დრაკონების მცველი კაი",
        roleKey: "ცეცხლის კრატერის მებრძოლი",
        x: -5,
        z: 15,
        color: "#ef4444",
        accentColor: "#fde047",
        greetingKa: "იგნისი კრატერის ცენტრშია! გამოიყენე სიტყვების ძალა მისი ფარის გასატეხად!",
        greetingEn: "Ignis waits in the crater! Strike with accurate translations!",
        greetingHe: "איגניס ממתין בלוע הר הגעש! הכה בו בתרגומים מדויקים!",
        missionId: "dragon_builder",
        mode: "sentence_builder",
      },
    ],
    enemies: [
      { id: "dc_imp_1", kind: "imp", nameKey: "ნაკვერჩხლის იმპი", x: -9, z: 10, patrolRadius: 4.5, speed: 3.4, maxHp: 4, color: "#ef4444" },
      { id: "dc_imp_2", kind: "imp", nameKey: "ფერფლის იმპი", x: 9, z: -12, patrolRadius: 4.5, speed: 3.4, maxHp: 4, color: "#f97316" },
    ],
    boss: {
      id: "boss_ignis_dragon",
      kind: "fire_dragon",
      nameKey: "ცეცხლოვანი დრაკონი იგნისი",
      x: 0,
      z: -15,
      maxHp: 120,
      missionId: "dragon_boss",
      color: "#dc2626",
      accentColor: "#facc15",
    },
    obstacles: [
      { id: "dc_rk1", kind: "rock", x: -12, z: 17, radius: 1.7, height: 3.2 },
      { id: "dc_rk2", kind: "rock", x: 13, z: 17, radius: 1.7, height: 3.2 },
      { id: "dc_p1", kind: "pillar", x: -11, z: -18, radius: 1.1, height: 5.5 },
      { id: "dc_p2", kind: "pillar", x: 11, z: -18, radius: 1.1, height: 5.5 },
    ],
    wordRunes: [
      {
        id: "wr_dc_1",
        x: 0,
        z: 16,
        difficulty: "easy",
        ka: "ცეცხლი",
        en: "fire",
        he: "אש",
        hePointed: "אֵשׁ",
        phoneticKa: "ფაიერ",
        phoneticEn: "tsetskhli",
        distractorsKa: ["კვამლი", "ნაკვერჩხალი", "სითბო"],
        distractorsEn: ["smoke", "ember", "warmth"],
        distractorsHe: ["עשן", "גחל", "חום"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ცეცხლის რუნა",
      },
      {
        id: "wr_dc_2",
        x: 5,
        z: 9,
        difficulty: "easy",
        ka: "ქვა",
        en: "stone",
        he: "אבן",
        hePointed: "אֶבֶן",
        phoneticKa: "სთოუნ",
        phoneticEn: "kva",
        distractorsKa: ["ქვიშა", "კლდე", "მიწა"],
        distractorsEn: ["sand", "cliff", "earth"],
        distractorsHe: ["חול", "צוק", "אדמה"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ბაზალტის რუნა",
      },
      {
        id: "wr_dc_3",
        x: 0,
        z: -1,
        difficulty: "medium",
        ka: "დრაკონი",
        en: "dragon",
        he: "דרקון",
        hePointed: "דְּרָקוֹן",
        phoneticKa: "დრეგონ",
        phoneticEn: "drak'oni",
        distractorsKa: ["გველი", "ხვლიკი", "ფენიქსი"],
        distractorsEn: ["snake", "lizard", "phoenix"],
        distractorsHe: ["נחש", "לטאה", "פניקס"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "დრაკონის რუნა",
      },
      {
        id: "wr_dc_4",
        x: -7,
        z: -9,
        difficulty: "medium",
        ka: "ლავა",
        en: "lava",
        he: "לבה",
        hePointed: "לָבָה",
        phoneticKa: "ლავა",
        phoneticEn: "lava",
        distractorsKa: ["ფერფლი", "მაგმა", "დუღილი"],
        distractorsEn: ["ash", "magma", "boiling"],
        distractorsHe: ["אפר", "מגמה", "רתיחה"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "ლავის ნაკადის რუნა",
      },
      {
        id: "wr_dc_5",
        x: 8,
        z: -17,
        difficulty: "hard",
        ka: "შეტევა",
        en: "strike",
        he: "מתקפה",
        hePointed: "מִתְקָפָה",
        phoneticKa: "სთრაიქ",
        phoneticEn: "sheteva",
        distractorsKa: ["დაცვა", "ფარი", "გაქცევა"],
        distractorsEn: ["defense", "shield", "escape"],
        distractorsHe: ["הגנה", "מגן", "בריחה"],
        rewardXp: 50,
        rewardCoins: 25,
        labelKey: "საბრძოლო შეტევის რუნა",
      },
      {
        id: "wr_dc_6",
        x: 0,
        z: -22,
        difficulty: "hard",
        ka: "გამარჯვება",
        en: "victory",
        he: "ניצחון",
        hePointed: "נִצָּחוֹן",
        phoneticKa: "ვიქთორი",
        phoneticEn: "gamarjveba",
        distractorsKa: ["დამარცხება", "ბრძოლა", "მშვიდობა"],
        distractorsEn: ["defeat", "battle", "peace"],
        distractorsHe: ["תבוסה", "קרב", "שלום"],
        rewardXp: 55,
        rewardCoins: 30,
        labelKey: "დიდი გამარჯვების რუნა",
      },
    ],
  },

  legendary_island: {
    islandId: "legendary_island",
    radius: 38,
    spawn: { x: 0, y: 1.5, z: 24 },
    portal: { x: 0, z: -27, targetIslandId: "emerald_sanctuary" },
    palette: {
      skyTop: "#090d24",
      skyBottom: "#6366f1",
      fogColor: "#1e1b4b",
      fogDensity: 0.0075,
      grassPrimary: "#1e293b",
      grassSecondary: "#eab308",
      cliffStone: "#0f172a",
      sunColor: "#fef08a",
      hemiSky: "#c7d2fe",
      hemiGround: "#312e81",
    },
    hills: [
      { x: -19, z: 0, radius: 10, height: 4.2 },
      { x: 19, z: 0, radius: 10, height: 4.2 },
    ],
    plateaus: [{ x: 0, z: -14, radius: 13, height: 2.6 }],
    riverCuts: [],
    waterZones: [],
    waterfalls: [],
    bridges: [{ id: "lg_bridge", x: 0, z: 2, width: 5.0, length: 10, y: 1.2, axis: "z" }],
    gates: [],
    collectibles: [
      { id: "lg_c1", kind: "crystal", x: -6, z: 15, value: 3 },
      { id: "lg_c2", kind: "crystal", x: 6, z: 15, value: 3 },
      { id: "lg_c3", kind: "coin", x: 0, z: 7, value: 35 },
    ],
    chests: [
      {
        id: "lg_chest_crown",
        x: 13,
        z: -18,
        rewardCoins: 180,
        rewardXp: 150,
        requiresChallenge: true,
        missionId: "legend_memory",
        labelKey: "გვირგვინის საგანძური",
      },
    ],
    npcs: [
      {
        id: "npc_oracle",
        nameKey: "ვარსკვლავეთის ორაკული",
        roleKey: "ლეგენდარული კუნძულის ბრძენი",
        x: 5,
        z: 16,
        color: "#eab308",
        accentColor: "#38bdf8",
        greetingKa: "აქ გელის ფინალური გამოცდა! დაამარცხე დიდი მცველი და დაიმსახურე ოქროს გვირგვინი!",
        greetingEn: "The Grand Trial awaits! Defeat the Star Guardian to claim the Golden Crown!",
        greetingHe: "המבחן הגדול מחכה לך! הביסי את שומר הכוכבים וזכי בכתר הזהב!",
        missionId: "legend_hunt",
        mode: "word_hunt",
      },
    ],
    enemies: [
      { id: "lg_wisp_1", kind: "wisp", nameKey: "ასტრალური მცველი", x: -11, z: 6, patrolRadius: 4.5, speed: 3.5, maxHp: 5, color: "#fbbf24" },
    ],
    boss: {
      id: "boss_star_guardian",
      kind: "star_guardian",
      nameKey: "ვარსკვლავეთის დიდი მცველი",
      x: 0,
      z: -14,
      maxHp: 150,
      missionId: "legend_boss",
      color: "#eab308",
      accentColor: "#818cf8",
    },
    obstacles: [
      { id: "lg_p1", kind: "pillar", x: -7, z: 10, radius: 1.0, height: 6.2 },
      { id: "lg_p2", kind: "pillar", x: 7, z: 10, radius: 1.0, height: 6.2 },
      { id: "lg_p3", kind: "crystal_pillar", x: -12, z: -16, radius: 1.4, height: 6.8 },
      { id: "lg_p4", kind: "crystal_pillar", x: 12, z: -16, radius: 1.4, height: 6.8 },
    ],
    wordRunes: [
      {
        id: "wr_li_1",
        x: 0,
        z: 16,
        difficulty: "easy",
        ka: "ვარსკვლავი",
        en: "star",
        he: "כוכב",
        hePointed: "כּוֹכָב",
        phoneticKa: "სთარ",
        phoneticEn: "varsk'vlavi",
        distractorsKa: ["მზე", "მთვარე", "ღრუბელი"],
        distractorsEn: ["sun", "moon", "cloud"],
        distractorsHe: ["שמש", "ירח", "ענן"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ვარსკვლავის რუნა",
      },
      {
        id: "wr_li_2",
        x: -5,
        z: 9,
        difficulty: "easy",
        ka: "მთვარე",
        en: "moon",
        he: "ירח",
        hePointed: "יָרֵחַ",
        phoneticKa: "მუნ",
        phoneticEn: "mtvare",
        distractorsKa: ["ცა", "ღამე", "დილა"],
        distractorsEn: ["sky", "night", "morning"],
        distractorsHe: ["שמיים", "לילה", "בוקר"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "მთვარის რუნა",
      },
      {
        id: "wr_li_3",
        x: 0,
        z: -2,
        difficulty: "medium",
        ka: "ტაძარი",
        en: "sanctuary",
        he: "מקדש",
        hePointed: "מִקְדָּשׁ",
        phoneticKa: "სენქჩუარი",
        phoneticEn: "t'adzari",
        distractorsKa: ["კოშკი", "სახლი", "ციხე"],
        distractorsEn: ["tower", "house", "castle"],
        distractorsHe: ["מגדל", "בית", "מבצר"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "ტაძრის რუნა",
      },
      {
        id: "wr_li_4",
        x: 7,
        z: -9,
        difficulty: "medium",
        ka: "სინათლე",
        en: "light",
        he: "אור",
        hePointed: "אוֹר",
        phoneticKa: "ლაით",
        phoneticEn: "sinatle",
        distractorsKa: ["სიბნელე", "ჩრდილი", "ელვა"],
        distractorsEn: ["darkness", "shadow", "lightning"],
        distractorsHe: ["חושך", "צל", "ברק"],
        rewardXp: 35,
        rewardCoins: 15,
        labelKey: "სინათლის რუნა",
      },
      {
        id: "wr_li_5",
        x: -8,
        z: -17,
        difficulty: "hard",
        ka: "თავგადასავალი",
        en: "adventure",
        he: "הרפתקה",
        hePointed: "הַרְפַּתְקָה",
        phoneticKa: "ედვენჩერ",
        phoneticEn: "tavgadasavali",
        distractorsKa: ["მოგზაურობა", "გამოცდილება", "დასვენება"],
        distractorsEn: ["journey", "experience", "rest"],
        distractorsHe: ["מסע", "ניסיון", "מנוחה"],
        rewardXp: 50,
        rewardCoins: 25,
        labelKey: "თავგადასავლის რუნა",
      },
      {
        id: "wr_li_6",
        x: 0,
        z: -22,
        difficulty: "hard",
        ka: "მარადისობა",
        en: "eternity",
        he: "נצח",
        hePointed: "נֶצַח",
        phoneticKa: "ითერნითი",
        phoneticEn: "maradisoba",
        distractorsKa: ["მომავალი", "დრო", "წამი"],
        distractorsEn: ["future", "time", "moment"],
        distractorsHe: ["עתיד", "זמן", "רגע"],
        rewardXp: 55,
        rewardCoins: 30,
        labelKey: "მარადისობის რუნა",
      },
    ],
  },

  emerald_sanctuary: {
    islandId: "emerald_sanctuary",
    radius: 37,
    spawn: { x: 0, y: 1.4, z: 23 },
    portal: { x: 0, z: -26, targetIslandId: "sky_citadel" },
    palette: {
      skyTop: "#0c4a6e",
      skyBottom: "#2dd4bf",
      fogColor: "#0f3d56",
      fogDensity: 0.006,
      grassPrimary: "#15803d",
      grassSecondary: "#d97706",
      cliffStone: "#334155",
      sunColor: "#fef08a",
      hemiSky: "#bae6fd",
      hemiGround: "#134e4a",
    },
    hills: [
      { x: -16, z: -4, radius: 9, height: 3.4 },
      { x: 16, z: 4, radius: 9, height: 3.0 },
    ],
    plateaus: [{ x: 0, z: -15, radius: 11, height: 1.9 }],
    riverCuts: [{ x: 0, z: 2, width: 58, depth: 5.8, cut: -1.7 }],
    waterZones: [{ id: "es_lagoon", kind: "pond", x: 0, z: 2, width: 56, depth: 5.6, y: -0.2 }],
    waterfalls: [{ id: "es_wf1", x: 24, yTop: 4.8, yBottom: -0.4, z: -10, width: 4.5, rotY: -0.9 }],
    bridges: [{ id: "es_bridge", x: 0, z: 2, width: 4.8, length: 8.6, y: 0.72, axis: "z" }],
    gates: [],
    collectibles: [
      { id: "es_c1", kind: "coin", x: -4.5, z: 16, value: 20 },
      { id: "es_c2", kind: "crystal", x: 5.5, z: 10, value: 2 },
      { id: "es_c3", kind: "crystal", x: -6.0, z: -8, value: 3 },
      { id: "es_c4", kind: "coin", x: 6.5, z: -14, value: 35 },
    ],
    chests: [
      {
        id: "es_chest_lagoon",
        x: -11,
        z: -14,
        rewardCoins: 140,
        rewardXp: 110,
        requiresChallenge: true,
        missionId: "sanctuary_listen",
        labelKey: "ლაგუნის მარგალიტის სკივრი",
      },
    ],
    npcs: [
      {
        id: "npc_sanctuary_keeper",
        nameKey: "ლაგუნის მცველი",
        roleKey: "ფირუზისფერი ჩანჩქერის ბრძენი",
        x: 5,
        z: 17,
        color: "#0f766e",
        accentColor: "#f59e0b",
        greetingKa: "მოგესალმები ლაჟვარდოვან ლაგუნაში! გადაკვეთე ხიდი და ამოიცანი სამი დონის სიტყვები!",
        greetingEn: "Welcome to the Azure Lagoon! Cross the bridge and master all three word levels!",
        greetingHe: "ברוך הבא ללגונה התכלת! חצה את הגשר ופתור מילים בכל שלוש הרמות!",
        missionId: "sanctuary_hunt",
        mode: "word_hunt",
      },
    ],
    enemies: [
      { id: "es_crab_1", kind: "crab", nameKey: "ლაგუნის კიბორჩხალა", x: -8, z: -7, patrolRadius: 4.0, speed: 3.1, maxHp: 4, color: "#14b8a6" },
      { id: "es_wisp_1", kind: "wisp", nameKey: "წყლის სული", x: 9, z: -11, patrolRadius: 4.5, speed: 3.4, maxHp: 4, color: "#38bdf8" },
    ],
    obstacles: [
      { id: "es_t1", kind: "tree", x: -11, z: 14, radius: 1.4, height: 6.0 },
      { id: "es_t2", kind: "tree", x: 12, z: 13, radius: 1.4, height: 5.8 },
      { id: "es_r1", kind: "rock", x: -12, z: -2, radius: 1.6, height: 2.8 },
      { id: "es_cp1", kind: "crystal_pillar", x: 11, z: -17, radius: 1.3, height: 5.5 },
    ],
    wordRunes: [
      {
        id: "wr_es_1",
        x: -2.2,
        z: 15.5,
        difficulty: "easy",
        ka: "წყალი",
        en: "water",
        he: "מים",
        hePointed: "מַיִם",
        phoneticKa: "უოთერ",
        phoneticEn: "ts'q'ali",
        distractorsKa: ["ცეცხლი", "ქვა", "ქარი"],
        distractorsEn: ["fire", "stone", "wind"],
        distractorsHe: ["אש", "אבן", "רוח"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "წყლის რუნა",
      },
      {
        id: "wr_es_2",
        x: 2.5,
        z: 9.5,
        difficulty: "easy",
        ka: "ტალღა",
        en: "wave",
        he: "גל",
        hePointed: "גַּל",
        phoneticKa: "უეივ",
        phoneticEn: "t'algha",
        distractorsKa: ["მთა", "თოვლი", "კვამლი"],
        distractorsEn: ["mountain", "snow", "smoke"],
        distractorsHe: ["הר", "שלג", "עשן"],
        rewardXp: 20,
        rewardCoins: 10,
        labelKey: "ტალღის რუნა",
      },
      {
        id: "wr_es_3",
        x: 0,
        z: -3.5,
        difficulty: "medium",
        ka: "ლაგუნა",
        en: "lagoon",
        he: "לגונה",
        hePointed: "לָגוּנָה",
        phoneticKa: "ლეგუნ",
        phoneticEn: "laguna",
        distractorsKa: ["უდაბნო", "გამოქვაბული", "ვულკანი"],
        distractorsEn: ["desert", "cave", "volcano"],
        distractorsHe: ["מדבר", "מערה", "הר געש"],
        rewardXp: 35,
        rewardCoins: 18,
        labelKey: "ლაგუნის რუნა",
      },
      {
        id: "wr_es_4",
        x: 6.0,
        z: -9.5,
        difficulty: "medium",
        ka: "ჩანჩქერი",
        en: "waterfall",
        he: "מפל",
        hePointed: "מַפָּל",
        phoneticKa: "უოთერფოლ",
        phoneticEn: "chanchkeri",
        distractorsKa: ["ტბა", "ჭაობი", "ყინული"],
        distractorsEn: ["lake", "swamp", "ice"],
        distractorsHe: ["אגם", "ביצה", "קרח"],
        rewardXp: 38,
        rewardCoins: 20,
        labelKey: "ჩანჩქერის რუნა",
      },
      {
        id: "wr_es_5",
        x: -6.5,
        z: -16.5,
        difficulty: "hard",
        ka: "ჰარმონია",
        en: "harmony",
        he: "הרמוניה",
        hePointed: "הַרְמוֹנְיָה",
        phoneticKa: "ჰარმონი",
        phoneticEn: "harmonia",
        distractorsKa: ["ქაოსი", "ხმაური", "ბრძოლა"],
        distractorsEn: ["chaos", "noise", "conflict"],
        distractorsHe: ["כאוס", "רעש", "מאבק"],
        rewardXp: 55,
        rewardCoins: 28,
        labelKey: "ჰარმონიის რუნა",
      },
      {
        id: "wr_es_6",
        x: 0,
        z: -21.5,
        difficulty: "hard",
        ka: "სიმშვიდე",
        en: "serenity",
        he: "שלווה",
        hePointed: "שַׁלְוָה",
        phoneticKa: "სერენითი",
        phoneticEn: "simshvide",
        distractorsKa: ["შიში", "ჩქარობა", "რისხვა"],
        distractorsEn: ["fear", "hurry", "anger"],
        distractorsHe: ["פחד", "חיפזון", "זעם"],
        rewardXp: 60,
        rewardCoins: 32,
        labelKey: "სიმშვიდის რუნა",
      },
    ],
  },

  sky_citadel: {
    islandId: "sky_citadel",
    radius: 38,
    spawn: { x: 0, y: 1.5, z: 24 },
    portal: { x: 0, z: -27, targetIslandId: "celestial_nexus" },
    palette: {
      skyTop: "#1e293b",
      skyBottom: "#d97706",
      fogColor: "#334155",
      fogDensity: 0.006,
      grassPrimary: "#475569",
      grassSecondary: "#94a3b8",
      cliffStone: "#1e293b",
      sunColor: "#fde68a",
      hemiSky: "#e2e8f0",
      hemiGround: "#334155",
    },
    hills: [
      { x: -18, z: 2, radius: 10, height: 4.5 },
      { x: 18, z: -2, radius: 10, height: 4.5 },
    ],
    plateaus: [{ x: 0, z: -14, radius: 13, height: 2.5 }],
    riverCuts: [],
    waterZones: [],
    waterfalls: [],
    bridges: [{ id: "sc_bridge", x: 0, z: 1.5, width: 5.0, length: 9.5, y: 1.05, axis: "z" }],
    gates: [
      {
        id: "sc_gate",
        x: 0,
        z: -6,
        width: 5.2,
        axis: "z",
        unlockType: "challenge",
        missionId: "citadel_builder",
        labelKey: "ციტადელის სამეფო კარიბჭე",
      },
    ],
    collectibles: [
      { id: "sc_c1", kind: "coin", x: -5, z: 16, value: 25 },
      { id: "sc_c2", kind: "crystal", x: 5, z: 12, value: 3 },
      { id: "sc_c3", kind: "key", x: -13, z: 7, value: 1 },
      { id: "sc_c4", kind: "crystal", x: 9, z: -15, value: 3 },
    ],
    chests: [
      {
        id: "sc_chest_archive",
        x: 13,
        z: -16,
        rewardCoins: 190,
        rewardXp: 160,
        requiresChallenge: true,
        missionId: "citadel_memory",
        labelKey: "ციტადელის არქივი",
      },
    ],
    npcs: [
      {
        id: "npc_citadel_warden",
        nameKey: "ციტადელის კომენდანტი",
        roleKey: "ღრუბლების კოშკის მცველი",
        x: -5,
        z: 17,
        color: "#334155",
        accentColor: "#f59e0b",
        greetingKa: "კეთილი იყოს შენი ასვლა ღრუბლების ციტადელში! დაამტკიცე ცოდნა და შეებრძოლე ქვის ტიტანს!",
        greetingEn: "Welcome high above the clouds to Sky Citadel! Prove your mastery to face the Stone Titan!",
        greetingHe: "ברוך הבא למצודת העננים! הוכח את חוכמתך מול טיטאן האבן!",
        missionId: "citadel_builder",
        mode: "sentence_builder",
      },
    ],
    enemies: [
      { id: "sc_imp_1", kind: "imp", nameKey: "კოშკის გუშაგი", x: 9, z: 6, patrolRadius: 4.2, speed: 3.4, maxHp: 5, color: "#f59e0b" },
    ],
    boss: {
      id: "boss_citadel_titan",
      kind: "crystal_golem",
      nameKey: "ციტადელის ქვის ტიტანი",
      x: 0,
      z: -15,
      maxHp: 170,
      missionId: "citadel_boss",
      color: "#64748b",
      accentColor: "#fbbf24",
    },
    obstacles: [
      { id: "sc_tw1", kind: "castle_tower", x: -12, z: 11, radius: 1.5, height: 7.2 },
      { id: "sc_tw2", kind: "castle_tower", x: 12, z: 11, radius: 1.5, height: 7.2 },
      { id: "sc_p1", kind: "pillar", x: -10, z: -17, radius: 1.2, height: 6.4 },
      { id: "sc_p2", kind: "pillar", x: 10, z: -17, radius: 1.2, height: 6.4 },
    ],
    wordRunes: [
      {
        id: "wr_sc_1",
        x: 2.2,
        z: 16,
        difficulty: "easy",
        ka: "ქვა",
        en: "stone",
        he: "אבן",
        hePointed: "אֶבֶן",
        phoneticKa: "სთოუნ",
        phoneticEn: "kva",
        distractorsKa: ["ქვიშა", "ფოთოლი", "რკინა"],
        distractorsEn: ["sand", "leaf", "iron"],
        distractorsHe: ["חול", "עלה", "ברזל"],
        rewardXp: 25,
        rewardCoins: 12,
        labelKey: "ქვის რუნა",
      },
      {
        id: "wr_sc_2",
        x: -2.8,
        z: 10,
        difficulty: "easy",
        ka: "კოშკი",
        en: "tower",
        he: "מגדל",
        hePointed: "מִגְדָּל",
        phoneticKa: "თაუერ",
        phoneticEn: "k'oshk'i",
        distractorsKa: ["კარი", "ფანჯარა", "სახურავი"],
        distractorsEn: ["door", "window", "roof"],
        distractorsHe: ["דלת", "חלון", "גג"],
        rewardXp: 25,
        rewardCoins: 12,
        labelKey: "კოშკის რუნა",
      },
      {
        id: "wr_sc_3",
        x: 0,
        z: 1.5,
        difficulty: "medium",
        ka: "ციტადელი",
        en: "citadel",
        he: "מצודה",
        hePointed: "מְצוּדָה",
        phoneticKa: "სითედელ",
        phoneticEn: "tsit'adeli",
        distractorsKa: ["ქოხი", "ბაზარი", "ხიდი"],
        distractorsEn: ["hut", "market", "bridge"],
        distractorsHe: ["בקתה", "שוק", "גשר"],
        rewardXp: 40,
        rewardCoins: 20,
        labelKey: "ციტადელის რუნა",
      },
      {
        id: "wr_sc_4",
        x: 5.5,
        z: -10,
        difficulty: "medium",
        ka: "ღირსება",
        en: "honor",
        he: "כבוד",
        hePointed: "כָּבוֹד",
        phoneticKa: "ონორ",
        phoneticEn: "ghirseba",
        distractorsKa: ["სიზარმაცე", "შური", "დავიწყება"],
        distractorsEn: ["laziness", "envy", "forgetfulness"],
        distractorsHe: ["עצלנות", "קנאה", "שכחה"],
        rewardXp: 42,
        rewardCoins: 22,
        labelKey: "ღირსების რუნა",
      },
      {
        id: "wr_sc_5",
        x: -7.5,
        z: -18,
        difficulty: "hard",
        ka: "ბედისწერა",
        en: "destiny",
        he: "גורל",
        hePointed: "גּוֹרָל",
        phoneticKa: "დესთინი",
        phoneticEn: "bedists'era",
        distractorsKa: ["შემთხვევა", "წარსული", "სიზმარი"],
        distractorsEn: ["accident", "past", "dream"],
        distractorsHe: ["מקרה", "עבר", "חלום"],
        rewardXp: 60,
        rewardCoins: 30,
        labelKey: "ბედისწერის რუნა",
      },
      {
        id: "wr_sc_6",
        x: 0,
        z: -22.5,
        difficulty: "hard",
        ka: "უძლეველობა",
        en: "invincible",
        he: "בלתי מנוצח",
        hePointed: "בִּלְתִּי מְנוּצָּח",
        phoneticKa: "ინვინსიბლ",
        phoneticEn: "udzleveloba",
        distractorsKa: ["სუსტი", "მშიშარა", "დამარცხებული"],
        distractorsEn: ["weak", "timid", "defeated"],
        distractorsHe: ["חלש", "ביישן", "מובס"],
        rewardXp: 65,
        rewardCoins: 35,
        labelKey: "უძლეველობის რუნა",
      },
    ],
  },

  celestial_nexus: {
    islandId: "celestial_nexus",
    radius: 40,
    spawn: { x: 0, y: 1.6, z: 25 },
    portal: { x: 0, z: -28, targetIslandId: "welcome_island" },
    palette: {
      skyTop: "#1e1b4b",
      skyBottom: "#6d28d9",
      fogColor: "#2e1065",
      fogDensity: 0.0055,
      grassPrimary: "#2e1065",
      grassSecondary: "#eab308",
      cliffStone: "#1e1b4b",
      sunColor: "#fde047",
      hemiSky: "#e9d5ff",
      hemiGround: "#3b0764",
    },
    hills: [
      { x: -20, z: 0, radius: 11, height: 4.8 },
      { x: 20, z: 0, radius: 11, height: 4.8 },
    ],
    plateaus: [{ x: 0, z: -15, radius: 14, height: 2.8 }],
    riverCuts: [{ x: 0, z: 3, width: 64, depth: 5.5, cut: -1.6 }],
    waterZones: [{ id: "cn_river", kind: "river", x: 0, z: 3, width: 60, depth: 5.2, y: -0.2 }],
    waterfalls: [{ id: "cn_wf1", x: 27, yTop: 5.2, yBottom: -0.4, z: -12, width: 4.8, rotY: -0.9 }],
    bridges: [{ id: "cn_bridge", x: 0, z: 3, width: 5.4, length: 9.2, y: 1.25, axis: "z" }],
    gates: [],
    collectibles: [
      { id: "cn_c1", kind: "crystal", x: -6, z: 16, value: 4 },
      { id: "cn_c2", kind: "crystal", x: 6, z: 16, value: 4 },
      { id: "cn_c3", kind: "coin", x: 0, z: 11, value: 50 },
      { id: "cn_c4", kind: "crystal", x: 0, z: -6, value: 5 },
    ],
    chests: [
      {
        id: "cn_chest_nexus",
        x: -14,
        z: -16,
        rewardCoins: 260,
        rewardXp: 200,
        requiresChallenge: true,
        missionId: "nexus_sentence",
        labelKey: "ნექსუსის ვარსკვლავური საგანძური",
      },
    ],
    npcs: [
      {
        id: "npc_nexus_empress",
        nameKey: "ასტრალური მრჩეველი",
        roleKey: "ვარსკვლავური ნექსუსის არქიტექტორი",
        x: 6,
        z: 18,
        color: "#6d28d9",
        accentColor: "#fbbf24",
        greetingKa: "შენ მოაღწიე მეათე — უმაღლეს ვარსკვლავურ ნექსუსამდე! აჩვენე სრული ოსტატობა!",
        greetingEn: "You have reached the tenth realm — the Celestial Nexus! Unleash your full mastery!",
        greetingHe: "הגעת לעולם העשירי — נקסוס הכוכבים! שחרר את מלוא כוחך!",
        missionId: "nexus_hunt",
        mode: "word_hunt",
      },
    ],
    enemies: [
      { id: "cn_wisp_1", kind: "wisp", nameKey: "ნექსუსის სხივი", x: -11, z: 8, patrolRadius: 4.5, speed: 3.7, maxHp: 6, color: "#c084fc" },
      { id: "cn_wisp_2", kind: "wisp", nameKey: "ოქროს ლანდი", x: 11, z: -9, patrolRadius: 4.5, speed: 3.7, maxHp: 6, color: "#fbbf24" },
    ],
    boss: {
      id: "boss_nexus_emperor",
      kind: "star_guardian",
      nameKey: "ნექსუსის ასტრალური იმპერატორი",
      x: 0,
      z: -15,
      maxHp: 200,
      missionId: "nexus_boss",
      color: "#7c3aed",
      accentColor: "#fde047",
    },
    obstacles: [
      { id: "cn_cp1", kind: "crystal_pillar", x: -9, z: 12, radius: 1.3, height: 6.5 },
      { id: "cn_cp2", kind: "crystal_pillar", x: 9, z: 12, radius: 1.3, height: 6.5 },
      { id: "cn_tw1", kind: "castle_tower", x: -14, z: -18, radius: 1.5, height: 7.5 },
      { id: "cn_tw2", kind: "castle_tower", x: 14, z: -18, radius: 1.5, height: 7.5 },
    ],
    wordRunes: [
      {
        id: "wr_cn_1",
        x: -2.4,
        z: 17,
        difficulty: "easy",
        ka: "ოქრო",
        en: "gold",
        he: "זהב",
        hePointed: "זָהָב",
        phoneticKa: "გოულდ",
        phoneticEn: "okro",
        distractorsKa: ["ვერცხლი", "ხე", "მინა"],
        distractorsEn: ["silver", "wood", "glass"],
        distractorsHe: ["כסף", "עץ", "זכוכית"],
        rewardXp: 25,
        rewardCoins: 15,
        labelKey: "ოქროს რუნა",
      },
      {
        id: "wr_cn_2",
        x: 2.8,
        z: 10.5,
        difficulty: "easy",
        ka: "ტაძარი",
        en: "temple",
        he: "מקדש",
        hePointed: "מִקְדָּשׁ",
        phoneticKa: "თემფლ",
        phoneticEn: "t'adzari",
        distractorsKa: ["სახლი", "გემი", "ველოსიპედი"],
        distractorsEn: ["house", "ship", "bicycle"],
        distractorsHe: ["בית", "ספינה", "אופניים"],
        rewardXp: 25,
        rewardCoins: 15,
        labelKey: "ტაძრის რუნა",
      },
      {
        id: "wr_cn_3",
        x: 0,
        z: -3,
        difficulty: "medium",
        ka: "გალაქტიკა",
        en: "galaxy",
        he: "גלקסיה",
        hePointed: "גָּלַקְסְיָה",
        phoneticKa: "გელაქსი",
        phoneticEn: "galakt'ik'a",
        distractorsKa: ["ოკეანე", "კუნძული", "ბაღი"],
        distractorsEn: ["ocean", "island", "garden"],
        distractorsHe: ["אוקיינוס", "אי", "גן"],
        rewardXp: 45,
        rewardCoins: 24,
        labelKey: "გალაქტიკის რუნა",
      },
      {
        id: "wr_cn_4",
        x: 7.5,
        z: -10,
        difficulty: "medium",
        ka: "უსასრულობა",
        en: "infinity",
        he: "אינסוף",
        hePointed: "אֵינְסוֹף",
        phoneticKa: "ინფინითი",
        phoneticEn: "usasruloba",
        distractorsKa: ["დასასრული", "საზღვარი", "წუთი"],
        distractorsEn: ["ending", "border", "minute"],
        distractorsHe: ["סוף", "גבול", "דקה"],
        rewardXp: 48,
        rewardCoins: 26,
        labelKey: "უსასრულობის რუნა",
      },
      {
        id: "wr_cn_5",
        x: -8.5,
        z: -19,
        difficulty: "hard",
        ka: "ტრიუმფი",
        en: "triumph",
        he: "תהילה",
        hePointed: "תְּהִלָּה",
        phoneticKa: "თრაიამფ",
        phoneticEn: "t'riumpi",
        distractorsKa: ["მარცხი", "დაღლა", "ეჭვი"],
        distractorsEn: ["failure", "fatigue", "doubt"],
        distractorsHe: ["כישלון", "עייפות", "ספק"],
        rewardXp: 65,
        rewardCoins: 35,
        labelKey: "ტრიუმფის რუნა",
      },
      {
        id: "wr_cn_6",
        x: 0,
        z: -23.5,
        difficulty: "hard",
        ka: "ცოდნა",
        en: "knowledge",
        he: "דעת",
        hePointed: "דַּעַת",
        phoneticKa: "ნოლიჯ",
        phoneticEn: "tsodna",
        distractorsKa: ["სიბნელე", "დუმილი", "გაუგებრობა"],
        distractorsEn: ["darkness", "silence", "confusion"],
        distractorsHe: ["חושך", "שתיקה", "בלבול"],
        rewardXp: 75,
        rewardCoins: 45,
        labelKey: "ცოდნის გვირგვინის რუნა",
      },
    ],
  },
};

export function getIslandBlueprint(islandId: IslandId): Island3DBlueprint {
  return ISLAND_BLUEPRINTS[islandId] ?? ISLAND_BLUEPRINTS.welcome_island;
}

export function riverCutMeander(
  cut: { x: number; z: number; width: number; depth: number },
  x: number,
): { centerZ: number; halfDepth: number; xEdgeFade: number } {
  // Smooth natural S-curve meander tapering cleanly at bridge crossing near x=0
  const bridgeT = Math.max(0, Math.min(1, (Math.abs(x) - 1.5) / 4.2));
  const bridgeFade = bridgeT * bridgeT * (3 - 2 * bridgeT);
  const maxSwing = Math.min(2.65, cut.depth * 0.48);
  const swing =
    (Math.sin(x * 0.17 + cut.z * 0.15) * 0.78 +
      Math.sin(x * 0.31 - cut.z * 0.2) * 0.22) *
    maxSwing *
    bridgeFade;
  const widthWave =
    1.0 +
    (Math.sin(x * 0.24 + cut.z * 0.55) * 0.16 + Math.cos(x * 0.43 - cut.z * 0.3) * 0.09) *
      bridgeFade;
  const halfW = cut.width * 0.5;
  const dx = Math.abs(x - cut.x);
  // Upstream (-X) tapers smoothly into mossy mountain springhead rocks inside island rim;
  // downstream (+X) stays open toward the waterfall lip
  const xLocal = x - cut.x;
  let xEdgeFade = 1.0;
  if (xLocal < -halfW + 6.5) {
    const t = Math.max(0, Math.min(1, (xLocal - (-halfW + 1.5)) / 5.0));
    xEdgeFade = t * t * (3 - 2 * t);
  } else if (dx > halfW - 1.5) {
    const t = Math.max(0, Math.min(1, (halfW - dx) / 1.5));
    xEdgeFade = t * t * (3 - 2 * t);
  }
  return {
    centerZ: cut.z + swing,
    halfDepth: cut.depth * 0.5 * widthWave,
    xEdgeFade,
  };
}

/**
 * Analytical terrain & bridge height query used identically by 3D mesh vertex generation
 * and real-time player/enemy ground collision.
 */
export function groundHeightAt(
  islandId: IslandId,
  x: number,
  z: number,
  unlockedBridges: ReadonlySet<string> = new Set(),
): number {
  const bp = getIslandBlueprint(islandId);

  // Check active walkable bridges first (elevated above river cuts)
  for (const b of bp.bridges) {
    if (b.requiresUnlock && !unlockedBridges.has(b.id)) continue;
    const halfW = (b.axis === "z" ? b.width : b.length) * 0.52;
    const halfD = (b.axis === "z" ? b.length : b.width) * 0.52;
    if (Math.abs(x - b.x) <= halfW && Math.abs(z - b.z) <= halfD) {
      return b.y;
    }
  }

  let h = 0.45;
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter > bp.radius - 3.5) {
    const edgeT = Math.max(0, (distFromCenter - (bp.radius - 3.5)) / 3.5);
    h -= edgeT * 1.4;
  }

  for (const hill of bp.hills) {
    const d = Math.hypot(x - hill.x, z - hill.z);
    if (d < hill.radius) {
      const t = 1 - d / hill.radius;
      h = Math.max(h, 0.45 + hill.height * (t * t * (3 - 2 * t)));
    }
  }

  for (const plat of bp.plateaus) {
    const d = Math.hypot(x - plat.x, z - plat.z);
    if (d < plat.radius) {
      const rim = d > plat.radius - 2.0 ? 1 - (d - (plat.radius - 2.0)) / 2.0 : 1;
      h = Math.max(h, 0.45 + plat.height * rim);
    }
  }

  // Cave interior flattens smoothly so Lexi can walk inside
  if (bp.cave) {
    const dc = Math.hypot(x - bp.cave.x, z - bp.cave.z);
    if (dc < bp.cave.radius) {
      h = Math.min(h, 0.75);
    }
  }

  for (const cut of bp.riverCuts) {
    if (Math.abs(x - cut.x) <= cut.width * 0.5) {
      const { centerZ, halfDepth, xEdgeFade } = riverCutMeander(cut, x);
      const dz = Math.abs(z - centerZ);
      if (dz <= halfDepth) {
        const zNorm = 1 - dz / halfDepth;
        const t = Math.min(1, zNorm * 1.18);
        const smoothBank = t * t * (3 - 2 * t);
        h += cut.cut * smoothBank * xEdgeFade;
      }
    }
  }

  return h;
}
