// Extract text from an uploaded .txt / .md / .pdf file in the browser.
export async function extractText(file: File): Promise<{ text: string; pages?: number }> {
  if (file.size > 30_000_000) throw new Error("ფაილის მაქსიმალური ზომაა 30 MB");
  const name = file.name.toLowerCase();
  if (name.endsWith(".epub") || file.type === "application/epub+zip") {
    const { unzipSync, strFromU8 } = await import("fflate");
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
    const parse = (s: string) => new DOMParser().parseFromString(s, "application/xml");
    const container = entries["META-INF/container.xml"];
    if (!container) throw new Error("EPUB წიგნი დაზიანებულია");
    const path = parse(strFromU8(container)).getElementsByTagName("rootfile")[0]?.getAttribute("full-path");
    const opf = path ? entries[path] : undefined;
    if (!path || !opf) throw new Error("EPUB წიგნი დაზიანებულია");
    const manifest = parse(strFromU8(opf));
    const base = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
    const parts: string[] = [];
    for (const ref of Array.from(manifest.getElementsByTagName("itemref"))) {
      const item = Array.from(manifest.getElementsByTagName("item")).find((i) => i.getAttribute("id") === ref.getAttribute("idref"));
      const href = item?.getAttribute("href");
      const resolved = href ? new URL(href, `https://epub.local/${base}`).pathname.slice(1) : "";
      const bytes = entries[decodeURIComponent(resolved)];
      if (!bytes) continue;
      if (bytes.byteLength > 5_000_000) throw new Error("წიგნის თავი ძალიან დიდია");
      const html = new DOMParser().parseFromString(strFromU8(bytes), "text/html");
      html.querySelectorAll("script,style,nav").forEach((el) => el.remove());
      html.querySelectorAll("p,div,h1,h2,h3,li,br").forEach((el) => el.append("\n"));
      parts.push(html.body.textContent?.trim() ?? "");
    }
    return { text: parts.filter(Boolean).join("\n\n"), pages: parts.length };
  }
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const parts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      let line = "";
      const lines: string[] = [];
      for (const item of content.items) {
        if (!("str" in item)) continue;
        line += item.str;
        if (item.hasEOL) { lines.push(line); line = ""; } else line += "";
      }
      if (line) lines.push(line);
      parts.push(lines.join("\n"));
    }
    return { text: parts.join("\n\n").replace(/[ \t]+/g, " ").trim(), pages: doc.numPages };
  }
  if (file.type.startsWith("text/") || /\.(txt|md|csv)$/.test(name)) {
    return { text: (await file.text()).trim() };
  }
  throw new Error("unsupported");
}
