// WordQuest 3D Fantasy Adventure: shared domain model, 10 floating islands, 30 missions,
// trilingual (Georgian / English / Hebrew) learning catalog, reward & achievement engine.
import { getStarterDeck } from "./starter-decks";
import type { Lang } from "./text";

export type GameModeId =
  | "word_hunt"
  | "listening"
  | "sentence_builder"
  | "memory"
  | "speaking"
  | "boss";

export type DifficultyTier = "easy" | "medium" | "hard";

export const ALL_ISLAND_IDS = [
  "welcome_island",
  "forest_of_words",
  "crystal_mountain",
  "ocean_of_listening",
  "sentence_castle",
  "dragons_challenge",
  "legendary_island",
  "emerald_sanctuary",
  "sky_citadel",
  "celestial_nexus",
] as const;

export type IslandId = (typeof ALL_ISLAND_IDS)[number];

export type LexiMood = "idle" | "walking" | "thinking" | "victory" | "celebration";

export type WordQuestVocabItem = {
  id: string;
  island: IslandId;
  difficulty: DifficultyTier;
  ka: string;
  en: string;
  he: string;
  hePointed: string;
  noteKa: string;
  noteEn: string;
  noteHe: string;
  emoji: string;
};

export type WordQuestSentenceItem = {
  id: string;
  island: IslandId;
  difficulty: DifficultyTier;
  ka: string;
  en: string;
  he: string;
  noteKa: string;
  noteEn: string;
  noteHe: string;
};

export type MissionDefinition = {
  id: string;
  islandId: IslandId;
  mode: GameModeId;
  difficulty: DifficultyTier;
  titleKey: string;
  subtitleKey: string;
  xpBase: number;
  coinsBase: number;
  questionCount: number;
  bossNameKey?: string;
  bossMaxHp?: number;
};

export type IslandDefinition = {
  id: IslandId;
  order: number;
  nameKey: string;
  loreKey: string;
  starsRequired: number;
  difficultyLabelKey: string;
  accentFrom: string;
  accentTo: string;
  glowColor: string;
  skyTint: string;
  rewardCoins: number;
  emblem: string;
  mapPos: { x: number; y: number };
  missions: MissionDefinition[];
};

export type AchievementDefinition = {
  id: string;
  titleKey: string;
  descKey: string;
  rewardCoins: number;
  icon: "compass" | "sparkles" | "headphones" | "castle" | "flame" | "crown" | "users" | "star";
};

export type DailyMissionSpec = {
  id: string;
  titleKey: string;
  target: number;
  rewardXp: number;
  rewardCoins: number;
  metric: "missions" | "correct" | "multiplayer" | "perfect";
};

export type PlayerGameProfile = {
  ownerId: string;
  displayName: string;
  avatarBadge: string;
  xp: number;
  coins: number;
  level: number;
  stars: number;
  streak: number;
  lastPlayedDate: string | null;
  dailyMissionsCompleted: number;
  totalCorrect: number;
  totalAnswered: number;
  bestCombo: number;
  bossesDefeated: number;
  selectedIsland: IslandId;
  dailyState: {
    date: string;
    missionsDone: number;
    correctDone: number;
    multiplayerDone: number;
    perfectDone: number;
    claimedIds: string[];
  };
};

export type MissionProgressRecord = {
  courseLang: Lang;
  islandId: IslandId;
  missionId: string;
  mode: GameModeId;
  stars: number;
  bestScore: number;
  attempts: number;
  completedAt: string | null;
};

export type UnlockedAchievementRecord = {
  achievementId: string;
  rewardCoins: number;
  unlockedAt: string;
};

export type LeaderboardEntry = {
  rank: number;
  displayName: string;
  avatarBadge: string;
  level: number;
  xp: number;
  stars: number;
  streak: number;
  isSelf: boolean;
};

// Public prompt structures (safe for client — multiplayer matches omit answer keys)
export type WordHuntQuestion = {
  id: string;
  prompt: string;
  speechText: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  emoji: string;
  difficulty?: DifficultyTier;
};

export type MemoryPairItem = {
  id: string;
  word: string;
  meaning: string;
  explanation: string;
  difficulty?: DifficultyTier;
};

export type SentenceTask = {
  id: string;
  meaningPrompt: string;
  targetSentence: string;
  tokens: string[];
  shuffledTokens: string[];
  explanation: string;
  difficulty?: DifficultyTier;
};

export type SpeakingTask = {
  id: string;
  targetText: string;
  speechText: string;
  translationHint: string;
  explanation: string;
};

export type MultiplayerPublicQuestion = {
  index: number;
  id: string;
  prompt: string;
  speechText: string;
  options: string[];
  emoji: string;
};

export type MultiplayerAnswerFeedback = {
  questionIndex: number;
  isCorrect: boolean;
  correctChoice: string;
  explanation: string;
  pointsAwarded: number;
};

// ---- 10 Floating Islands Catalog ----

