import { translate } from "@/lib/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { THEME_SCRIPT } from "../lib/theme";
import { LANG_SCRIPT, LangProvider, readLangCookie, useT } from "../lib/i18n";
import { getUiLang } from "../lib/i18n.functions";
import { buildWebAppJsonLd, SITE_NAME } from "../lib/seo";
import { getSiteOrigin } from "../lib/seo.functions";
import appCss from "../styles.css?url";
import { SiteHeader } from "../components/lv/SiteHeader";
import { BottomNav } from "../components/lv/BottomNav";
import { startAuth, useAuth } from "../lib/auth";
import {
  getCourses,
  getPreferences,
  mergeCloudCoursesAndPrefs,
  migrateLegacyCoursesIfNeeded,
} from "../lib/courses";
import {
  loadCloudCourseState,
  syncMigratedCoursesToCloud,
} from "../lib/courses.functions";
import {
  hydrateLearningCloudSync,
  pushLearningStateToCloud,
} from "../lib/learning-sync";
import { isSupabaseConfigured, supabase } from "@/integrations/supabase/client";
import { Toaster } from "../components/ui/sonner";

function NotFoundComponent() {
  const t = useT();

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">
          {t("გვერდი ვერ მოიძებნა")}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("გვერდი, რომელსაც ეძებ, არ არსებობს ან გადატანილია.")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("მთავარზე დაბრუნება")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const t = useT();

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("გვერდი ვერ ჩაიტვირთა")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("რაღაც შეცდომა მოხდა. სცადე თავიდან ან დაბრუნდი მთავარ გვერდზე.")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("თავიდან ცდა")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("მთავარზე დაბრუნება")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
}>()({
  beforeLoad: async () => ({
    uiLang:
      typeof window === "undefined"
        ? await getUiLang()
        : readLangCookie(document.cookie),
    siteOrigin:
      typeof window === "undefined"
        ? await getSiteOrigin()
        : window.location.origin,
  }),

  head: ({ match }) => {
    const title = translate(
      match.context.uiLang,
      "LinguaVision — წაიკითხე და ისწავლე",
    );

    const description =
      "Learn Georgian, English, and Hebrew across all 6 directions with instant word-by-word translations, A1–B1 lessons, and spaced repetition.";

    const locale =
      match.context.uiLang === "he"
        ? "he_IL"
        : match.context.uiLang === "en"
          ? "en_US"
          : "ka_GE";

    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: SITE_NAME },
        { property: "og:locale", content: locale },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],

      links: [
        {
          rel: "stylesheet",
          href: appCss,
        },
        {
          rel: "preconnect",
          href: "https://fonts.googleapis.com",
          referrerPolicy: "no-referrer",
        },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossOrigin: "anonymous",
          referrerPolicy: "no-referrer",
        },
        {
          rel: "stylesheet",
          referrerPolicy: "no-referrer",
          href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,800&family=Frank+Ruhl+Libre:wght@400;600&family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Noto+Sans+Georgian:wght@400;600&family=Noto+Serif+Georgian:wght@400;600&family=Noto+Sans+Hebrew:wght@400;600&family=Gveret+Levin&display=swap",
        },
        { rel: "icon", href: "/favicon.png", type: "image/png" },
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ],

      scripts: [
        { children: THEME_SCRIPT },
        { children: LANG_SCRIPT },
        {
          type: "application/ld+json",
          children: JSON.stringify(
            buildWebAppJsonLd(match.context.siteOrigin),
          ),
        },
      ],
    };
  },

  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ka" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient, uiLang } = Route.useRouteContext();

  const router = useRouter();

  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const { ready, user } = useAuth();
  const authGuardRequired = isSupabaseConfigured();

  // These pages remain accessible without signing in.
  const isPublicRoute =
    pathname === "/auth" ||
    pathname === "/auth/" ||
    pathname === "/reset-password" ||
    pathname === "/reset-password/";

  // Redirect every other page to authentication when signed out and Supabase auth is configured.
  useEffect(() => {
    if (!authGuardRequired || !ready || user || isPublicRoute) return;

    console.info("[auth] route guard redirect -> /auth", { pathname });
    void router.navigate({
      to: "/auth",
      search: { redirect: pathname },
      replace: true,
    });
  }, [authGuardRequired, ready, user, isPublicRoute, pathname, router]);

  useEffect(() => {
    migrateLegacyCoursesIfNeeded();

    let syncInFlight = false;
    let lastSyncedUserId: string | null = null;

    const syncCloud = async (force = false) => {
      if (syncInFlight) return;
      syncInFlight = true;
      try {
        const { data } = await supabase.auth.getUser();

        if (!data.user) return;
        if (!force && lastSyncedUserId === data.user.id) return;
        lastSyncedUserId = data.user.id;

        const localCourses = getCourses();
        const localPrefs = getPreferences();

        if (localCourses.length > 0) {
          await syncMigratedCoursesToCloud({
            data: {
              courses: localCourses.map((c) => ({
                id: c.id,
                profileId: c.profileId,
                learningLang: c.learningLang,
                explanationLang: c.explanationLang,
                status: c.status,
                origin: c.origin,
              })),
              interfaceLang: localPrefs.interfaceLang,
              defaultExplanationLang:
                localPrefs.defaultExplanationLang,
            },
          });
        }

        const remote = await loadCloudCourseState();

        mergeCloudCoursesAndPrefs(remote);
        await hydrateLearningCloudSync();
      } catch {
        // Local-first fallback remains active when offline or unconfigured.
      } finally {
        syncInFlight = false;
      }
    };

    const onOnline = () => {
      void pushLearningStateToCloud().then(() =>
        hydrateLearningCloudSync(),
      );
    };

    window.addEventListener("online", onOnline);

    const stopAuth = startAuth((event) => {
      if (event === "TOKEN_REFRESHED") return;
      void router.invalidate();

      if (event === "SIGNED_OUT") {
        lastSyncedUserId = null;
        queryClient.clear();
      } else {
        void queryClient.invalidateQueries();

        if (event === "INITIAL_SESSION" || event === "SIGNED_IN") {
          void syncCloud();
        }
      }
    });

    return () => {
      window.removeEventListener("online", onOnline);
      stopAuth();
    };
  }, [router, queryClient]);

  // Never render protected content before authentication is confirmed when Supabase is configured.
  if (authGuardRequired && !isPublicRoute && (!ready || !user)) {
    return (
      <QueryClientProvider client={queryClient}>
        <LangProvider initial={uiLang}>
          <main
            className="flex min-h-dvh items-center justify-center bg-background"
            aria-busy="true"
          >
            <div className="text-sm text-muted-foreground">
              იტვირთება...
            </div>
          </main>
          <Toaster position="top-center" />
        </LangProvider>
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <LangProvider initial={uiLang}>
        <SiteHeader />

        <div className="min-h-dvh pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(5.85rem+env(safe-area-inset-bottom))] sm:pt-[calc(3rem+env(safe-area-inset-top))] md:pb-0 lg:pt-0 lg:ps-60">
          <Outlet />
        </div>

        <BottomNav />
        <Toaster position="top-center" />
      </LangProvider>
    </QueryClientProvider>
  );
}
