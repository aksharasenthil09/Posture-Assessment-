// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// The packaged Tauri desktop app loads `dist/client` from the local filesystem, so the
// build must emit a static SPA shell (dist/client/index.html) instead of relying on a
// server. `DESKTOP_BUILD=1 vite build` (see the `desktop:build` script) switches to that
// mode; the normal web build is unchanged.
const isDesktopBuild = process.env["DESKTOP_BUILD"] === "1";

export default defineConfig({
  nitro: isDesktopBuild ? false : undefined,
  tanstackStart: isDesktopBuild
    ? { spa: { enabled: true } }
    : {
        // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
        // nitro/vite builds from this
        server: { entry: "server" },
      },
});
