// Real-World Language Missions: public mission briefs (zero hidden answer keys),
// adaptive challenge tiers, explainable personalization, unlock logic, and local attempt cache.
// Existing MISSIONS & MISSION_XP are preserved intact for weekly real-world photo scans.
import { useSyncExternalStore } from "react";
import type { ProfileIntelligencePrefs, SkillDimension, SkillEstimate } from "./intelligence";
import { weekStartKey, type ProgressState } from "./progress";
import { normalizeWord } from "./text";
import type { VocabEntry } from "./vocab";

// ---- Preserved legacy weekly real-world photo scan missions ----
export const MISSIONS = [
  { id: "sign", title: "აბრა ან წარწერა", text: "იპოვე ებრაული წარწერა ქუჩაში, სინაგოგაში ან შენობაზე." },
  { id: "product", title: "პროდუქტის ეტიკეტი", text: "იპოვე ებრაული ასოები შეფუთვაზე ან ეტიკეტზე." },
  { id: "book", title: "წიგნის ყდა", text: "გადაუღე ებრაული წიგნის, სიდურის ან გაზეთის სათაურს." },
  { id: "menu", title: "მენიუ ან განცხადება", text: "იპოვე ებრაული მენიუ, განრიგი ან განცხადება." },
  { id: "home", title: "ებრაული სახლში", text: "იპოვე ებრაული წარწერა სახლში — მეზუზა, კალენდარი, სათამაშო." },
] as const;
export const MISSION_XP = 20;

// ---- Structured Real-World Mission Types ----
export type MissionUiLang = "ka" | "en" | "he";
export type LocalizedText = Record<MissionUiLang, string>;
export type MissionDomain = "daily_life" | "travel" | "work" | "study" | "social";
export type MissionTargetLang = "he" | "en" | "ka";
export type ChallengeTier = "supported" | "standard" | "independent";
export type MissionType =
  | "interactive_dialogue"
  | "reading_and_reply"
  | "listening_and_response"
  | "writing_request"
  | "multi_step_scenario";

export type MissionStepKind = "reading_check" | "dialogue_turn" | "listening_turn" | "writing_task";

export type MissionPrepItem = {
  word: string;
  translitKa?: string;
  meaning: LocalizedText;
  example?: string;
};

export type MissionStepChoice = {
  id: string;
  text: string;
};

export type MissionPublicStep = {
  id: string;
  order: number;
  kind: MissionStepKind;
  title: LocalizedText;
  contextTitle: LocalizedText;
  /** Target-language card (menu, transit notice, clinic hours, spoken line, email, etc.). */
  contextText: string;
  /** Spoken audio script when genuine browser speech is supported; readable transcript always shown. */
  audioScript?: string;
  learnerAction: LocalizedText;
  expectedIntent: LocalizedText;
  accessibilityAlt: LocalizedText;
  /** Structured intent choices for reading/listening checks or supported scaffolding (never marked correct here). */
  choices?: MissionStepChoice[];
  /** Optional starters shown only in 'supported' challenge tier. */
  startersSupported?: string[];
  supportsVoiceTranscript?: boolean;
  supportsAiEval?: boolean;
  inputPlaceholder: LocalizedText;
};

export type MissionPublicSpec = {
  id: string;
  domain: MissionDomain;
  targetLang: MissionTargetLang;
  proficiencyBand: "A1–A2" | "A1–B1" | "A2–B1" | "B1–B2";
  cefrMin: "A1" | "A2" | "B1";
  estMinutes: number;
  missionType: MissionType;
  supportsDeterministic: true;
  supportsAiCoaching: boolean;
  supportsTtsListening: boolean;
  prerequisite: {
    missionIds?: string[];
    minDevelopingSkill?: SkillDimension;
    explanation: LocalizedText;
  } | null;
  title: LocalizedText;
  outcome: LocalizedText;
  scenarioContext: LocalizedText;
  learnerRole: LocalizedText;
  partnerRole: LocalizedText;
  safetyNote: LocalizedText;
  objectives: LocalizedText[];
  requiredSkills: SkillDimension[];
  successCriteria: LocalizedText[];
  prepVocab: MissionPrepItem[];
  steps: MissionPublicStep[];
  followUp: {
    teacherScenePrompt: string;
    practiceTab: "cloze" | "scramble" | "roots";
    summaryNote: LocalizedText;
  };
  xpRules: Record<ChallengeTier, number>;
};

export type MissionStepEvaluationView = {
  stepId: string;
  passed: boolean;
  score: number;
  evaluator: "deterministic" | "ai_assisted";
  criteriaMet: LocalizedText[];
  criteriaMissed: LocalizedText[];
  feedback: LocalizedText;
  partnerReply?: string;
  naturalAlternative?: string;
  hintUsed: boolean;
  attemptsOnStep: number;
  submittedAt: number;
};

export type MissionTranscriptTurn = {
  id: string;
  stepId: string;
  role: "context" | "learner" | "partner" | "feedback";
  text: string;
  meta?: string;
  aiAssisted?: boolean;
  timestamp: number;
};

export type MissionAttemptStatus = "in_progress" | "completed" | "abandoned";

export type RealWorldSelfReport = {
  note: string;
  recordedAt: number;
  /** Explicitly never marked verified merely because the learner completed a simulation or logged a note. */
  verified: false;
};

export type MissionXpSource = "verified_server" | "local_practice";

export type MissionValidatedClaim = {
  missionId: string;
  attemptId: string;
  periodKey: string;
  xpAwarded: number;
  masteryTier: "practice_completion" | "independent_demonstrated";
  claimedAt?: number;
};

export type MissionAttemptRecord = {
  attemptId: string;
  profileId: string;
  missionId: string;
  targetLang: MissionTargetLang;
  difficulty: ChallengeTier;
  evaluationMode: "deterministic" | "ai_assisted";
  status: MissionAttemptStatus;
  currentStepId: string;
  completedStepIds: string[];
  stepResults: Record<string, MissionStepEvaluationView>;
  transcript: MissionTranscriptTurn[];
  hintsUsed: number;
  retriesCount: number;
  score: number | null;
  independentPass: boolean;
  simulationOnly: true;
  xpAwarded: number;
  rewardVerified?: boolean;
  xpSource?: MissionXpSource;
  masteryTier: "practice_completion" | "independent_demonstrated" | null;
  rewardPeriodKey?: string;
  reflectionNote: string;
  realWorldSelfReport: RealWorldSelfReport | null;
  startedAt: number;
  completedAt: number | null;
  updatedAt: number;
  syncedToCloud?: boolean;
};

export const DOMAIN_LABEL_KEY: Record<MissionDomain, string> = {
  daily_life: "ყოველდღიური ცხოვრება",
  travel: "მგზავრობა და ტრანსპორტი",
  work: "სამსახური და კარიერა",
  study: "სწავლა და კურსი",
  social: "საზოგადოებრივი კომუნიკაცია",
};

export const CHALLENGE_LABEL_KEY: Record<ChallengeTier, string> = {
  supported: "მხარდაჭერილი",
  standard: "სტანდარტული",
  independent: "დამოუკიდებელი",
};

export const MISSION_TYPE_LABEL_KEY: Record<MissionType, string> = {
  interactive_dialogue: "ინტერაქტიული დიალოგი",
  reading_and_reply: "წაკითხვა და პასუხი",
  listening_and_response: "მოსმენა და რეაგირება",
  writing_request: "წერილობითი მიმართვა",
  multi_step_scenario: "მრავალეტაპიანი სცენარი",
};

