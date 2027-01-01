// Writes the files in public/vendor. Runs automatically before dev and build.
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import zipcodes from "zipcodes";

await mkdir("public/vendor", { recursive: true });

// MapLibre runs part of its work in a separate worker file that bundlers don't pick up.
await copyFile("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/vendor/maplibre-gl-worker.mjs");

// Compact place table for the site without a server. Read by src/static/zipcodes.ts.
if (process.env.NEXT_PUBLIC_STATIC_DEMO === "1") {
  const lines = Object.values(zipcodes.codes)
    .filter((z) => z.country === "US" && z.latitude && z.longitude)
    .map((z) => [z.zip, z.latitude, z.longitude, z.state, z.city].join("|"));
  await writeFile("public/vendor/zips.txt", lines.join("\n"));
}
