import { useT, useUiLang, translate } from "@/lib/i18n";
import { FeatureGate } from "@/components/lv/FeatureGate";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Crop, ImageUp, Languages, Loader2, MonitorUp, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OcrReview, OCR_ERRORS } from "@/components/lv/OcrReview";
import { ocrImages, translateText, type OcrResult } from "@/lib/ai.functions";
import { canvasToDataUrl } from "@/lib/images";
import { getActiveCourse, useCourseState } from "@/lib/courses";
import { useActiveProfile } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";

export const Route = createFileRoute("/screen")({
  head: ({ match }) => ({
    meta: [
      { title: translate(match.context.uiLang, "ეკრანის თარგმნა — LinguaVision") },
      { name: "description", content: "Capture a screen, window or tab, pick a region and translate its text into Georgian." },
      { property: "og:title", content: translate(match.context.uiLang, "ეკრანის თარგმნა — LinguaVision") },
      { property: "og:description", content: "Capture a screen, window or tab, pick a region and translate its text into Georgian." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GatedScreenPage,
});

type Rect = { x: number; y: number; w: number; h: number };

function GatedScreenPage() {
  const t = useT();
  return <FeatureGate perm="screen" title={t("ეკრანის თარგმნა")}><ScreenPage /></FeatureGate>;
}

function ScreenPage() {
  const t = useT();
  const { lang: ui } = useUiLang();
  const settings = useSettings();
  const activeProfile = useActiveProfile();
  useCourseState();
  const activeCourse = getActiveCourse(activeProfile.id);
  const translateTarget = activeCourse?.explanationLang ?? settings.target;
  const ocr = useServerFn(ocrImages);
  const translate = useServerFn(translateText);
  const [shot, setShot] = useState<{ url: string; w: number; h: number; bmp: ImageBitmap } | null>(null);
  const [sel, setSel] = useState<Rect | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OcrResult | null>(null);
  const [translation, setTranslation] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  useEffect(() => { setSupported(!!navigator.mediaDevices?.getDisplayMedia); }, []);

  const fileRef = useRef<HTMLInputElement>(null);

  // Load any image (uploaded file or a screenshot shared from the phone) as the current frame.
  const loadImage = async (src: Blob | string) => {
    setError(null); setResult(null); setTranslation(null); setSel(null);
    try {
      const blob = typeof src === "string" ? await (await fetch(src)).blob() : src;
      const bmp = await createImageBitmap(blob);
      const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
      const scaled = await createImageBitmap(c);
      setShot({ url: c.toDataURL("image/jpeg", 0.85), w, h, bmp: scaled });
    } catch {
      setError(t("სურათის გახსნა ვერ მოხერხდა. სცადე PNG ან JPG ფაილი."));
    }
  };

  // A screenshot shared to the installed app arrives via /api/share-target → sessionStorage.
  useEffect(() => {
    let shared: string | null = null;
    try { shared = sessionStorage.getItem("lv.shared"); sessionStorage.removeItem("lv.shared"); } catch { /* ignore */ }
    if (shared) { void loadImage(shared); toast.success(t("გაზიარებული სკრინშოტი ჩაიტვირთა — მონიშნე არე და ამოიცანი.")); }
  }, []);

  const capture = async () => {
    setError(null); setResult(null); setTranslation(null); setSel(null);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const video = document.createElement("video");
      video.srcObject = stream; video.muted = true;
      await video.play();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const bmp = await createImageBitmap(video);
      const c = document.createElement("canvas");
      c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      setShot({ url: c.toDataURL("image/jpeg", 0.8), w: bmp.width, h: bmp.height, bmp });
    } catch {
      setError(t("ეკრანის გადაღება გაუქმდა ან ნებართვა არ მოგვცა."));
    } finally {
      stream?.getTracks().forEach((k) => k.stop()); // capture stops immediately: one frame only
    }
  };

  const point = (e: React.PointerEvent) => {
    const r = imgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };

  const recognise = async () => {
    if (!shot) return;
    setBusy("ocr"); setError(null); setResult(null); setTranslation(null);
    const crop = sel && sel.w > 1 && sel.h > 1
      ? { x: (sel.x / 100) * shot.w, y: (sel.y / 100) * shot.h, w: (sel.w / 100) * shot.w, h: (sel.h / 100) * shot.h }
      : undefined;
    const url = canvasToDataUrl(shot.bmp, shot.w, shot.h, { grayscale: false, contrast: 1.1 }, crop);
    const r = await ocr({ data: { images: [url] } }).catch(() => ({ paragraphs: [], languages: [], error: "unavailable" }) as OcrResult);
    setBusy(null);
    if (r.error) setError(t(OCR_ERRORS[r.error] ?? OCR_ERRORS["unavailable"]!));
    else if (!r.paragraphs.length) setError(t("ამ არეში ტექსტი ვერ მოიძებნა."));
    else setResult(r);
  };

  const doTranslate = async () => {
    if (!result) return;
    setBusy("tr");
    const r = await translate({ data: { text: result.paragraphs.map((p) => p.text).join("\n\n").slice(0, 8000), target: translateTarget } }).catch(() => ({ text: "", error: "unavailable" }));
    setBusy(null);
    if (r.error || !r.text) {
      toast.error(
        r.error === "unconfigured"
          ? t("AI სერვისი ამ გარემოში ჯერ არ არის კონფიგურირებული.")
          : r.error === "rate_limited"
            ? `${t("თარგმანი მიუწვდომელია.")} ${t("ძალიან ბევრი მოთხოვნა — სცადე ცოტა ხანში.")}`
            : t("თარგმანი მიუწვდომელია. სცადე ხელახლა."),
      );
    } else setTranslation(r.text);
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">{ui === "ka" ? <>{t("ეკრანის")} <span className="text-gold">{t("თარგმნა")}</span></> : t("ეკრანის თარგმნა")}</h1>
      <p className="mt-2 text-muted-foreground">{t("აირჩიე ეკრანი, ფანჯარა ან ბრაუზერის ჩანართი. ვიღებთ მხოლოდ ერთ კადრს და მაშინვე ვაჩერებთ გადაღებას.")}</p>

      {!settings.aiConsent ? (
        <div className="mt-6 rounded-3xl glass p-6"><p>{t("ამისთვის საჭიროა AI დამუშავება.")}</p><Button asChild variant="outline" className="mt-3 rounded-full"><Link to="/settings">{t("ჩართვა")}</Link></Button></div>
      ) : (
        <div className="mt-6 space-y-4">
          <Button className="rounded-full bg-gold" disabled={!supported} onClick={() => void capture()}><MonitorUp /> {t("ეკრანის გადაღება")}</Button>
          <Button variant="outline" className="ml-2 rounded-full" onClick={() => fileRef.current?.click()}><ImageUp /> {t("სკრინშოტის ატვირთვა")}</Button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={t("სკრინშოტის ფაილი")}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void loadImage(f); }} />
          {!supported && <p className="text-sm text-muted-foreground">{t("ეს ბრაუზერი ეკრანის გადაღებას არ უჭერს მხარს (ტელეფონის ბრაუზერების უმეტესობა). ატვირთე სკრინშოტი ან გაუზიარე ის LinguaVision-ს.")}</p>}
          {shot && (
            <div className="rounded-3xl glass p-4">
              <p className="mb-2 flex items-center gap-2 text-sm text-muted-foreground"><Crop className="h-4 w-4" /> {t("გადაათრიე არის მოსანიშნად, ან ამოიცანი მთელი ეკრანი.")}</p>
              <div
                className="relative touch-none select-none overflow-hidden rounded-xl"
                onPointerDown={(e) => { const p = point(e); drag.current = p; setSel({ x: p.x, y: p.y, w: 0, h: 0 }); (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { if (!drag.current) return; const p = point(e); const s = drag.current; setSel({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) }); }}
                onPointerUp={() => { drag.current = null; }}
              >
                <img ref={imgRef} src={shot.url} alt={t("ეკრანის კადრი")} className="w-full" draggable={false} />
                {sel && sel.w > 0 && <div className="pointer-events-none absolute border-2 border-primary bg-primary/15 shadow-glow" style={{ left: `${sel.x}%`, top: `${sel.y}%`, width: `${sel.w}%`, height: `${sel.h}%` }} />}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button className="rounded-full" disabled={!!busy} onClick={() => void recognise()}>
                  {busy === "ocr" ? <Loader2 className="animate-spin" /> : <Languages />} {sel && sel.w > 1 ? t("მონიშნული არის ამოცნობა") : t("მთელი კადრის ამოცნობა")}
                </Button>
                {sel && <Button variant="ghost" className="rounded-full" onClick={() => setSel(null)}>{t("მონიშვნის მოხსნა")}</Button>}
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {result && (
            <OcrReview
              key={result.paragraphs.length + (result.paragraphs[0]?.text ?? "")}
              result={result}
              extra={
                <div className="mt-4">
                  {translation ? (
                    <div className="rounded-2xl bg-secondary p-4">
                      <div className="mb-2 flex items-center justify-between text-xs text-ai"><span>{t("AI თარგმანი")}</span>
                        {"share" in navigator && <button className="inline-flex items-center gap-1 text-foreground" onClick={() => void navigator.share({ text: translation })}><Share2 className="h-3 w-3" /> {t("გაზიარება")}</button>}
                      </div>
                      <p dir="auto" className="whitespace-pre-wrap">{translation}</p>
                    </div>
                  ) : (
                    <Button variant="secondary" className="rounded-full" disabled={busy === "tr"} onClick={() => void doTranslate()}>{busy === "tr" ? <Loader2 className="animate-spin" /> : <Languages />} {t("მთლიანი ტექსტის თარგმნა")}</Button>
                  )}
                </div>
              }
            />
          )}
        </div>
      )}

      <section className="mt-10 rounded-3xl glass p-6">
        <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><Share2 className="h-5 w-5 text-primary" /> {t("სკრინშოტის გაზიარება ტელეფონიდან")}</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>{t("გახსენი LinguaVision Chrome-ში და მენიუდან აირჩიე „მთავარ ეკრანზე დამატება“.")}</li>
          <li>{t("გადაიღე სკრინშოტი ნებისმიერ აპლიკაციაში.")}</li>
          <li>{t("დააჭირე „გაზიარება“ და აირჩიე LinguaVision — სურათი აქ გაიხსნება სათარგმნად.")}</li>
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">{t("სურათი სერვერზე არ ინახება. გაზიარება მუშაობს მხოლოდ გამოქვეყნებულ, დაინსტალირებულ აპლიკაციაში.")}</p>
      </section>
    </main>
  );
}
