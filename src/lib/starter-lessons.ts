// Structured A1–B1 Starter Curriculum across Hebrew, English, and Georgian,
// with localized explanations in Georgian, English, and Hebrew.
// Converts directly into interactive LifeLessonRecord experiences with zero AI requirement.
import type { CefrLevel, LifeLessonRecord } from "./life-lesson";
import type { Lang } from "./text";

type Trilingual = Record<Lang, string>;

export type StarterLessonSpec = {
  id: string;
  targetLang: Lang;
  level: CefrLevel;
  estMinutes: number;
  title: Trilingual;
  summary: Trilingual;
  dialogueLines: string[];
  vocab: Array<{
    word: string;
    pos: string;
    meaning: Trilingual;
    note: Trilingual;
    sentence: string;
  }>;
  expressions: Array<{
    phrase: string;
    meaning: Trilingual;
    note: Trilingual;
  }>;
  grammar: Array<{
    title: Trilingual;
    explanation: Trilingual;
    example: string;
  }>;
  quiz: Array<{
    prompt: Trilingual;
    answer: Trilingual;
    options: Trilingual[];
    explanation: Trilingual;
  }>;
};

export const STARTER_LESSONS: StarterLessonSpec[] = [
  // ---- HEBREW (he) ----
  {
    id: "he-a1-greetings",
    targetLang: "he",
    level: "A1",
    estMinutes: 6,
    title: {
      ka: "პირველი გაცნობა და მისალმება",
      en: "First Introductions & Greetings",
      he: "היכרות ראשונה וברכות",
    },
    summary: {
      ka: "ყოველდღიური ებრაული მისალმებები, სახელის თქმა და ზრდილობიანი კითხვა „როგორ ხარ?“.",
      en: "Everyday Hebrew greetings, introducing your name, and politely asking how someone is.",
      he: "ברכות יומיומיות בעברית, הצגה עצמית ושאלה מנומסת 'מה שלומך?'.",
    },
    dialogueLines: [
      "שָׁלוֹם! בֹּקֶר טוֹב. אֲנִי נוֹעָה, נָעִים מְאֹד.",
      "שָׁלוֹם נוֹעָה! אֲנִי דָּנִי. מַה שְׁלוֹמֵךְ הַיּוֹם?",
      "הַכֹּל טוֹב, תּוֹדָה רַבָּה! וּמַה שְׁלוֹמְךָ?",
      "מְצֻיָּן, תּוֹדָה! אֲנִי לוֹמֵד עִבְרִית חֲדָשָׁה.",
    ],
    vocab: [
      {
        word: "שָׁלוֹם",
        pos: "interjection",
        meaning: { ka: "გამარჯობა; მშვიდობა", en: "hello; peace", he: "שלום" },
        note: { ka: "გამოიყენება როგორც შეხვედრისას, ისე დამშვიდობებისას.", en: "Used for both greeting and parting.", he: "משמש גם לפגישה וגם לפרידה." },
        sentence: "שָׁלוֹם! בֹּקֶר טוֹב.",
      },
      {
        word: "נָעִים מְאֹד",
        pos: "phrase",
        meaning: { ka: "სასიამოვნოა (გაცნობა)", en: "nice to meet you", he: "נעים מאוד" },
        note: { ka: "ამბობენ სახელის გაცვლის შემდეგ.", en: "Said right after exchanging names.", he: "אומרים מיד אחרי שמציגים שמות." },
        sentence: "אֲנִי נוֹעָה, נָעִים מְאֹד.",
      },
      {
        word: "תּוֹדָה רַבָּה",
        pos: "phrase",
        meaning: { ka: "დიდი მადლობა", en: "thank you very much", he: "תודה רבה" },
        note: { ka: "რბილი, ზრდილობიანი მადლიერების ფორმა.", en: "Warm polite thank-you.", he: "תודה חמה ומנומסת." },
        sentence: "הַכֹּל טוֹב, תּוֹדָה רַבָּה!",
      },
      {
        word: "לוֹמֵד",
        pos: "verb",
        meaning: { ka: "ვსწავლობ / სწავლობს (მამრ.)", en: "studying / learning (m.)", he: "לומד" },
        note: { ka: "მდედრ. ფორმაა לוֹמֶדֶת (ლომედეთ).", en: "Feminine singular is לוֹמֶדֶת.", he: "צורת נקבה היא לוֹמֶדֶת." },
        sentence: "אֲנִי לוֹמֵד עִבְרִית חֲדָשָׁה.",
      },
    ],
    expressions: [
      {
        phrase: "מַה שְׁלוֹמְךָ / שְׁלוֹמֵךְ?",
        meaning: { ka: "როგორ ხარ? (მამრ. / მდედრ.)", en: "How are you? (m. / f.)", he: "מה שלומך?" },
        note: { ka: "ებრაულში ზმნა „არის“ აწმყოში არ იწერება.", en: "Hebrew omits 'is/are' in the present tense.", he: "הפועל 'להיות' נשמט בהווה." },
      },
    ],
    grammar: [
      {
        title: { ka: "გენდერული სუფიქსი -ךָ / -ךְ", en: "Gendered Suffixes -ךָ / -ךְ", he: "סיומות שייכות -ךָ / -ךְ" },
        explanation: {
          ka: "მამაკაცს ვკითხავთ מַה שְׁלוֹמְךָ (მა შლომხა), ქალს კი — מַה שְׁלוֹמֵךְ (მა შლომეხ).",
          en: "Say מַה שְׁלוֹמְךָ (-kha) when speaking to a man and מַה שְׁלוֹמֵךְ (-ekh) to a woman.",
          he: "פונים לזכר ב-שְׁלוֹמְךָ ולנקבה ב-שְׁלוֹמֵךְ.",
        },
        example: "מַה שְׁלוֹמְךָ הַיּוֹם?",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „נָעִים מְאֹד“?", en: "What does 'נָעִים מְאֹד' mean?", he: "מה פירוש הביטוי 'נָעִים מְאֹד'?" },
        answer: { ka: "სასიამოვნოა გაცნობა", en: "Nice to meet you", he: "ברכת היכרות נעימה" },
        options: [
          { ka: "სასიამოვნოა გაცნობა", en: "Nice to meet you", he: "ברכת היכרות נעימה" },
          { ka: "სადგური საით არის?", en: "Where is the station?", he: "איפה התחנה?" },
          { ka: "ანგარიში, გთხოვთ", en: "Check, please", he: "חשבון, בבקשה" },
        ],
        explanation: {
          ka: "„נָעִים מְאֹד“ ითქმება პირველი გაცნობისას.",
          en: "'נָעִים מְאֹד' literally means 'very pleasant' when meeting someone.",
          he: "ביטוי סטנדרטי בעת היכרות ראשונה.",
        },
      },
    ],
  },
  {
    id: "he-a1-cafe",
    targetLang: "he",
    level: "A1",
    estMinutes: 7,
    title: {
      ka: "კაფეში შეკვეთა და ფასი",
      en: "Ordering at a Café",
      he: "הזמנה בבית קפה",
    },
    summary: {
      ka: "ისწავლე სასმელის შეკვეთა, ზრდილობიანი თხოვნა სიტყვით אֶפְשָׁר და ფასის კითხვა.",
      en: "Order drinks politely using אֶפְשָׁר, ask for water or coffee, and ask the price.",
      he: "להזמין שתייה בנימוס עם 'אפשר' ולשאול על המחיר.",
    },
    dialogueLines: [
      "בֹּקֶר טוֹב! אֶפְשָׁר קָפֶה הָפוּךְ קָטָן, בְּבַקָּשָׁה?",
      "בְּוַדַּאי! עִם חָלָב רָגִיל אוֹ חֲלַב שִׁיבּוֹלֶת שׁוּעָל?",
      "עִם חֲלַב שְׁקֵדִים, וְגַם כּוֹס מַיִם קָרִים. כַּמָּה זֶה עוֹלֶה?",
      "שְׁמוֹנָה עָשָׂר שְׁקָלִים. בְּבַקָּשָׁה, הִנֵּה הַקָּפֶה שֶׁלְּךָ.",
    ],
    vocab: [
      {
        word: "אֶפְשָׁר",
        pos: "modal",
        meaning: { ka: "შეიძლება / თუ შეიძლება", en: "May I have / Is it possible", he: "אפשר" },
        note: { ka: "ყველაზე ბუნებრივი სიტყვა კაფეში ან მაღაზიაში შესაკვეთად.", en: "Most natural polite way to order.", he: "הדרך הטבעית והמנומסת להזמין." },
        sentence: "אֶפְשָׁר קָפֶה הָפוּךְ קָטָן, בְּבַקָּשָׁה?",
      },
      {
        word: "קָפֶה",
        pos: "noun",
        meaning: { ka: "ყავა", en: "coffee", he: "קפה" },
        note: { ka: "„קפה הפוך“ ისრაელში ლატეს/კაპუჩინოს ნიშნავს.", en: "קפה הפוך literally means 'upside-down coffee' (latte).", he: "קפה עם חלב מוקצף." },
        sentence: "אֶפְשָׁר קָפֶה הָפוּךְ קָטָן?",
      },
      {
        word: "מַיִם",
        pos: "noun",
        meaning: { ka: "წყალი", en: "water", he: "מים" },
        note: { ka: "ებრაულში მუდამ მრავლობით ფორმაშია (מים קרים).", en: "Always grammatically plural in Hebrew.", he: "מילה בצורת רבים תמיד." },
        sentence: "וְגַם כּוֹס מַיִם קָרִים.",
      },
      {
        word: "כַּמָּה זֶה עוֹלֶה",
        pos: "phrase",
        meaning: { ka: "რა ღირს ეს?", en: "How much does it cost?", he: "כמה זה עולה?" },
        note: { ka: "ძირითადი ფრაზა ფასის გასაგებად.", en: "Essential phrase for asking prices.", he: "שאלה בסיסית לבירור מחיר." },
        sentence: "כַּמָּה זֶה עוֹלֶה?",
      },
    ],
    expressions: [
      {
        phrase: "בְּבַקָּשָׁה",
        meaning: { ka: "გთხოვთ / ინებეთ", en: "Please / Here you go", he: "בבקשה" },
        note: { ka: "გამოიყენება როგორც თხოვნისას, ისე მიწოდებისას.", en: "Works both as 'please' and 'you are welcome / here you go'.", he: "משמש גם לבקשה וגם למתן שירות." },
      },
    ],
    grammar: [
      {
        title: { ka: "ზედსართავის შეთანხმება არსებითთან", en: "Adjective Agreement", he: "התאמת שם תואר" },
        explanation: {
          ka: "ზედსართავი მოსდევს არსებით სახელს: קָפֶה קָטָן (პატარა ყავა), מַיִם קָרִים (ცივი წყალი).",
          en: "Adjectives follow the noun and match number/gender: קָפֶה קָטָן (sg.), מַיִם קָרִים (pl.).",
          he: "התואר בא אחרי שם העצם ומתאים במין ובמספר.",
        },
        example: "כּוֹס מַיִם קָרִים",
      },
    ],
    quiz: [
      {
        prompt: { ka: "როგორ ვკითხოთ ებრაულად „რა ღირს ეს?“", en: "How do you ask 'How much does this cost?' in Hebrew?", he: "איך שואלים מה המחיר?" },
        answer: { ka: "כַּמָּה זֶה עוֹלֶה?", en: "כַּמָּה זֶה עוֹלֶה?", he: "כַּמָּה זֶה עוֹלֶה?" },
        options: [
          { ka: "כַּמָּה זֶה עוֹלֶה?", en: "כַּמָּה זֶה עוֹלֶה?", he: "כַּמָּה זֶה עוֹלֶה?" },
          { ka: "מַה שְׁלוֹמְךָ?", en: "מַה שְׁלוֹמְךָ?", he: "מַה שְׁלוֹמְךָ?" },
          { ka: "לַיְלָה טוֹב", en: "לַיְלָה טוֹב", he: "לַיְלָה טוֹב" },
        ],
        explanation: {
          ka: "„כַּמָּה“ = რამდენი, „עוֹלֶה“ = ღირს.",
          en: "כַּמָּה (how much) + זֶה עוֹלֶה (does it cost).",
          he: "הצירוף הקבוע לשאלת מחיר.",
        },
      },
    ],
  },
  {
    id: "he-a2-market",
    targetLang: "he",
    level: "A2",
    estMinutes: 8,
    title: {
      ka: "ბაზარში: ახალი ხილი და დრო",
      en: "At the Market: Fresh Fruit & Numbers",
      he: "בשוק: פירות טריים וכמויות",
    },
    summary: {
      ka: "რაოდენობის დასახელება, კილოგრამის ფასი და დღის გეგმებზე საუბარი.",
      en: "Naming quantities, prices per kilo, and talking about plans today.",
      he: "ציון כמויות, מחיר לקילו ותוכניות להיום.",
    },
    dialogueLines: [
      "סְלִיחָה, הַתּוּתִים טְרִיִּים הַיּוֹם? אֲנִי צְרִיכָה סַלְסִלָּה אַחַת.",
      "בֶּטַח, הֵם הִגִּיעוּ הַבֹּקֶר! רוֹצָה גַּם תַּפּוּחִים אוֹ לֶחֶם טָרִי?",
      "כֵּן, תֵּן לִי קִילוֹ תַּפּוּחִים וְכִכַּר לֶחֶם, בְּבַקָּשָׁה.",
      "בְּסֵדֶר גָּמוּר, זֶה יוֹצֵא שְׁלוֹשִׁים וַחֲמִשָּׁה שְׁקָלִים.",
    ],
    vocab: [
      {
        word: "סְלִיחָה",
        pos: "interjection",
        meaning: { ka: "უკაცრავად / ბოდიში", en: "excuse me / sorry", he: "סליחה" },
        note: { ka: "გამოიყენება ყურადღების მისაქცევად.", en: "Polite attention-getter in shops or streets.", he: "פנייה מנומסת לקבלת תשומת לב." },
        sentence: "סְלִיחָה, הַתּוּתִים טְרִיִּים הַיּוֹם?",
      },
      {
        word: "טָרִי",
        pos: "adjective",
        meaning: { ka: "ახალი / ქორფა", en: "fresh", he: "טרי" },
        note: { ka: "მრავლობითში — טְרִיִּים (თრიიმ).", en: "Plural masculine: טְרִיִּים.", he: "ברבים: טְרִיִּים." },
        sentence: "רוֹצָה גַּם תַּפּוּחִים אוֹ לֶחֶם טָרִי?",
      },
      {
        word: "לֶחֶם",
        pos: "noun",
        meaning: { ka: "პური", en: "bread", he: "לחם" },
        note: { ka: "მნიშვნელოვანი ყოველდღიური არსებითი სახელი.", en: "Common everyday noun.", he: "שם עצם שימושי ליום-יום." },
        sentence: "תֵּן לִי קִילוֹ תַּפּוּחִים וְכִכַּר לֶחֶם.",
      },
    ],
    expressions: [
      {
        phrase: "בְּסֵדֶר גָּמוּר",
        meaning: { ka: "სრულიად გასაგებია / კარგი", en: "Completely fine / Alright", he: "בסדר גמור" },
        note: { ka: "ძალიან გავრცელებული დადასტურება.", en: "Very common friendly confirmation.", he: "אישור נפוץ וחיובי." },
      },
    ],
    grammar: [
      {
        title: { ka: "აუცილებლობის გამოხატვა: צָרִיךְ / צְרִיכָה", en: "Expressing Need: צָרִיךְ / צְרִיכָה", he: "הבעת צורך: צריך / צריכה" },
        explanation: {
          ka: "„მჭირდება“: მამრ. — צָרִיךְ (ცარიხ), მდედრ. — צְרִיכָה (ცრიხა).",
          en: "Use צָרִיךְ (m.) or צְרִיכָה (f.) before a noun or infinitive for 'need'.",
          he: "זכר: אני צריך, נקבה: אני צריכה.",
        },
        example: "אֲנִי צְרִיכָה סַלְסִלָּה אַחַת.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „לֶחֶם טָרִי“?", en: "What does 'לֶחֶם טָרִי' mean?", he: "מה הפירוש של 'לֶחֶם טָרִי'?" },
        answer: { ka: "ახალი პური", en: "Fresh bread", he: "לחם שנאפה לאחרונה" },
        options: [
          { ka: "ახალი პური", en: "Fresh bread", he: "לחם שנאפה לאחרונה" },
          { ka: "ცივი ყავა", en: "Iced coffee", he: "קפה קר" },
          { ka: "დიდი სადგური", en: "Big station", he: "תחנה גדולה" },
        ],
        explanation: {
          ka: "לֶחֶם არის პური, ტָרִי — ახალი/ქორფა.",
          en: "לֶחֶם means bread and טָרִי means fresh.",
          he: "שילוב של שם עצם ותואר מתאים.",
        },
      },
    ],
  },
  {
    id: "he-b1-workday",
    targetLang: "he",
    level: "B1",
    estMinutes: 9,
    title: {
      ka: "სამუშაო დღე და შეხვედრის შეთანხმება",
      en: "Workday & Scheduling a Meeting",
      he: "יום עבודה ותיאום פגישה",
    },
    summary: {
      ka: "კალენდარული დროის შეთანხმება, მოქმედების დაგეგმვა და კოლეგასთან შეტყობინება.",
      en: "Coordinating schedules, planning tasks, and writing clear colleague messages.",
      he: "תיאום זמנים ביומן, תכנון משימות וכתיבת הודעה ברורה.",
    },
    dialogueLines: [
      "הַיּוֹם יֵשׁ לָנוּ פְּגִישָׁה חֲשׁוּבָה עַל הַפְּרוֹיֶקְט הֶחָדָשׁ בְּשָׁעָה שְׁתֵּים עֶשְׂרֵה.",
      "אֲנִי עוֹד כּוֹתֵב אֶת הַסִּכּוּם, אֲבָל אֶהְיֶה מוּכָן בַּזְּמַן.",
      "מְצֻיָּן. אִם תִּצְטָרֵךְ עֶזְרָה עִם הַמַּסְמָכִים, תַּגִּיד לִי לִפְנֵי הַצָּהֳרַיִם.",
    ],
    vocab: [
      {
        word: "פְּגִישָׁה",
        pos: "noun",
        meaning: { ka: "შეხვედრა", en: "meeting", he: "פגישה" },
        note: { ka: "მდედრობითი სქესის არსებითი სახელი (פגישה חשובה).", en: "Feminine noun.", he: "שם עצם בנקבה." },
        sentence: "הַיּוֹם יֵשׁ לָנוּ פְּגִישָׁה חֲשׁוּבָה.",
      },
      {
        word: "סִכּוּם",
        pos: "noun",
        meaning: { ka: "შეჯამება / დასკვნა", en: "summary", he: "סיכום" },
        note: { ka: "ხშირად იხმარება სამუშაოსა და სწავლაში.", en: "Frequently used in study and office contexts.", he: "נפוץ בלימודים ובעבודה." },
        sentence: "אֲנִי עוֹד כּוֹתֵב אֶת הַסִּכּוּם.",
      },
      {
        word: "בַּזְּמַן",
        pos: "phrase",
        meaning: { ka: "დროულად", en: "on time", he: "בזמן" },
        note: { ka: "ბ-+ზმან = დროზე, ზუსტ დროს.", en: "Literally 'in the time' — punctually.", he: "בדיוק בשעה שנקבעה." },
        sentence: "אֶהְיֶה מוּכָן בַּזְּמַן.",
      },
    ],
    expressions: [
      {
        phrase: "יֵשׁ לָנוּ",
        meaning: { ka: "ჩვენ გვაქვს", en: "We have", he: "יש לנו" },
        note: { ka: "ქონა გამოიხატება კონსტრუქციით יֵשׁ + לְ-.", en: "Possession uses יֵשׁ לְ- (there is to...).", he: "מבנה שייכות עם יֵשׁ לְ-." },
      },
    ],
    grammar: [
      {
        title: { ka: "მომავალი დრო: אֶהְיֶה / תִּצְטָרֵךְ", en: "Future Tense Markers", he: "זמן עתיד במשפט תנאי" },
        explanation: {
          ka: "პირველ პირში მომავალ დროს აქვს პრეფიქსი א- (אֶהְיֶה — ვიქნები), მეორე პირში კი — ת- (תִּצְטָרֵךְ).",
          en: "1st person singular future takes prefix א- (אֶהְיֶה), 2nd person takes ת- (תִּצְטָרֵךְ).",
          he: "א- למדבר (אהיה) ו-ת- לנוכח (תצטרך).",
        },
        example: "אִם תִּצְטָרֵךְ עֶזְרָה, תַּגִּיד לִי.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „אֶהְיֶה מוּכָן בַּזְּמַן“?", en: "What does 'אֶהְיֶה מוּכָן בַּזְּמַן' mean?", he: "מה פירוש 'אהיה מוכן בזמן'?" },
        answer: { ka: "დროულად მზად ვიქნები", en: "I will be ready on time", he: "להגיע מוכן ללא איחור" },
        options: [
          { ka: "დროულად მზად ვიქნები", en: "I will be ready on time", he: "להגיע מוכן ללא איחור" },
          { ka: "შეხვედრა გადაიდო", en: "The meeting moved", he: "הפגישה נדחתה" },
          { ka: "ეს ძველი წიგნია", en: "It is an old book", he: "זה ספר ישן" },
        ],
        explanation: {
          ka: "אֶהְיֶה = ვიქნები, מוּכָן = მზად, בַּזְּמַן = დროულად.",
          en: "אֶהְיֶה (I will be) + מוּכָן (ready) + בַּזְּמַן (on time).",
          he: "משפט שימושי לתיאום מקצועי.",
        },
      },
    ],
  },

  // ---- ENGLISH (en) ----
  {
    id: "en-a1-greetings",
    targetLang: "en",
    level: "A1",
    estMinutes: 6,
    title: {
      ka: "მისალმება და საკუთარი თავის წარდგენა",
      en: "Everyday Greetings & Introductions",
      he: "ברכות יומיומיות והיכרות",
    },
    summary: {
      ka: "ბუნებრივი ინგლისური მისალმებები, გაცნობის ფრაზები და თავაზიანი კითხვები.",
      en: "Natural everyday English greetings, introducing yourself, and polite small talk.",
      he: "ברכות טבעיות באנגלית, הצגה עצמית ושאלות פתיחה מנומסות.",
    },
    dialogueLines: [
      "Good morning! My name is Maya. Nice to meet you.",
      "Hello Maya! I am Giorgi. Where are you from?",
      "I am from Tbilisi, and I am learning English this year.",
      "Welcome! Your English already sounds clear and friendly.",
    ],
    vocab: [
      {
        word: "morning",
        pos: "noun",
        meaning: { ka: "დილა", en: "morning", he: "בוקר" },
        note: { ka: "„Good morning“ გამოიყენება შუადღემდე.", en: "Used as a greeting until noon.", he: "ברכת בוקר עד הצהריים." },
        sentence: "Good morning! My name is Maya.",
      },
      {
        word: "friendly",
        pos: "adjective",
        meaning: { ka: "მეგობრული", en: "friendly", he: "ידידותי" },
        note: { ka: "-ly აქ ზედსართავი სუფიქსია და არა ზმნიზედა.", en: "Despite ending in -ly, it is an adjective.", he: "שם תואר למרות הסיומת -ly." },
        sentence: "Your English already sounds clear and friendly.",
      },
      {
        word: "already",
        pos: "adverb",
        meaning: { ka: "უკვე", en: "already", he: "כבר" },
        note: { ka: "დგას ზმნის წინ ან წინადადების ბოლოს.", en: "Usually placed before the main verb.", he: "מופיע לרוב לפני הפועל." },
        sentence: "Your English already sounds clear.",
      },
    ],
    expressions: [
      {
        phrase: "Nice to meet you",
        meaning: { ka: "სასიამოვნოა თქვენი გაცნობა", en: "Nice to meet you", he: "נעים להכיר" },
        note: { ka: "სტანდარტული ფორმა პირველი შეხვედრისას.", en: "Standard polite phrase on first meeting.", he: "ביטוי היכרות רשמי ויומיומי." },
      },
    ],
    grammar: [
      {
        title: { ka: "ზმნა 'to be' (am / is / are)", en: "The Verb 'to be' (am / is / are)", he: "הפועל 'to be' בהווה" },
        explanation: {
          ka: "ინგლისურ წინადადებაში ზმნა არ გამოტოვოთ: „I am Giorgi“ და არა „I Giorgi“.",
          en: "Never drop 'am/is/are' in English present statements.",
          he: "באנגלית חובה לכלול אוגד: I am, she is, you are.",
        },
        example: "I am from Tbilisi.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რომელი წინადადებაა სწორი?", en: "Which sentence is grammatically complete?", he: "איזה משפט תקין דקדוקית?" },
        answer: { ka: "I am learning English this year.", en: "I am learning English this year.", he: "I am learning English this year." },
        options: [
          { ka: "I am learning English this year.", en: "I am learning English this year.", he: "I am learning English this year." },
          { ka: "I learning English this year.", en: "I learning English this year.", he: "I learning English this year." },
          { ka: "Am I Tbilisi from.", en: "Am I Tbilisi from.", he: "Am I Tbilisi from." },
        ],
        explanation: {
          ka: "Present Continuous ითხოვს დამხმარე ზმნას: I + am + -ing.",
          en: "Present continuous requires 'am' before 'learning'.",
          he: "הווה ממושך דורש פועל עזר (am/is/are).",
        },
      },
    ],
  },
  {
    id: "en-a1-cafe",
    targetLang: "en",
    level: "A1",
    estMinutes: 7,
    title: {
      ka: "ყავის შეკვეთა და თავაზიანი თხოვნა",
      en: "Ordering at a Coffee Shop",
      he: "הזמנה בבית קפה באנגלית",
    },
    summary: {
      ka: "როგორ შევუკვეთოთ თავაზიანად „Could I have…“, ავირჩიოთ ზომა და ვიკითხოთ ანგარიში.",
      en: "Order smoothly with 'Could I have...', pick size or milk, and pay politely.",
      he: "איך להזמין בנימוס עם 'Could I have...', לבחור גודל או חלב ולשלם.",
    },
    dialogueLines: [
      "Hi there! What can I get started for you today?",
      "Could I have a medium cappuccino with oat milk, please?",
      "Sure! Anything else — maybe a warm pastry?",
      "No thanks, just the coffee. How much is the total?",
    ],
    vocab: [
      {
        word: "medium",
        pos: "adjective",
        meaning: { ka: "საშუალო", en: "medium size", he: "בינוני" },
        note: { ka: "ყავის ზომები: small, medium, large.", en: "Common drink sizes: small, medium, large.", he: "מידות נפוצות: small, medium, large." },
        sentence: "Could I have a medium cappuccino, please?",
      },
      {
        word: "total",
        pos: "noun",
        meaning: { ka: "ჯამი / სრული თანხა", en: "total cost", he: "סכום כולל" },
        note: { ka: "„What is the total?“ ან „How much is it?“.", en: "Used to ask for the combined amount.", he: "לשאול מה הסכום לתשלום." },
        sentence: "How much is the total?",
      },
      {
        word: "pastry",
        pos: "noun",
        meaning: { ka: "ნამცხვარი / ფუნთუშა", en: "baked pastry", he: "מאפה" },
        note: { ka: "კრუასანები და ფუნთუშეული კაფეში.", en: "General word for croissants, buns, or sweet bakes.", he: "שם כולל לקרואסונים ומאפים." },
        sentence: "Anything else — maybe a warm pastry?",
      },
    ],
    expressions: [
      {
        phrase: "Could I have… please?",
        meaning: { ka: "შეიძლება მომცეთ… თუ შეიძლება?", en: "Polite request when ordering", he: "אפשר לקבל בבקשה..." },
        note: { ka: "უფრო თავაზიანია, ვიდრე „I want“.", en: "Much softer and more polite than 'I want'.", he: "מנומס בהרבה מ-'I want'." },
      },
    ],
    grammar: [
      {
        title: { ka: "თავაზიანი მოთხოვნა 'Could I' vs 'I want'", en: "Polite Requests: 'Could I have'", he: "בקשה מנומסת עם Could I" },
        explanation: {
          ka: "ინგლისურში სერვისთან ურთიერთობისას „Could I have…“ ან „I would like…“ ბევრად ზრდილობიანია.",
          en: "In cafés and shops, prefer 'Could I have…' or 'I would like…' over direct 'I want'.",
          he: "בשירות לקוחות מעדיפים 'Could I have' או 'I would like'.",
        },
        example: "Could I have a medium cappuccino with oat milk, please?",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რომელი თხოვნაა ყველაზე თავაზიანი კაფეში?", en: "Which café request sounds most polite?", he: "איזו פנייה מנומסת יותר בבית קפה?" },
        answer: { ka: "Could I have a medium coffee, please?", en: "Could I have a medium coffee, please?", he: "Could I have a medium coffee, please?" },
        options: [
          { ka: "Could I have a medium coffee, please?", en: "Could I have a medium coffee, please?", he: "Could I have a medium coffee, please?" },
          { ka: "Give me coffee now.", en: "Give me coffee now.", he: "Give me coffee now." },
          { ka: "Coffee is me.", en: "Coffee is me.", he: "Coffee is me." },
        ],
        explanation: {
          ka: "„Could I have… please?“ ოქროს სტანდარტია ყოველდღიურ შეკვეთაში.",
          en: "'Could I have…, please?' is natural and courteous.",
          he: "התבנית הטבעית והמנומסת ביותר.",
        },
      },
    ],
  },
  {
    id: "en-a2-city",
    targetLang: "en",
    level: "A2",
    estMinutes: 8,
    title: {
      ka: "ქალაქში გზის კითხვა და ტრანსპორტი",
      en: "Getting Around the City",
      he: "התמצאות בעיר ותחבורה",
    },
    summary: {
      ka: "მიმართულების კითხვა, გაჩერებების გარჩევა და დროის დაზუსტება.",
      en: "Asking for directions, reading transit signs, and confirming travel time.",
      he: "בקשת הכוונה, הבנת שלטי תחבורה ובירור זמני נסיעה.",
    },
    dialogueLines: [
      "Excuse me, does this bus stop near the National Museum?",
      "Yes, get off at the third stop and turn left at the library.",
      "Thank you! Roughly how many minutes does it take from here?",
      "About ten minutes, unless traffic is heavy at five.",
    ],
    vocab: [
      {
        word: "get off",
        pos: "phrasal verb",
        meaning: { ka: "ჩამოსვლა (ტრანსპორტიდან)", en: "step down from a bus/train", he: "לרדת מאוטובוס או רכבת" },
        note: { ka: "ასვლა არის „get on“, ჩამოსვლა — „get off“.", en: "Opposite is 'get on'.", he: "ההפך הוא 'get on'." },
        sentence: "Get off at the third stop and turn left.",
      },
      {
        word: "roughly",
        pos: "adverb",
        meaning: { ka: "დაახლოებით", en: "approximately", he: "בערך" },
        note: { ka: "სინონიმია „about“ ან „around“.", en: "Natural synonym for 'about'.", he: "מילה נרדפת ל-'about'." },
        sentence: "Roughly how many minutes does it take?",
      },
      {
        word: "traffic",
        pos: "noun",
        meaning: { ka: "საცობი / მოძრაობა", en: "cars and road flow", he: "תנועה / פקקים" },
        note: { ka: "უთვლადი არსებითი სახელია (heavy traffic).", en: "Uncountable noun — no plural 'traffics'.", he: "שם עצם בלתי ספיר." },
        sentence: "About ten minutes, unless traffic is heavy.",
      },
    ],
    expressions: [
      {
        phrase: "How long does it take?",
        meaning: { ka: "რამდენ ხანს გრძელდება / რა დრო სჭირდება?", en: "Duration question", he: "כמה זמן זה לוקח?" },
        note: { ka: "ყველაზე ხშირი ფრაზა მგზავრობის ხანგრძლივობაზე.", en: "Everyday way to ask travel time.", he: "השאלה הנפוצה למשך נסיעה." },
      },
    ],
    grammar: [
      {
        title: { ka: "კავშირი 'unless' (თუ არ)", en: "Using 'unless' (if not)", he: "שימוש במילת התנאי unless" },
        explanation: {
          ka: "„unless traffic is heavy“ ნიშნავს: თუ მოძრაობა გადატვირთული არ არის.",
          en: "'unless' means 'except if' and takes a positive verb.",
          he: "'unless' פירושו 'אלא אם כן'.",
        },
        example: "It takes ten minutes unless traffic is heavy.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „get off at the third stop“?", en: "What does 'get off at the third stop' mean?", he: "מה פירוש 'get off at the third stop'?" },
        answer: { ka: "მესამე გაჩერებაზე ჩამოსვლა", en: "Leave the bus at the third stop", he: "לרדת בתחנה השלישית" },
        options: [
          { ka: "მესამე გაჩერებაზე ჩამოსვლა", en: "Leave the bus at the third stop", he: "לרדת בתחנה השלישית" },
          { ka: "ბილეთის დაკარგვა", en: "Lose your ticket", he: "לאבד כרטיס" },
          { ka: "მარჯვნივ მოხვევა", en: "Turn right now", he: "לפנות ימינה" },
        ],
        explanation: {
          ka: "„get off“ საზოგადოებრივი ტრანსპორტიდან ჩამოსვლას ნიშნავს.",
          en: "'get off' means exit a bus, train, or tram.",
          he: "ביטוי קבוע לירידה מתחבורה ציבורית.",
        },
      },
    ],
  },
  {
    id: "en-b1-meeting",
    targetLang: "en",
    level: "B1",
    estMinutes: 9,
    title: {
      ka: "გუნდური შეხვედრა და პრიორიტეტები",
      en: "Team Collaboration & Planning",
      he: "עבודת צוות ותכנון משימות",
    },
    summary: {
      ka: "აზრის ზრდილობიანი გამოხატვა, ვადების შეთანხმება და შედეგების შეჯამება.",
      en: "Sharing constructive feedback, aligning on deadlines, and summarizing next steps.",
      he: "שיתוף דעה בצורה בונה, תיאום לוחות זמנים וסיכום צעדים הבאים.",
    },
    dialogueLines: [
      "Let us align on this week's priorities before we divide the tasks.",
      "In my view, updating the onboarding guide first will save support hours.",
      "Good point — I can draft the outline by Thursday morning if someone reviews it.",
    ],
    vocab: [
      {
        word: "priority",
        pos: "noun",
        meaning: { ka: "პრიორიტეტი / მთავარი ამოცანა", en: "most important item first", he: "עדיפות" },
        note: { ka: "მრავლობითში: priorities.", en: "Plural: priorities.", he: "ברבים: priorities." },
        sentence: "Let us align on this week's priorities.",
      },
      {
        word: "outline",
        pos: "noun/verb",
        meaning: { ka: "მონახაზი / გეგმა", en: "structured summary plan", he: "מתווה / טיוטה" },
        note: { ka: "საწყისი სტრუქტურა სრულ ტექსტამდე.", en: "Initial framework before writing full text.", he: "שלד ראשוני לפני כתיבה מלאה." },
        sentence: "I can draft the outline by Thursday morning.",
      },
    ],
    expressions: [
      {
        phrase: "In my view",
        meaning: { ka: "ჩემი აზრით / ჩემი ხედვით", en: "Polite opinion marker", he: "לדעתי / מנקודת מבטי" },
        note: { ka: "პროფესიულ დისკუსიებში უკეთ ჟღერს, ვიდრე მშრალი „I think“.", en: "Balanced way to share an opinion at work.", he: "פתיח מקצועי ומאוזן להבעת דעה." },
      },
    ],
    grammar: [
      {
        title: { ka: "პირობითი წინადადება 'if someone reviews'", en: "First Conditional in Planning", he: "משפט תנאי ראשון בתכנון" },
        explanation: {
          ka: "„will / can + ზმნა, if + Present Simple“ — რეალური სამომავლო გეგმისთვის.",
          en: "Use 'can/will + verb' with 'if + present simple' for realistic plans.",
          he: "בתנאי מציאותי משתמשים ב-present simple אחרי if.",
        },
        example: "I can draft the outline by Thursday if someone reviews it.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „align on priorities“?", en: "What does 'align on priorities' mean?", he: "מה הכוונה ב-'align on priorities'?" },
        answer: { ka: "შევთანხმდეთ, რა არის ყველაზე მნიშვნელოვანი", en: "Agree together on what comes first", he: "להגיע להסכמה על סדר העדיפויות" },
        options: [
          { ka: "შევთანხმდეთ, რა არის ყველაზე მნიშვნელოვანი", en: "Agree together on what comes first", he: "להגיע להסכמה על סדר העדיפויות" },
          { ka: "შეხვედრის გაუქმება", en: "Cancel the meeting", he: "לבטל את הפגישה" },
          { ka: "გასვლა შესვენებაზე", en: "Take a long break", he: "לצאת להפסקה" },
        ],
        explanation: {
          ka: "„align“ გუნდურ კონტექსტში შეთანხმებას და საერთო ხაზზე დადგომას ნიშნავს.",
          en: "'align' means reaching shared agreement on direction.",
          he: "ביטוי שכיח בעבודת צוות.",
        },
      },
    ],
  },

  // ---- GEORGIAN (ka) ----
  {
    id: "ka-a1-greetings",
    targetLang: "ka",
    level: "A1",
    estMinutes: 6,
    title: {
      ka: "გამარჯობა და პირველი გაცნობა",
      en: "Georgian Greetings & Introductions",
      he: "ברכות בגיאורגית והיכרות ראשונה",
    },
    summary: {
      ka: "მხედრული ასოებით წაკითხვა, მისალმება, სახელის თქმა და ზრდილობიანი კითხვა.",
      en: "Read everyday Mkhedruli Georgian, greet politely, introduce yourself, and ask how someone is.",
      he: "קריאה בכתב גיאורגי, ברכות נימוס, הצגה עצמית ושאלת לשלום.",
    },
    dialogueLines: [
      "გამარჯობა! მე ნინო ვარ. სასიამოვნოა თქვენი გაცნობა.",
      "გამარჯობა, ნინო! მე დავითი ვარ. როგორ ხართ დღეს?",
      "კარგად ვარ, დიდი მადლობა! ქართულს ახლა ვსწავლობ.",
      "ძალიან კარგია! წარმატებები სწავლაში.",
    ],
    vocab: [
      {
        word: "გამარჯობა",
        pos: "interjection",
        meaning: { ka: "მისალმება", en: "hello (literally: victory to you)", he: "שלום (ברכת פגישה)" },
        note: { ka: "მომდინარეობს სიტყვიდან „გამარჯვება“.", en: "Comes from the word for victory.", he: "נגזר מהמילה 'ניצחון'." },
        sentence: "გამარჯობა! მე ნინო ვარ.",
      },
      {
        word: "მადლობა",
        pos: "interjection",
        meaning: { ka: "მადლიერების გამოხატვა", en: "thank you", he: "תודה" },
        note: { ka: "„დიდი მადლობა“ ნიშნავს „thank you very much“.", en: "Add დიდი for 'thank you very much'.", he: "დიდი მადლობა = תודה רבה." },
        sentence: "კარგად ვარ, დიდი მადლობა!",
      },
      {
        word: "ვსწავლობ",
        pos: "verb",
        meaning: { ka: "მე ვსწავლობ", en: "I am learning / studying", he: "אני לומד/ת" },
        note: { ka: "ვ- პრეფიქსი ქართულში პირველ პირს (მე) აღნიშნავს.", en: "Prefix ვ- marks 1st person 'I'.", he: "התחילית ვ- מציינת גוף ראשון 'אני'." },
        sentence: "ქართულს ახლა ვსწავლობ.",
      },
    ],
    expressions: [
      {
        phrase: "სასიამოვნოა თქვენი გაცნობა",
        meaning: { ka: "სასიამოვნოა გაცნობა", en: "Nice to meet you (polite)", he: "נעים להכיר אתכם" },
        note: { ka: "„თქვენი“ თავაზიანი ფორმაა; მეგობართან — „შენი“.", en: "Use თქვენი politely or შენი informally.", he: "თქვენი לפנייה מנומסת." },
      },
    ],
    grammar: [
      {
        title: { ka: "პირველი პირის ნიშანი ვ-", en: "1st Person Subject Prefix ვ-", he: "תחילית הגוף הראשון ვ-" },
        explanation: {
          ka: "ქართულ ზმნებში ვ- ნიშნავს „მე“-ს: მე ვარ (I am), მე ვსწავლობ (I study), მე ვცხოვრობ (I live).",
          en: "Georgian verbs show the subject right inside the verb: ვარ (I am), ვსწავლობ (I study).",
          he: "בגיאורגית הגוף מסומן בתחילית הפועל: ვარ (אני הינו), ვსწავლობ (אני לומד).",
        },
        example: "მე დავითი ვარ.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „დიდი მადლობა“?", en: "What does 'დიდი მადლობა' mean?", he: "מה פירוש 'დიდი მადლობა'?" },
        answer: { ka: "დიდი მადლობა", en: "Thank you very much", he: "תודה רבה" },
        options: [
          { ka: "დიდი მადლობა", en: "Thank you very much", he: "תודה רבה" },
          { ka: "უკაცრავად, საით?", en: "Excuse me, where?", he: "סליחה, איפה?" },
          { ka: "ღამე მშვიდობისა", en: "Good night", he: "לילה טוב" },
        ],
        explanation: {
          ka: "დიდი = დიდი/ბევრი, მადლობა = მადლობა.",
          en: "დიდი (big/many) + მადლობა (thanks).",
          he: "დიდი = גדול/רב, მადლობა = תודה.",
        },
      },
    ],
  },
  {
    id: "ka-a1-bakery",
    targetLang: "ka",
    level: "A1",
    estMinutes: 7,
    title: {
      ka: "თონეში და კაფეში: პური, ყავა და ფასი",
      en: "At the Bakery & Café",
      he: "במאפייה ובבית הקפה בגיאורגיה",
    },
    summary: {
      ka: "ცხელი პურის, ხაჭაპურის ან ყავის შეკვეთა და ფასის ზრდილობიანად კითხვა.",
      en: "Order warm bread, khachapuri, or coffee and ask the price politely in Georgian.",
      he: "להזמין לחם חם, חצ'פורי או קפה ולשאול מחיר בנימוס בגיאורגית.",
    },
    dialogueLines: [
      "დილა მშვიდობისა! თუ შეიძლება, ერთი ცხელი პური და ყავა მომეცით.",
      "ინებეთ! უშაქრო ყავა გნებავთ თუ ტკბილი?",
      "უშაქრო, გთხოვთ. უკაცრავად, რა ღირს სულ?",
      "სულ შვიდი ლარია. გემრიელად მიირთვით!",
    ],
    vocab: [
      {
        word: "თუ შეიძლება",
        pos: "phrase",
        meaning: { ka: "თუ შეიძლება", en: "please / if possible", he: "אם אפשר / בבקשה" },
        note: { ka: "გამოიყენება შეკვეთის დასაწყისში.", en: "Polite opener when asking for something.", he: "פתיח מנומס לכל בקשה." },
        sentence: "თუ შეიძლება, ერთი ცხელი პური მომეცით.",
      },
      {
        word: "ცხელი პური",
        pos: "noun phrase",
        meaning: { ka: "ცხელი პური", en: "hot/warm bread", he: "לחם חם" },
        note: { ka: "თონის პურს ხშირად ყიდულობენ ცხელს.", en: "Traditional Georgian tone-oven bread.", he: "לחם טרי מהתנור הגיאורגי." },
        sentence: "ერთი ცხელი პური და ყავა მომეცით.",
      },
      {
        word: "რა ღირს",
        pos: "phrase",
        meaning: { ka: "რა ღირს?", en: "How much does it cost?", he: "כמה זה עולה?" },
        note: { ka: "დაამატეთ „სულ“ (all/total) ჯამისთვის.", en: "Add სულ for 'in total'.", he: "הוסיפו სულ ל'סך הכול'." },
        sentence: "უკაცრავად, რა ღირს სულ?",
      },
    ],
    expressions: [
      {
        phrase: "გემრიელად მიირთვით",
        meaning: { ka: "გემრიელად მიირთვით", en: "Enjoy your meal!", he: "בתיאבון!" },
        note: { ka: "სტანდარტული კეთილგანწყობილი ფრაზა.", en: "Warm Georgian equivalent of Bon Appétit.", he: "המקבילה הגיאורגית ל'בתיאבון'." },
      },
    ],
    grammar: [
      {
        title: { ka: "პრეფიქსი უ-…-ო („გარეშე“)", en: "Privative Circumfix უ-…-ო ('without')", he: "תחילית וסיומת שלילה უ-...-ო ('ללא')" },
        explanation: {
          ka: "შაქარი → უშაქრო (შაქრის გარეშე), რძე → ურძეო (რძის გარეშე).",
          en: "Wrap უ- and -ო around a noun to mean 'without': შაქარი -> უშაქრო (sugar-free).",
          he: "סביב שם עצם מציינים 'ללא': შაქარი -> უშაქრო (ללא סוכר).",
        },
        example: "უშაქრო ყავა, გთხოვთ.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „უშაქრო ყავა“?", en: "What does 'უშაქრო ყავა' mean?", he: "מה פירוש 'უშაქრო ყავა'?" },
        answer: { ka: "ყავა შაქრის გარეშე", en: "Coffee without sugar", he: "קפה ללא סוכר" },
        options: [
          { ka: "ყავა შაქრის გარეშე", en: "Coffee without sugar", he: "קפה ללא סוכר" },
          { ka: "ტკბილი ჩაი", en: "Sweet tea", he: "תה מתוק" },
          { ka: "ცივი წყალი", en: "Cold water", he: "מים קרים" },
        ],
        explanation: {
          ka: "უ-…-ო ნიშნავს „გარეშე“: შაქარი → უშაქრო.",
          en: "უ-…-ო means 'without' — so უშაქრო means unsweetened.",
          he: "המבנה უ-...-ო מציין חוסר/ללא.",
        },
      },
    ],
  },
  {
    id: "ka-a2-city",
    targetLang: "ka",
    level: "A2",
    estMinutes: 8,
    title: {
      ka: "ქალაქში გზის კითხვა და მეტრო",
      en: "City Directions & Metro",
      he: "הכוונה בעיר ומטרו בטביליסי",
    },
    summary: {
      ka: "მარჯვნივ, მარცხნივ, პირდაპირ და გაჩერების კითხვა ქართულ ქალაქში.",
      en: "Ask for left, right, straight ahead, and the next metro stop in Georgian.",
      he: "לשאול ימינה, שמאלה, ישר ומהי התחנה הבאה בגיאורגית.",
    },
    dialogueLines: [
      "უკაცრავად, როგორ მივიდე მეტრო რუსთაველამდე?",
      "წადით პირდაპირ ამ ქუჩით, შემდეგ შეუხვიეთ მარცხნივ.",
      "შორს არის აქედან? ფეხით ხუთი წუთია?",
      "არა, სულ ხუთი წუთის სავალზეა პარკთან.",
    ],
    vocab: [
      {
        word: "პირდაპირ",
        pos: "adverb",
        meaning: { ka: "პირდაპირ", en: "straight ahead", he: "ישר" },
        note: { ka: "მთავარი მიმართულების სიტყვა.", en: "Essential direction adverb.", he: "מילת הכוונה בסיסית." },
        sentence: "წადით პირდაპირ ამ ქუჩით.",
      },
      {
        word: "მარცხნივ",
        pos: "adverb",
        meaning: { ka: "მარცხნივ", en: "to the left", he: "שמאלה" },
        note: { ka: "მარჯვნივ = to the right.", en: "Opposite is მარჯვნივ (right).", he: "ההפך הוא მარჯვნივ (ימינה)." },
        sentence: "შემდეგ შეუხვიეთ მარცხნივ.",
      },
      {
        word: "ფეხით",
        pos: "adverb",
        meaning: { ka: "ფეხით", en: "on foot / walking", he: "ברגל" },
        note: { ka: "ფეხი + -ით (მოქმედებითი ბრუნვა).", en: "Instrumental case -ით shows means.", he: "סיומת -ით מציינת אמצעי." },
        sentence: "ფეხით ხუთი წუთია?",
      },
    ],
    expressions: [
      {
        phrase: "როგორ მივიდე…-მდე?",
        meaning: { ka: "როგორ მივიდე …-მდე?", en: "How do I get to…?", he: "איך מגיעים אל...?" },
        note: { ka: "დაბოლოება -მდე ნიშნავს „-მდე / until / to“.", en: "Postposition -მდე attaches directly to the place name.", he: "הסיומת -მდე פירושה 'עד/אל'." },
      },
    ],
    grammar: [
      {
        title: { ka: "თანდებული -მდე (მიზნამდე)", en: "Postposition -მდე ('as far as / to')", he: "סיומת המגמה -მდე ('עד ל...')" },
        explanation: {
          ka: "სახელს ემატება ბოლოში: რუსთაველი → რუსთაველამდე, სადგური → სადგურამდე.",
          en: "Georgian attaches directional markers to the end of words: სადგური -> სადგურამდე.",
          he: "בגיאורגית מצורפת סיומת לסוף השם: სადგური -> სადგურამდე.",
        },
        example: "როგორ მივიდე მეტრო რუსთაველამდე?",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რას ნიშნავს „შეუხვიეთ მარცხნივ“?", en: "What does 'შეუხვიეთ მარცხნივ' mean?", he: "מה פירוש 'შეუხვიეთ მარცხნივ'?" },
        answer: { ka: "მარცხნივ მოხვევა", en: "Turn left", he: "פנו שמאלה" },
        options: [
          { ka: "მარცხნივ მოხვევა", en: "Turn left", he: "פנו שמאלה" },
          { ka: "უკან დაბრუნება", en: "Go back", he: "חזרו אחורה" },
          { ka: "მარჯვნივ ასვლა", en: "Turn right", he: "פנו ימינה" },
        ],
        explanation: {
          ka: "მარცხნივ = მარცხენა მხარეს.",
          en: "მარცხნივ means 'to the left'.",
          he: "მარცხნივ = שמאלה.",
        },
      },
    ],
  },
  {
    id: "ka-b1-supra",
    targetLang: "ka",
    level: "B1",
    estMinutes: 9,
    title: {
      ka: "სტუმართმოყვარეობა და ქართული სუფრა",
      en: "Hospitality & Sharing a Meal",
      he: "הכנסת אורחים וסעודה משותפת",
    },
    summary: {
      ka: "სტუმრად მისვლის ზრდილობიანი ფორმები, კეთილი სურვილები და მადლიერება.",
      en: "Polite phrases when visiting guests, sharing dishes, and offering warm wishes in Georgian.",
      he: "ביטויי נימוס בביקור אצל מארחים, שיתוף מנות ואיחולים חמים בגיאורגית.",
    },
    dialogueLines: [
      "მობრძანდით, ძალიან გაგვახარეთ თქვენი სტუმრობით!",
      "დიდი მადლობა თბილი მასპინძლობისთვის. ყველაფერი საოცრად გამოიყურება.",
      "გაუმარჯოს ჩვენს მეგობრობას და მშვიდობიან მომავალს!",
    ],
    vocab: [
      {
        word: "მობრძანდით",
        pos: "verb",
        meaning: { ka: "შემობრძანდით (პატივისცემით)", en: "please come in (respectful welcome)", he: "בואו בבקשה / היכנסו (מכובד)" },
        note: { ka: "ქართული სტუმართმოყვარეობის საკვანძო სიტყვა.", en: "Signature Georgian respectful invitation.", he: "מילת קבלת פנים מכובדת בגיאורגית." },
        sentence: "მობრძანდით, ძალიან გაგვახარეთ!",
      },
      {
        word: "მასპინძლობა",
        pos: "noun",
        meaning: { ka: "მასპინძლობა", en: "hospitality", he: "אירוח / הכנסת אורחים" },
        note: { ka: "მასპინძელი = host, მასპინძლობა = hospitality.", en: "Related to მასპინძელი (host).", he: "קשור למילה მასპინძელი (מארח)." },
        sentence: "დიდი მადლობა თბილი მასპინძლობისთვის.",
      },
      {
        word: "მეგობრობა",
        pos: "noun",
        meaning: { ka: "მეგობრობა", en: "friendship", he: "חברות / ידידות" },
        note: { ka: "-ობა სუფიქსი ქმნის აბსტრაქტულ არსებით სახელს.", en: "Suffix -ობა creates abstract nouns.", he: "הסיומת -ობა יוצרת שמות עצם מופשטים." },
        sentence: "გაუმარჯოს ჩვენს მეგობრობას!",
      },
    ],
    expressions: [
      {
        phrase: "გაუმარჯოს!",
        meaning: { ka: "გაუმარჯოს! (სადღეგრძელო/სურვილი)", en: "Cheers / Long live!", he: "לחיים!" },
        note: { ka: "გამოიყენება სუფრაზე კეთილი სურვილებისას.", en: "Traditional warm toast in Georgia.", he: "ברכת הרמת כוסית מסורתית." },
      },
    ],
    grammar: [
      {
        title: { ka: "ზრდილობიანი ბრძანებითი: მობრძანდით / მიირთვით", en: "Honorific Verbs in Georgian", he: "פעלי כבוד ונימוס בגיאורגית" },
        explanation: {
          ka: "სტუმართან „მოდი“-ს ნაცვლად ვამბობთ „მობრძანდით“, „ჭამეთ“-ის ნაცვლად — „მიირთვით“.",
          en: "Georgian uses special elevated verbs for guests: მობრძანდით (come in), მიირთვით (enjoy/eat).",
          he: "באירוח משתמשים בפעלי כבוד מיוחדים כמו მობრძანდით ו-მიირთვით.",
        },
        example: "მობრძანდით, გემრიელად მიირთვით.",
      },
    ],
    quiz: [
      {
        prompt: { ka: "რომელი სიტყვით ეპატიჟებიან სტუმარს პატივისცემით?", en: "Which word respectfully invites a guest in?", he: "באיזו מילה מזמינים אורח להיכנס בכבוד?" },
        answer: { ka: "მობრძანდით", en: "მობრძანდით", he: "მობრძანდით" },
        options: [
          { ka: "მობრძანდით", en: "მობრძანდით", he: "მობრძანდით" },
          { ka: "მარცხნივ", en: "მარცხნივ", he: "მარცხნივ" },
          { ka: "უშაქრო", en: "უშაქრო", he: "უშაქრო" },
        ],
        explanation: {
          ka: "„მობრძანდით“ არის თავაზიანი მიპატიჟება.",
          en: "მობრძანდით is the honorific verb for welcoming someone.",
          he: "מילת כבוד והזמנה מרכזית בגיאורגית.",
        },
      },
    ],
  },
];