export const WORDQUEST_ISLANDS: IslandDefinition[] = [
  {
    id: "welcome_island",
    order: 1,
    nameKey: "მისალმების კუნძული",
    loreKey: "პირველი მცურავი პორტი ოქროს ღრუბლებში, სადაც ლექსი შენს თავგადასავალს იწყებს.",
    starsRequired: 0,
    difficultyLabelKey: "დამწყები · A1",
    accentFrom: "#f59e0b",
    accentTo: "#ea580c",
    glowColor: "rgba(245, 158, 11, 0.42)",
    skyTint: "#1e293b",
    rewardCoins: 40,
    emblem: "🌅",
    mapPos: { x: 10, y: 78 },
    missions: [
      {
        id: "welcome_hunt",
        islandId: "welcome_island",
        mode: "word_hunt",
        difficulty: "easy",
        titleKey: "პირველი სიტყვების ნადირობა",
        subtitleKey: "აირჩიე სწორი თარგმანი ოთხი ვარიანტიდან",
        xpBase: 35,
        coinsBase: 15,
        questionCount: 5,
      },
      {
        id: "welcome_memory",
        islandId: "welcome_island",
        mode: "memory",
        difficulty: "easy",
        titleKey: "მზის კარტების მეხსიერება",
        subtitleKey: "დააწყვილე სიტყვები და თარგმანები მინიმალურ სვლებში",
        xpBase: 40,
        coinsBase: 18,
        questionCount: 4,
      },
      {
        id: "welcome_listen",
        islandId: "welcome_island",
        mode: "listening",
        difficulty: "easy",
        titleKey: "პორტის ხმები",
        subtitleKey: "მოუსმინე სიტყვას და იპოვე სწორი ბარათი",
        xpBase: 40,
        coinsBase: 20,
        questionCount: 5,
      },
    ],
  },
  {
    id: "forest_of_words",
    order: 2,
    nameKey: "სიტყვების ტყე",
    loreKey: "ზურმუხტისფერი მოძრავი ხეები და მანათობელი სოკოები ყოველდღიურ ლექსიკას მალავენ.",
    starsRequired: 2,
    difficultyLabelKey: "საბაზისო · A1+",
    accentFrom: "#10b981",
    accentTo: "#047857",
    glowColor: "rgba(16, 185, 129, 0.40)",
    skyTint: "#064e3b",
    rewardCoins: 60,
    emblem: "🌲",
    mapPos: { x: 24, y: 54 },
    missions: [
      {
        id: "forest_hunt",
        islandId: "forest_of_words",
        mode: "word_hunt",
        difficulty: "easy",
        titleKey: "ტყის საგანძური",
        subtitleKey: "ბუნებისა და ყოველდღიურობის სიტყვები",
        xpBase: 45,
        coinsBase: 20,
        questionCount: 6,
      },
      {
        id: "forest_memory",
        islandId: "forest_of_words",
        mode: "memory",
        difficulty: "medium",
        titleKey: "ფოთლების წყვილები",
        subtitleKey: "გახსენი ჯადოსნური წყვილები დროზე",
        xpBase: 50,
        coinsBase: 22,
        questionCount: 6,
      },
      {
        id: "forest_speak",
        islandId: "forest_of_words",
        mode: "speaking",
        difficulty: "easy",
        titleKey: "ტყის ექო",
        subtitleKey: "წარმოთქვი სიტყვა სუფთად ლექსისთან ერთად",
        xpBase: 55,
        coinsBase: 25,
        questionCount: 4,
      },
    ],
  },
  {
    id: "crystal_mountain",
    order: 3,
    nameKey: "კრისტალების მთა",
    loreKey: "მანათობელი ლაჟვარდოვანი მწვერვალები, სადაც თვისებები და აღწერები კრისტალდებიან.",
    starsRequired: 5,
    difficultyLabelKey: "საშუალო · A2",
    accentFrom: "#38bdf8",
    accentTo: "#2563eb",
    glowColor: "rgba(56, 189, 248, 0.44)",
    skyTint: "#0c4a6e",
    rewardCoins: 80,
    emblem: "💎",
    mapPos: { x: 38, y: 78 },
    missions: [
      {
        id: "crystal_hunt",
        islandId: "crystal_mountain",
        mode: "word_hunt",
        difficulty: "medium",
        titleKey: "მთის პრიზმები",
        subtitleKey: "ზედსართავები და მნიშვნელოვანი ცნებები",
        xpBase: 55,
        coinsBase: 25,
        questionCount: 6,
      },
      {
        id: "crystal_sentence",
        islandId: "crystal_mountain",
        mode: "sentence_builder",
        difficulty: "medium",
        titleKey: "კრისტალის ხიდი",
        subtitleKey: "ააწყვე გამართული წინადადებები სიტყვებისგან",
        xpBase: 60,
        coinsBase: 28,
        questionCount: 4,
      },
      {
        id: "crystal_boss",
        islandId: "crystal_mountain",
        mode: "boss",
        difficulty: "medium",
        titleKey: "მთის გოლემის გამოცდა",
        subtitleKey: "დაამარცხე კრისტალის გოლემი სწორი პასუხებით",
        xpBase: 85,
        coinsBase: 45,
        questionCount: 6,
        bossNameKey: "კრისტალის გოლემი",
        bossMaxHp: 100,
      },
    ],
  },
  {
    id: "ocean_of_listening",
    order: 4,
    nameKey: "მოსმენის ოკეანე",
    loreKey: "ცაში დაკიდებული ლურჯი ჩანჩქერები, სადაც თითოეული ტალღა მელოდიურ სიტყვას ატარებს.",
    starsRequired: 9,
    difficultyLabelKey: "საშუალო+ · A2+",
    accentFrom: "#06b6d4",
    accentTo: "#0284c7",
    glowColor: "rgba(6, 182, 212, 0.44)",
    skyTint: "#164e63",
    rewardCoins: 100,
    emblem: "🌊",
    mapPos: { x: 52, y: 54 },
    missions: [
      {
        id: "ocean_listen",
        islandId: "ocean_of_listening",
        mode: "listening",
        difficulty: "medium",
        titleKey: "ტალღების ჩურჩული",
        subtitleKey: "ამოიცანი წარმოთქმული სიტყვები სწრაფად",
        xpBase: 65,
        coinsBase: 30,
        questionCount: 6,
      },
      {
        id: "ocean_speak",
        islandId: "ocean_of_listening",
        mode: "speaking",
        difficulty: "medium",
        titleKey: "სირენას სიმღერა",
        subtitleKey: "გაიმეორე ფრაზები ზუსტი ინტონაციით",
        xpBase: 70,
        coinsBase: 32,
        questionCount: 5,
      },
      {
        id: "ocean_memory",
        islandId: "ocean_of_listening",
        mode: "memory",
        difficulty: "medium",
        titleKey: "მარგალიტის წყვილები",
        subtitleKey: "სწრაფი მეხსიერების ტური ოკეანის ფსკერზე",
        xpBase: 65,
        coinsBase: 30,
        questionCount: 6,
      },
    ],
  },
  {
    id: "sentence_castle",
    order: 5,
    nameKey: "წინადადების ციხესიმაგრე",
    loreKey: "მოოქროვილი კოშკები, სადაც ცალკეული სიტყვები ცოცხალ წინადადებებად იკვრება.",
    starsRequired: 13,
    difficultyLabelKey: "მაღალი · B1",
    accentFrom: "#a855f7",
    accentTo: "#6366f1",
    glowColor: "rgba(168, 85, 247, 0.40)",
    skyTint: "#3b0764",
    rewardCoins: 120,
    emblem: "🏰",
    mapPos: { x: 20, y: 25 },
    missions: [
      {
        id: "castle_builder",
        islandId: "sentence_castle",
        mode: "sentence_builder",
        difficulty: "hard",
        titleKey: "სამეფო არქიტექტორი",
        subtitleKey: "ააწყვე რთული წინადადებები სიტყვების გადაადგილებით",
        xpBase: 80,
        coinsBase: 36,
        questionCount: 5,
      },
      {
        id: "castle_hunt",
        islandId: "sentence_castle",
        mode: "word_hunt",
        difficulty: "hard",
        titleKey: "ციხის ბიბლიოთეკა",
        subtitleKey: "ზუსტი მნიშვნელობები მაღალი სირთულით",
        xpBase: 75,
        coinsBase: 35,
        questionCount: 7,
      },
      {
        id: "castle_speak",
        islandId: "sentence_castle",
        mode: "speaking",
        difficulty: "hard",
        titleKey: "სამეფო დეკლარაცია",
        subtitleKey: "წარმოთქვი სრული წინადადებები შეუცდომლად",
        xpBase: 85,
        coinsBase: 40,
        questionCount: 5,
      },
    ],
  },
  {
    id: "dragons_challenge",
    order: 6,
    nameKey: "დრაკონის გამოწვევა",
    loreKey: "ცეცხლოვანი კრატერი ცაში — დრაკონ იგნისთან ცოდნით შერკინების ადგილი.",
    starsRequired: 18,
    difficultyLabelKey: "რთული · B1+",
    accentFrom: "#ef4444",
    accentTo: "#b91c1c",
    glowColor: "rgba(239, 68, 68, 0.45)",
    skyTint: "#450a0a",
    rewardCoins: 160,
    emblem: "🐉",
    mapPos: { x: 46, y: 24 },
    missions: [
      {
        id: "dragon_listen",
        islandId: "dragons_challenge",
        mode: "listening",
        difficulty: "hard",
        titleKey: "ცეცხლოვანი აკუსტიკა",
        subtitleKey: "სწრაფი მოსმენა დრაკონის გამოქვაბულში",
        xpBase: 90,
        coinsBase: 42,
        questionCount: 7,
      },
      {
        id: "dragon_builder",
        islandId: "dragons_challenge",
        mode: "sentence_builder",
        difficulty: "hard",
        titleKey: "დრაკონის ფარი",
        subtitleKey: "შეკარი ფრაზები შეცდომის გარეშე",
        xpBase: 95,
        coinsBase: 45,
        questionCount: 5,
      },
      {
        id: "dragon_boss",
        islandId: "dragons_challenge",
        mode: "boss",
        difficulty: "hard",
        titleKey: "დრაკონ იგნისთან ბრძოლა",
        subtitleKey: "გაანადგურე ცეცხლოვანი დრაკონის ფარი ზუსტი თარგმანებით!",
        xpBase: 140,
        coinsBase: 75,
        questionCount: 8,
        bossNameKey: "ცეცხლოვანი დრაკონი იგნისი",
        bossMaxHp: 120,
      },
    ],
  },
  {
    id: "legendary_island",
    order: 7,
    nameKey: "ლეგენდარული კუნძული",
    loreKey: "ვარსკვლავებით გვირგვინოსანი უმაღლესი კუნძული, სადაც ენის ოსტატები იკრიბებიან.",
    starsRequired: 22,
    difficultyLabelKey: "ოსტატი · B2",
    accentFrom: "#eab308",
    accentTo: "#ca8a04",
    glowColor: "rgba(234, 179, 8, 0.50)",
    skyTint: "#1e1b4b",
    rewardCoins: 240,
    emblem: "👑",
    mapPos: { x: 68, y: 76 },
    missions: [
      {
        id: "legend_hunt",
        islandId: "legendary_island",
        mode: "word_hunt",
        difficulty: "hard",
        titleKey: "ოქროს ლექსიკონი",
        subtitleKey: "ყველა კუნძულის საუკეთესო სიტყვების ნაკრები",
        xpBase: 110,
        coinsBase: 55,
        questionCount: 8,
      },
      {
        id: "legend_memory",
        islandId: "legendary_island",
        mode: "memory",
        difficulty: "hard",
        titleKey: "ასტრალური მატრიცა",
        subtitleKey: "ოსტატური წყვილების სწრაფი გამოცდა",
        xpBase: 110,
        coinsBase: 55,
        questionCount: 6,
      },
      {
        id: "legend_boss",
        islandId: "legendary_island",
        mode: "boss",
        difficulty: "hard",
        titleKey: "დიდი მცველის ფინალი",
        subtitleKey: "WordQuest-ის მთავარი მცველის დამარცხება",
        xpBase: 180,
        coinsBase: 110,
        questionCount: 10,
        bossNameKey: "ვარსკვლავეთის დიდი მცველი",
        bossMaxHp: 150,
      },
    ],
  },
  {
    id: "emerald_sanctuary",
    order: 8,
    nameKey: "ლაჟვარდოვანი ლაგუნა",
    loreKey: "ცაში დაკიდებული ფირუზისფერი ლაგუნა ჩანჩქერებით და ქარვისფერი ხეებით.",
    starsRequired: 24,
    difficultyLabelKey: "ოსტატი+ · B2+",
    accentFrom: "#14b8a6",
    accentTo: "#0369a1",
    glowColor: "rgba(20, 184, 166, 0.48)",
    skyTint: "#0f3d56",
    rewardCoins: 280,
    emblem: "🏝️",
    mapPos: { x: 84, y: 56 },
    missions: [
      {
        id: "sanctuary_hunt",
        islandId: "emerald_sanctuary",
        mode: "word_hunt",
        difficulty: "hard",
        titleKey: "ლაგუნის მარგალიტები",
        subtitleKey: "ზუსტი აკადემიური და ბუნების ტერმინები",
        xpBase: 125,
        coinsBase: 60,
        questionCount: 8,
      },
      {
        id: "sanctuary_listen",
        islandId: "emerald_sanctuary",
        mode: "listening",
        difficulty: "hard",
        titleKey: "ჩანჩქერის სიმფონია",
        subtitleKey: "მოუსმინე რთულ სიტყვებს და ამოიცანი შეუცდომლად",
        xpBase: 130,
        coinsBase: 65,
        questionCount: 7,
      },
      {
        id: "sanctuary_speak",
        islandId: "emerald_sanctuary",
        mode: "speaking",
        difficulty: "hard",
        titleKey: "მცველის ფიცი",
        subtitleKey: "სუფთა გამოთქმა და თავისუფალი მეტყველება",
        xpBase: 140,
        coinsBase: 70,
        questionCount: 6,
      },
    ],
  },
  {
    id: "sky_citadel",
    order: 9,
    nameKey: "ღრუბლების ციტადელი",
    loreKey: "უძველესი ქვის ციტადელი ღრუბლებს ზემოთ, სადაც ბრძენთა გვირგვინები ინახება.",
    starsRequired: 26,
    difficultyLabelKey: "ექსპერტი · C1",
    accentFrom: "#64748b",
    accentTo: "#f59e0b",
    glowColor: "rgba(245, 158, 11, 0.48)",
    skyTint: "#1e293b",
    rewardCoins: 320,
    emblem: "⛩️",
    mapPos: { x: 70, y: 26 },
    missions: [
      {
        id: "citadel_builder",
        islandId: "sky_citadel",
        mode: "sentence_builder",
        difficulty: "hard",
        titleKey: "ციტადელის კოდექსი",
        subtitleKey: "ააწყვე მაღალი დონის წინადადებები შეცდომის გარეშე",
        xpBase: 145,
        coinsBase: 75,
        questionCount: 6,
      },
      {
        id: "citadel_memory",
        islandId: "sky_citadel",
        mode: "memory",
        difficulty: "hard",
        titleKey: "სამეფო არქივი",
        subtitleKey: "რთული ცნებების და ფრაზების სწრაფი დაწყვილება",
        xpBase: 150,
        coinsBase: 78,
        questionCount: 6,
      },
      {
        id: "citadel_boss",
        islandId: "sky_citadel",
        mode: "boss",
        difficulty: "hard",
        titleKey: "ციტადელის ტიტანი",
        subtitleKey: "დაამარცხე უძველესი ქვის მცველი ცოდნის ძალით",
        xpBase: 200,
        coinsBase: 120,
        questionCount: 10,
        bossNameKey: "ციტადელის ქვის ტიტანი",
        bossMaxHp: 170,
      },
    ],
  },
  {
    id: "celestial_nexus",
    order: 10,
    nameKey: "ვარსკვლავური ნექსუსი",
    loreKey: "კოსმოსური გალაქტიკის გული, სადაც ოქროს ხიდები ცოდნის ყველა ენას აერთიანებს.",
    starsRequired: 28,
    difficultyLabelKey: "გრანდ-ოსტატი · C1+",
    accentFrom: "#c084fc",
    accentTo: "#eab308",
    glowColor: "rgba(192, 132, 252, 0.55)",
    skyTint: "#1e1b4b",
    rewardCoins: 420,
    emblem: "🌌",
    mapPos: { x: 90, y: 20 },
    missions: [
      {
        id: "nexus_hunt",
        islandId: "celestial_nexus",
        mode: "word_hunt",
        difficulty: "hard",
        titleKey: "გალაქტიკის ლექსიკა",
        subtitleKey: "ყველაზე ღრმა სიტყვებისა და მეტაფორების ნადირობა",
        xpBase: 160,
        coinsBase: 85,
        questionCount: 8,
      },
      {
        id: "nexus_sentence",
        islandId: "celestial_nexus",
        mode: "sentence_builder",
        difficulty: "hard",
        titleKey: "სინათლის გზავნილი",
        subtitleKey: "ააწყვე ფილოსოფიური და ოსტატური წინადადებები",
        xpBase: 170,
        coinsBase: 90,
        questionCount: 6,
      },
      {
        id: "nexus_boss",
        islandId: "celestial_nexus",
        mode: "boss",
        difficulty: "hard",
        titleKey: "ნექსუსის კოსმოსური ფინალი",
        subtitleKey: "დაამარცხე ასტრალური იმპერატორი და მოიპოვე სრული ტრიუმფი",
        xpBase: 250,
        coinsBase: 160,
        questionCount: 10,
        bossNameKey: "ნექსუსის ასტრალური იმპერატორი",
        bossMaxHp: 200,
      },
    ],
  },
];

