// Hebrew alphabet and nikud reference (static, verified).
export const ALEPH_BET = [
  ["א", "ალეფ", "—"], ["ב", "ბეთ", "ბ / ვ"], ["ג", "გიმელ", "გ"], ["ד", "დალეთ", "დ"], ["ה", "ჰე", "ჰ"],
  ["ו", "ვავ", "ვ"], ["ז", "ზაინ", "ზ"], ["ח", "ხეთ", "ხ"], ["ט", "ტეთ", "ტ"], ["י", "იოდ", "ი"],
  ["כ", "ქაფ", "ქ / ხ"], ["ל", "ლამედ", "ლ"], ["מ", "მემ", "მ"], ["נ", "ნუნ", "ნ"], ["ס", "სამეხ", "ს"],
  ["ע", "აინ", "—"], ["פ", "ფე", "პ / ფ"], ["צ", "ცადი", "ც"], ["ק", "ყოფ", "ყ"], ["ר", "რეშ", "რ"],
  ["ש", "შინ / სინ", "შ / ს"], ["ת", "თავ", "თ"],
].map(([char, name, sound]) => ({ char: char!, name: name!, sound: sound! }));
export const FINALS = [["ך", "כ"], ["ם", "מ"], ["ן", "נ"], ["ף", "פ"], ["ץ", "צ"]] as const;
export const NIKUD = [
  { mark: "בַ", name: "პატახ", sound: "ა" }, { mark: "בָ", name: "კამაც", sound: "ა" },
  { mark: "בֵ", name: "ცერე", sound: "ე" }, { mark: "בֶ", name: "სეგოლ", sound: "ე" },
  { mark: "בִ", name: "ხირიკ", sound: "ი" }, { mark: "בֹ", name: "ხოლამ", sound: "ო" },
  { mark: "בֻ", name: "კუბუც", sound: "უ" }, { mark: "בוּ", name: "შურუკ", sound: "უ" },
  { mark: "בְ", name: "შვა", sound: "ე / —" },
];

/** Standard gematria value of each letter; final forms count as their base letter. */
export const GEMATRIA: Record<string, number> = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ל: 30, מ: 40, נ: 50, ס: 60, ע: 70, פ: 80, צ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };
/** "Large" counting (mispar gadol) gives the five final forms their own values. */
export const FINAL_VALUE: Record<string, number> = { ך: 500, ם: 600, ן: 700, ף: 800, ץ: 900 };
const FINAL_BASE: Record<string, string> = Object.fromEntries(FINALS.map(([f, b]) => [f, b]));
/** Hebrew spelling of each letter's name, in alphabet order, for speech. */
export const LETTER_SAY = ["אלף", "בית", "גימל", "דלת", "הא", "וו", "זין", "חית", "טית", "יוד", "כף", "למד", "מם", "נון", "סמך", "עין", "פא", "צדי", "קוף", "ריש", "שין", "תו"];
/** Letters only, niqqud removed, final forms folded into their base letter. */
export function plainHebrew(s: string): string {
  return [...s.normalize("NFD").replace(/[\u0591-\u05C7]/g, "")].filter((c) => c >= "א" && c <= "ת").map((c) => FINAL_BASE[c] ?? c).join("");
}
export function gematria(word: string): number {
  return [...plainHebrew(word)].reduce((n, c) => n + (GEMATRIA[c] ?? 0), 0);
}
/** One example word per vowel sign, in the same order as NIKUD. */
export const NIKUD_EXAMPLES: [string, string][] = [
  ["גַּן", "ბაღი"], ["יָד", "ხელი"], ["סֵפֶר", "წიგნი"], ["יֶלֶד", "ბიჭი"], ["אִמָּא", "დედა"],
  ["טוֹב", "კარგი"], ["שֻׁלְחָן", "მაგიდა"], ["חָתוּל", "კატა"], ["יְלָדִים", "ბავშვები"],
];

