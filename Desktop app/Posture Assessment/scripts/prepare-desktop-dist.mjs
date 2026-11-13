// Prepares dist/client for the packaged Tauri desktop app.
// TanStack Start's SPA mode emits the static shell as `_shell.html`; Tauri loads
// `index.html` from the bundled frontend directory, so we materialise a copy.
// It also verifies the shell contains no remote (network) references, because the
// desktop application must render identically with networking disabled.
import { copyFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const clientDir = resolve(root, "dist/client");
const shell = resolve(clientDir, "_shell.html");
const index = resolve(clientDir, "index.html");

if (!existsSync(shell)) {
  console.error("[desktop] dist/client/_shell.html missing — run `DESKTOP_BUILD=1 vite build` first.");
  process.exit(1);
}

await copyFile(shell, index);

const html = await readFile(index, "utf8");
// Only render-blocking/loaded assets matter; SEO metadata (canonical, og:image)
// is inert text and never triggers a request.
const remote = [
  ...html.matchAll(/src="(?:https?:)?\/\/[^"]+"/g),
  ...html.matchAll(/rel="(?:stylesheet|icon|preload|modulepreload)"[^>]*href="(?:https?:)?\/\/[^"]+"/g),
  ...html.matchAll(/href="(?:https?:)?\/\/[^"]+"[^>]*rel="(?:stylesheet|icon|preload|modulepreload)"/g),
].map((m) => m[0]);
if (remote.length > 0) {
  console.error("[desktop] remote asset references found in index.html:\n" + remote.join("\n"));
  process.exit(1);
}

console.log("[desktop] dist/client/index.html ready (no remote asset references)");