// ---- Curated Trilingual Vocabulary & Sentences (Georgian / English / Hebrew) ----

const EXTRA_VOCAB: WordQuestVocabItem[] = [
  { id: "wq_sky", island: "welcome_island", difficulty: "easy", ka: "ცა", en: "sky", he: "שמיים", hePointed: "שָׁמַיִם", noteKa: "ზედა სივრცე ღრუბლებით", noteEn: "The space above the earth with clouds", noteHe: "המרחב שמעל הארץ עם העננים", emoji: "🌤️" },
  { id: "wq_star", island: "welcome_island", difficulty: "easy", ka: "ვარსკვლავი", en: "star", he: "כוכב", hePointed: "כּוֹכָב", noteKa: "მანათობელი ციური სხეული", noteEn: "A bright point of light in the night sky", noteHe: "גרם שמיים מאיר בלילה", emoji: "⭐" },
  { id: "wq_smile", island: "welcome_island", difficulty: "easy", ka: "ღიმილი", en: "smile", he: "חיוך", hePointed: "חִיּוּךְ", noteKa: "სიხარულის გამომხატველი სახის მოძრაობა", noteEn: "Happy expression on your face", noteHe: "הבעת פנים שמחה", emoji: "😊" },
  { id: "wq_river", island: "forest_of_words", difficulty: "easy", ka: "მდინარე", en: "river", he: "נהר", hePointed: "נָהָר", noteKa: "წყლის დიდი ბუნებრივი დინება", noteEn: "A large flowing stream of water", noteHe: "זרם מים טבעי גדול", emoji: "🏞️" },
  { id: "wq_forest", island: "forest_of_words", difficulty: "easy", ka: "ტყე", en: "forest", he: "יער", hePointed: "יַעַר", noteKa: "ხეებით სავსე დიდი სივრცე", noteEn: "A large area filled with trees", noteHe: "שטח גדול מלא בעצים", emoji: "🌲" },
  { id: "wq_bird", island: "forest_of_words", difficulty: "easy", ka: "ჩიტი", en: "bird", he: "ציפור", hePointed: "צִפּוֹר", noteKa: "ფრთიანი მფრინავი არსება", noteEn: "A feathered animal that flies", noteHe: "בעל חיים מכונף שעף", emoji: "🐦" },
  { id: "wq_flower", island: "forest_of_words", difficulty: "medium", ka: "ყვავილი", en: "flower", he: "פרח", hePointed: "פֶּרַח", noteKa: "მცენარის ფერადი ნაწილი", noteEn: "The colorful blooming part of a plant", noteHe: "החלק הצבעוני והפורח בצמח", emoji: "🌸" },
  { id: "wq_mountain", island: "crystal_mountain", difficulty: "medium", ka: "მთა", en: "mountain", he: "הר", hePointed: "הַר", noteKa: "მაღალი ბუნებრივი ამაღლება", noteEn: "A very high natural peak", noteHe: "פסגה טבעית גבוהה מאוד", emoji: "⛰️" },
  { id: "wq_crystal", island: "crystal_mountain", difficulty: "medium", ka: "კრისტალი", en: "crystal", he: "גביש", hePointed: "גָּבִישׁ", noteKa: "გამჭვირვალე მინერალი", noteEn: "A clear glowing mineral structure", noteHe: "מינרל שקוף ומבריק", emoji: "💎" },
  { id: "wq_strong", island: "crystal_mountain", difficulty: "medium", ka: "ძლიერი", en: "strong", he: "חזק", hePointed: "חָזָק", noteKa: "დიდი ძალის მქონე", noteEn: "Having great power or strength", noteHe: "בעל עוצמה וכוח רב", emoji: "💪" },
  { id: "wq_bright", island: "crystal_mountain", difficulty: "medium", ka: "ნათელი", en: "bright", he: "בהיר", hePointed: "בָּהִיר", noteKa: "ბევრი სინათლის მქონე", noteEn: "Shining with clear light", noteHe: "מלא אור וזוהר", emoji: "✨" },
  { id: "wq_wave", island: "ocean_of_listening", difficulty: "medium", ka: "ტალღა", en: "wave", he: "גל", hePointed: "גַּל", noteKa: "ზღვის წყლის მოძრაობა", noteEn: "Moving ridge of water on the ocean", noteHe: "תנועה של מים בים", emoji: "🌊" },
  { id: "wq_music", island: "ocean_of_listening", difficulty: "medium", ka: "მუსიკა", en: "music", he: "מוזיקה", hePointed: "מוּזִיקָה", noteKa: "ბგერების ჰარმონიული ხელოვნება", noteEn: "Artful arrangement of sounds and melody", noteHe: "אמנות הצלילים והמנגינה", emoji: "🎵" },
  { id: "wq_voice", island: "ocean_of_listening", difficulty: "medium", ka: "ხმა", en: "voice", he: "קול", hePointed: "קוֹל", noteKa: "საუბრის ან სიმღერის ბგერა", noteEn: "Sound produced when speaking or singing", noteHe: "הצליל שנוצר בדיבור או בשירה", emoji: "🗣️" },
  { id: "wq_island", island: "ocean_of_listening", difficulty: "hard", ka: "კუნძული", en: "island", he: "אי", hePointed: "אִי", noteKa: "წყლით გარშემორტყმული ხმელეთი", noteEn: "Land surrounded completely by water", noteHe: "יבשה המוקפת במים", emoji: "🏝️" },
  { id: "wq_castle", island: "sentence_castle", difficulty: "hard", ka: "ციხესიმაგრე", en: "castle", he: "טירה", hePointed: "טִירָה", noteKa: "კოშკებიანი ძველი ნაგებობა", noteEn: "A fortified historic stone palace", noteHe: "מבנה אבן עתיק עם מגדלים", emoji: "🏰" },
  { id: "wq_bridge", island: "sentence_castle", difficulty: "hard", ka: "ხიდი", en: "bridge", he: "גשר", hePointed: "גֶּשֶׁר", noteKa: "ნაგებობა ორ ნაპირს შორის", noteEn: "Structure crossing over water or a valley", noteHe: "מבנה המחבר בין שני צדדים", emoji: "🌉" },
  { id: "wq_story", island: "sentence_castle", difficulty: "hard", ka: "ისტორია", en: "story", he: "סיפור", hePointed: "סִפּוּר", noteKa: "ამბავი ან თხრობა", noteEn: "A narrative of real or imagined events", noteHe: "תיאור של אירועים ומאורעות", emoji: "📖" },
  { id: "wq_fire", island: "dragons_challenge", difficulty: "hard", ka: "ცეცხლი", en: "fire", he: "אש", hePointed: "אֵשׁ", noteKa: "ალი და სითბო", noteEn: "Bright flames producing heat and light", noteHe: "להבה המפיצה חום ואור", emoji: "🔥" },
  { id: "wq_courage", island: "dragons_challenge", difficulty: "hard", ka: "სიმამაცე", en: "courage", he: "אומץ", hePointed: "אֹמֶץ", noteKa: "შიშის დაძლევის ძალა", noteEn: "Strength to face difficulty without fear", noteHe: "כוח להתמודד עם אתגרים ללא פחד", emoji: "🛡️" },
  { id: "wq_victory", island: "dragons_challenge", difficulty: "hard", ka: "გამარჯვება", en: "victory", he: "ניצחון", hePointed: "נִצָּחוֹן", noteKa: "შეჯიბრში ან ბრძოლაში მოგება", noteEn: "Success in overcoming a great challenge", noteHe: "הצלחה בהתגברות על אתגר גדול", emoji: "🏆" },
  { id: "wq_wisdom", island: "legendary_island", difficulty: "hard", ka: "სიბრძნე", en: "wisdom", he: "חוכמה", hePointed: "חָכְמָה", noteKa: "ღრმა ცოდნა და განსჯა", noteEn: "Deep knowledge and good judgment", noteHe: "ידע עמוק והבנה נכונה", emoji: "🦉" },
  { id: "wq_treasure", island: "legendary_island", difficulty: "hard", ka: "საგანძური", en: "treasure", he: "אוצר", hePointed: "אוֹצָר", noteKa: "ძვირფასი ნივთების კოლექცია", noteEn: "Valuable hidden collection of jewels or wisdom", noteHe: "אוסף יקר ערך", emoji: "🪙" },
  { id: "wq_crown", island: "legendary_island", difficulty: "hard", ka: "გვირგვინი", en: "crown", he: "כתר", hePointed: "כֶּתֶר", noteKa: "სამეფო თავსაბურავი", noteEn: "Royal golden headpiece of honor", noteHe: "עטרה מלכותית של כבוד", emoji: "👑" },
  { id: "wq_lagoon", island: "emerald_sanctuary", difficulty: "hard", ka: "ლაგუნა", en: "lagoon", he: "לגונה", hePointed: "לָגוּנָה", noteKa: "წყნარი ფირუზისფერი ყურე", noteEn: "Calm shallow stretch of turquoise water", noteHe: "לשון ים רגועה בצבע טורקיז", emoji: "🏝️" },
  { id: "wq_waterfall", island: "emerald_sanctuary", difficulty: "hard", ka: "ჩანჩქერი", en: "waterfall", he: "מפל", hePointed: "מַפָּל", noteKa: "მაღლიდან ვარდნილი წყლის ნაკადი", noteEn: "A cascade of water falling from height", noteHe: "זרם מים הנופל מגובה רב", emoji: "💦" },
  { id: "wq_harmony", island: "emerald_sanctuary", difficulty: "hard", ka: "ჰარმონია", en: "harmony", he: "הרמוניה", hePointed: "הַרְמוֹנְיָה", noteKa: "სრული თანხმობა და წონასწორობა", noteEn: "Peaceful balance and agreement", noteHe: "איזון שליו והתאמה מושלמת", emoji: "🌿" },
  { id: "wq_fortress", island: "sky_citadel", difficulty: "hard", ka: "ციტადელი", en: "citadel", he: "מצודה", hePointed: "מְצוּדָה", noteKa: "მთის მწვერვალზე აგებული მთავარი სიმაგრე", noteEn: "A fortress commanding a high mountain ridge", noteHe: "מבצר איתן בראש ההר", emoji: "⛩️" },
  { id: "wq_honor", island: "sky_citadel", difficulty: "hard", ka: "ღირსება", en: "honor", he: "כבוד", hePointed: "כָּבוֹד", noteKa: "პატიოსნება და მაღალი პრინციპები", noteEn: "Nobility of mind and integrity", noteHe: "הדרת כבוד ויושרה פנימית", emoji: "🎖️" },
  { id: "wq_destiny", island: "sky_citadel", difficulty: "hard", ka: "ბედისწერა", en: "destiny", he: "גורל", hePointed: "גּוֹרָל", noteKa: "გზა, რომელსაც არჩევანი და გამბედაობა ქმნის", noteEn: "The path shaped by great courage and choice", noteHe: "הדרך שנבנית מתוך אומץ ובחירה", emoji: "🧭" },
  { id: "wq_galaxy", island: "celestial_nexus", difficulty: "hard", ka: "გალაქტიკა", en: "galaxy", he: "גלקסיה", hePointed: "גָּלַקְסְיָה", noteKa: "ვარსკვლავებისა და პლანეტების უზარმაზარი სისტემა", noteEn: "A vast system of billions of glowing stars", noteHe: "מערכת אדירה של כוכבים זוהרים", emoji: "🌌" },
  { id: "wq_infinity", island: "celestial_nexus", difficulty: "hard", ka: "უსასრულობა", en: "infinity", he: "אינסוף", hePointed: "אֵינְסוֹף", noteKa: "საზღვრების არმქონე სივრცე და ცოდნა", noteEn: "Boundless space or endless possibility", noteHe: "מרחב ואפשרויות ללא גבול", emoji: "♾️" },
  { id: "wq_triumph", island: "celestial_nexus", difficulty: "hard", ka: "ტრიუმფი", en: "triumph", he: "תהילה", hePointed: "תְּהִלָּה", noteKa: "დიადი და დამსახურებული გამარჯვება", noteEn: "A great and celebrated victory", noteHe: "ניצחון אדיר ומפואר", emoji: "🌠" },
  { id: "wq_sun", island: "welcome_island", difficulty: "easy", ka: "მზე", en: "sun", he: "שמש", hePointed: "שֶׁמֶשׁ", noteKa: "დღის მანათობელი ვარსკვლავი", noteEn: "The bright star shining by day", noteHe: "הכוכב המאיר בשמי היום", emoji: "☀️" },
  { id: "wq_moon", island: "welcome_island", difficulty: "easy", ka: "მთვარე", en: "moon", he: "ירח", hePointed: "יָרֵחַ", noteKa: "ღამის ციური თანამგზავრი", noteEn: "Earth's glowing companion at night", noteHe: "הירח המאיר בלילה", emoji: "🌙" },
  { id: "wq_wind", island: "welcome_island", difficulty: "easy", ka: "ქარი", en: "wind", he: "רוח", hePointed: "רוּחַ", noteKa: "ჰაერის მოძრავი ნაკადი", noteEn: "Moving stream of fresh air", noteHe: "תנועה של אוויר בטבע", emoji: "💨" },
  { id: "wq_cloud", island: "welcome_island", difficulty: "easy", ka: "ღრუბელი", en: "cloud", he: "ענן", hePointed: "עָנָן", noteKa: "ცაზე მოცურავე თეთრი მასა", noteEn: "Floating white vapor high in the sky", noteHe: "ענן לבן שמרחף בשמיים", emoji: "☁️" },
  { id: "wq_leaf", island: "forest_of_words", difficulty: "easy", ka: "ფოთოლი", en: "leaf", he: "עלה", hePointed: "עָלֶה", noteKa: "ხის მწვანე ტოტის ნაწილი", noteEn: "Green blade growing on a tree branch", noteHe: "חלק ירוק שצומח על ענף", emoji: "🍃" },
  { id: "wq_fox", island: "forest_of_words", difficulty: "easy", ka: "მელა", en: "fox", he: "שועל", hePointed: "שׁוּעָל", noteKa: "ჭკვიანი ტყის ცხოველი ფუმფულა კუდით", noteEn: "Clever woodland animal with a bushy tail", noteHe: "חיית יער חכמה עם זנב פרוותי", emoji: "🦊" },
  { id: "wq_lantern", island: "forest_of_words", difficulty: "medium", ka: "ფარანი", en: "lantern", he: "פנס", hePointed: "פָּנָס", noteKa: "გზის გასანათებელი სანათი", noteEn: "Portable lamp lighting up a dark path", noteHe: "כלי אור המאיר את הדרך", emoji: "🏮" },
  { id: "wq_echo", island: "crystal_mountain", difficulty: "medium", ka: "ექო", en: "echo", he: "הד", hePointed: "הֵד", noteKa: "კლდეებიდან დაბრუნებული ხმა", noteEn: "A sound bouncing back off mountain walls", noteHe: "קול החוזר מההרים", emoji: "🔊" },
  { id: "wq_summit", island: "crystal_mountain", difficulty: "medium", ka: "მწვერვალი", en: "summit", he: "פסגה", hePointed: "פִּסְגָּה", noteKa: "მთის ყველაზე მაღალი წერტილი", noteEn: "The highest peak of a tall mountain", noteHe: "הנקודה הגבוהה ביותר בהר", emoji: "🏔️" },
  { id: "wq_compass", island: "ocean_of_listening", difficulty: "medium", ka: "კომპასი", en: "compass", he: "מצפן", hePointed: "מַצְפֵּן", noteKa: "ჩრდილოეთის მაჩვენებელი ხელსაწყო", noteEn: "Instrument showing directions for travelers", noteHe: "מכשיר ניווט המצביע על הצפון", emoji: "🧭" },
  { id: "wq_horizon", island: "ocean_of_listening", difficulty: "medium", ka: "ჰორიზონტი", en: "horizon", he: "אופק", hePointed: "אֹפֶק", noteKa: "ხაზი, სადაც ცა და ზღვა ხვდება ერთმანეთს", noteEn: "The distant line where sky meets sea", noteHe: "הקו הרחוק שבו השמיים פוגשים את הים", emoji: "🌅" },
  { id: "wq_melody", island: "ocean_of_listening", difficulty: "medium", ka: "მელოდია", en: "melody", he: "מנגינה", hePointed: "מַנְגִּינָה", noteKa: "სასიამოვნო მუსიკალური ხაზი", noteEn: "A sweet sequence of musical notes", noteHe: "רצף נעים של צלילים", emoji: "🎶" },
  { id: "wq_scroll", island: "sentence_castle", difficulty: "medium", ka: "გრაგნილი", en: "scroll", he: "מגילה", hePointed: "מְגִלָּה", noteKa: "უძველესი ხელნაწერი ქაღალდი", noteEn: "An ancient rolled parchment with writing", noteHe: "קלף עתיק ומגולגל עם כתבים", emoji: "📜" },
  { id: "wq_shield", island: "dragons_challenge", difficulty: "medium", ka: "ფარი", en: "shield", he: "מגן", hePointed: "מָגֵן", noteKa: "დამცავი იარაღი ბრძოლაში", noteEn: "Protective armor carried for defense", noteHe: "ציוד הגנה מפני פגיעה", emoji: "🛡️" },
  { id: "wq_flame", island: "dragons_challenge", difficulty: "medium", ka: "ალი", en: "flame", he: "להבה", hePointed: "לֶהָבָה", noteKa: "ცეცხლის მანათობელი ენა", noteEn: "Glowing tongue of fire", noteHe: "לשון אש בוערת ומאירה", emoji: "🕯️" },
  { id: "wq_constellation", island: "celestial_nexus", difficulty: "hard", ka: "თანავარსკვლავედი", en: "constellation", he: "קבוצת כוכבים", hePointed: "קְבוּצַת כּוֹכָבִים", noteKa: "ცაზე გამოსახული ვარსკვლავთა ჯგუფი", noteEn: "A recognizable pattern of stars in the sky", noteHe: "דפוס כוכבים מוכר בשמי הלילה", emoji: "✨" },
  { id: "wq_whisper", island: "emerald_sanctuary", difficulty: "medium", ka: "ჩურჩული", en: "whisper", he: "לחישה", hePointed: "לְחִישָׁה", noteKa: "ჩუმი, ნაზი საუბარი", noteEn: "Speaking very softly using gentle breath", noteHe: "דיבור שקט ועדין מאוד", emoji: "🍃" },
  { id: "wq_clarity", island: "sky_citadel", difficulty: "hard", ka: "სიცხადე", en: "clarity", he: "בהירות", hePointed: "בְּהִירוּת", noteKa: "გონების ან ხედვის სისუფთავე", noteEn: "Sharp clear understanding and transparency", noteHe: "הבנה צלולה וחדה", emoji: "💠" },
  { id: "wq_journey", island: "legendary_island", difficulty: "medium", ka: "მოგზაურობა", en: "journey", he: "מסע", hePointed: "מַסָּע", noteKa: "გრძელი და საინტერესო გზა", noteEn: "A long meaningful trip full of discovery", noteHe: "דרך ארוכה מלאה בתגליות", emoji: "🗺️" },
  { id: "wq_discovery", island: "legendary_island", difficulty: "hard", ka: "აღმოჩენა", en: "discovery", he: "תגלית", hePointed: "תַּגְלִית", noteKa: "ახალი და მნიშვნელოვანი ფაქტის პოვნა", noteEn: "Finding something new and extraordinary", noteHe: "מציאת דבר חדש ומפתיע", emoji: "🔭" },
  { id: "wq_sanctuary", island: "emerald_sanctuary", difficulty: "hard", ka: "თავშესაფარი", en: "sanctuary", he: "מקלט", hePointed: "מִקְלָט", noteKa: "მშვიდი და უსაფრთხო ადგილი", noteEn: "A peaceful and safe place of refuge", noteHe: "מקום שקט, מוגן ובטוח", emoji: "🏞️" },
];