// ---- Roots (shoresh): hand-checked word families. Anything outside this list is not guessed. ----
export type RootFamily = { letters: string; meaning: string; words: { word: string; meaning: string; alt?: string }[] };
const R: [string, string, [string, string, string?][]][] = [
  ["כתב", "წერა", [["כּוֹתֵב", "წერს"], ["מִכְתָּב", "წერილი"], ["כְּתֹבֶת", "მისამართი", "כתובת"], ["כְּתִיבָה", "წერა (პროცესი)"], ["כָּתוּב", "დაწერილი"]]],
  ["למד", "სწავლა", [["לוֹמֵד", "სწავლობს"], ["תַּלְמִיד", "მოსწავლე"], ["לִמּוּד", "სწავლა", "לימוד"], ["מְלַמֵּד", "ასწავლის"], ["תַּלְמוּד", "თალმუდი"]]],
  ["ספר", "თვლა; თხრობა", [["סֵפֶר", "წიგნი"], ["סִפּוּר", "მოთხრობა", "סיפור"], ["מִסְפָּר", "რიცხვი"], ["סִפְרִיָּה", "ბიბლიოთეკა", "ספרייה"], ["סוֹפֵר", "მწერალი"]]],
  ["אכל", "ჭამა", [["אוֹכֵל", "ჭამს"], ["אֹכֶל", "საკვები", "אוכל"], ["מַאֲכָל", "კერძი"], ["אֲכִילָה", "ჭამა (პროცესი)"]]],
  ["דבר", "ლაპარაკი", [["מְדַבֵּר", "ლაპარაკობს"], ["דָּבָר", "რამ; სიტყვა"], ["דִּבּוּר", "ლაპარაკი", "דיבור"], ["דּוֹבֵר", "სპიკერი; წარმომადგენელი"]]],
  ["שמר", "დაცვა", [["שׁוֹמֵר", "მცველი; იცავს"], ["שְׁמִירָה", "დაცვა"], ["מִשְׁמָר", "გუშაგობა"], ["מִשְׁמֶרֶת", "ცვლა (სამუშაო)"]]],
  ["עבד", "მუშაობა", [["עוֹבֵד", "მუშაობს; მუშაკი"], ["עֲבוֹדָה", "სამუშაო"], ["עֶבֶד", "მონა"], ["מַעְבָּדָה", "ლაბორატორია"]]],
  ["ילד", "შობა", [["יֶלֶד", "ბიჭი"], ["יַלְדָּה", "გოგო"], ["יְלָדִים", "ბავშვები"], ["לֵדָה", "მშობიარობა", "לידה"], ["מוֹלֶדֶת", "სამშობლო"]]],
  ["קרא", "კითხვა; დაძახება", [["קוֹרֵא", "კითხულობს"], ["קְרִיאָה", "კითხვა (პროცესი)"], ["מִקְרָא", "წმინდა წერილი (თანახი)"]]],
  ["חשב", "ფიქრი", [["חוֹשֵׁב", "ფიქრობს"], ["מַחְשָׁבָה", "ფიქრი"], ["מַחְשֵׁב", "კომპიუტერი"], ["חֶשְׁבּוֹן", "ანგარიში"]]],
  ["שלמ", "სისრულე", [["שָׁלוֹם", "მშვიდობა"], ["שָׁלֵם", "მთლიანი"], ["מְשַׁלֵּם", "იხდის"], ["תַּשְׁלוּם", "გადახდა"]]],
  ["גדל", "ზრდა", [["גָּדוֹל", "დიდი"], ["גָּדֵל", "იზრდება"], ["מִגְדָּל", "კოშკი"], ["גֹּדֶל", "ზომა", "גודל"]]],
];
export const ROOTS: RootFamily[] = R.map(([letters, meaning, words]) => ({ letters, meaning, words: words.map(([word, m, alt]) => ({ word, meaning: m, ...(alt ? { alt } : {}) })) }));
/** Root letters written the usual way: כ-ת-ב. */
export const rootLabel = (letters: string) => [...letters].join("-");
const hasWord = (r: RootFamily, w: string) => r.words.some((x) => plainHebrew(x.word) === w || (x.alt !== undefined && plainHebrew(x.alt) === w));
/** Finds the family for a root or one of its listed words (also behind one common prefix); null when not listed. */
export function findRoot(input: string): RootFamily | null {
  const w = plainHebrew(input);
  if (!w) return null;
  const direct = ROOTS.find((r) => r.letters === w || hasWord(r, w));
  if (direct) return direct;
  const first = w[0] ?? "";
  return w.length > 3 && "הובלמכש".includes(first) ? (ROOTS.find((r) => hasWord(r, w.slice(1))) ?? null) : null;
}