// ---- Public Sanitized Mission Catalog (no hidden answer keys or evaluation patterns) ----
export const SCENARIO_MISSIONS: MissionPublicSpec[] = [
  {
    id: "cafe_order",
    domain: "daily_life",
    targetLang: "he",
    proficiencyBand: "A1–A2",
    cefrMin: "A1",
    estMinutes: 5,
    missionType: "multi_step_scenario",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: true,
    prerequisite: null,
    title: {
      ka: "შეკვეთა კაფეში და ინგრედიენტის დაზუსტება",
      en: "Order at a Café & Clarify Preferences",
      he: "הזמנה בבית קפה ובירור מרכיבים",
    },
    outcome: {
      ka: "წაიკითხავ რეალურ ებრაულ მენიუს, ზრდილობიანად შეუკვეთავ სასმელს, დააზუსტებ რძის/შაქრის დეტალს და მოითხოვ ანგარიშს.",
      en: "Read a Hebrew café menu, order politely, clarify a dietary preference, and ask for the check.",
      he: "לקרוא תפריט בעברית, להזמין בנימוס, לברר העדפה ולבקש חשבון.",
    },
    scenarioContext: {
      ka: "უბნის პატარა კაფეში ხარ. დახლთან მენიუა, ბარისტა კი შენს შეკვეთას ელოდება.",
      en: "You are at a neighborhood café counter with a printed Hebrew menu while the barista greets you.",
      he: "אתם בדלפק של בית קפה שכונתי עם תפריט מודפס והבריסטה מקבלת את ההזמנה.",
    },
    learnerRole: { ka: "სტუმარი", en: "Customer", he: "לקוח/ה" },
    partnerRole: { ka: "ბარისტა (სიმულაცია)", en: "Barista (simulated)", he: "בריסטה (סימולציה)" },
    safetyNote: {
      ka: "უსაფრთხო სიმულაცია: არ ითხოვს რეალურ საბანკო ან პირად მონაცემებს.",
      en: "Safe simulated practice: no real payment or personal data is ever requested.",
      he: "תרגול מדומה בטוח: אינו מבקש פרטי תשלום או פרטים אישיים.",
    },
    objectives: [
      {
        ka: "ამოიცანი მენიუში ფასები და ალტერნატიული რძის აღნიშვნა.",
        en: "Identify prices and milk-alternative options on a menu.",
        he: "לזהות מחירים ואפשרויות חלב בתפריט.",
      },
      {
        ka: "ჩამოაყალიბე ზრდილობიანი შეკვეთა სიტყვებით „אפשר / בבקשה“.",
        en: "Place a polite request using expressions such as 'אפשר' or 'בבקשה'.",
        he: "להזמין בנימוס באמצעות 'אפשר' או 'בבקשה'.",
      },
      {
        ka: "დაასრულე შეკვეთა ანგარიშის თხოვნით.",
        en: "Close the interaction by asking for the bill politely.",
        he: "לסיים את השיחה בבקשת חשבון.",
      },
    ],
    requiredSkills: ["reading", "pragmatic", "vocabulary"],
    successCriteria: [
      { ka: "მენიუდან ზუსტი პოზიციისა და ფასის გაგება", en: "Accurately read a menu item and price", he: "הבנה מדויקת של פריט ומחיר בתפריט" },
      { ka: "ზრდილობიანი ფორმის გამოყენება შეკვეთისას", en: "Use polite phrasing when ordering", he: "שימוש בפנייה מנומסת בהזמנה" },
      { ka: "ანგარიშის ნათლად მოთხოვნა", en: "Clearly request the bill", he: "בקשה ברורה של החשבון" },
    ],
    prepVocab: [
      { word: "אֶפְשָׁר", translitKa: "ეფშარ", meaning: { ka: "შეიძლება", en: "May I / Could I have", he: "אפשר" }, example: "אֶפְשָׁר קָפֶה בְּבַקָּשָׁה?" },
      { word: "בְּבַקָּשָׁה", translitKa: "ბევაკაშა", meaning: { ka: "გეთაყვა / გთხოვ", en: "Please", he: "בבקשה" } },
      { word: "חֲלַב שִׁיבּוֹלֶת שׁוּעָל", translitKa: "ხალავ შიბოლეთ შუალ", meaning: { ka: "შვრიის რძე", en: "Oat milk", he: "חלב שיבולת שועל" } },
      { word: "חֶשְׁבּוֹן", translitKa: "ხეშბონ", meaning: { ka: "ანგარიში", en: "Bill / check", he: "חשבון" } },
    ],
    steps: [
      {
        id: "cafe_read_menu",
        order: 1,
        kind: "reading_check",
        title: { ka: "მენიუს წაკითხვა", en: "Read the Menu Notice", he: "קריאת התפריט" },
        contextTitle: { ka: "დახლის მენიუ", en: "Counter Menu Card", he: "לוח התפריט" },
        contextText: "תַּפְרִיט בּוֹקֶר:\n• קָפֶה הָפוּךְ קָטָן — 14 ש״ח\n• תֵּה נַעְנַע — 12 ש״ח\n• קְרוּאָסוֹן שְׁקֵדִים — 16 ש״ח\nהֶעָרָה: חֲלַב שִׁיבּוֹלֶת שׁוּעָל בְּתוֹסֶפֶת 2 ש״ח. לְלֹא גְּלוּטֵן: עוּגִיַּת טְחִינָה.",
        learnerAction: {
          ka: "შეამოწმე, რა ღირს პატარა კაპუჩინო (קפה הפוך קטן) შვრიის რძით და რომელი ნამცხვარია გლუტენის გარეშე.",
          en: "Identify the price for a small latte with oat milk and which snack is gluten-free.",
          he: "זהה כמה עולה קפה הפוך קטן עם חלב שיבולת שועל ואיזה מאפה הוא ללא גלוטן.",
        },
        expectedIntent: { ka: "ფასისა და დიეტური აღნიშვნის ზუსტი ამოცნობა", en: "Verify price calculation and dietary note", he: "אימות חישוב מחיר והערה תזונתית" },
        accessibilityAlt: { ka: "სრული მენიუს ტექსტი ნიკუდით და სტრუქტურირებული არჩევანით.", en: "Full text menu with clear structured options.", he: "טקסט תפריט מלא עם אפשרויות ברורות." },
        choices: [
          { id: "c1", text: "14 ₪ · קרואסון שקדים" },
          { id: "c2", text: "16 ₪ · עוגיית טחינה" },
          { id: "c3", text: "18 ₪ · עוגיית טחינה" },
        ],
        inputPlaceholder: { ka: "აირჩიე სწორი ვარიანტი", en: "Choose the matching summary", he: "בחר את התשובה המתאימה" },
      },
      {
        id: "cafe_order_drink",
        order: 2,
        kind: "dialogue_turn",
        title: { ka: "სასმელის შეკვეთა", en: "Place Your Order", he: "ביצוע ההזמנה" },
        contextTitle: { ka: "ბარისტა გეკითხება", en: "Barista asks", he: "הבריסטה שואלת" },
        contextText: "בוקר טוב! מה תרצה להזמין היום?",
        audioScript: "בוקר טוב! מה תרצה להזמין היום?",
        learnerAction: {
          ka: "უპასუხე ებრაულად: ზრდილობიანად შეუკვეთე ყავა ან ჩაი და მიუთითე რძის ან ზომის დეტალი.",
          en: "Reply in Hebrew: politely order coffee or tea and mention milk or size.",
          he: "ענה/י בעברית: הזמן/י קפה או תה בנימוס וציין/י חלב או גודל.",
        },
        expectedIntent: { ka: "ზრდილობიანი შეკვეთა (სასმელი + პრეფერენცია)", en: "Polite drink order + preference", he: "הזמנת שתייה בנימוס + העדפה" },
        accessibilityAlt: { ka: "წერით ან მიკროფონის ტრანსკრიპტით პასუხი; ხმის მოსმენა არასავალდებულოა.", en: "Text or voice-transcript input; audio listening is optional.", he: "מענה בהקלדה או בהכתבה; שמע אינו חובה." },
        startersSupported: ["אפשר בבקשה קפה הפוך קטן עם חלב שיבולת שועל?", "שלום, אני רוצה תה נענע בבקשה."],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: אפשר קפה הפוך קטן עם חלב שיבולת שועל, בבקשה?", en: "e.g. אפשר קפה הפוך קטן עם חלב שיבולת שועל, בבקשה?", he: "לדוגמה: אפשר קפה הפוך קטן עם חלב שיבולת שועל, בבקשה?" },
      },
      {
        id: "cafe_ask_bill",
        order: 3,
        kind: "dialogue_turn",
        title: { ka: "ანგარიშის მოთხოვნა", en: "Ask for the Bill", he: "בקשת החשבון" },
        contextTitle: { ka: "დასრულება დახლთან", en: "Finishing up", he: "סיום ההזמנה" },
        contextText: "הקפה שלך מוכן! רוצה עוד משהו?",
        audioScript: "הקפה שלך מוכן! רוצה עוד משהו?",
        learnerAction: {
          ka: "უთხარი მადლობა და ზრდილობიანად მოითხოვე ანგარიში (חשבון) ან თქვი, რომ მეტი არაფერი გჭირდება.",
          en: "Thank them and politely ask for the bill or say that is all.",
          he: "הודה בנימוס ובקש את החשבון או ציין שזה הכול.",
        },
        expectedIntent: { ka: "მადლობა და ანგარიშის/გადახდის თხოვნა", en: "Gratitude and bill/payment request", he: "תודה ובקשת חשבון או תשלום" },
        accessibilityAlt: { ka: "სრული ტექსტური კონტექსტი ჩანს ეკრანზე.", en: "Full text context visible on screen.", he: "ההקשר המלא מוצג בטקסט." },
        startersSupported: ["תודה, אפשר חשבון בבקשה?", "לא תודה, רק חשבון בבקשה."],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: תודה רבה, אפשר את החשבון בבקשה?", en: "e.g. תודה רבה, אפשר את החשבון בבקשה?", he: "לדוגמה: תודה רבה, אפשר את החשבון בבקשה?" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Continue practicing a café dialogue in Hebrew: handle an out-of-stock pastry and clarify a drink preference.",
      practiceTab: "cloze",
      summaryNote: {
        ka: "შეგიძლია შენახული სიტყვები კონტექსტურ სავარჯიშოში გაამყარო ან AI მასწავლებელთან განაგრძო.",
        en: "Reinforce these phrases in Cloze practice or continue the scene with the AI Tutor.",
        he: "חזקו את הביטויים בתרגול השלמה או המשיכו עם מורה ה-AI.",
      },
    },
    xpRules: { supported: 15, standard: 25, independent: 35 },
  },
  {
    id: "transit_directions",
    domain: "travel",
    targetLang: "he",
    proficiencyBand: "A1–B1",
    cefrMin: "A1",
    estMinutes: 6,
    missionType: "listening_and_response",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: true,
    prerequisite: null,
    title: {
      ka: "სადგურის ცნობა და გზის კითხვა",
      en: "Read Station Notice & Ask for Platform",
      he: "קריאת הודעת תחנה ושאלת הכוונה",
    },
    outcome: {
      ka: "გაიგებ მატარებლის სადგურის ცვლილების განცხადებას, ჰკითხავ თანამშრომელს ბაქნის შესახებ და დააზუსტებ გადაჯდომას.",
      en: "Understand a platform change notice, ask staff for the right platform, and confirm a transfer.",
      he: "להבין הודעה על שינוי רציף, לשאול איש צוות ולוודא החלפה.",
    },
    scenarioContext: {
      ka: "სარკინიგზო სადგურში ხარ და ბაქნის შეცვლის შესახებ განცხადებას ხედავ.",
      en: "You are at a train station and see a platform notice posted near the concourse.",
      he: "אתם בתחנת רכבת ורואים הודעה על שינוי רציף.",
    },
    learnerRole: { ka: "მგზავრი", en: "Passenger", he: "נוסע/ת" },
    partnerRole: { ka: "სადგურის მორიგე (სიმულაცია)", en: "Station attendant (simulated)", he: "סדרן/ית בתחנה (סימולציה)" },
    safetyNote: {
      ka: "უსაფრთხო პრაქტიკა: ვიყენებთ გამოგონილ მარშრუტებს; არ საჭიროებს რეალურ მდებარეობას.",
      en: "Safe simulated routes only; your real location is never requested or tracked.",
      he: "מסלולים מדומים בלבד; מיקומך האמיתי אינו נאסף לעולם.",
    },
    objectives: [
      { ka: "ამოიცანი შეცვლილი ბაქანი და გასვლის დრო განცხადებიდან.", en: "Extract updated platform number and departure time.", he: "לזהות מספר רציף מעודכן ושעת יציאה." },
      { ka: "იკითხე მიმართულება ზრდილობიანად სიტყვებით „סליחה / איפה הרציף“.", en: "Ask politely where the platform is.", he: "לשאול בנימוס היכן הרציף." },
      { ka: "დაადასტურე, საჭიროა თუ არა გადაჯდომა.", en: "Confirm whether a transfer is needed.", he: "לוודא אם נדרשת החלפה." },
    ],
    requiredSkills: ["reading", "listening", "pragmatic"],
    successCriteria: [
      { ka: "ბაქნისა და დროის სწორად გაგება", en: "Correct platform and time identification", he: "זיהוי נכון של רציף ושעה" },
      { ka: "ბაქნის მკაფიო კითხვა ებრაულად", en: "Clear platform question in Hebrew", he: "שאלה ברורה בעברית לגבי הרציף" },
      { ka: "გადაჯდომის დაზუსტება", en: "Clarify transfer instruction", he: "בירור הוראת החלפה" },
    ],
    prepVocab: [
      { word: "סְלִיחָה", translitKa: "სლიხა", meaning: { ka: "უკაცრავად", en: "Excuse me / sorry", he: "סליחה" } },
      { word: "רָצִיף", translitKa: "რაციფ", meaning: { ka: "ბაქანი", en: "Platform", he: "רציף" } },
      { word: "רַכֶּבֶת", translitKa: "რაქევეთ", meaning: { ka: "მატარებელი", en: "Train", he: "רכבת" } },
      { word: "הַחְלָפָה", translitKa: "ჰახლაფა", meaning: { ka: "გადაჯდომა / შეცვლა", en: "Transfer / change", he: "החלפה" } },
    ],
    steps: [
      {
        id: "transit_notice",
        order: 1,
        kind: "reading_check",
        title: { ka: "განცხადების წაკითხვა", en: "Check the Station Notice", he: "בדיקת הודעת התחנה" },
        contextTitle: { ka: "სადგურის ტაბლო", en: "Station Board", he: "לוח הודעות" },
        contextText: "הוֹדָעָה לַנּוֹסְעִים:\nהָרַכֶּבֶת לְחֵיפָה בְּשָׁעָה 14:20 עָבְרָה מֵרָצִיף 2 לְרָצִיף 5.\nנְסִיעָה יְשִׁירָה, לְלֹא הַחְלָפָה.",
        learnerAction: {
          ka: "განსაზღვრე, რომელი ბაქნიდან გადის მატარებელი და საჭიროა თუ არა გადაჯდომა.",
          en: "Check which platform the train now leaves from and whether a transfer is needed.",
          he: "בדוק מאיזה רציף יוצאת הרכבת והאם יש צורך בהחלפה.",
        },
        expectedIntent: { ka: "განახლებული ბაქნისა და პირდაპირი რეისის გაგება", en: "Identify updated platform and direct trip", he: "זיהוי רציף מעודכן ונסיעה ישירה" },
        accessibilityAlt: { ka: "განცხადება წარმოდგენილია ტექსტად და არჩევანის ბარათებად.", en: "Announcement presented as full text with choice cards.", he: "ההודעה מוצגת כטקסט מלא עם כרטיסי בחירה." },
        choices: [
          { id: "t1", text: "רציף 2 · עם החלפה" },
          { id: "t2", text: "רציף 5 · נסיעה ישירה ללא החלפה" },
          { id: "t3", text: "רציף 5 · עם החלפה ב-14:20" },
        ],
        inputPlaceholder: { ka: "აირჩიე სწორი პასუხი", en: "Select the accurate summary", he: "בחר את התשובה הנכונה" },
      },
      {
        id: "transit_ask",
        order: 2,
        kind: "listening_turn",
        title: { ka: "ბაქნის დაზუსტება თანამშრომელთან", en: "Ask Staff & Confirm", he: "שאלת הכוונה מצוות התחנה" },
        contextTitle: { ka: "მორიგეს შეკითხვა", en: "Attendant prompt", he: "פניית הסדרן" },
        contextText: "שלום, במה אפשר לעזור? לאן אתה נוסע?",
        audioScript: "שלום, במה אפשר לעזור? לאן אתה נוסע?",
        learnerAction: {
          ka: "ჰკითხე ებრაულად, საით არის მე-5 ბაქანი ან სად გადის მატარებელი ჰაიფაში.",
          en: "Ask in Hebrew where platform 5 or the train to Haifa is.",
          he: "שאל/י בעברית איפה רציף 5 או הרכבת לחיפה.",
        },
        expectedIntent: { ka: "თავაზიანი მიმართვა და ბაქნის/მიმართულების კითხვა", en: "Polite greeting and platform/route question", he: "פנייה מנומסת ושאלה על רציף או יעד" },
        accessibilityAlt: { ka: "შეგიძლია მოუსმინო ხმოვან რეპლიკას ან წაიკითხო ტრანსკრიპტი.", en: "Optional TTS audio playback with full readable transcript.", he: "ניתן להאזין לקול או לקרוא את התמליל המלא." },
        startersSupported: ["סליחה, איפה רציף חמש לרכבת לחיפה?", "בוקר טוב, איך מגיעים לרציף 5 בבקשה?"],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: סליחה, איפה רציף 5 לרכבת לחיפה?", en: "e.g. סליחה, איפה רציף 5 לרכבת לחיפה?", he: "לדוגמה: סליחה, איפה רציף 5 לרכבת לחיפה?" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Practice asking for bus or train directions in Hebrew when a platform changes.",
      practiceTab: "scramble",
      summaryNote: {
        ka: "შეინახე ტრანსპორტის სიტყვები ან ივარჯიშე ასოების აწყობაში.",
        en: "Save transit phrases to vocabulary or practice word recall in Scramble.",
        he: "שמרו מילות תחבורה לאוצר המילים או תרגלו בהרכבת מילים.",
      },
    },
    xpRules: { supported: 15, standard: 25, independent: 35 },
  },
  {
    id: "market_shopping",
    domain: "daily_life",
    targetLang: "he",
    proficiencyBand: "A1–A2",
    cefrMin: "A1",
    estMinutes: 5,
    missionType: "interactive_dialogue",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: true,
    prerequisite: null,
    title: {
      ka: "ბაზარში ყიდვა: რაოდენობა და ფასი",
      en: "Market Shopping: Quantity & Price",
      he: "קניות בשוק: כמות ומחיר",
    },
    outcome: {
      ka: "გაიგებ ფასის ეტიკეტს კილოგრამზე, იკითხავ ფასს და შეუკვეთავ სასურველ წონას ან რაოდენობას.",
      en: "Read per-kilogram pricing, ask the total cost, and request a specific quantity politely.",
      he: "להבין תג מחיר לקילו, לשאול מחיר ולבקש כמות מסוימת.",
    },
    scenarioContext: {
      ka: "სასურსათო დახლთან დგახარ და ხილისა და პურის ყიდვა გინდა.",
      en: "You are at a neighborhood produce stall buying fruit and bread.",
      he: "אתם בדוכן פירות ולחם שכונתי.",
    },
    learnerRole: { ka: "მყიდველი", en: "Shopper", he: "קונה" },
    partnerRole: { ka: "გამყიდველი (სიმულაცია)", en: "Vendor (simulated)", he: "מוכר/ת (סימולציה)" },
    safetyNote: {
      ka: "უსაფრთხო სიმულაცია გამოგონილი ფასებით.",
      en: "Simulated market scenario with fictional prices.",
      he: "סצנת שוק מדומה עם מחירים לדוגמה.",
    },
    objectives: [
      { ka: "გაარჩიე ერთეულისა და კილოგრამის ფასი.", en: "Distinguish unit price from per-kilogram price.", he: "להבחין בין מחיר ליחידה למחיר לקילו." },
      { ka: "მოითხოვე რაოდენობა და იკითხე ჯამური ფასი.", en: "Ask for a quantity and confirm the total price.", he: "לבקש כמות ולשאול מה הסכום הכולל." },
    ],
    requiredSkills: ["vocabulary", "reading", "pragmatic"],
    successCriteria: [
      { ka: "ფასის გამოთვლის სიზუსტე", en: "Accurate price reading", he: "חישוב מחיר נכון" },
      { ka: "გამყიდველთან ზრდილობიანი კომუნიკაცია", en: "Polite quantity/price request", he: "בקשה מנומסת של כמות ומחיר" },
    ],
    prepVocab: [
      { word: "כַּמָּה זֶה עוֹלֶה", translitKa: "ქამა ზე ოლე", meaning: { ka: "რა ღირს ეს?", en: "How much does this cost?", he: "כמה זה עולה?" } },
      { word: "קִילוֹ", translitKa: "კილო", meaning: { ka: "კილოგრამი", en: "Kilogram", he: "קילו" } },
      { word: "טָרִי", translitKa: "ტარი", meaning: { ka: "ახალი / ქორფა", en: "Fresh", he: "טרי" } },
    ],
    steps: [
      {
        id: "market_label",
        order: 1,
        kind: "reading_check",
        title: { ka: "ფასის ეტიკეტის წაკითხვა", en: "Check Price Tags", he: "קריאת תגי המחיר" },
        contextTitle: { ka: "დახლის ფასები", en: "Stall Price Board", he: "שלט מחירים" },
        contextText: "תַּפּוּחִים — 10 ש״ח לְקִילוֹ\nתּוּתִים — 15 ש״ח לְסַלְסִלָּה\nלֶחֶם טָרִי — 14 ש״ח לְיְחִידָה",
        learnerAction: {
          ka: "რა ეღირება 2 კილო ვაშლი (תפוחים) და 1 კალათა მარწყვი (תותים)?",
          en: "Calculate the cost of 2 kg of apples and 1 basket of strawberries.",
          he: "כמה יעלו 2 קילו תפוחים וסלסילה אחת של תותים?",
        },
        expectedIntent: { ka: "ჯამური ღირებულების გამოთვლა", en: "Compute item prices accurately", he: "חישוב סכום הפריטים" },
        accessibilityAlt: { ka: "ეტიკეტების ტექსტი და არჩევანის ბარათები.", en: "Text labels and accessible options.", he: "תוויות טקסט ואפשרויות נגישות." },
        choices: [
          { id: "m1", text: "25 ₪" },
          { id: "m2", text: "35 ₪" },
          { id: "m3", text: "40 ₪" },
        ],
        inputPlaceholder: { ka: "აირჩიე სწორი ჯამი", en: "Select the total", he: "בחר את הסכום" },
      },
      {
        id: "market_buy",
        order: 2,
        kind: "dialogue_turn",
        title: { ka: "რაოდენობის მოთხოვნა და ფასის კითხვა", en: "Ask & Order Produce", he: "בקשת כמות ושאלת מחיר" },
        contextTitle: { ka: "გამყიდველი გელოდება", en: "Vendor", he: "המוכר" },
        contextText: "שלום! התותים והתפוחים טריים היום. מה לשים לך?",
        audioScript: "שלום! התותים והתפוחים טריים היום. מה לשים לך?",
        learnerAction: {
          ka: "სთხოვე გამყიდველს სასურველი რაოდენობა (მაგ. კილო ვაშლი) და ჰკითხე, რა ღირს.",
          en: "Ask in Hebrew for an amount (e.g., 1 kg of apples) and ask how much it costs.",
          he: "בקש/י כמות בעברית (למשל קילו תפוחים) ושאל/י כמה זה עולה.",
        },
        expectedIntent: { ka: "რაოდენობის დასახელება და ფასის კითხვა", en: "Specify quantity and ask price", he: "ציון כמות ושאלת מחיר" },
        accessibilityAlt: { ka: "წერითი პასუხი და მარტივი საყრდენი ფრაზები.", en: "Written reply with optional starters.", he: "מענה בכתב עם פתיחים אופציונליים." },
        startersSupported: ["אפשר קילו תפוחים בבקשה? כמה זה עולה?", "תודה, אני רוצה סלסילה של תותים ולחם טרי. כמה הכול?"],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: אפשר קילו תפוחים בבקשה? כמה זה עולה?", en: "e.g. אפשר קילו תפוחים בבקשה? כמה זה עולה?", he: "לדוגמה: אפשר קילו תפוחים בבקשה? כמה זה עולה?" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Role-play buying vegetables and fresh bread at a Hebrew neighborhood market.",
      practiceTab: "cloze",
      summaryNote: {
        ka: "კარგი დასაწყისია! გაიმეორე ბაზრის სიტყვები ლექსიკონში.",
        en: "Great start — add these words to your spaced-repetition queue.",
        he: "התחלה מצוינת — שמרו את המילים לחזרה.",
      },
    },
    xpRules: { supported: 15, standard: 25, independent: 35 },
  },
  {
    id: "hotel_issue",
    domain: "travel",
    targetLang: "en",
    proficiencyBand: "A2–B1",
    cefrMin: "A2",
    estMinutes: 7,
    missionType: "multi_step_scenario",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: true,
    prerequisite: null,
    title: {
      ka: "სასტუმროს პრობლემის მოგვარება",
      en: "Resolve a Hotel Room Issue",
      he: "פתרון בעיה בחדר מלון",
    },
    outcome: {
      ka: "ზრდილობიანად აღწერ ოთახში არსებულ ხარვეზს, უპასუხებ რეცეფციის შეთავაზებას და დაწერ მოკლე წერილობით თხოვნას.",
      en: "Politely explain a room problem at reception, choose a practical fix, and write a clear follow-up request.",
      he: "לתאר בנימוס בעיה בחדר, לבחור פתרון מעשי ולכתוב בקשת המשך ברורה.",
    },
    scenarioContext: {
      ka: "გამოგონილი სასტუმროს ნომერში კონდიციონერი ხმაურობს და დამატებითი პირსახოცი გჭირდება.",
      en: "In a fictional hotel stay, the air conditioning is noisy and an extra towel is missing.",
      he: "בשהות מדומה במלון, המזגן רועש וחסרה מגבת נוספת.",
    },
    learnerRole: { ka: "სტუმარი", en: "Guest", he: "אורח/ת" },
    partnerRole: { ka: "მიმღები (სიმულაცია)", en: "Front desk (simulated)", he: "פקיד/ת קבלה (סימולציה)" },
    safetyNote: {
      ka: "გამოგონილი ჯავშანი — არ შეიყვანო რეალური პასპორტის ან ბარათის ნომერი.",
      en: "Fictional stay only — never enter real passport, booking, or card numbers.",
      he: "אירוח מדומה בלבד — אין להזין פרטי דרכון, הזמנה או אשראי אמיתיים.",
    },
    objectives: [
      { ka: "მკაფიოდ და თავაზიანად ახსენი ოთახის პრობლემა ინგლისურად.", en: "State the room problem calmly and politely in English.", he: "להציג את הבעיה בחדר ברוגע ובנימוס באנגלית." },
      { ka: "შეთანხმდი გამოსავალზე (შეკეთება ან ოთახის შეცვლა).", en: "Agree on a solution (repair check or room change).", he: "להסכים על פתרון (בדיקה טכנית או החלפת חדר)." },
      { ka: "დაწერე მოკლე წერილობითი შეტყობინება მიმღებისთვის.", en: "Write a concise front-desk message confirming your request.", he: "לכתוב הודעה קצרה וברורה לדלפק הקבלה." },
    ],
    requiredSkills: ["pragmatic", "writing", "reading"],
    successCriteria: [
      { ka: "პრობლემისა და თხოვნის ნათელი ფორმულირება", en: "Clear problem description + polite request", he: "תיאור ברור של הבעיה + בקשה מנומסת" },
      { ka: "წერილობითი შეტყობინება მოთხოვნითა და დროით", en: "Written note specifying item/timing", he: "הודעה כתובה עם פרטים וזמן" },
    ],
    prepVocab: [
      { word: "quiet room", meaning: { ka: "მშვიდი ოთახი", en: "Quiet room", he: "חדר שקט" } },
      { word: "air conditioning", meaning: { ka: "კონდიციონერი", en: "Air conditioning", he: "מיזוג אוויר" } },
      { word: "maintenance", meaning: { ka: "ტექნიკური მომსახურება", en: "Maintenance / repair", he: "תחזוקה / תיקון" } },
      { word: "Could you please", meaning: { ka: "თუ შეიძლება, შეგიძლიათ…", en: "Polite request starter", he: "האם תוכלו בבקשה" } },
    ],
    steps: [
      {
        id: "hotel_explain_issue",
        order: 1,
        kind: "dialogue_turn",
        title: { ka: "პრობლემის აღწერა მიმღებთან", en: "Explain the Issue", he: "תיאור הבעיה בקבלה" },
        contextTitle: { ka: "მიმღები პასუხობს", en: "Front desk", he: "קבלה" },
        contextText: "Good evening! Welcome to Horizon Hotel. How can I help you with room 204?",
        audioScript: "Good evening! Welcome to Horizon Hotel. How can I help you with room 204?",
        learnerAction: {
          ka: "უპასუხე ინგლისურად: ახსენი, რომ კონდიციონერი ხმაურობს და გთხოვე შემოწმება ან მშვიდი ოთახი.",
          en: "Reply in English: explain the AC noise and ask politely for a check or a quieter room.",
          he: "ענה/י באנגלית: הסבר/י שהמזגן רועש ובקש/י בדיקה או חדר שקט יותר.",
        },
        expectedIntent: { ka: "პრობლემის დასახელება + კონსტრუქციული თხოვნა", en: "Describe problem + ask for fix or room switch", he: "תיאור תקלה + בקשת פתרון" },
        accessibilityAlt: { ka: "წერითი ინგლისური პასუხი საყრდენი ფრაზების არჩევითი ჩვენებით.", en: "Written English reply with optional phrase starters.", he: "מענה כתוב באנגלית עם פתיחים אפשריים." },
        startersSupported: ["Excuse me, the air conditioning in room 204 is very noisy. Could someone check it or could I move to a quiet room?"],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "Write your polite request in English…", en: "Write your polite request in English…", he: "כתוב/י את הבקשה בנימוס באנגלית…" },
      },
      {
        id: "hotel_written_followup",
        order: 2,
        kind: "writing_task",
        title: { ka: "წერილობითი შეტყობინება მიმღებისთვის", en: "Write Desk Follow-up Note", he: "כתיבת הודעה לקבלה" },
        contextTitle: { ka: "მიმღების შეტყობინება", en: "Front Desk Update", he: "עדכון מהקבלה" },
        contextText: "We can send maintenance in 20 minutes or move you to room 308 tomorrow morning. Please send us a quick note confirming your preference and if you need extra towels.",
        learnerAction: {
          ka: "დაწერე მოკლე შეტყობინება ინგლისურად: აირჩიე ერთ-ერთი ვარიანტი (შეკეთება ან 308 ოთახი), ახსენე პირსახოცი და მადლობა.",
          en: "Write a short English message choosing maintenance or room 308, asking for extra towels, and thanking them.",
          he: "כתוב/י הודעה קצרה באנגלית: בחר/י תחזוקה או חדר 308, בקש/י מגבות והודה/י.",
        },
        expectedIntent: { ka: "მკაფიო წერილობითი დადასტურება + თავაზიანი ტონი", en: "Clear written confirmation + polite tone", he: "אישור כתוב ברור + נימוס" },
        accessibilityAlt: { ka: "ტექსტური რედაქტორი მკაფიო შეფასების კრიტერიუმებით.", en: "Text editor with transparent rubric criteria.", he: "עורך טקסט עם קריטריוני הערכה גלויים." },
        startersSupported: ["Thank you! Could you send maintenance in 20 minutes and also bring an extra towel, please?"],
        supportsAiEval: true,
        inputPlaceholder: { ka: "Write a short polite message in English…", en: "Write a short polite message in English…", he: "כתוב/י הודעה קצרה ומנומסת באנגלית…" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Practice handling a hotel check-in request or room change politely in English.",
      practiceTab: "cloze",
      summaryNote: {
        ka: "შეგიძლია ინგლისური თავაზიანი თხოვნები AI მასწავლებელთან განავრცო.",
        en: "Continue practicing polite hospitality requests with the AI Tutor.",
        he: "תרגלו בקשות מנומסות נוספות עם מורה ה-AI.",
      },
    },
    xpRules: { supported: 20, standard: 30, independent: 45 },
  },
  {
    id: "study_group_plan",
    domain: "study",
    targetLang: "he",
    proficiencyBand: "A2–B1",
    cefrMin: "A2",
    estMinutes: 6,
    missionType: "reading_and_reply",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: false,
    prerequisite: null,
    title: {
      ka: "სასწავლო ჯგუფის შეხვედრის დაგეგმვა",
      en: "Coordinate a Study Group Plan",
      he: "תיאום מפגש קבוצת לימוד",
    },
    outcome: {
      ka: "წაიკითხავ თანაკურსელის შეტყობინებას, შეარჩევ თავსებად დროს და შესთავაზებ ერთობლივი დავალების თემას.",
      en: "Read a classmate's study message, propose a matching time, and agree on what to review together.",
      he: "לקרוא הודעה מעמית ללימודים, להציע שעה מתאימה ולסכם נושא לחזרה.",
    },
    scenarioContext: {
      ka: "თანაკურსელი გწერს ებრაულად შუალედური ტექსტის ერთობლივად გამეორების შესახებ.",
      en: "A classmate texts you in Hebrew to set up a study session before next week's quiz.",
      he: "חבר/ה לקורס שולח/ת הודעה בעברית כדי לתאם חזרה לפני הבוחן.",
    },
    learnerRole: { ka: "სტუდენტი", en: "Student", he: "סטודנט/ית" },
    partnerRole: { ka: "თანაკურსელი (სიმულაცია)", en: "Classmate (simulated)", he: "עמית/ה ללימודים (סימולציה)" },
    safetyNote: {
      ka: "უსაფრთხო სასწავლო სცენარი; არ ითხოვს პირად ტელეფონს ან მისამართს.",
      en: "Safe study scenario; no real phone numbers or addresses needed.",
      he: "תרחיש לימודי בטוח; ללא מספרי טלפון או כתובות אמיתיות.",
    },
    objectives: [
      { ka: "გაიგე, რომელი დღეები აქვს თავისუფალი თანაკურსელს.", en: "Identify available days and study topic from the message.", he: "לזהות ימים פנויים ונושא לימוד מההודעה." },
      { ka: "დაწერე პასუხი თავისუფალი დროისა და სამუშაო თემის მითითებით.", en: "Write a reply proposing a time and section to review.", he: "לכתוב תשובה עם הצעת שעה ונושא לחזרה." },
    ],
    requiredSkills: ["reading", "writing", "pragmatic"],
    successCriteria: [
      { ka: "შეტყობინებიდან გრაფიკის ზუსტი ამოკითხვა", en: "Accurate schedule comprehension", he: "הבנה מדויקת של לוח הזמנים" },
      { ka: "მკაფიო შეთავაზება ებრაულად დღისა და თემის შესახებ", en: "Clear Hebrew reply with day/time and topic", he: "תשובה ברורה בעברית עם יום/שעה ונושא" },
    ],
    prepVocab: [
      { word: "לְהִתְכּוֹנֵן", translitKa: "ლეჰითქონენ", meaning: { ka: "მომზადება", en: "To prepare", he: "להתכונן" } },
      { word: "פָּנוּי / פְּנוּיָה", translitKa: "ფანუი / ფნუია", meaning: { ka: "თავისუფალი (მამრ./მდედრ.)", en: "Free / available", he: "פנוי / פנויה" } },
      { word: "סִפְרִיָּה", translitKa: "სიფრია", meaning: { ka: "ბიბლიოთეკა", en: "Library", he: "ספרייה" } },
    ],
    steps: [
      {
        id: "study_read_msg",
        order: 1,
        kind: "reading_check",
        title: { ka: "შეტყობინების წაკითხვა", en: "Read Classmate's Note", he: "קריאת ההודעה" },
        contextTitle: { ka: "სასწავლო ჩათი (სიმულაცია)", en: "Study Chat (simulated)", he: "צ'אט לימודי (סימולציה)" },
        contextText: "היי! רוצה להתכונן יחד למבחן בפעלים? אני פנוי ביום שלישי ב-17:00 או ביום רביעי ב-16:00 בספרייה.",
        learnerAction: {
          ka: "რომელ დღეებს და თემას გთავაზობს თანაკურსელი?",
          en: "Which topic and meeting times does your classmate propose?",
          he: "איזה נושא ואילו זמנים מציע העמית?",
        },
        expectedIntent: { ka: "თემისა და თავისუფალი საათების ზუსტი გაგება", en: "Verify topic and time slots", he: "אימות נושא ושעות פנויות" },
        accessibilityAlt: { ka: "სტრუქტურირებული არჩევანი წაკითხულის გასამყარებლად.", en: "Structured choice check.", he: "בדיקת הבנה מובנית." },
        choices: [
          { id: "s1", text: "מבחן במילים · יום שני 17:00" },
          { id: "s2", text: "מבחן בפעלים · שלישי 17:00 או רביעי 16:00" },
          { id: "s3", text: "קריאת טקסט · חמישי 16:00" },
        ],
        inputPlaceholder: { ka: "აირჩიე სწორი ვარიანტი", en: "Select the matching option", he: "בחר את האפשרות הנכונה" },
      },
      {
        id: "study_reply",
        order: 2,
        kind: "writing_task",
        title: { ka: "შეხვედრის დადასტურება", en: "Confirm Time & Focus", he: "אישור שעה ונושא" },
        contextTitle: { ka: "პასუხის გაგზავნა", en: "Your Reply", he: "התשובה שלך" },
        contextText: "בחר/י יום מתאים (שלישי או רביעי) וכתוב/י שנחזור על הפעלים בספרייה.",
        learnerAction: {
          ka: "დაწერე ებრაული პასუხი: დაეთანხმე სამშაბათს ან ოთხშაბათს და ახსენე ზმნების (פעלים) ან ტექსტის გამეორება.",
          en: "Write in Hebrew agreeing to Tuesday or Wednesday and mentioning verbs/review at the library.",
          he: "כתוב/י בעברית הסכמה ליום שלישי או רביעי ואזכור של חזרה על פעלים בספרייה.",
        },
        expectedIntent: { ka: "დღის დადასტურება და სასწავლო თემის შეჯამება", en: "Confirm meeting day and study focus", he: "אישור יום מפגש ונושא לימוד" },
        accessibilityAlt: { ka: "წერითი სავარჯიშო საყრდენი ნიმუშებით.", en: "Writing task with optional scaffolding.", he: "משימת כתיבה עם תמיכה אופציונלית." },
        startersSupported: ["מעולה! אני פנוי ביום שלישי ב-17:00 בספרייה, נתכונן יחד על הפעלים."],
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: מעולה! יום שלישי ב-17:00 מתאים לי, נחזור על הפעלים.", en: "e.g. מעולה! יום שלישי ב-17:00 מתאים לי, נחזור על הפעלים.", he: "לדוגמה: מעולה! יום שלישי ב-17:00 מתאים לי, נחזור על הפעלים." },
      },
    ],
    followUp: {
      teacherScenePrompt: "Discuss a class assignment and schedule a study session in Hebrew.",
      practiceTab: "roots",
      summaryNote: {
        ka: "შეგიძლია ზმნების ფესვები გააანალიზო ფესვების განყოფილებაში.",
        en: "Explore Hebrew verb roots further in the Roots analyzer.",
        he: "המשיכו לחקור שורשים בעברית בניתוח השורשים.",
      },
    },
    xpRules: { supported: 20, standard: 30, independent: 40 },
  },
  {
    id: "clinic_appointment",
    domain: "daily_life",
    targetLang: "he",
    proficiencyBand: "A2–B1",
    cefrMin: "A2",
    estMinutes: 7,
    missionType: "writing_request",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: false,
    prerequisite: {
      missionIds: ["cafe_order"],
      minDevelopingSkill: "reading",
      explanation: {
        ka: "გაიხსნება „კაფეში შეკვეთის“ დასრულების ან კითხვის საბაზისო მტკიცებულების მოპოვების შემდეგ.",
        en: "Unlocks after completing 'Order at a Café' or demonstrating developing Reading skill evidence.",
        he: "נפתח לאחר השלמת 'הזמנה בבית קפה' או הצגת ראיית קריאה מתפתחת.",
      },
    },
    title: {
      ka: "ექიმთან ვიზიტის ჩანიშვნა",
      en: "Book a Routine Clinic Appointment",
      he: "קביעת תור שגרתי במרפאה",
    },
    outcome: {
      ka: "წაიკითხავ კლინიკის მიღების საათებს, აირჩევ თავისუფალ დროს და ჩამოაყალიბებ ზრდილობიან წერილობით მოთხოვნას.",
      en: "Read clinic hours, select an open slot, and write a clear polite appointment request.",
      he: "לקרוא שעות קבלה במרפאה, לבחור מועד ולכתוב בקשה מנומסת.",
    },
    scenarioContext: {
      ka: "გჭირდება რუტინული შემოწმებისთვის ვიზიტის ჩანიშვნა უბნის კლინიკაში.",
      en: "You need to book a routine check-up slot using posted clinic hours.",
      he: "עליכם לקבוע תור לבדיקה שגרתית לפי שעות הפתיחה המפורסמות.",
    },
    learnerRole: { ka: "პაციენტი (გამოგონილი)", en: "Patient (fictional)", he: "מטופל/ת (בדוי)" },
    partnerRole: { ka: "რეგისტრატურა (სიმულაცია)", en: "Reception (simulated)", he: "מזכירות (סימולציה)" },
    safetyNote: {
      ka: "მხოლოდ ენის პრაქტიკა: არ შეიყვანო რეალური პირადი ნომერი, მისამართი ან სამედიცინო ისტორია.",
      en: "Language practice only: never enter real ID numbers, addresses, or personal health history.",
      he: "תרגול שפה בלבד: אין להזין תעודת זהות, כתובת או מידע רפואי אישי.",
    },
    objectives: [
      { ka: "ამოიკითხე მიღების დღეები და საათები სწორად.", en: "Read clinic opening hours accurately.", he: "לקרוא את שעות הקבלה במדויק." },
      { ka: "შეადგინე თავაზიანი თხოვნა ვიზიტის დროის მითითებით.", en: "Compose a polite appointment request with a valid time slot.", he: "לנסח בקשת תור מנומסת למועד זמין." },
    ],
    requiredSkills: ["reading", "writing", "pragmatic"],
    successCriteria: [
      { ka: "ხელმისაწვდომი საათის სწორად შერჩევა", en: "Valid time slot selected from clinic schedule", he: "בחירת מועד פנוי מלוח המרפאה" },
      { ka: "ზრდილობიანი ფორმულაცია ებრაულად", en: "Polite Hebrew appointment request", he: "ניסוח מנומס של בקשת התור" },
    ],
    prepVocab: [
      { word: "תּוֹר", translitKa: "თორ", meaning: { ka: "ვიზიტი / რიგი", en: "Appointment / turn", he: "תור" } },
      { word: "מִרְפָּאָה", translitKa: "მირფაა", meaning: { ka: "კლინიკა", en: "Clinic", he: "מרפאה" } },
      { word: "בְּדִיקָה שִׁגְרָתִית", translitKa: "ბდიკა შიგრათით", meaning: { ka: "გეგმიური შემოწმება", en: "Routine check-up", he: "בדיקה שגרתית" } },
    ],
    steps: [
      {
        id: "clinic_hours",
        order: 1,
        kind: "reading_check",
        title: { ka: "მიღების საათების შემოწმება", en: "Read Clinic Schedule", he: "בדיקת שעות הקבלה" },
        contextTitle: { ka: "კლინიკის განრიგი", en: "Clinic Hours Notice", he: "לוח שעות המרפאה" },
        contextText: "שְׁעוֹת קַבָּלָה — מִרְפָּאַת בֹּקֶר:\nיָמִים א׳–ד׳: 08:30–13:00\nיוֹם ה׳: סָגוּר לִבְדִיקוֹת שִׁגְרָה (חֵרוּם בִּלְבַד)\nבַּקָּשַׁת תּוֹר: לִכְתֹּב יוֹם, שָׁעָה מֻעֲדֶפֶת וְסוּג בְּדִיקָה.",
        learnerAction: {
          ka: "რომელი ვიზიტი შეიძლება ჩაინიშნოს ამ განრიგით?",
          en: "Which routine check-up time fits the published schedule?",
          he: "איזה מועד מתאים לבדיקה שגרתית לפי הלוח?",
        },
        expectedIntent: { ka: "სამუშაო საათებისა და შეზღუდვის გაგება", en: "Identify valid appointment hours", he: "זיהוי שעות פתיחה תקינות" },
        accessibilityAlt: { ka: "სრული განრიგის ტექსტი მკაფიო ვარიანტებით.", en: "Full schedule text with accessible choices.", he: "לוח זמנים מלא עם אפשרויות ברורות." },
        choices: [
          { id: "cl1", text: "יום ה׳ ב-10:00 — בדיקה שגרתית" },
          { id: "cl2", text: "יום ג׳ ב-10:30 — בדיקה שגרתית" },
          { id: "cl3", text: "יום ב׳ ב-16:00 — בדיקה שגרתית" },
        ],
        inputPlaceholder: { ka: "აირჩიე თავსებადი დრო", en: "Select the valid appointment time", he: "בחר מועד תקין" },
      },
      {
        id: "clinic_request",
        order: 2,
        kind: "writing_task",
        title: { ka: "ვიზიტის მოთხოვნის დაწერა", en: "Write Appointment Request", he: "כתיבת בקשת תור" },
        contextTitle: { ka: "სარეგისტრაციო შეტყობინება", en: "Clinic Booking Note", he: "הודעה למרפאה" },
        contextText: "כתוב/י בקשה קצרה לתור (בלי פרטים אישיים אמיתיים) עבור בדיקה שגרתית ביום ג׳ בבוקר.",
        learnerAction: {
          ka: "დაწერე ებრაულად: ითხოვე თორი (תור) გეგმიურ შემოწმებაზე (בדיקה) სამშაბათს დილით.",
          en: "Write in Hebrew requesting an appointment (תור) for a routine check-up on Tuesday morning.",
          he: "כתוב/י בעברית בקשה לקביעת תור לבדיקה שגרתית ביום שלישי בבוקר.",
        },
        expectedIntent: { ka: "ვიზიტის მოთხოვნა + დღე/დრო + ზრდილობა", en: "Appointment request + day/time + politeness", he: "בקשת תור + יום/שעה + נימוס" },
        accessibilityAlt: { ka: "ტექსტური ველი საყრდენი ნიმუშით.", en: "Text editor with optional phrase scaffolding.", he: "שדה כתיבה עם תמיכה אופציונלית." },
        startersSupported: ["שלום, אפשר לקבוע תור לבדיקה שגרתית ביום שלישי ב-10:30, בבקשה?"],
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: שלום, אני מבקש לקבוע תור לבדיקה ביום שלישי בבוקר, תודה.", en: "e.g. שלום, אני מבקש לקבוע תור לבדיקה ביום שלישי בבוקר, תודה.", he: "לדוגמה: שלום, אשמח לקבוע תור לבדיקה ביום שלישי בבוקר, תודה." },
      },
    ],
    followUp: {
      teacherScenePrompt: "Practice scheduling or rescheduling an appointment politely in Hebrew without sharing personal info.",
      practiceTab: "cloze",
      summaryNote: {
        ka: "შეგიძლია ოფიციალური მიმართვის ფრაზები AI მასწავლებელთან განამტკიცო.",
        en: "Continue practicing scheduling dialogues with the AI Tutor.",
        he: "המשיכו לתרגל קביעת תורים עם מורה ה-AI.",
      },
    },
    xpRules: { supported: 20, standard: 30, independent: 45 },
  },
  {
    id: "job_interview",
    domain: "work",
    targetLang: "en",
    proficiencyBand: "B1–B2",
    cefrMin: "B1",
    estMinutes: 8,
    missionType: "multi_step_scenario",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: false,
    prerequisite: {
      missionIds: ["hotel_issue"],
      minDevelopingSkill: "pragmatic",
      explanation: {
        ka: "გაიხსნება „სასტუმროს პრობლემის“ დასრულების ან პრაგმატული კომუნიკაციის განვითარებადი დონის დადასტურების შემდეგ.",
        en: "Unlocks after completing 'Resolve a Hotel Room Issue' or showing developing Pragmatic skill evidence.",
        he: "נפתח לאחר השלמת 'פתרון בעיה בחדר מלון' או ראיה מתפתחת בתקשורת פרגמטית.",
      },
    },
    title: {
      ka: "სამუშაო გასაუბრება: გამოცდილება და კითხვა",
      en: "Job Interview: Present Experience & Ask Smart Questions",
      he: "ראיון עבודה: הצגת ניסיון ושאלות ממוקדות",
    },
    outcome: {
      ka: "მოკლედ და კონკრეტულად აღწერ სამუშაო გამოცდილებას მაგალითით, დაუსვამ გონივრულ კითხვას გუნდს და დაწერ სამადლობელ წერილს.",
      en: "Explain a past accomplishment clearly, ask a thoughtful role question, and draft a concise thank-you reply.",
      he: "להציג הישג מקצועי בדוגמה ברורה, לשאול שאלה חכמה ולנסח הודעת תודה.",
    },
    scenarioContext: {
      ka: "საერთაშორისო გუნდის გასაუბრების სიმულაცია. გამოიყენე გამოგონილი ან განზოგადებული პროექტის მაგალითი.",
      en: "Simulated team interview practice. Use fictional or general project examples—no private employer secrets.",
      he: "סימולציית ראיון עבודה. השתמשו בדוגמאות כלליות או בדויות ללא פרטים סודיים.",
    },
    learnerRole: { ka: "კანდიდატი (სიმულაცია)", en: "Candidate (simulated)", he: "מועמד/ת (סימולציה)" },
    partnerRole: { ka: "გასაუბრების წამყვანი (სიმულაცია)", en: "Interviewer (simulated)", he: "מראיין/ת (סימולציה)" },
    safetyNote: {
      ka: "სასწავლო სიმულაცია — არ წარმოადგენს ოფიციალურ შეფასებას ან დასაქმების გარანტიას.",
      en: "Educational simulation only — never an official hiring assessment or real interview record.",
      he: "סימולציה לימודית בלבד — אינה הערכת גיוס רשמית.",
    },
    objectives: [
      { ka: "ჩამოაყალიბე პასუხი მოქმედებაზე და შედეგზე დაყრდნობით.", en: "Structure an experience answer with action and outcome.", he: "לבנות תשובה עם פעולה ותוצאה ברורה." },
      { ka: "დაუსვი ინტერვიუერს კითხვა გუნდის მუშაობის შესახებ.", en: "Ask an insightful question about team collaboration or onboarding.", he: "לשאול שאלה עניינית על עבודת הצוות." },
    ],
    requiredSkills: ["pragmatic", "writing", "speaking"],
    successCriteria: [
      { ka: "კონკრეტული მაგალითისა და შედეგის ახსნა", en: "Specific example + outcome explained clearly", he: "הצגת דוגמה קונקרטית ותוצאה" },
      { ka: "პროფესიული კითხვის დასმა", en: "Relevant role question", he: "שאלה מקצועית רלוונטית" },
    ],
    prepVocab: [
      { word: "collaborated on", meaning: { ka: "ერთად ვიმუშავეთ (პროექტზე)", en: "Worked together on", he: "שיתפתי פעולה ב..." } },
      { word: "result / outcome", meaning: { ka: "შედეგი", en: "Measurable effect", he: "תוצאה" } },
      { word: "onboarding", meaning: { ka: "გუნდში ადაპტაცია", en: "Joining and ramping up", he: "קליטה וחפיפה בצוות" } },
    ],
    steps: [
      {
        id: "interview_example",
        order: 1,
        kind: "dialogue_turn",
        title: { ka: "გამოცდილების აღწერა", en: "Describe a Project Example", he: "תיאור ניסיון בפרויקט" },
        contextTitle: { ka: "ინტერვიუერის შეკითხვა", en: "Interviewer", he: "המראיין" },
        contextText: "Tell me about a time you solved a practical problem or improved how your team worked together.",
        audioScript: "Tell me about a time you solved a practical problem or improved how your team worked together.",
        learnerAction: {
          ka: "უპასუხე ინგლისურად 2–3 წინადადებით: აღწერე სიტუაცია, რა გააკეთე და რა შედეგი მიიღეთ.",
          en: "Answer in English (2–3 sentences): describe a situation, your action, and the result.",
          he: "ענה/י באנגלית (2–3 משפטים): תאר/י מצב, פעולה שביצעת ותוצאה.",
        },
        expectedIntent: { ka: "მოქმედებისა და შედეგის სტრუქტურირებული გადმოცემა", en: "Explain action and positive outcome", he: "הסבר של פעולה ותוצאה" },
        accessibilityAlt: { ka: "წერითი ინგლისური პასუხი; საყრდენი სტრუქტურა ხელმისაწვდომია მხარდაჭერილ რეჟიმში.", en: "Written response with optional structure prompts in Supported tier.", he: "תשובה כתובה עם תבנית עזר ברמה התומכת." },
        startersSupported: ["In a recent team project, our schedule was unclear, so I created a shared weekly checklist and reduced missed deadlines."],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "Describe what you did and the result in English…", en: "Describe what you did and the result in English…", he: "תאר/י את הפעולה והתוצאה באנגלית…" },
      },
      {
        id: "interview_question",
        order: 2,
        kind: "writing_task",
        title: { ka: "კითხვის დასმა და მადლობის წერილი", en: "Ask a Question & Follow-up", he: "שאלת מועמד והודעת המשך" },
        contextTitle: { ka: "ინტერვიუს დასასრული", en: "Closing question", he: "סיום הראיון" },
        contextText: "Thanks for sharing that example! Before we wrap up, what questions do you have for us about the role or team?",
        learnerAction: {
          ka: "დაუსვი ინგლისურად ერთი კითხვა გუნდის პროცესზე ან პირველი თვის მოლოდინებზე და მადლობა გადაუხადე.",
          en: "Ask one question in English about team workflow, onboarding, or expectations, and include a polite thank-you.",
          he: "שאל/י שאלה באנגלית על תהליכי הצוות או הציפיות והודה/י למראיין.",
        },
        expectedIntent: { ka: "პროფესიული კითხვა + თავაზიანი დასასრული", en: "Thoughtful interview question + thank you", he: "שאלה מקצועית + סיום מנומס" },
        accessibilityAlt: { ka: "მშვიდი ტექსტური პასუხის ველი კრიტერიუმების შემოწმებით.", en: "Calm writing workspace with rubric checks.", he: "מרחב כתיבה עם בדיקת קריטריונים." },
        startersSupported: ["Thank you for your time! What does a successful first month look like for someone joining this team?"],
        supportsAiEval: true,
        inputPlaceholder: { ka: "Write your question and thank-you in English…", en: "Write your question and thank-you in English…", he: "כתוב/י שאלה ותודה באנגלית…" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Simulate a calm B1/B2 English job interview practice round with structured feedback.",
      practiceTab: "cloze",
      summaryNote: {
        ka: "შეგიძლია განაგრძო გასაუბრების სრული დიალოგი AI მასწავლებელთან.",
        en: "Continue practicing full interview conversations with the AI Tutor.",
        he: "המשיכו לתרגל שיחות ראיון עם מורה ה-AI.",
      },
    },
    xpRules: { supported: 25, standard: 35, independent: 50 },
  },
  {
    id: "polite_opinion",
    domain: "social",
    targetLang: "en",
    proficiencyBand: "B1–B2",
    cefrMin: "B1",
    estMinutes: 7,
    missionType: "interactive_dialogue",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: false,
    prerequisite: {
      missionIds: ["study_group_plan"],
      minDevelopingSkill: "pragmatic",
      explanation: {
        ka: "გაიხსნება „სასწავლო ჯგუფის“ დასრულების ან კომუნიკაციის განვითარებადი მტკიცებულების შემდეგ.",
        en: "Unlocks after completing 'Coordinate a Study Group Plan' or demonstrating developing Pragmatic skill evidence.",
        he: "נפתח לאחר השלמת 'תיאום מפגש קבוצת לימוד' או ראיה מתפתחת בתקשורת.",
      },
    },
    title: {
      ka: "აზრის ზრდილობიანი გამოხატვა და არგუმენტი",
      en: "Express an Opinion Respectfully & Give Reasons",
      he: "הבעת דעה בנימוס ומתן נימוק",
    },
    outcome: {
      ka: "წარმოადგენ შენს მოსაზრებას საერთო პროექტზე, მოიყვან ერთ არგუმენტს და პატივისცემით გამოეხმაურები განსხვავებულ ხედვას.",
      en: "State your viewpoint on a shared decision, give a clear reason, and respond respectfully to another perspective.",
      he: "להביע דעה בהחלטה משותפת, לנמק אותה ולהגיב בכבוד לדעה אחרת.",
    },
    scenarioContext: {
      ka: "სასწავლო ან სათემო ჯგუფი განიხილავს, სჯობს თუ არა შეხვედრები ონლაინ იყოს თუ აუდიტორიაში.",
      en: "A community study group is deciding between online meetings or in-person sessions.",
      he: "קבוצת לימוד קהילתית מתלבטת בין מפגשים מקוונים למפגשים פרונטליים.",
    },
    learnerRole: { ka: "ჯგუფის წევრი", en: "Group member", he: "חבר/ת קבוצה" },
    partnerRole: { ka: "თანამოსაუბრე (სიმულაცია)", en: "Discussion partner (simulated)", he: "שותף/ה לדיון (סימולציה)" },
    safetyNote: {
      ka: "პატივისცემიანი დისკუსიის სიმულაცია — პოლიტიკური ან პერსონალური სენსიტიური მონაცემების გარეშე.",
      en: "Neutral community discussion practice — no sensitive personal data required.",
      he: "תרגול דיון מכבד וניטרלי — ללא צורך בפרטים אישיים.",
    },
    objectives: [
      { ka: "გამოიყენე პოზიციის გამომხატველი კონსტრუქცია („In my view / I think… because…“).", en: "Use clear opinion and reasoning connectors ('In my view', 'because').", he: "להשתמש במחברי דעה ונימוק ברורים." },
      { ka: "აღიარე სხვა აზრი და შესთავაზე კომპრომისი.", en: "Acknowledge another viewpoint politely before sharing a compromise.", he: "להכיר בדעה אחרת ולהציע פשרה מכבדת." },
    ],
    requiredSkills: ["pragmatic", "writing"],
    successCriteria: [
      { ka: "აზრი + არგუმენტი („because / since / so that“)", en: "Opinion supported by a clear reason", he: "דעה מנומקת בבירור" },
      { ka: "განსხვავებული აზრის პატივისცემით აღიარება", en: "Respectful acknowledgement of other view", he: "הכרה מכבדת בנקודת המבט האחרת" },
    ],
    prepVocab: [
      { word: "In my view", meaning: { ka: "ჩემი აზრით", en: "Expressing perspective", he: "לדעתי" } },
      { word: "I see your point, however", meaning: { ka: "მესმის შენი არგუმენტი, თუმცა…", en: "Polite contrast", he: "אני מבין/ה את הנקודה שלך, אולם..." } },
      { word: "compromise", meaning: { ka: "კომპრომისი / საშუალო გზა", en: "Balanced middle ground", he: "פשרה" } },
    ],
    steps: [
      {
        id: "opinion_reason",
        order: 1,
        kind: "writing_task",
        title: { ka: "აზრისა და არგუმენტის ჩამოყალიბება", en: "Share Viewpoint & Reason", he: "הצגת עמדה ונימוק" },
        contextTitle: { ka: "ჯგუფის თემა", en: "Discussion prompt", he: "שאלת הדיון" },
        contextText: "Maya says: \"Online sessions save travel time for everyone, so maybe we should stay fully online. What do you think?\"",
        learnerAction: {
          ka: "უპასუხე ინგლისურად: აღიარე მაიას აზრი, გააზიარე შენი პოზიცია და მოიყვანე ერთი მიზეზი.",
          en: "Reply in English: acknowledge Maya's point, share your view, and give at least one reason.",
          he: "ענה/י באנגלית: התייחס/י לנקודה של מאיה, הצג/י את דעתך ותן/י נימוק אחד לפחות.",
        },
        expectedIntent: { ka: "არგუმენტირებული, თავაზიანი პოზიცია", en: "Balanced opinion + explicit reason", he: "דעה מאוזנת + נימוק מפורש" },
        accessibilityAlt: { ka: "ტექსტური რედაქტორი ნათელი რუბრიკით.", en: "Text editor with transparent rubric criteria.", he: "עורך טקסט עם קריטריונים שקופים." },
        startersSupported: ["I see your point about saving time, because commuting is tiring. However, I think mixing online and in-person meetings works even better."],
        supportsAiEval: true,
        inputPlaceholder: { ka: "Share your opinion and reason politely in English…", en: "Share your opinion and reason politely in English…", he: "שתף/י את דעתך ונימוקך באנגלית…" },
      },
      {
        id: "opinion_compromise",
        order: 2,
        kind: "dialogue_turn",
        title: { ka: "კომპრომისის შეთავაზება", en: "Propose a Practical Compromise", he: "הצעת פשרה מעשית" },
        contextTitle: { ka: "თანამოსაუბრე პასუხობს", en: "Maya replies", he: "מאיה משיבה" },
        contextText: "That makes sense — some people focus better in person, while others have long commutes. How could we make a fair schedule?",
        learnerAction: {
          ka: "შესთავაზე ინგლისურად ჰიბრიდული ან მოქნილი გადაწყვეტა (მაგ., კვირაში ერთხელ ონლაინ, თვეში ერთხელ შეხვედრა).",
          en: "Propose a concrete compromise in English (such as alternating online and in-person).",
          he: "הצע/י פשרה מעשית באנגלית (למשל מפגשים לסירוגין או פורמט משולב).",
        },
        expectedIntent: { ka: "კონკრეტული შეთანხმების წინადადება", en: "Actionable compromise proposal", he: "הצעת פשרה ישימה" },
        accessibilityAlt: { ka: "წერითი პასუხი საყრდენი ფრაზების არჩევითი ჩვენებით.", en: "Written reply with optional phrase starter.", he: "מענה כתוב עם פתיח אופציונלי." },
        startersSupported: ["We could meet online most weeks and hold one in-person session each month so everyone can participate."],
        supportsAiEval: true,
        inputPlaceholder: { ka: "Suggest a fair compromise in English…", en: "Suggest a fair compromise in English…", he: "הצע/י פשרה הוגנת באנגלית…" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Practice discussing everyday choices and giving polite reasons in English.",
      practiceTab: "cloze",
      summaryNote: {
        ka: "განაგრძე არგუმენტირებული დიალოგი AI მასწავლებელთან.",
        en: "Continue practicing opinion & reasoning turns with the AI Tutor.",
        he: "המשיכו לתרגל הבעת דעה מנומקת עם מורה ה-AI.",
      },
    },
    xpRules: { supported: 25, standard: 35, independent: 50 },
  },
  {
    id: "tbilisi_bakery",
    domain: "daily_life",
    targetLang: "ka",
    proficiencyBand: "A1–A2",
    cefrMin: "A1",
    estMinutes: 5,
    missionType: "multi_step_scenario",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: true,
    prerequisite: null,
    title: {
      ka: "თონეში და კაფეში შეკვეთა ქართულად",
      en: "Order at a Georgian Bakery & Café",
      he: "הזמנה במאפייה ובית קפה בגיאורגית",
    },
    outcome: {
      ka: "წაიკითხავ ქართულ დაფას, ზრდილობიანად შეუკვეთავ ცხელ პურს ან ხაჭაპურს სასმელთან ერთად და იკითხავ ჯამურ ფასს.",
      en: "Read a Georgian bakery board, order warm bread or khachapuri politely, and ask for the bill.",
      he: "לקרוא תפריט במאפייה גיאורגית, להזמין לחם חם או חצ׳פורי בנימוס ולבקש חשבון.",
    },
    scenarioContext: {
      ka: "თბილისის უბნის თონე-კაფეში დგახარ. დახლთან ფასების დაფაა, მცხობელი კი გესალმება.",
      en: "You are at a neighborhood Tbilisi bakery counter where fresh bread and coffee prices are listed.",
      he: "אתם בדלפק של מאפייה שכונתית בטביליסי עם לוח מחירים בגיאורגית.",
    },
    learnerRole: { ka: "სტუმარი", en: "Customer", he: "לקוח/ה" },
    partnerRole: { ka: "მცხობელი / გამყიდველი (სიმულაცია)", en: "Baker / Attendant (simulated)", he: "אופה / מוכר/ת (סימולציה)" },
    safetyNote: {
      ka: "უსაფრთხო სიმულაცია გამოგონილი ფასებით; ბარათის ან პირად მონაცემებს არ ითხოვს.",
      en: "Safe simulated practice with fictional prices; never requests real payment or personal data.",
      he: "סימולציה בטוחה עם מחירים לדוגמה; ללא צורך בפרטי תשלום אמיתיים.",
    },
    objectives: [
      {
        ka: "ამოიცანი ცხელი ხაჭაპურისა და უშაქრო ყავის ფასი მენიუდან.",
        en: "Identify the prices of cheese bread and coffee from the Georgian menu.",
        he: "לזהות את מחיר החצ׳פורי והקפה מהלוח הגיאורגי.",
      },
      {
        ka: "შეუკვეთე ზრდილობიანად სიტყვებით „თუ შეიძლება / გთხოვთ“ და იკითხე რა ღირს.",
        en: "Order politely using 'თუ შეიძლება' or 'გთხოვთ' and ask the price.",
        he: "להזמין בנימוס עם 'თუ შეიძლება' ולשאול כמה זה עולה.",
      },
    ],
    requiredSkills: ["reading", "pragmatic", "vocabulary"],
    successCriteria: [
      { ka: "მენიუდან ფასების სწორად გამოთვლა", en: "Accurate total price reading", he: "חישוב נכון של המחיר" },
      { ka: "ქართული თავაზიანი შეკვეთის ჩამოყალიბება", en: "Polite Georgian order phrase", he: "הזמנה מנומסת בגיאורגית" },
    ],
    prepVocab: [
      { word: "თუ შეიძლება", meaning: { ka: "თუ შეიძლება / გეთაყვა", en: "Please / Could I have", he: "אם אפשר / בבקשה" }, example: "თუ შეიძლება, ცხელი პური მომეცით." },
      { word: "მადლობა", meaning: { ka: "მადლობა", en: "Thank you", he: "תודה" } },
      { word: "რა ღირს", meaning: { ka: "რა ღირს?", en: "How much does it cost?", he: "כמה זה עולה?" } },
      { word: "უშაქრო", meaning: { ka: "უშაქრო (შაქრის გარეშე)", en: "Without sugar", he: "ללא סוכר" } },
    ],
    steps: [
      {
        id: "bakery_read_board",
        order: 1,
        kind: "reading_check",
        title: { ka: "ფასების დაფის წაკითხვა", en: "Read the Bakery Board", he: "קריאת לוח המאפייה" },
        contextTitle: { ka: "თონის მენიუ", en: "Bakery Menu", he: "לוח המחירים" },
        contextText: "დღის მენიუ:\n• თონის პური — 3 ლარი\n• იმერული ხაჭაპური — 8 ლარი\n• ყავა (შავი ან რძით) — 5 ლარი\nშენიშვნა: უშაქროდ მომზადება უფასოა.",
        learnerAction: {
          ka: "რა ეღირება ერთი იმერული ხაჭაპური და ერთი უშაქრო ყავა?",
          en: "Calculate the total for 1 Imeruli khachapuri and 1 coffee without sugar.",
          he: "כמה יעלו חצ׳פורי אימרולי אחד וקפה אחד ללא סוכר?",
        },
        expectedIntent: { ka: "მენიუს ფასების ჯამის გამოთვლა", en: "Compute correct item total", he: "חישוב מדויק של סך ההזמנה" },
        accessibilityAlt: { ka: "სრული ქართული მენიუ ნათელი არჩევანით.", en: "Full Georgian menu text with structured choices.", he: "טקסט מלא בגיאורגית עם אפשרויות ברורות." },
        choices: [
          { id: "kb1", text: "8 ლარი · მხოლოდ პური და ყავა" },
          { id: "kb2", text: "13 ლარი · ხაჭაპური და უშაქრო ყავა" },
          { id: "kb3", text: "16 ლარი · ორი ხაჭაპური" },
        ],
        inputPlaceholder: { ka: "აირჩიე სწორი ვარიანტი", en: "Select the matching summary", he: "בחר את התשובה המתאימה" },
      },
      {
        id: "bakery_place_order",
        order: 2,
        kind: "dialogue_turn",
        title: { ka: "შეკვეთა და ფასის კითხვა", en: "Place Order & Ask Total", he: "הזמנה ובירור מחיר" },
        contextTitle: { ka: "გამყიდველი გესალმება", en: "Baker greets you", he: "ברכת המוכרת" },
        contextText: "დილა მშვიდობისა! რას ინებებთ დღეს?",
        audioScript: "დილა მშვიდობისა! რას ინებებთ დღეს?",
        learnerAction: {
          ka: "უპასუხე ქართულად: ზრდილობიანად შეუკვეთე პური ან ხაჭაპური და ყავა/ჩაი, და ჰკითხე რა ღირს.",
          en: "Reply in Georgian: politely order bread or khachapuri with coffee or tea, and ask how much it costs.",
          he: "ענה/י בגיאורגית: הזמן/י בנימוס לחם או חצ׳פורי עם קפה או תה, ושאל/י כמה זה עולה.",
        },
        expectedIntent: { ka: "თავაზიანი შეკვეთა + ფასის კითხვა ქართულად", en: "Polite Georgian order and price question", he: "הזמנה מנומסת ושאלת מחיר בגיאורגית" },
        accessibilityAlt: { ka: "წერითი ან ხმოვანი პასუხი ქართულად.", en: "Text or voice-transcript response in Georgian.", he: "תשובה בכתב או בהכתבה בגיאורגית." },
        startersSupported: ["დილა მშვიდობისა! თუ შეიძლება, ერთი ხაჭაპური და უშაქრო ყავა მომეცით. რა ღირს სულ?"],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: თუ შეიძლება, ცხელი პური და ყავა მომეცით, რა ღირს?", en: "e.g. თუ შეიძლება, ცხელი პური და ყავა მომეცით, რა ღირს?", he: "לדוגמה: თუ შეიძლება, ცხელი პური და ყავა მომეცით, რა ღირს?" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Practice ordering baked goods and coffee politely in Georgian.",
      practiceTab: "cloze",
      summaryNote: {
        ka: "შეინახე ქართული შეკვეთის ფრაზები და განაგრძე პრაქტიკა.",
        en: "Save these Georgian ordering phrases to vocabulary and keep practicing.",
        he: "שמרו את ביטויי ההזמנה בגיאורגית והמשיכו לתרגל.",
      },
    },
    xpRules: { supported: 15, standard: 25, independent: 35 },
  },
  {
    id: "tbilisi_transit",
    domain: "travel",
    targetLang: "ka",
    proficiencyBand: "A1–B1",
    cefrMin: "A1",
    estMinutes: 6,
    missionType: "reading_and_reply",
    supportsDeterministic: true,
    supportsAiCoaching: true,
    supportsTtsListening: true,
    prerequisite: null,
    title: {
      ka: "მეტროსა და ავტობუსის გაჩერების კითხვა",
      en: "Tbilisi Transit Notice & Directions",
      he: "הודעת תחבורה והכוונה בגיאורגית",
    },
    outcome: {
      ka: "გაიგებ გაჩერების განცხადებას ქართულად და ზრდილობიანად იკითხავ მეტრომდე მისასვლელ გზას.",
      en: "Read a Georgian transit notice and politely ask a station assistant for walking directions.",
      he: "לקרוא הודעת תחבורה בגיאורגית ולשאול בנימוס איך להגיע לתחנת המטרו.",
    },
    scenarioContext: {
      ka: "ქალაქის ცენტრში ხარ და გსურს მეტროს სადგურამდე სწორი გზის გაგება.",
      en: "You are near a central avenue bus stop looking for the closest metro entrance.",
      he: "אתם בתחנה מרכזית ומחפשים את הדרך הנכונה לכניסה למטרו.",
    },
    learnerRole: { ka: "მგზავრი", en: "Passenger", he: "נוסע/ת" },
    partnerRole: { ka: "თანამშრომელი (სიმულაცია)", en: "Station helper (simulated)", he: "איש צוות בתחנה (סימולציה)" },
    safetyNote: {
      ka: "უსაფრთხო გამოგონილი მარშრუტი — მდებარეობის ნებართვას არ ითხოვს.",
      en: "Safe fictional route — never requests real device location.",
      he: "מסלול מדומה בטוח — ללא גישה למיקום האמיתי.",
    },
    objectives: [
      { ka: "ამოიკითხე მარშრუტის შეცვლის ცნობა.", en: "Read a route update sign accurately.", he: "להבין הודעה על שינוי מסלול." },
      { ka: "იკითხე გზა ზრდილობიანად სიტყვებით „უკაცრავად / საით / როგორ მივიდე“.", en: "Ask for directions politely in Georgian.", he: "לשאול בנימוס על הכיוון בגיאורגית." },
    ],
    requiredSkills: ["reading", "pragmatic"],
    successCriteria: [
      { ka: "განცხადებიდან სწორი გაჩერების დადგენა", en: "Identify correct stop change", he: "זיהוי התחנה הנכונה מההודעה" },
      { ka: "გასაგები და თავაზიანი კითხვა ქართულად", en: "Clear Georgian direction question", he: "שאלת הכוונה ברורה בגיאורגית" },
    ],
    prepVocab: [
      { word: "უკაცრავად", meaning: { ka: "უკაცრავად", en: "Excuse me", he: "סליחה" } },
      { word: "სადგური", meaning: { ka: "სადგური", en: "Station", he: "תחנה" } },
      { word: "პირდაპირ", meaning: { ka: "პირდაპირ", en: "Straight ahead", he: "ישר" } },
      { word: "მარცხნივ", meaning: { ka: "მარცხნივ", en: "Left", he: "שמאלה" } },
    ],
    steps: [
      {
        id: "tbilisi_transit_notice",
        order: 1,
        kind: "reading_check",
        title: { ka: "განცხადების წაკითხვა", en: "Check Route Notice", he: "בדיקת הודעת המסלול" },
        contextTitle: { ka: "გაჩერების აბრა", en: "Stop Notice", he: "שלט בתחנה" },
        contextText: "ყურადღება მგზავრებს:\n301 ავტობუსი დღეს გაჩერდება მეტრო თავისუფლების მოედანთან.\nმეტრო რუსთაველი დროებით იღებს მხოლოდ ქვეითად მისულ მგზავრებს (3 წუთი ფეხით).",
        learnerAction: {
          ka: "სად ჩერდება 301 ავტობუსი დღეს და როგორ მიხვალ მეტრო რუსთაველამდე?",
          en: "Where does Bus 301 stop today and how can passengers reach Rustaveli metro?",
          he: "איפה עוצר אוטובוס 301 היום ואיך מגיעים למטרו רוסתוולי?",
        },
        expectedIntent: { ka: "სწორი გაჩერების და ფეხით სავალი დროის გაგება", en: "Understand updated bus stop and walking access", he: "הבנת התחנה החדשה וההגעה ברגל" },
        accessibilityAlt: { ka: "სრული ქართული ტექსტი არჩევანის ბარათებით.", en: "Full Georgian notice with clear choice cards.", he: "הודעה מלאה בגיאורגית עם כרטיסי בחירה." },
        choices: [
          { id: "kt1", text: "თავისუფლების მოედანთან · რუსთაველი ფეხით 3 წუთში" },
          { id: "kt2", text: "სადგურის მოედანზე · რუსთაველი დაკეტილია" },
          { id: "kt3", text: "მხოლოდ ღამის რეისით" },
        ],
        inputPlaceholder: { ka: "აირჩიე სწორი ვარიანტი", en: "Select the accurate summary", he: "בחר את התשובה הנכונה" },
      },
      {
        id: "tbilisi_transit_ask",
        order: 2,
        kind: "dialogue_turn",
        title: { ka: "გზის კითხვა ქართულად", en: "Ask for Directions", he: "בקשת הכוונה בגיאורגית" },
        contextTitle: { ka: "მორიგეს შეკითხვა", en: "Helper asks", he: "איש הצוות שואל" },
        contextText: "გამარჯობა! გიჭირთ გზის პოვნა? საით მიბრძანდებით?",
        audioScript: "გამარჯობა! გიჭირთ გზის პოვნა? საით მიბრძანდებით?",
        learnerAction: {
          ka: "ჰკითხე ქართულად, როგორ მიხვიდე მეტრო რუსთაველამდე ან საით არის სადგური.",
          en: "Ask politely in Georgian how to get to Rustaveli metro or where the station is.",
          he: "שאל/י בנימוס בגיאורגית איך מגיעים למטרו רוסתוולי או איפה התחנה.",
        },
        expectedIntent: { ka: "თავაზიანი მიმართვა და სადგურის/გზის კითხვა", en: "Polite greeting and station direction question", he: "פנייה מנומסת ושאלת כיוון לתחנה" },
        accessibilityAlt: { ka: "ტექსტური ან ხმოვანი პასუხი საყრდენი ფრაზით.", en: "Text or voice reply with optional phrase starter.", he: "מענה בכתב או בקול עם פתיח אופציונלי." },
        startersSupported: ["უკაცრავად, როგორ მივიდე მეტრო რუსთაველამდე? პირდაპირ წავიდე?"],
        supportsVoiceTranscript: true,
        supportsAiEval: true,
        inputPlaceholder: { ka: "მაგ.: უკაცრავად, საით არის მეტრო სადგური?", en: "e.g. უკაცრავად, საით არის მეტრო სადგური?", he: "לדוגמה: უკაცრავად, საით არის მეტრო სადგური?" },
      },
    ],
    followUp: {
      teacherScenePrompt: "Practice asking for street and metro directions politely in Georgian.",
      practiceTab: "scramble",
      summaryNote: {
        ka: "ივარჯიშე მიმართულების სიტყვებზე ასოების აწყობით ან AI მასწავლებელთან.",
        en: "Reinforce direction words in Scramble or continue with the AI Tutor.",
        he: "חזקו מילות הכוונה בתרגול או המשיכו עם מורה ה-AI.",
      },
    },
    xpRules: { supported: 15, standard: 25, independent: 35 },
  },
];

export function getPublicMission(id: string): MissionPublicSpec | undefined {
  return SCENARIO_MISSIONS.find((m) => m.id === id);
}

// ---- Unlock & Adaptive Difficulty & Explainable Personalization ----

export type MissionUnlockInfo = {
  unlocked: boolean;
  viaSkillEvidence: boolean;
  reason: LocalizedText;
  missingPrereqId?: string;
};

export function evaluateMissionUnlock(
  mission: MissionPublicSpec,
  completedMissionIds: string[],
  skills: SkillEstimate[],
): MissionUnlockInfo {
  if (!mission.prerequisite) {
    return {
      unlocked: true,
      viaSkillEvidence: false,
      reason: {
        ka: "ხელმისაწვდომია დაუყოვნებლივ",
        en: "Available immediately",
        he: "זמין להתחלה מיידית",
      },
    };
  }
  const doneSet = new Set(completedMissionIds);
  const prereqIds = mission.prerequisite.missionIds ?? [];
  if (prereqIds.some((id) => doneSet.has(id))) {
    return {
      unlocked: true,
      viaSkillEvidence: false,
      reason: {
        ka: "გახსნილია წინა მისიის შესრულებით",
        en: "Unlocked by prerequisite mission completion",
        he: "נפתח לאחר השלמת משימת הבסיס",
      },
    };
  }

  if (mission.prerequisite.minDevelopingSkill) {
    const est = skills.find((s) => s.skill === mission.prerequisite?.minDevelopingSkill);
    if (est && (est.band === "developing" || est.band === "functional" || est.band === "proficient")) {
      return {
        unlocked: true,
        viaSkillEvidence: true,
        reason: {
          ka: "გახსნილია პრაქტიკასა და ინტელექტში დადასტურებული უნარის საფუძველზე",
          en: "Unlocked via demonstrated skill evidence in Intelligence",
          he: "נפתח בזכות ראיות מיומנות מוכחות במפת השפה",
        },
      };
    }
  }

  return {
    unlocked: false,
    viaSkillEvidence: false,
    reason: mission.prerequisite.explanation,
    ...(prereqIds[0] ? { missingPrereqId: prereqIds[0] } : {}),
  };
}

export function recommendChallengeTier(
  mission: MissionPublicSpec,
  skills: SkillEstimate[],
): { tier: ChallengeTier; reason: LocalizedText } {
  const relevant = mission.requiredSkills
    .map((sk) => skills.find((s) => s.skill === sk))
    .filter((s): s is SkillEstimate => Boolean(s));

  const assessed = relevant.filter((s) => s.scoreEstimate !== null);
  if (assessed.length === 0) {
    return {
      tier: "supported",
      reason: {
        ka: "რეკომენდებულია „მხარდაჭერილი“ დონე, რადგან ამ უნარებში შეფასებული მტკიცებულება ჯერ გროვდება.",
        en: "Supported tier suggested while evidence in these skills is still building.",
        he: "מומלצת רמה תומכת כל עוד הראיות במיומנויות אלו עדיין מצטברות.",
      },
    };
  }
  const avg = assessed.reduce((sum, s) => sum + (s.scoreEstimate ?? 0), 0) / assessed.length;
  if (avg >= 78 && assessed.some((s) => s.band === "functional" || s.band === "proficient")) {
    return {
      tier: "independent",
      reason: {
        ka: "რეკომენდებულია „დამოუკიდებელი“ დონე — ბოლო შეფასებებში მაღალი დამოუკიდებელი შედეგი გაქვს.",
        en: "Independent tier suggested based on strong recent skill evidence.",
        he: "מומלצת רמה עצמאית על בסיס ראיות מיומנות גבוהות לאחרונה.",
      },
    };
  }
  return {
    tier: "standard",
    reason: {
      ka: "რეკომენდებულია „სტანდარტული“ დონე შენი მიმდინარე პრაქტიკული მტკიცებულების მიხედვით.",
      en: "Standard tier suggested to match your developing evidence in these skills.",
      he: "מומלצת רמה רגילה בהתאם להתקדמות שלך במיומנויות אלו.",
    },
  };
}

export type MissionRecommendation = {
  mission: MissionPublicSpec;
  score: number;
  reasons: LocalizedText[];
};

export function recommendMissions(params: {
  skills: SkillEstimate[];
  prefs: ProfileIntelligencePrefs;
  vocab: VocabEntry[];
  completedMissionIds: string[];
  dismissedMissionIds: string[];
}): MissionRecommendation[] {
  const doneSet = new Set(params.completedMissionIds);
  const dismissedSet = new Set(params.dismissedMissionIds);
  const vocabNorm = new Set(params.vocab.map((v) => normalizeWord(v.word).toLowerCase()));
  const weakOrInsufficient = new Set(
    params.skills
      .filter((s) => s.band === "foundational" || s.band === "developing" || s.band === "insufficient_evidence")
      .map((s) => s.skill),
  );

  const scored: MissionRecommendation[] = [];

  for (const m of SCENARIO_MISSIONS) {
    if (dismissedSet.has(m.id)) continue;
    const unlock = evaluateMissionUnlock(m, params.completedMissionIds, params.skills);
    if (!unlock.unlocked) continue;

    let score = doneSet.has(m.id) ? 10 : 40;
    const reasons: LocalizedText[] = [];

    if (!doneSet.has(m.id)) {
      reasons.push({
        ka: "ახალი რეალისტური სცენარი ჯერ არ დასრულებულა",
        en: "Uncompleted scenario ready for practice",
        he: "תרחיש חדש שטרם הושלם",
      });
    }

    // Match learner goals neutrally without assuming location or occupation
    if (
      (params.prefs.learningGoal === "everyday_life" && m.domain === "daily_life") ||
      (params.prefs.learningGoal === "conversation" && (m.domain === "social" || m.domain === "daily_life")) ||
      (params.prefs.learningGoal === "reading_texts" && m.requiredSkills.includes("reading")) ||
      (params.prefs.learningGoal === "general" && m.cefrMin === "A1")
    ) {
      score += 22;
      reasons.push({
        ka: "შეესაბამება შენს არჩეულ სასწავლო მიზანს",
        en: "Aligned with your selected learning goal",
        he: "מתאים למטרת הלמידה שבחרת",
      });
    }

    // Match saved vocabulary overlap
    const vocabHits = m.prepVocab.filter((p) => vocabNorm.has(normalizeWord(p.word).toLowerCase())).length;
    if (vocabHits > 0) {
      score += Math.min(18, vocabHits * 8);
      reasons.push({
        ka: "იყენებს შენს ლექსიკონში შენახულ სიტყვებს",
        en: "Reuses words from your saved vocabulary",
        he: "משלב מילים מאוצר המילים השמור שלך",
      });
    }

    // Target skills needing evidence or practice
    const skillMatch = m.requiredSkills.some((sk) => weakOrInsufficient.has(sk));
    if (skillMatch) {
      score += 16;
      reasons.push({
        ka: "ავარჯიშებს უნარს, სადაც მეტი მტკიცებულება გჭირდება",
        en: "Builds evidence in a skill needing more practice",
        he: "מחזק מיומנות שזקוקה לעוד ראיות ותרגול",
      });
    }

    // Time fit
    if (m.estMinutes <= Math.max(5, params.prefs.availableMinutes)) {
      score += 10;
      reasons.push({
        ka: `ეტევა შენს დროში (~${m.estMinutes} წთ შეფასებით)`,
        en: `Fits your available time (~${m.estMinutes} min est.)`,
        he: `מתאים לזמן הפנוי שלך (כ-${m.estMinutes} דק׳ משוער)`,
      });
    }

    // Audio accessibility preference respect
    if (params.prefs.preferNoAudio && m.missionType === "listening_and_response") {
      score -= 8;
    }

    scored.push({
      mission: m,
      score,
      reasons: reasons.slice(0, 3),
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function validateCloudClaimRow(raw: unknown): MissionValidatedClaim | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const missionId = typeof r["mission_id"] === "string" ? r["mission_id"].trim() : "";
  const attemptId = typeof r["attempt_id"] === "string" ? r["attempt_id"].trim() : "";
  const periodKey = typeof r["claim_period_key"] === "string" ? r["claim_period_key"].trim() : "";
  const masteryTier = r["mastery_tier"];
  const xp = r["xp_awarded"];

  const mission = getPublicMission(missionId);
  if (!mission) return null;
  if (attemptId.length < 4 || attemptId.length > 120) return null;
  if (!/^week:\d{4}-\d{2}-\d{2}$/.test(periodKey)) return null;
  if (masteryTier !== "practice_completion" && masteryTier !== "independent_demonstrated") return null;

  const maxAllowedXp = Math.max(...Object.values(mission.xpRules));
  if (typeof xp !== "number" || !Number.isInteger(xp) || xp < 0 || xp > maxAllowedXp) return null;

  const parsedClaimedAt =
    typeof r["claimed_at"] === "string" ? Date.parse(r["claimed_at"]) : Number.NaN;

  return {
    missionId,
    attemptId,
    periodKey,
    xpAwarded: xp,
    masteryTier,
    ...(Number.isFinite(parsedClaimedAt) && parsedClaimedAt > 0 ? { claimedAt: parsedClaimedAt } : {}),
  };
}

// ---- Local Attempt, Reward Claim, & Preference Store ----

type LocalClaimRecord = {
  attemptId: string;
  xpAwarded: number;
  claimedAt: number;
  rewardVerified?: boolean;
};

type LocalMissionsState = {
  attempts: MissionAttemptRecord[];
  /** Keys `${profileId}|${missionId}|${periodKey}` preventing local duplicate XP even offline */
  claimedPeriods: Record<string, LocalClaimRecord>;
  dismissedByProfile: Record<string, string[]>;
  preferredTierByProfile: Record<string, ChallengeTier>;
  prefsUpdatedAtByProfile: Record<string, number>;
};

const STORE_KEY = "lv.missions.v1";
const EMPTY_LOCAL: LocalMissionsState = {
  attempts: [],
  claimedPeriods: {},
  dismissedByProfile: {},
  preferredTierByProfile: {},
  prefsUpdatedAtByProfile: {},
};

let cache: LocalMissionsState = EMPTY_LOCAL;
let storeLoaded = false;
const listeners = new Set<() => void>();
const EMPTY_ATTEMPTS: MissionAttemptRecord[] = [];
const EMPTY_STRING_LIST: string[] = [];

function loadStore() {
  if (storeLoaded || typeof window === "undefined") return;
  storeLoaded = true;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalMissionsState>;
      cache = {
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
        claimedPeriods: parsed.claimedPeriods && typeof parsed.claimedPeriods === "object" ? parsed.claimedPeriods : {},
        dismissedByProfile:
          parsed.dismissedByProfile && typeof parsed.dismissedByProfile === "object"
            ? parsed.dismissedByProfile
            : {},
        preferredTierByProfile:
          parsed.preferredTierByProfile && typeof parsed.preferredTierByProfile === "object"
            ? parsed.preferredTierByProfile
            : {},
        prefsUpdatedAtByProfile:
          parsed.prefsUpdatedAtByProfile && typeof parsed.prefsUpdatedAtByProfile === "object"
            ? parsed.prefsUpdatedAtByProfile
            : {},
      };
    }
  } catch {
    cache = EMPTY_LOCAL;
  }
}

function commitStore(next: LocalMissionsState) {
  cache = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(cache));
    } catch {
      /* ignore quota errors */
    }
  }
  listeners.forEach((fn) => fn());
}

export function subscribeMissions(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function missionPeriodKey(now = Date.now()): string {
  return `week:${weekStartKey(now)}`;
}

export function getMissionAttempts(profileId: string): MissionAttemptRecord[] {
  loadStore();
  return cache.attempts.filter((a) => a.profileId === profileId);
}

export function useMissionAttempts(profileId: string): MissionAttemptRecord[] {
  const all = useSyncExternalStore(
    subscribeMissions,
    () => {
      loadStore();
      return cache.attempts;
    },
    () => EMPTY_ATTEMPTS,
  );
  return all.filter((a) => a.profileId === profileId);
}

export function getCompletedMissionIds(profileId: string, progress?: ProgressState): string[] {
  loadStore();
  const ids = new Set<string>();
  for (const a of cache.attempts) {
    if (a.profileId === profileId && a.status === "completed") ids.add(a.missionId);
  }
  if (progress?.missions) {
    for (const k of Object.keys(progress.missions)) ids.add(k);
  }
  return [...ids];
}

export function saveMissionAttemptLocal(attempt: MissionAttemptRecord) {
  loadStore();
  const idx = cache.attempts.findIndex((a) => a.attemptId === attempt.attemptId);
  const next =
    idx >= 0
      ? cache.attempts.map((a, i) => (i === idx ? attempt : a))
      : [attempt, ...cache.attempts].slice(0, 120);
  commitStore({ ...cache, attempts: next });
}

export function markPeriodClaimedLocal(
  profileId: string,
  missionId: string,
  periodKey: string,
  attemptId: string,
  xpAwarded: number,
  rewardVerified = false,
) {
  loadStore();
  const key = `${profileId}|${missionId}|${periodKey}`;
  const existing = cache.claimedPeriods[key];
  if (existing && (!rewardVerified || existing.rewardVerified)) return;
  commitStore({
    ...cache,
    claimedPeriods: {
      ...cache.claimedPeriods,
      [key]: { attemptId, xpAwarded, claimedAt: Date.now(), rewardVerified },
    },
  });
}

export function replaceCloudVerifiedClaims(profileId: string, claims: MissionValidatedClaim[]) {
  loadStore();
  const prefix = `${profileId}|`;
  const nextClaims: Record<string, LocalClaimRecord> = {};
  for (const [k, v] of Object.entries(cache.claimedPeriods)) {
    // Keep other profiles untouched and keep local unverified guest entries if not replaced by cloud
    if (!k.startsWith(prefix) || !v.rewardVerified) {
      nextClaims[k] = v;
    }
  }
  for (const c of claims) {
    const key = `${profileId}|${c.missionId}|${c.periodKey}`;
    nextClaims[key] = {
      attemptId: c.attemptId,
      xpAwarded: c.xpAwarded,
      claimedAt: c.claimedAt ?? Date.now(),
      rewardVerified: true,
    };
  }
  commitStore({ ...cache, claimedPeriods: nextClaims });
}

export function getVerifiedPeriodClaims(profileId: string): MissionValidatedClaim[] {
  loadStore();
  const prefix = `${profileId}|`;
  const out: MissionValidatedClaim[] = [];
  for (const [key, val] of Object.entries(cache.claimedPeriods)) {
    if (!key.startsWith(prefix) || !val.rewardVerified) continue;
    const parts = key.split("|");
    if (parts.length !== 3) continue;
    out.push({
      missionId: parts[1]!,
      periodKey: parts[2]!,
      attemptId: val.attemptId,
      xpAwarded: val.xpAwarded,
      masteryTier: "practice_completion",
      claimedAt: val.claimedAt,
    });
  }
  return out;
}

export function hasLocalPeriodClaim(profileId: string, missionId: string, periodKey: string): boolean {
  loadStore();
  return Boolean(cache.claimedPeriods[`${profileId}|${missionId}|${periodKey}`]);
}

export function mergeMissionAttempts(
  local: MissionAttemptRecord[],
  cloud: MissionAttemptRecord[],
): MissionAttemptRecord[] {
  const byId = new Map<string, MissionAttemptRecord>();
  for (const a of [...cloud, ...local]) {
    if (!a?.attemptId) continue;
    const prev = byId.get(a.attemptId);
    if (!prev || a.updatedAt >= prev.updatedAt) {
      byId.set(a.attemptId, a);
    }
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 120);
}

export function replaceCloudMissionAttempts(profileId: string, cloudAttempts: MissionAttemptRecord[]) {
  loadStore();
  const others = cache.attempts.filter((a) => a.profileId !== profileId);
  const mineLocal = cache.attempts.filter((a) => a.profileId === profileId);
  const merged = mergeMissionAttempts(mineLocal, cloudAttempts);
  commitStore({ ...cache, attempts: [...merged, ...others].slice(0, 150) });
}

export function useDismissedMissions(profileId: string): string[] {
  const map = useSyncExternalStore(
    subscribeMissions,
    () => {
      loadStore();
      return cache.dismissedByProfile;
    },
    () => ({}) as Record<string, string[]>,
  );
  return map[profileId] ?? EMPTY_STRING_LIST;
}

export function dismissMissionRecommendation(profileId: string, missionId: string) {
  loadStore();
  const cur = cache.dismissedByProfile[profileId] ?? [];
  if (cur.includes(missionId)) return;
  commitStore({
    ...cache,
    dismissedByProfile: { ...cache.dismissedByProfile, [profileId]: [...cur, missionId] },
    prefsUpdatedAtByProfile: { ...cache.prefsUpdatedAtByProfile, [profileId]: Date.now() },
  });
}

export function restoreDismissedMissions(profileId: string) {
  loadStore();
  commitStore({
    ...cache,
    dismissedByProfile: { ...cache.dismissedByProfile, [profileId]: [] },
    prefsUpdatedAtByProfile: { ...cache.prefsUpdatedAtByProfile, [profileId]: Date.now() },
  });
}

export function replaceCloudMissionPreferences(
  profileId: string,
  dismissedIds: string[],
  preferredTier: ChallengeTier = "standard",
  cloudUpdatedAtMs?: number,
) {
  loadStore();
  const localTs = cache.prefsUpdatedAtByProfile[profileId] ?? 0;
  // Never overwrite newer local preference edits with older/empty cloud state.
  if (localTs > 0 && (cloudUpdatedAtMs === undefined || cloudUpdatedAtMs < localTs)) {
    return;
  }
  commitStore({
    ...cache,
    dismissedByProfile: {
      ...cache.dismissedByProfile,
      [profileId]: [...new Set(dismissedIds)],
    },
    preferredTierByProfile: {
      ...cache.preferredTierByProfile,
      [profileId]: preferredTier,
    },
    ...(cloudUpdatedAtMs !== undefined && cloudUpdatedAtMs > 0
      ? { prefsUpdatedAtByProfile: { ...cache.prefsUpdatedAtByProfile, [profileId]: cloudUpdatedAtMs } }
      : {}),
  });
}

export function clearMissionsStoreForTests() {
  cache = EMPTY_LOCAL;
  storeLoaded = false;
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((fn) => fn());
}