const SENTENCE_BANK: WordQuestSentenceItem[] = [
  {
    id: "sent_morning",
    island: "welcome_island",
    difficulty: "easy",
    ka: "დილა მშვიდობისა მეგობარო",
    en: "Good morning my friend",
    he: "בוקר טוב חבר שלי",
    noteKa: "ზრდილობიანი დილის მისალმება.",
    noteEn: "Warm everyday morning greeting.",
    noteHe: "ברכת בוקר חמה וידידותית.",
  },
  {
    id: "sent_water",
    island: "welcome_island",
    difficulty: "easy",
    ka: "მე ცივი წყალი მინდა",
    en: "I want cold water please",
    he: "אני רוצה מים קרים בבקשה",
    noteKa: "ყოველდღიური თხოვნა წყალზე.",
    noteEn: "Simple everyday polite request.",
    noteHe: "בקשה מנומסת ופשוטה למים.",
  },
  {
    id: "sent_forest",
    island: "forest_of_words",
    difficulty: "medium",
    ka: "პატარა მელა მწვანე ტყეში დარბის",
    en: "The little fox runs in the green forest",
    he: "השועל הקטן רץ ביער הירוק",
    noteKa: "არსებითი სახელის და ზედსართავის შეთანხმება.",
    noteEn: "Combines adjective + noun + present-tense action.",
    noteHe: "משלב תואר, שם עצם ופועל בהווה.",
  },
  {
    id: "sent_crystal",
    island: "crystal_mountain",
    difficulty: "medium",
    ka: "მანათობელი კრისტალი მაღალ მთაზე ბრწყინავს",
    en: "The bright crystal shines on the high mountain",
    he: "הגביש הבהיר נוצץ על ההר הגבוה",
    noteKa: "მდებარეობის წინდებული და აღწერითი სიტყვები.",
    noteEn: "Uses descriptive adjectives and a spatial preposition.",
    noteHe: "שימוש במילות תואר ומילת יחס של מיקום.",
  },
  {
    id: "sent_castle_1",
    island: "sentence_castle",
    difficulty: "hard",
    ka: "ჩვენ ვსწავლობთ ახალ სიტყვებს ყოველ დღე",
    en: "We learn new words every single day",
    he: "אנחנו לומדים מילים חדשות בכל יום",
    noteKa: "მრავლობითი ზმნა და დროის გარემოება.",
    noteEn: "Plural subject agreement with frequency expression.",
    noteHe: "התאמת פועל ברבים וביטוי זמן.",
  },
  {
    id: "sent_castle_2",
    island: "sentence_castle",
    difficulty: "hard",
    ka: "ეს ძველი ხიდი ორ ლამაზ კუნძულს აერთებს",
    en: "This old bridge connects two beautiful islands",
    he: "הגשר הישן הזה מחבר בין שני איים יפים",
    noteKa: "რიცხვითი სახელი და რთული წინადადების სტრუქტურა.",
    noteEn: "Demonstrative pronoun + plural noun agreement.",
    noteHe: "כינוי רמז והתאמת שם עצם ותואר ברבים.",
  },
  {
    id: "sent_dragon",
    island: "dragons_challenge",
    difficulty: "hard",
    ka: "სიმამაცე და ცოდნა ხსნის ყველა კარს",
    en: "Courage and knowledge open every closed door",
    he: "אומץ וידע פותחים כל דלת סגורה",
    noteKa: "რთული ქვემდებარე კავშირით „და“.",
    noteEn: "Compound subject taking a plural verb.",
    noteHe: "נושא מורכב עם ו׳ החיבור ופועל ברבים.",
  },
  {
    id: "sent_legend",
    island: "legendary_island",
    difficulty: "hard",
    ka: "ახალი ენის ცოდნა მთელ სამყაროს გვიხსნის",
    en: "Knowing a new language opens the whole world",
    he: "ידיעת שפה חדשה פותחת את כל העולם",
    noteKa: "მთავარი იდეა და გამართული სიტყვათწყობა.",
    noteEn: "Natural sentence structure expressing a complete thought.",
    noteHe: "מבנה משפט שלם המביע רעיון מרכזי.",
  },
  {
    id: "sent_sanctuary",
    island: "emerald_sanctuary",
    difficulty: "hard",
    ka: "სუფთა ჩანჩქერი ფირუზისფერ ლაგუნაში ჩაედინება",
    en: "The clear waterfall flows into the turquoise lagoon",
    he: "המפל הצלול זורם אל הלגונה הטורקיזית",
    noteKa: "მოძრაობის ზმნა და მიმართულების თანდებული.",
    noteEn: "Flowing action verb with directional preposition.",
    noteHe: "פועל תנועה עם מילת יחס של כיוון.",
  },
  {
    id: "sent_citadel",
    island: "sky_citadel",
    difficulty: "hard",
    ka: "მაღალი ციტადელი ღრუბლებს ზემოთ ამაყად დგას",
    en: "The high citadel stands proudly above the clouds",
    he: "המצודה הגבוהה ניצבת בגאווה מעל העננים",
    noteKa: "ზმნიზედა და სივრცითი მდებარეობა.",
    noteEn: "Adverbial modifier paired with spatial elevation.",
    noteHe: "תואר הפועל עם מיקום מעל.",
  },
  {
    id: "sent_nexus",
    island: "celestial_nexus",
    difficulty: "hard",
    ka: "ოქროს ხიდები ვარსკვლავურ ტაძრებს ერთმანეთთან აერთებს",
    en: "Golden bridges connect the starry temples together",
    he: "גשרי זהב מחברים יחד את מקדשי הכוכבים",
    noteKa: "რთული შემასმენელი და მრავლობითი ობიექტები.",
    noteEn: "Plural subject with compound spatial complement.",
    noteHe: "נושא ברבים והשלמה מרחבית.",
  },
  {
    id: "sent_wind",
    island: "welcome_island",
    difficulty: "easy",
    ka: "თბილი ქარი ღრუბლებში ნაზად უბერავს",
    en: "Warm wind blows gently through the clouds",
    he: "רוח חמה נושבת בעדינות בין העננים",
    noteKa: "ზედსართავი სახელი და აწმყო დროის ზმნა.",
    noteEn: "Simple descriptive noun phrase with adverb.",
    noteHe: "תואר, פועל בהווה ותואר הפועל.",
  },
  {
    id: "sent_ocean",
    island: "ocean_of_listening",
    difficulty: "medium",
    ka: "ზღვის ტალღები მშვიდ მელოდიას მღერიან",
    en: "Ocean waves sing a calm melody",
    he: "גלי הים שרים מנגינה רגועה",
    noteKa: "პოეტური მეტაფორა და მრავლობითი რიცხვი.",
    noteEn: "Compound subject with gentle sensory imagery.",
    noteHe: "צירוף סמיכות ותיאור חושי.",
  },
  {
    id: "sent_journey",
    island: "legendary_island",
    difficulty: "medium",
    ka: "ყოველი ახალი სიტყვა საინტერესო მოგზაურობაა",
    en: "Every new word is an exciting journey",
    he: "כל מילה חדשה היא מסע מרתק",
    noteKa: "მტკიცებითი წინადადება შემასმენლით.",
    noteEn: "Clear equative sentence with positive adjective.",
    noteHe: "משפט שמני פשוט וברור.",
  },
];

