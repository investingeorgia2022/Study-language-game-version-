import { useT, translate } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { Camera, FileImage, Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { OcrReview, OCR_ERRORS } from "@/components/lv/OcrReview";
import { ocrImages, type OcrResult } from "@/lib/ai.functions";
import { imageFileToDataUrl, pdfToDataUrls } from "@/lib/images";
import { useSettings } from "@/lib/settings";

export const Route = createFileRoute("/scan")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "ფოტოს ამოცნობა — LinguaVision") },
      { name: "description", content: "Recognise Hebrew, Georgian and English text in photos and scanned PDFs." },
      { property: "og:title", content: translate(match.context.uiLang, "ფოტოს ამოცნობა — LinguaVision") },
      { property: "og:description", content: "Recognise Hebrew, Georgian and English text in photos and scanned PDFs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ScanPage,
});

function ScanPage() {
  const t = useT();
  const settings = useSettings();
  const ocr = useServerFn(ocrImages);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [grayscale, setGrayscale] = useState(true);
  const [contrast, setContrast] = useState(1.3);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<OcrResult | null>(null);
  const [file, setFile] = useState<File | null>(null);

  const run = async (f: File) => {
    setFile(f); setBusy(true); setError(null); setResult(null); setNote(null);
    try {
      const enh = { grayscale, contrast };
      let urls: string[];
      if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
        const r = await pdfToDataUrls(f, enh);
        urls = r.urls;
        if (r.total > urls.length) setNote(t("ამოიცნობა პირველი {n} გვერდი {total}-დან.", { n: urls.length, total: r.total }));
      } else if (f.type.startsWith("image/")) {
        urls = [await imageFileToDataUrl(f, enh)];
      } else { setError(t("აირჩიე ფოტო ან PDF.")); return; }
      setPreviews(urls);
      const r = await ocr({ data: { images: urls } });
      if (r.error) setError(t(OCR_ERRORS[r.error] ?? OCR_ERRORS["unavailable"]!));
      else if (!r.paragraphs.length) setError(t("ტექსტი ვერ მოიძებნა. სცადე უფრო მკაფიო ფოტო."));
      else setResult(r);
    } catch {
      setError(t("ფაილის დამუშავება ვერ მოხერხდა."));
    } finally { setBusy(false); }
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{t("ფოტოს და PDF-ის")} <span className="text-gold">{t("ამოცნობა")}</span></h1>
      <p className="mt-2 text-muted-foreground">{t("გადაიღე ან ატვირთე ფოტო, ან სკანირებული PDF. ებრაული (ნიქუდით), ქართული, ინგლისური და შერეული ტექსტი.")}</p>
      {!settings.aiConsent ? (
        <div className="mt-6 rounded-3xl glass p-6">
          <p>{t("ამოცნობისთვის ფოტო იგზავნება AI სერვისზე, AI დამუშავება კი გამორთულია.")}</p>
          <Button asChild variant="outline" className="mt-3 rounded-full"><Link to="/settings">{t("პარამეტრებში ჩართვა")}</Link></Button>
        </div>
      ) : (
        <>
          <div className="mt-6 rounded-3xl glass p-5">
            <div className="flex flex-wrap gap-3">
              <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(f); e.target.value = ""; }} />
              <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(f); e.target.value = ""; }} />
              <Button className="rounded-full bg-gold" disabled={busy} onClick={() => camRef.current?.click()}><Camera /> {t("კამერა")}</Button>
              <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => fileRef.current?.click()}><FileImage /> {t("ფოტო ან PDF")}</Button>
              {file && !busy && <Button variant="ghost" className="rounded-full" onClick={() => void run(file)}><RotateCw /> {t("ხელახლა")}</Button>}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="flex items-center gap-2"><Switch id="gs" checked={grayscale} onCheckedChange={setGrayscale} /><Label htmlFor="gs">{t("შავ-თეთრი გაუმჯობესება")}</Label></div>
              <div className="flex items-center gap-3 text-sm"><span className="shrink-0">{t("კონტრასტი")}</span><Slider min={1} max={2} step={0.1} value={[contrast]} onValueChange={(v) => setContrast(v[0] ?? 1.3)} /></div>
            </div>
          </div>
          {previews.length > 0 && (
            <div className="mt-4 flex gap-2 overflow-x-auto">{previews.map((p, i) => <img key={i} src={p} alt={`${t("გვერდი")} ${i + 1}`} className="h-28 rounded-lg border" />)}</div>
          )}
          {busy && <p className="mt-6 flex items-center gap-2 text-muted-foreground"><Loader2 className="animate-spin" /> {t("ტექსტს ვცნობ…")}</p>}
          {note && <p className="mt-3 text-sm text-muted-foreground">{note}</p>}
          {error && <p role="alert" className="mt-6 text-destructive">{error}</p>}
          {result && <div className="mt-6"><OcrReview result={result} previews={previews} /></div>}
        </>
      )}
    </main>
  );
}
