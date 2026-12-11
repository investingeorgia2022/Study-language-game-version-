// Domain-aware SEO, OpenGraph, canonical URL, and Schema.org JSON-LD helpers.

export const SITE_NAME = "LinguaVision";
export const OG_IMAGE_PATH = "/og-cover.jpg";

export const PUBLIC_SITEMAP_PATHS = [
  "/",
  "/read",
  "/lesson",
  "/practice",
  "/missions",
  "/teacher",
  "/walk",
  "/coach",
  "/circles",
  "/vocabulary",
  "/library",
  "/exchange",
  "/scan",
  "/screen",
  "/write",
  "/tree",
] as const;

export function normalizeOrigin(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      return url.origin;
    } catch {
      return "";
    }
  }
  if (/^[a-z0-9.-]+(?::\d+)?$/i.test(trimmed)) {
    const scheme = /^(localhost|127\.0\.0\.1)(?::|$)/i.test(trimmed) ? "http" : "https";
    return `${scheme}://${trimmed}`;
  }
  return "";
}

export function resolveSiteOrigin(request?: Request): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }

  const envCandidates = [
    process.env["SITE_URL"],
    process.env["APP_URL"],
    process.env["VITE_SITE_URL"],
    process.env["VERCEL_PROJECT_PRODUCTION_URL"],
    process.env["VERCEL_URL"],
  ];

  for (const candidate of envCandidates) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) return normalized;
  }

  if (request) {
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
    if (forwardedHost) {
      const normalized = normalizeOrigin(`${forwardedProto}://${forwardedHost}`);
      if (normalized) return normalized;
    }
    const normalizedReqUrl = normalizeOrigin(request.url);
    if (normalizedReqUrl) return normalizedReqUrl;
  }

  return "";
}

export function canonicalUrl(pathname: string, origin?: string): string {
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return cleanPath;
  return cleanPath === "/" ? `${normalized}/` : `${normalized}${cleanPath}`;
}

export function ogImageUrl(origin?: string): string {
  const normalized = normalizeOrigin(origin);
  return normalized ? `${normalized}${OG_IMAGE_PATH}` : OG_IMAGE_PATH;
}

export function buildWebAppJsonLd(origin?: string) {
  const baseUrl = canonicalUrl("/", origin);
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    applicationCategory: "EducationalApplication",
    operatingSystem: "All",
    inLanguage: ["ka", "en", "he"],
    ...(baseUrl.startsWith("http") ? { url: baseUrl } : {}),
    image: ogImageUrl(origin),
    description:
      "Learn Georgian, English, and Hebrew across all 6 directions with word-by-word reading translations, A1–B1 lessons, spaced repetition, and AI voice coaching.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };
}

export function buildRouteSeoHead(opts: {
  title: string;
  description: string;
  path: string;
  siteOrigin?: string;
  imageAlt?: string;
}) {
  const url = canonicalUrl(opts.path, opts.siteOrigin);
  const image = ogImageUrl(opts.siteOrigin);
  const imageAlt = opts.imageAlt ?? "LinguaVision — Learn Georgian, English, and Hebrew across all 6 directions";

  return {
    meta: [
      { title: opts.title },
      { name: "description", content: opts.description },
      { property: "og:title", content: opts.title },
      { property: "og:description", content: opts.description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { property: "og:image:alt", content: imageAlt },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: opts.title },
      { name: "twitter:description", content: opts.description },
      { name: "twitter:image", content: image },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