// ---- Daily Missions & Achievements ----

export const DAILY_MISSIONS: DailyMissionSpec[] = [
  {
    id: "daily_mission_1",
    titleKey: "დაასრულე დღის 1 მისია",
    target: 1,
    rewardXp: 30,
    rewardCoins: 20,
    metric: "missions",
  },
  {
    id: "daily_correct_10",
    titleKey: "უპასუხე 10 კითხვას სწორად",
    target: 10,
    rewardXp: 45,
    rewardCoins: 30,
    metric: "correct",
  },
  {
    id: "daily_perfect_1",
    titleKey: "დაასრულე მისია 3 ვარსკვლავით",
    target: 1,
    rewardXp: 55,
    rewardCoins: 35,
    metric: "perfect",
  },
];

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: "first_steps",
    titleKey: "პირველი პორტი",
    descKey: "დაასრულე შენი პირველი მისია WordQuest-ში",
    rewardCoins: 25,
    icon: "compass",
  },
  {
    id: "star_collector",
    titleKey: "ვარსკვლავების შემგროვებელი",
    descKey: "დააგროვე 10 ვარსკვლავი სხვადასხვა კუნძულზე",
    rewardCoins: 50,
    icon: "star",
  },
  {
    id: "combo_master",
    titleKey: "ცეცხლოვანი კომბო",
    descKey: "მიაღწიე 5-იან სწორი პასუხების სერიას",
    rewardCoins: 45,
    icon: "flame",
  },
  {
    id: "boss_slayer",
    titleKey: "მცველების დამმარცხებელი",
    descKey: "დაამარცხე შენი პირველი ბოსი ცოდნით",
    rewardCoins: 75,
    icon: "crown",
  },
  {
    id: "streak_3",
    titleKey: "უწყვეტი მოგზაურობა",
    descKey: "ითამაშე 3 დღე ზედიზედ",
    rewardCoins: 60,
    icon: "sparkles",
  },
  {
    id: "multiplayer_champion",
    titleKey: "არენის ჩემპიონი",
    descKey: "ითამაშე მეგობრებთან Multiplayer შეჯიბრში",
    rewardCoins: 65,
    icon: "users",
  },
];

