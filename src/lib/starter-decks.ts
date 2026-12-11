// Verified starter vocabulary decks across all 6 language directions (ka/en/he).
// Used by Practice, Cloze, Scramble, and Audio Walk whenever a learner's personal deck is empty or supplemented.
import { PRACTICE_DECK, type DeckCard } from "./hebrew";
import type { Lang } from "./text";

export type StarterCard = DeckCard & { exampleExplanation?: string };

const HE_TO_EN_EXTRA: Record<string, { meaning: string; exampleExplanation: string }> = {
  שלום: { meaning: "peace; hello", exampleExplanation: "Hello, I am Dani." },
  בית: { meaning: "house; home", exampleExplanation: "This is a big house." },
  ספר: { meaning: "book", exampleExplanation: "I am reading a book." },
  מים: { meaning: "water", exampleExplanation: "I am drinking water." },
  יום: { meaning: "day", exampleExplanation: "This is a beautiful day." },
  לילה: { meaning: "night", exampleExplanation: "Good night!" },
  אור: { meaning: "light", exampleExplanation: "There is light in the room." },
  טוב: { meaning: "good", exampleExplanation: "This book is good." },
  אהבה: { meaning: "love", exampleExplanation: "Love is strength." },
  ילד: { meaning: "boy; child", exampleExplanation: "There is a child in the garden." },
  אמא: { meaning: "mother", exampleExplanation: "My mother is at home." },
  אבא: { meaning: "father", exampleExplanation: "My father is working." },
  לחם: { meaning: "bread", exampleExplanation: "I am eating bread." },
  חבר: { meaning: "friend", exampleExplanation: "Dani is a good friend." },
  תודה: { meaning: "thank you", exampleExplanation: "Thank you very much!" },
  כלב: { meaning: "dog", exampleExplanation: "I have a small dog." },
  חתול: { meaning: "cat", exampleExplanation: "I have a black cat." },
  שמש: { meaning: "sun", exampleExplanation: "It is sunny outside." },
  עיר: { meaning: "city", exampleExplanation: "Tel Aviv is a big city." },
  שולחן: { meaning: "table", exampleExplanation: "There is a table in the room." },
  מורה: { meaning: "teacher", exampleExplanation: "He is a Hebrew teacher." },
  קפה: { meaning: "coffee", exampleExplanation: "I would like coffee, please." },
  שוק: { meaning: "market", exampleExplanation: "This is a large market." },
  דרך: { meaning: "road; way", exampleExplanation: "This is a long road." },
};

