// PWA Web Share Target: Android sends a shared screenshot here as a form POST (see public/manifest.webmanifest).
// The image is not stored: it is handed straight back to the browser, which shrinks it and opens /screen.
import { createFileRoute } from "@tanstack/react-router";

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const Route = createFileRoute("/api/share-target")({
  server: {
    handlers: {
      GET: async ({ request }) => Response.redirect(new URL("/screen", request.url), 303),
      POST: async ({ request }) => {
        const back = () => Response.redirect(new URL("/screen", request.url), 303);
        let file: File | null = null;
        try {
          const f = (await request.formData()).get("image");
          if (f instanceof File) file = f;
        } catch { return back(); }
        if (!file || !TYPES.includes(file.type) || file.size === 0 || file.size > MAX_BYTES) return back();
        const src = `data:${file.type};base64,${toBase64(new Uint8Array(await file.arrayBuffer()))}`;
        const html = `<!doctype html><html lang="ka"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LinguaVision</title></head>
<body style="margin:0;background:#0d0d1c;color:#eee;font-family:system-ui;display:grid;place-items:center;height:100vh"><p>სურათი იტვირთება…</p><script>
var img=new Image();
img.onload=function(){var s=Math.min(1,1800/Math.max(img.width,img.height));var c=document.createElement("canvas");c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext("2d").drawImage(img,0,0,c.width,c.height);try{sessionStorage.setItem("lv.shared",c.toDataURL("image/jpeg",0.85))}catch(e){}location.replace("/screen")};
img.onerror=function(){location.replace("/screen")};
img.src="${src}";
</script></body></html>`;
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      },
    },
  },
});
