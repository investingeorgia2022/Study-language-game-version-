import { createFileRoute } from "@tanstack/react-router";
import { canonicalUrl, resolveSiteOrigin } from "@/lib/seo";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = resolveSiteOrigin(request) || new URL(request.url).origin;
        const sitemapUrl = canonicalUrl("/sitemap.xml", origin);
        const body = [
          "User-agent: *",
          "Allow: /",
          "Disallow: /api/",
          "Disallow: /auth",
          "Disallow: /reset-password",
          "",
          `Sitemap: ${sitemapUrl}`,
          "",
        ].join("\n");

        return new Response(body, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600, s-maxage=3600",
          },
        });
      },
    },
  },
});