// ---- Helpers: World / Level / Reward Math ----

export function getIsland(id: IslandId | string): IslandDefinition {
  return WORDQUEST_ISLANDS.find((isl) => isl.id === id) ?? WORDQUEST_ISLANDS[0]!;
}

export function getMission(missionId: string): { island: IslandDefinition; mission: MissionDefinition } {
  for (const isl of WORDQUEST_ISLANDS) {
    const found = isl.missions.find((m) => m.id === missionId);
    if (found) return { island: isl, mission: found };
  }
  return { island: WORDQUEST_ISLANDS[0]!, mission: WORDQUEST_ISLANDS[0]!.missions[0]! };
}

export function isIslandUnlocked(island: IslandDefinition, totalStars: number): boolean {
  return totalStars >= island.starsRequired;
}

export function computeWordQuestLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 40)) + 1);
}

export function xpForLevel(lv: number): number {
  return (Math.max(1, lv) - 1) ** 2 * 40;
}

export function computeStars(correctCount: number, totalCount: number): number {
  if (totalCount <= 0 || correctCount <= 0) return 0;
  const pct = (correctCount / totalCount) * 100;
  if (pct >= 88) return 3;
  if (pct >= 62) return 2;
  if (pct >= 35) return 1;
  return 0;
}

export function computeMissionReward(params: {
  mission: MissionDefinition;
  correctCount: number;
  totalCount: number;
  fastCount: number;
  maxCombo: number;
  previousBestStars: number;
}): {
  stars: number;
  baseXp: number;
  speedBonusXp: number;
  comboBonusXp: number;
  bossBonusXp: number;
  totalXp: number;
  coinsEarned: number;
  accuracyPct: number;
} {
  const safeTotal = Math.max(1, params.totalCount);
  const safeCorrect = Math.max(0, Math.min(safeTotal, params.correctCount));
  const safeFast = Math.max(0, Math.min(safeCorrect, params.fastCount));
  const safeCombo = Math.max(0, Math.min(safeTotal, params.maxCombo));
  const accuracyPct = Math.round((safeCorrect / safeTotal) * 100);
  const stars = computeStars(safeCorrect, safeTotal);

  const ratio = safeCorrect / safeTotal;
  const baseXp = Math.max(10, Math.round(params.mission.xpBase * ratio));
  const speedBonusXp = safeFast * 4;
  const comboBonusXp = safeCombo >= 3 ? Math.min(35, safeCombo * 5) : 0;
  const bossBonusXp = params.mission.mode === "boss" && stars >= 2 ? 40 : 0;
  const totalXp = baseXp + speedBonusXp + comboBonusXp + bossBonusXp;

  const newStarBonus = Math.max(0, stars - Math.max(0, params.previousBestStars)) * 12;
  const bossCoins = params.mission.mode === "boss" && stars >= 2 ? 30 : 0;
  const coinsEarned = Math.max(5, Math.round(params.mission.coinsBase * ratio)) + newStarBonus + bossCoins;

  return {
    stars,
    baseXp,
    speedBonusXp,
    comboBonusXp,
    bossBonusXp,
    totalXp,
    coinsEarned,
    accuracyPct,
  };
}