const EN_CARDS: Array<{
  word: string;
  ka: string;
  he: string;
  example: string;
  exampleKa: string;
  exampleHe: string;
}> = [
  { word: "hello", ka: "გამარჯობა", he: "שלום", example: "hello, nice to meet you today.", exampleKa: "გამარჯობა, სასიამოვნოა დღეს შენი გაცნობა.", exampleHe: "שלום, נעים להכיר אותך היום." },
  { word: "morning", ka: "დილა", he: "בוקר", example: "Good morning, how did you sleep?", exampleKa: "დილა მშვიდობისა, როგორ გეძინა?", exampleHe: "בוקר טוב, איך ישנת?" },
  { word: "water", ka: "წყალი", he: "מים", example: "Could I have a glass of water, please?", exampleKa: "თუ შეიძლება, ერთი ჭიქა წყალი მომეცით.", exampleHe: "אפשר בבקשה כוס מים?" },
  { word: "coffee", ka: "ყავა", he: "קפה", example: "I drink warm coffee before work.", exampleKa: "სამსახურამდე თბილ ყავას ვსვამ.", exampleHe: "אני שותה קפה חם לפני העבודה." },
  { word: "bread", ka: "პური", he: "לחם", example: "Fresh bread smells wonderful in the bakery.", exampleKa: "თონეში ახალ პურს საოცარი სურნელი აქვს.", exampleHe: "ללחם טרי יש ריח נפלא במאפייה." },
  { word: "book", ka: "წიგნი", he: "ספר", example: "I carry a small book on the train.", exampleKa: "მატარებელში პატარა წიგნი დამაქვს.", exampleHe: "אני לוקח ספר קטן לרכבת." },
  { word: "house", ka: "სახლი", he: "בית", example: "Our house is near a quiet park.", exampleKa: "ჩვენი სახლი მშვიდ პარკთან ახლოსაა.", exampleHe: "הבית שלנו קרוב לפארק שקט." },
  { word: "friend", ka: "მეგობარი", he: "חבר", example: "My friend lives in the center.", exampleKa: "ჩემი მეგობარი ცენტრში ცხოვრობს.", exampleHe: "החבר שלי גר במרכז." },
  { word: "teacher", ka: "მასწავლებელი", he: "מורה", example: "The teacher explains each phrase clearly.", exampleKa: "მასწავლებელი თითოეულ ფრაზას ნათლად ხსნის.", exampleHe: "המורה מסביר כל ביטוי בבירור." },
  { word: "market", ka: "ბაზარი", he: "שוק", example: "We buy fruit at the local market.", exampleKa: "ხილს ადგილობრივ ბაზარში ვყიდულობთ.", exampleHe: "אנחנו קונים פירות בשוק המקומי." },
  { word: "city", ka: "ქალაქი", he: "עיר", example: "This city has lively old streets.", exampleKa: "ამ ქალაქს ცოცხალი ძველი ქუჩები აქვს.", exampleHe: "בעיר הזאת יש רחובות עתיקים ותוססים." },
  { word: "table", ka: "მაგიდა", he: "שולחן", example: "There is a wooden table near the window.", exampleKa: "ფანჯარასთან ხის მაგიდა დგას.", exampleHe: "יש שולחן עץ ליד החלון." },
  { word: "time", ka: "დრო", he: "זמן", example: "We still have plenty of time today.", exampleKa: "დღეს ჯერ კიდევ საკმარისი დრო გვაქვს.", exampleHe: "עדיין יש לנו מספיק זמן היום." },
  { word: "question", ka: "კითხვა; შეკითხვა", he: "שאלה", example: "May I ask one quick question?", exampleKa: "შეიძლება ერთი მოკლე კითხვა დავსვა?", exampleHe: "אפשר לשאול שאלה קצרה?" },
  { word: "station", ka: "სადგური", he: "תחנה", example: "The central station is two blocks away.", exampleKa: "ცენტრალური სადგური ორი კვარტალის მოშორებითაა.", exampleHe: "התחנה המרכזית במרחק שני רחובות." },
  { word: "language", ka: "ენა", he: "שפה", example: "Learning a new language opens doors.", exampleKa: "ახალი ენის სწავლა ახალ კარებს აღებს.", exampleHe: "למידת שפה חדשה פותחת דלתות." },
  { word: "sunny", ka: "მზიანი", he: "שמשי", example: "It is a bright, sunny afternoon.", exampleKa: "ნათელი, მზიანი შუადღეა.", exampleHe: "זה אחר צהריים בהיר ושמשי." },
  { word: "thanks", ka: "მადლობა", he: "תודה", example: "Many thanks for your kind help!", exampleKa: "დიდი მადლობა გულთბილი დახმარებისთვის!", exampleHe: "תודה רבה על העזרה האדיבה!" },
];

