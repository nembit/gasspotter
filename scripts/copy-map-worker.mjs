// MapLibre runs part of its work in a separate worker file that bundlers don't pick up.
// Runs automatically before dev and build.
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("public/vendor", { recursive: true });
await copyFile("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/vendor/maplibre-gl-worker.mjs");