export function computeMatchAnswerPoints(params: {
  isCorrect: boolean;
  responseMs: number;
  currentStreak: number;
}): { points: number; nextStreak: number } {
  if (!params.isCorrect) {
    return { points: 0, nextStreak: 0 };
  }
  const nextStreak = params.currentStreak + 1;
  const base = 100;
  const speedBonus = params.responseMs <= 3500 ? 40 : params.responseMs <= 6500 ? 20 : 0;
  const comboBonus = Math.min(50, Math.max(0, nextStreak - 1) * 15);
  return { points: base + speedBonus + comboBonus, nextStreak };
}

// ---- Deterministic PRNG & Question Builders (Zero Gemini API Dependency) ----

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(arr: readonly T[], seedInput: string): T[] {
  const out = [...arr];
  let s = hashSeed(seedInput) || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

function langValue(item: WordQuestVocabItem, lang: Lang, pointed = false): string {
  if (lang === "ka") return item.ka;
  if (lang === "en") return item.en;
  return pointed ? item.hePointed : item.he;
}

function langNote(item: WordQuestVocabItem, lang: Lang): string {
  if (lang === "ka") return item.noteKa;
  if (lang === "en") return item.noteEn;
  return item.noteHe;
}

export function resolveCourseLangPair(learningLang: Lang, explanationLang: Lang): {
  learning: Lang;
  explanation: Lang;
} {
  const explanation: Lang =
    explanationLang === learningLang ? (learningLang === "ka" ? "en" : "ka") : explanationLang;
  return { learning: learningLang, explanation };
}

function normFilterKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0591-\u05C7\u0300-\u036f]/g, "")
    .replace(/[?!.,;:'"„“«»()[\]{}]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function isExcludedItem(
  excludeSolvedWords: ReadonlySet<string> | undefined,
  id: string,
  primaryWord: string,
  speechText?: string,
): boolean {
  if (!excludeSolvedWords || excludeSolvedWords.size === 0) return false;
  if (excludeSolvedWords.has(id)) return true;
  if (excludeSolvedWords.has(normFilterKey(primaryWord))) return true;
  if (speechText && excludeSolvedWords.has(normFilterKey(speechText))) return true;
  return false;
}

function buildCombinedVocabPool(
  islandId: IslandId,
  learningLang: Lang,
  explanationLang: Lang,
  preferredDifficulty?: DifficultyTier,
): Array<{
  id: string;
  word: string;
  speechText: string;
  meaning: string;
  explanation: string;
  emoji: string;
  island: IslandId;
  difficulty: DifficultyTier;
}> {
  const { learning, explanation } = resolveCourseLangPair(learningLang, explanationLang);
  const starter = getStarterDeck(learning, explanation).map((card, i) => ({
    id: `st_${learning}_${explanation}_${i}`,
    word: learning === "he" ? card.pointed : card.word,
    speechText: card.word,
    meaning: card.meaning.split(";")[0]?.trim() || card.meaning,
    explanation: card.example
      ? `${card.example}${card.exampleExplanation ? ` — ${card.exampleExplanation}` : ""}`
      : `${card.word} = ${card.meaning}`,
    emoji: "📘",
    island: "welcome_island" as IslandId,
    difficulty: (i < 6 ? "easy" : i < 12 ? "medium" : "hard") as DifficultyTier,
  }));

  const curated = EXTRA_VOCAB.map((item) => ({
    id: item.id,
    word: langValue(item, learning, true),
    speechText: langValue(item, learning, false),
    meaning: langValue(item, explanation, false),
    explanation: langNote(item, explanation),
    emoji: item.emoji,
    island: item.island,
    difficulty: item.difficulty,
  }));

  // Prioritize current island & adaptive difficulty tier first, while keeping full verified pool for distractors
  const preferred = curated.filter((x) => x.island === islandId);
  const rest = [...curated.filter((x) => x.island !== islandId), ...starter];
  const ordered = [...preferred, ...rest];
  if (preferredDifficulty) {
    const tierScore = (d: DifficultyTier) => {
      if (d === preferredDifficulty) return 0;
      if (preferredDifficulty === "hard") return d === "medium" ? 1 : 2;
      if (preferredDifficulty === "medium") return d === "hard" ? 1 : 2;
      return d === "medium" ? 1 : 2;
    };
    ordered.sort((a, b) => {
      const sameIslandA = a.island === islandId ? 0 : 1;
      const sameIslandB = b.island === islandId ? 0 : 1;
      if (sameIslandA !== sameIslandB) return sameIslandA - sameIslandB;
      return tierScore(a.difficulty) - tierScore(b.difficulty);
    });
  }

  const seen = new Set<string>();
  const merged: typeof curated = [];
  for (const row of ordered) {
    const key = `${row.word.toLowerCase()}::${row.meaning.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(row);
  }
  return merged;
}

export function buildWordHuntQuestions(params: {
  islandId: IslandId;
  learningLang: Lang;
  explanationLang: Lang;
  count: number;
  seed: string;
  excludeSolvedWords?: ReadonlySet<string> | undefined;
  preferredDifficulty?: DifficultyTier | undefined;
}): WordHuntQuestion[] {
  const pool = buildCombinedVocabPool(
    params.islandId,
    params.learningLang,
    params.explanationLang,
    params.preferredDifficulty,
  );
  const unsolvedPool = pool.filter(
    (item) => !isExcludedItem(params.excludeSolvedWords, item.id, item.word, item.speechText),
  );
  const islandItems = unsolvedPool.filter((x) => x.island === params.islandId);
  const fillerItems = seededShuffle(
    unsolvedPool.filter((x) => x.island !== params.islandId),
    `${params.seed}:fill`,
  );
  const rankTier = (arr: typeof unsolvedPool) => {
    if (!params.preferredDifficulty) return seededShuffle(arr, params.seed);
    const matching = seededShuffle(
      arr.filter((x) => x.difficulty === params.preferredDifficulty),
      `${params.seed}:pref`,
    );
    const remaining = seededShuffle(
      arr.filter((x) => x.difficulty !== params.preferredDifficulty),
      `${params.seed}:rem`,
    );
    return [...matching, ...remaining];
  };
  const chosen = [...rankTier(islandItems), ...fillerItems].slice(
    0,
    Math.min(params.count, unsolvedPool.length),
  );

  return chosen.map((item, idx) => {
    const distractorCandidates = pool.filter(
      (other) => other.id !== item.id && other.meaning.toLowerCase() !== item.meaning.toLowerCase(),
    );
    const distractors = seededShuffle(distractorCandidates, `${params.seed}:d:${idx}`)
      .slice(0, 3)
      .map((d) => d.meaning);
    const options = seededShuffle([item.meaning, ...distractors], `${params.seed}:o:${idx}`);
    return {
      id: item.id,
      prompt: item.word,
      speechText: item.speechText,
      options,
      correctAnswer: item.meaning,
      explanation: item.explanation,
      emoji: item.emoji,
      difficulty: item.difficulty,
    };
  });
}

export function buildListeningQuestions(params: {
  islandId: IslandId;
  learningLang: Lang;
  explanationLang: Lang;
  count: number;
  seed: string;
  excludeSolvedWords?: ReadonlySet<string> | undefined;
  preferredDifficulty?: DifficultyTier | undefined;
}): WordHuntQuestion[] {
  return buildWordHuntQuestions(params);
}

export function buildMemoryPairs(params: {
  islandId: IslandId;
  learningLang: Lang;
  explanationLang: Lang;
  count: number;
  seed: string;
  excludeSolvedWords?: ReadonlySet<string> | undefined;
  preferredDifficulty?: DifficultyTier | undefined;
}): MemoryPairItem[] {
  const pool = buildCombinedVocabPool(
    params.islandId,
    params.learningLang,
    params.explanationLang,
    params.preferredDifficulty,
  );
  const unsolved = pool.filter(
    (item) => !isExcludedItem(params.excludeSolvedWords, item.id, item.word, item.speechText),
  );
  const shuffled = seededShuffle(unsolved, `${params.seed}:mem`);
  const prioritized = params.preferredDifficulty
    ? [
        ...shuffled.filter((x) => x.difficulty === params.preferredDifficulty),
        ...shuffled.filter((x) => x.difficulty !== params.preferredDifficulty),
      ]
    : shuffled;
  return prioritized
    .slice(0, Math.min(params.count, unsolved.length))
    .map((p) => ({
      id: p.id,
      word: p.word,
      meaning: p.meaning,
      explanation: p.explanation,
      difficulty: p.difficulty,
    }));
}

export function buildSentenceTasks(params: {
  islandId: IslandId;
  learningLang: Lang;
  explanationLang: Lang;
  count: number;
  seed: string;
  excludeSolvedWords?: ReadonlySet<string> | undefined;
  preferredDifficulty?: DifficultyTier | undefined;
}): SentenceTask[] {
  const { learning, explanation } = resolveCourseLangPair(params.learningLang, params.explanationLang);
  const available = SENTENCE_BANK.filter((s) => {
    const target = learning === "ka" ? s.ka : learning === "en" ? s.en : s.he;
    return !isExcludedItem(params.excludeSolvedWords, s.id, target);
  });
  const prioritized = available.filter((s) => s.island === params.islandId);
  const others = seededShuffle(
    available.filter((s) => s.island !== params.islandId),
    `${params.seed}:sfill`,
  );
  const chosen = [...seededShuffle(prioritized, `${params.seed}:smain`), ...others].slice(
    0,
    Math.min(params.count, available.length),
  );

  return chosen.map((s, idx) => {
    const targetSentence = learning === "ka" ? s.ka : learning === "en" ? s.en : s.he;
    const meaningPrompt = explanation === "ka" ? s.ka : explanation === "en" ? s.en : s.he;
    const expl = explanation === "ka" ? s.noteKa : explanation === "en" ? s.noteEn : s.noteHe;
    const tokens = targetSentence.trim().split(/\s+/);
    let shuffledTokens = seededShuffle(tokens, `${params.seed}:tok:${idx}`);
    if (tokens.length > 1 && shuffledTokens.join(" ") === tokens.join(" ")) {
      shuffledTokens = [...tokens.slice(1), tokens[0]!];
    }
    return {
      id: s.id,
      meaningPrompt,
      targetSentence,
      tokens,
      shuffledTokens,
      explanation: expl,
      difficulty: s.difficulty,
    };
  });
}

export function buildSpeakingTasks(params: {
  islandId: IslandId;
  learningLang: Lang;
  explanationLang: Lang;
  count: number;
  seed: string;
  excludeSolvedWords?: ReadonlySet<string> | undefined;
  preferredDifficulty?: DifficultyTier | undefined;
}): SpeakingTask[] {
  const pool = buildCombinedVocabPool(
    params.islandId,
    params.learningLang,
    params.explanationLang,
    params.preferredDifficulty,
  );
  const unsolved = pool.filter(
    (item) => !isExcludedItem(params.excludeSolvedWords, item.id, item.word, item.speechText),
  );
  return seededShuffle(unsolved, `${params.seed}:spk`)
    .slice(0, Math.min(params.count, unsolved.length))
    .map((item) => ({
      id: item.id,
      targetText: item.word,
      speechText: item.speechText,
      translationHint: item.meaning,
      explanation: item.explanation,
    }));
}

export function buildMultiplayerQuestionBank(params: {
  islandId: IslandId;
  learningLang: Lang;
  explanationLang: Lang;
  count: number;
  seed: string;
}): {
  prompts: MultiplayerPublicQuestion[];
  answerKeys: Array<{ index: number; correctChoice: string; explanation: string }>;
} {
  const qs = buildWordHuntQuestions(params);
  return {
    prompts: qs.map((q, index) => ({
      index,
      id: q.id,
      prompt: q.prompt,
      speechText: q.speechText,
      options: q.options,
      emoji: q.emoji,
    })),
    answerKeys: qs.map((q, index) => ({
      index,
      correctChoice: q.correctAnswer,
      explanation: q.explanation,
    })),
  };
}

// ---- Lightweight Web Audio FX ----

export function playWordQuestTone(kind: "hit" | "miss" | "win" | "flip" | "tick", enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes =
      kind === "win"
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === "hit"
          ? [587.33, 880]
          : kind === "flip"
            ? [440]
            : kind === "tick"
              ? [660]
              : [240, 185];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "miss" ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      gain.gain.setValueAtTime(0.065, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.15);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore blocked audio contexts
  }
}

export function createGuestGameProfile(islandId: IslandId = "welcome_island"): PlayerGameProfile {
  const todayStr = new Date().toISOString().slice(0, 10);
  return {
    ownerId: "guest",
    displayName: "მოგზაური",
    avatarBadge: "fox_scout",
    xp: 0,
    coins: 0,
    level: 1,
    stars: 0,
    streak: 0,
    lastPlayedDate: null,
    dailyMissionsCompleted: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    bestCombo: 0,
    bossesDefeated: 0,
    selectedIsland: islandId,
    dailyState: {
      date: todayStr,
      missionsDone: 0,
      correctDone: 0,
      multiplayerDone: 0,
      perfectDone: 0,
      claimedIds: [],
    },
  };
}