const KA_CARDS: Array<{
  word: string;
  en: string;
  he: string;
  example: string;
  exampleEn: string;
  exampleHe: string;
}> = [
  { word: "გამარჯობა", en: "hello", he: "שלום", example: "გამარჯობა, როგორ ხარ დღეს?", exampleEn: "Hello, how are you today?", exampleHe: "שלום, מה שלומך היום?" },
  { word: "მადლობა", en: "thank you", he: "תודה", example: "დიდი მადლობა დახმარებისთვის!", exampleEn: "Thank you very much for your help!", exampleHe: "תודה רבה על העזרה!" },
  { word: "უკაცრავად", en: "excuse me", he: "סליחה", example: "უკაცრავად, საით არის სადგური?", exampleEn: "Excuse me, which way is the station?", exampleHe: "סליחה, איפה התחנה?" },
  { word: "წყალი", en: "water", he: "מים", example: "თუ შეიძლება, ცივი წყალი მომეცით.", exampleEn: "Please give me cold water.", exampleHe: "אפשר בבקשה מים קרים?" },
  { word: "ყავა", en: "coffee", he: "קפה", example: "დილით ფინჯან ყავა მიყვარს.", exampleEn: "I love a cup of coffee in the morning.", exampleHe: "בבוקר אני אוהב כוס קפה." },
  { word: "პური", en: "bread", he: "לחם", example: "თონიდან ცხელი პური მოვიტანე.", exampleEn: "I brought warm bread from the bakery.", exampleHe: "הבאתי לחם חם מהמאפייה." },
  { word: "სახლი", en: "house; home", he: "בית", example: "ჩვენი სახლი მშვიდ ქუჩაზეა.", exampleEn: "Our house is on a quiet street.", exampleHe: "הבית שלנו ברחוב שקט." },
  { word: "წიგნი", en: "book", he: "ספר", example: "ეს საინტერესო წიგნი მაგიდაზეა.", exampleEn: "This interesting book is on the table.", exampleHe: "הספר המעניין הזה על השולחן." },
  { word: "მეგობარი", en: "friend", he: "חבר", example: "ჩემი მეგობარი თბილისში ცხოვრობს.", exampleEn: "My friend lives in Tbilisi.", exampleHe: "החבר שלי גר בטביליסי." },
  { word: "მასწავლებელი", en: "teacher", he: "מורה", example: "ჩვენი მასწავლებელი ძალიან ყურადღებიანია.", exampleEn: "Our teacher is very attentive.", exampleHe: "המורה שלנו מאוד קשוב." },
  { word: "ქალაქი", en: "city", he: "עיר", example: "ძველი ქალაქი საღამოს ლამაზია.", exampleEn: "The old city is beautiful in the evening.", exampleHe: "העיר העתיקה יפה בערב." },
  { word: "ბაზარი", en: "market", he: "שוק", example: "ძველი ბაზარი დილით ყოველთვის სავსეა.", exampleEn: "The old market is always lively in the morning.", exampleHe: "השוק הישן תמיד מלא בבוקר." },
  { word: "მაგიდა", en: "table", he: "שולחן", example: "ფანჯარასთან თავისუფალი მაგიდა გვაქვს.", exampleEn: "We have a free table by the window.", exampleHe: "יש לנו שולחן פנוי ליד החלון." },
  { word: "დრო", en: "time", he: "זמן", example: "შეხვედრამდე საკმარისი დრო დაგვრჩა.", exampleEn: "We still have enough time before the meeting.", exampleHe: "נשאר לנו מספיק זמן לפני הפגישה." },
  { word: "ენა", en: "language", he: "שפה", example: "ქართული ენა მელოდიური და მდიდარია.", exampleEn: "The Georgian language is melodic and rich.", exampleHe: "השפה הגיאורגית מלודית ועשירה." },
  { word: "მზე", en: "sun", he: "שמש", example: "დღეს ქალაქში თბილი მზე ანათებს.", exampleEn: "Today a warm sun shines in the city.", exampleHe: "היום שמש חמה מאירה בעיר." },
  { word: "გზა", en: "road; way", he: "דרך", example: "მთისკენ მიმავალი გზა მწვანეა.", exampleEn: "The road leading to the mountain is green.", exampleHe: "הדרך להר ירוקה." },
  { word: "დილა", en: "morning", he: "בוקר", example: "მშვიდობიანი დილა გათენდა.", exampleEn: "A peaceful morning has dawned.", exampleHe: "בוקר שקט הפציע." },
];

export function getStarterDeck(learningLang: Lang, explanationLang: Lang): StarterCard[] {
  const target: Lang = explanationLang === learningLang ? (learningLang === "ka" ? "en" : "ka") : explanationLang;

  if (learningLang === "he") {
    if (target === "ka") {
      return PRACTICE_DECK.map((c) => ({
        ...c,
        ...(c.exampleKa ? { exampleExplanation: c.exampleKa } : {}),
      }));
    }
    return PRACTICE_DECK.map((c) => {
      const en = HE_TO_EN_EXTRA[c.word];
      return {
        word: c.word,
        pointed: c.pointed,
        meaning: en?.meaning ?? c.meaning,
        ...(c.example ? { example: c.example } : {}),
        ...(en?.exampleExplanation ? { exampleKa: en.exampleExplanation, exampleExplanation: en.exampleExplanation } : {}),
      };
    });
  }

  if (learningLang === "en") {
    return EN_CARDS.map((c) => ({
      word: c.word,
      pointed: c.word,
      meaning: target === "he" ? c.he : c.ka,
      example: c.example,
      exampleKa: target === "he" ? c.exampleHe : c.exampleKa,
      exampleExplanation: target === "he" ? c.exampleHe : c.exampleKa,
    }));
  }

  // learningLang === "ka"
  return KA_CARDS.map((c) => ({
    word: c.word,
    pointed: c.word,
    meaning: target === "he" ? c.he : c.en,
    example: c.example,
    exampleKa: target === "he" ? c.exampleHe : c.exampleEn,
    exampleExplanation: target === "he" ? c.exampleHe : c.exampleEn,
  }));
}
