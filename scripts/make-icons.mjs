// Regenerates app icons after a color or logo change: node scripts/make-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const GREEN = "#00573f";
const mark = `<path fill="#fff" d="M32 13C32 13 19 28.5 19 38a13 13 0 0 0 26 0C45 28.5 32 13 32 13Z"/><circle cx="32" cy="38" r="5" fill="${GREEN}"/>`;
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="${GREEN}"/><rect x="4.5" y="4.5" width="55" height="55" rx="11" fill="none" stroke="#fff" stroke-width="2.5"/>${mark}</svg>`;
const fullBleed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${GREEN}"/>${mark}</svg>`;

await mkdir("public", { recursive: true });
await writeFile("src/app/icon.svg", rounded);
const png = (svg, size, file) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(file);
await Promise.all([
  png(rounded, 192, "public/icon-192.png"),
  png(rounded, 512, "public/icon-512.png"),
  png(fullBleed, 512, "public/icon-maskable-512.png"),
  png(fullBleed, 180, "src/app/apple-icon.png"),
]);
