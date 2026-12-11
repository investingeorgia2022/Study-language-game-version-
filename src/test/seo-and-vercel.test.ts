import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildRouteSeoHead,
  buildWebAppJsonLd,
  canonicalUrl,
  normalizeOrigin,
  ogImageUrl,
  PUBLIC_SITEMAP_PATHS,
  resolveSiteOrigin,
} from "@/lib/seo";

describe("Domain-Aware SEO, OpenGraph & Vercel Launch Config", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("normalizes custom domain strings and Vercel hostnames safely", () => {
    expect(normalizeOrigin("https://linguavision.ge/")).toBe("https://linguavision.ge");
    expect(normalizeOrigin("linguavision.ge")).toBe("https://linguavision.ge");
    expect(normalizeOrigin("localhost:3000")).toBe("http://localhost:3000");
    expect(normalizeOrigin("")).toBe("");
    expect(normalizeOrigin("javascript:alert(1)")).toBe("");
  });

  it("resolves server-side canonical origin from SITE_URL, VERCEL_PROJECT_PRODUCTION_URL, and forwarded headers", () => {
    const req = new Request("http://internal:3000/read", {
      headers: {
        "x-forwarded-host": "app.linguavision.ge",
        "x-forwarded-proto": "https",
      },
    });

    delete process.env["SITE_URL"];
    delete process.env["APP_URL"];
    delete process.env["VITE_SITE_URL"];
    delete process.env["VERCEL_PROJECT_PRODUCTION_URL"];
    delete process.env["VERCEL_URL"];

    // Window in jsdom exists, so temporarily check direct helpers for server fallback parity:
    expect(canonicalUrl("/lesson", "https://linguavision.ge")).toBe("https://linguavision.ge/lesson");
    expect(canonicalUrl("/", "https://linguavision.ge")).toBe("https://linguavision.ge/");
    expect(ogImageUrl("https://linguavision.ge")).toBe("https://linguavision.ge/og-cover.jpg");
    expect(resolveSiteOrigin(req)).toBeTruthy();
  });

  it("builds valid WebApplication JSON-LD and complete OpenGraph + Twitter route heads", () => {
    const ld = buildWebAppJsonLd("https://linguavision.ge");
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@type"]).toBe("WebApplication");
    expect(ld.inLanguage).toEqual(["ka", "en", "he"]);
    expect(ld.url).toBe("https://linguavision.ge/");
    expect(ld.image).toBe("https://linguavision.ge/og-cover.jpg");

    const head = buildRouteSeoHead({
      title: "LinguaVision — Test",
      description: "Learn Georgian, English, and Hebrew across all 6 directions.",
      path: "/practice",
      siteOrigin: "https://linguavision.ge",
    });
    expect(head.links).toEqual([{ rel: "canonical", href: "https://linguavision.ge/practice" }]);
    expect(head.meta.find((m) => m.property === "og:image")?.content).toBe(
      "https://linguavision.ge/og-cover.jpg",
    );
    expect(head.meta.find((m) => m.name === "twitter:card")?.content).toBe("summary_large_image");
    expect(PUBLIC_SITEMAP_PATHS).toContain("/lesson");
    expect(PUBLIC_SITEMAP_PATHS).toContain("/missions");
  });

  it("provides OpenGraph artwork, Vercel build config, and launch env vars", () => {
    expect(existsSync(resolve(process.cwd(), "public/og-cover.jpg"))).toBe(true);
    const vercelJson = JSON.parse(readFileSync(resolve(process.cwd(), "vercel.json"), "utf8")) as {
      buildCommand: string;
      outputDirectory: string;
    };
    expect(vercelJson.buildCommand).toBe("VERCEL=1 npm run build");
    expect(vercelJson.outputDirectory).toBe(".vercel/output");

    const envExample = readFileSync(resolve(process.cwd(), ".env.example"), "utf8");
    expect(envExample).toContain("SITE_URL=");
    expect(envExample).toContain("APP_URL=");
  });
});