// ---- Practice deck: everyday words with niqqud and a short sentence that contains the word. ----
export type DeckCard = { word: string; pointed: string; meaning: string; example?: string; exampleKa?: string };
const D: [string, string, string, string, string][] = [
  ["שלום", "שָׁלוֹם", "მშვიდობა; გამარჯობა", "שלום, אני דני.", "გამარჯობა, მე დანი ვარ."],
  ["בית", "בַּיִת", "სახლი", "זה בית גדול.", "ეს დიდი სახლია."],
  ["ספר", "סֵפֶר", "წიგნი", "אני קורא ספר.", "მე წიგნს ვკითხულობ."],
  ["מים", "מַיִם", "წყალი", "אני שותה מים.", "მე წყალს ვსვამ."],
  ["יום", "יוֹם", "დღე", "זה יום יפה.", "ეს ლამაზი დღეა."],
  ["לילה", "לַיְלָה", "ღამე", "לילה טוב!", "ღამე მშვიდობისა!"],
  ["אור", "אוֹר", "სინათლე", "יש אור בחדר.", "ოთახში სინათლეა."],
  ["טוב", "טוֹב", "კარგი", "הספר הזה טוב.", "ეს წიგნი კარგია."],
  ["אהבה", "אַהֲבָה", "სიყვარული", "אהבה היא כוח.", "სიყვარული ძალაა."],
  ["ילד", "יֶלֶד", "ბიჭი; ბავშვი", "יש ילד בגן.", "ბაღში ბავშვია."],
  ["אמא", "אִמָּא", "დედა", "אמא שלי בבית.", "დედაჩემი სახლშია."],
  ["אבא", "אַבָּא", "მამა", "אבא שלי עובד.", "მამაჩემი მუშაობს."],
  ["לחם", "לֶחֶם", "პური", "אני אוכל לחם.", "მე პურს ვჭამ."],
  ["חבר", "חָבֵר", "მეგობარი", "דני הוא חבר טוב.", "დანი კარგი მეგობარია."],
  ["תודה", "תּוֹדָה", "მადლობა", "תודה רבה!", "დიდი მადლობა!"],
  ["כלב", "כֶּלֶב", "ძაღლი", "יש לי כלב קטן.", "მე პატარა ძაღლი მყავს."],
  ["חתול", "חָתוּל", "კატა", "יש לי חתול שחור.", "მე შავი კატა მყავს."],
  ["שמש", "שֶׁמֶשׁ", "მზე", "יש שמש בחוץ.", "გარეთ მზეა."],
  ["עיר", "עִיר", "ქალაქი", "תל אביב היא עיר גדולה.", "თელ-ავივი დიდი ქალაქია."],
  ["שולחן", "שֻׁלְחָן", "მაგიდა", "יש שולחן בחדר.", "ოთახში მაგიდაა."],
  ["מורה", "מוֹרֶה", "მასწავლებელი", "הוא מורה לעברית.", "ის ებრაულის მასწავლებელია."],
  ["קפה", "קָפֶה", "ყავა", "אני רוצה קפה, בבקשה.", "ყავა მინდა, თუ შეიძლება."],
  ["שוק", "שׁוּק", "ბაზარი", "זה שוק גדול.", "ეს დიდი ბაზარია."],
  ["דרך", "דֶּרֶךְ", "გზა", "זאת דרך ארוכה.", "ეს გრძელი გზაა."],
];
export const PRACTICE_DECK: DeckCard[] = D.map(([word, pointed, meaning, example, exampleKa]) => ({ word, pointed, meaning, example, exampleKa }));