export function starterLessonsForLang(learningLang: Lang): StarterLessonSpec[] {
  return STARTER_LESSONS.filter((l) => l.targetLang === learningLang);
}

export function starterLessonToLifeRecord(
  spec: StarterLessonSpec,
  explanationLang: Lang,
  profileId = "parent",
): LifeLessonRecord {
  const targetLang: Lang =
    explanationLang === spec.targetLang ? (spec.targetLang === "ka" ? "en" : "ka") : explanationLang;
  const now = Date.now();
  const correctedText = spec.dialogueLines.join("\n\n");
  const paragraphs = spec.dialogueLines.map((text, index) => ({ index, text, confidence: 99 }));

  return {
    id: `starter_${spec.id}_${targetLang}`,
    profileId,
    sourceId: `starter:${spec.id}`,
    idempotencyKey: `starter:${spec.id}:${targetLang}`,
    title: spec.title[targetLang],
    sourceType: "text",
    sourceLang: spec.targetLang,
    langConfidence: 99,
    targetLang,
    rawText: correctedText,
    correctedText,
    paragraphs,
    uncertainSpans: [],
    extractionVersion: 1,
    hasUploadedAudio: false,
    level: spec.level,
    lengthPref: "standard",
    emphasis: "balanced",
    goal: "general",
    lesson: {
      title: spec.title[targetLang],
      contextSummary: spec.summary[targetLang],
      vocabCandidates: spec.vocab.map((v, i) => ({
        word: v.word,
        meaning: v.meaning[targetLang],
        pos: v.pos,
        difficulty: spec.level,
        sourceParagraphIndex: i % Math.max(1, paragraphs.length),
        sourceSpan: v.word,
        sourceSentence: v.sentence,
        aiNote: v.note[targetLang],
      })),
      expressions: spec.expressions.map((e) => ({
        phrase: e.phrase,
        meaning: e.meaning[targetLang],
        note: e.note[targetLang],
        sourceParagraphIndex: 0,
        sourceSpan: e.phrase,
      })),
      grammarNotes: spec.grammar.map((g) => ({
        title: g.title[targetLang],
        explanation: g.explanation[targetLang],
        aiExample: g.example,
        sourceParagraphIndex: 0,
        sourceSpan: g.example,
        certainty: "high",
        uncertaintyNote: "",
      })),
      comprehensionQuestions: spec.quiz.map((q) => ({
        question: q.prompt[targetLang],
        hint: q.explanation[targetLang],
        answer: q.answer[targetLang],
        sourceParagraphIndex: 0,
        sourceSpan: spec.dialogueLines[0] ?? "",
      })),
      speakingPrompts: [
        {
          title: spec.title[targetLang],
          scenario: spec.summary[targetLang],
          starterLine: spec.dialogueLines[0] ?? "",
          targetWords: spec.vocab.map((v) => v.word),
          sourceParagraphIndex: 0,
        },
      ],
      writingTasks: [
        {
          prompt: spec.summary[targetLang],
          targetWords: spec.vocab.slice(0, 3).map((v) => v.word),
          modelHint: spec.dialogueLines[0] ?? "",
          sourceParagraphIndex: 0,
        },
      ],
      listeningTasks: [
        {
          prompt: spec.title[targetLang],
          script: correctedText,
          focusQuestion: spec.quiz[0]?.prompt[targetLang] ?? spec.summary[targetLang],
          sourceParagraphIndex: 0,
        },
      ],
      reviewQuiz: spec.quiz.map((q) => ({
        prompt: q.prompt[targetLang],
        answer: q.answer[targetLang],
        options: q.options.map((o) => o[targetLang]),
        explanation: q.explanation[targetLang],
        sourceParagraphIndex: 0,
      })),
      adaptedVersion: null,
    },
    linkedVocabKeys: [],
    completedSections: [],
    quizScore: null,
    writingDrafts: {},
    reports: [],
    status: "ready",
    createdAt: now,
    updatedAt: now,
  };
}
