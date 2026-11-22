// Generates the app icons from one SVG. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

// Glyph drawn on a 100x100 grid: a bold "L" with a leaf.
const glyph = (scale) => {
  const o = (100 - 100 * scale) / 2;
  return `<g transform="translate(${o} ${o}) scale(${scale})">
    <path d="M30 22 h13 v43 h27 v13 h-40 z" fill="#ffffff"/>
    <path d="M56 50 C56 34 66 24 80 22 C80 38 72 49 56 50 z" fill="#bff0d4"/>
  </g>`;
};

const svg = (scale) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="#1f7a4d"/>${glyph(scale)}</svg>`);

await mkdir("public/icons", { recursive: true });
const out = [
  ["public/icons/icon-192.png", 192, 0.9],
  ["public/icons/icon-512.png", 512, 0.9],
  ["public/icons/maskable-512.png", 512, 0.62], // keep inside the safe zone
  ["app/apple-icon.png", 180, 0.9], // iOS home-screen icon (Next adds the link tag)
  ["app/icon.png", 64, 0.9], // browser tab icon
];
for (const [file, size, scale] of out) {
  await sharp(svg(scale), { density: 300 }).resize(size, size).png().toFile(file);
  console.log("wrote", file);
}
