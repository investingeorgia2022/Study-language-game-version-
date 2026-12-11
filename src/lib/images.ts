// Browser helpers: turn images, PDF pages and video frames into compact JPEG data URLs for OCR.
export type Enhance = { grayscale: boolean; contrast: number };
const MAX = 1800;

export function canvasToDataUrl(src: CanvasImageSource, w: number, h: number, enh: Enhance, crop?: { x: number; y: number; w: number; h: number }): string {
  const c = crop ?? { x: 0, y: 0, w, h };
  const scale = Math.min(1, MAX / Math.max(c.w, c.h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(c.w * scale);
  canvas.height = Math.round(c.h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.filter = `${enh.grayscale ? "grayscale(1) " : ""}contrast(${enh.contrast})`;
  ctx.drawImage(src, c.x, c.y, c.w, c.h, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export async function imageFileToDataUrl(file: File, enh: Enhance): Promise<string> {
  const bmp = await createImageBitmap(file);
  return canvasToDataUrl(bmp, bmp.width, bmp.height, enh);
}

export async function pdfToDataUrls(file: File, enh: Enhance, maxPages = 6): Promise<{ urls: string[]; total: number }> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const urls: string[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
    urls.push(canvasToDataUrl(canvas, canvas.width, canvas.height, enh));
  }
  return { urls, total: doc.numPages };
}
