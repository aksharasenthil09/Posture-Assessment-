// Copies the MediaPipe tasks-vision WASM runtime from node_modules into
// public/mediapipe/wasm so the app can run fully offline (no CDN).
// The .wasm binaries are >10MB each, so they are gitignored and materialised
// at install/build time instead of being committed.
import { cp, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = resolve(root, "node_modules/@mediapipe/tasks-vision/wasm");
const dest = resolve(root, "public/mediapipe/wasm");

if (!existsSync(src)) {
  console.warn("[mediapipe] wasm source not found at", src);
  process.exit(0);
}

await mkdir(dest, { recursive: true });
await cp(src, dest, { recursive: true });
console.log("[mediapipe] wasm runtime copied to public/mediapipe/wasm");
