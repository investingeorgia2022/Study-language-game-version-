import { createFileRoute } from "@tanstack/react-router";
import { canonicalUrl, PUBLIC_SITEMAP_PATHS, resolveSiteOrigin } from "@/lib/seo";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = resolveSiteOrigin(request) || new URL(request.url).origin;
        const lastmod = new Date().toISOString().slice(0, 10);
        const urls = PUBLIC_SITEMAP_PATHS.map((path, index) => {
          const loc = escapeXml(canonicalUrl(path, origin));
          const priority = index === 0 ? "1.0" : index <= 5 ? "0.9" : "0.7";
          const changefreq = index === 0 ? "daily" : "weekly";
          return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
        }).join("\n");

        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

        return new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600, s-maxage=3600",
          },
        });
      },
    },
  },
});
