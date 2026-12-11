// This week's Torah portion from Sefaria's public calendar and text API (server-only).
export type Aliyah = { ref: string; verses: string[] };
export type Weekly = { name: { en: string; he: string }; ref: string; heRef: string; description: { en: string; he: string }; aliyot: Aliyah[]; error: string | null };
const FAIL: Weekly = { name: { en: "", he: "" }, ref: "", heRef: "", description: { en: "", he: "" }, aliyot: [], error: "unavailable" };

/** Plain pointed Hebrew: no markup, no cantillation marks, no paragraph signs. */
export function cleanVerse(html: string): string {
  return html
    .replace(/<span class="mam-spi[^>]*>[^<]*<\/span>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, " ")
    .replace(/[\u0591-\u05AF\u05BD\u05C0]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
const flat = (t: unknown): string[] => (Array.isArray(t) ? t.flatMap(flat) : typeof t === "string" ? [t] : []);

async function json(url: string): Promise<unknown> {
  const r = await fetch(url, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`sefaria ${r.status}`);
  return r.json();
}
export async function fetchWeekly(diaspora: boolean): Promise<Weekly> {
  try {
    const cal = (await json(`https://www.sefaria.org/api/calendars?diaspora=${diaspora ? 1 : 0}&timezone=Asia/Jerusalem`)) as {
      calendar_items?: { title?: { en?: string }; displayValue?: { en?: string; he?: string }; ref?: string; heRef?: string; description?: { en?: string; he?: string }; extraDetails?: { aliyot?: string[] } }[];
    };
    const item = cal.calendar_items?.find((i) => i.title?.en === "Parashat Hashavua");
    const refs = (item?.extraDetails?.aliyot ?? []).slice(0, 7);
    if (!item?.ref || refs.length === 0) return FAIL;
    const aliyot = await Promise.all(refs.map(async (ref): Promise<Aliyah> => {
      const t = (await json(`https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=hebrew`)) as { versions?: { text?: unknown }[] };
      return { ref, verses: flat(t.versions?.[0]?.text).map(cleanVerse).filter(Boolean) };
    }));
    if (aliyot.some((a) => a.verses.length === 0)) return FAIL;
    return {
      name: { en: item.displayValue?.en ?? "", he: item.displayValue?.he ?? "" }, ref: item.ref, heRef: item.heRef ?? "",
      description: { en: item.description?.en ?? "", he: item.description?.he ?? "" }, aliyot, error: null,
    };
  } catch (e) {
    console.error("weekly portion", e);
    return FAIL;
  }
}
