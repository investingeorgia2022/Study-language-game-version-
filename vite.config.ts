// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { PluginOption } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isVercel = process.env["VERCEL"] === "1";

const vercelHeaderRouteContinuePlugin: PluginOption = {
  name: "vercel-header-route-continue",
  apply: "build",
  enforce: "post",
  buildApp: {
    order: "post",
    async handler() {
      const configPath = resolve(".vercel/output/config.json");
      let raw: string;
      try {
        raw = await readFile(configPath, "utf8");
      } catch {
        return;
      }
      const config = JSON.parse(raw) as {
        routes?: Array<Record<string, unknown>>;
      };
      if (!Array.isArray(config.routes)) return;
      let updated = false;
      for (const route of config.routes) {
        if (
          typeof route["src"] === "string" &&
          route["headers"] !== undefined &&
          route["dest"] === undefined &&
          route["status"] === undefined &&
          route["continue"] === undefined
        ) {
          route["continue"] = true;
          updated = true;
        }
      }
      if (updated) {
        await writeFile(configPath, JSON.stringify(config, null, 2));
      }
    },
  },
};

export default defineConfig({
  vite: {
    server: {
      host: "0.0.0.0",
      port: 3000,
      strictPort: true,
      allowedHosts: true,
      watch: {
        ignored: [
          "**/public/**",
          "**/drizzle/**",
          "**/supabase/**",
          "**/.aistudio/**",
          "**/.lovable/**",
          "**/.tanstack/**",
          "**/dist/**",
          "**/src/test/**",
        ],
      },
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  ...(isVercel ? { plugins: [vercelHeaderRouteContinuePlugin] } : {}),
  nitro: isVercel
    ? {
        preset: "vercel",
      }
    : {
        preset: "node-server",
        output: {
          dir: "dist",
          serverDir: "dist/server",
          publicDir: "dist/client",
        },
      },
});
