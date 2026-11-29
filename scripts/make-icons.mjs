// Generates the app icons from one SVG. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

// v2 mark (docs/06): a flame over a dumbbell on the dark game background, drawn on a 100x100 grid.
const glyph = (scale) => {
  const o = (100 - 100 * scale) / 2;
  return `<g transform="translate(${o} ${o}) scale(${scale})">
    <defs><linearGradient id="f" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#FB923C"/><stop offset="1" stop-color="#FACC15"/></linearGradient></defs>
    <path d="M50 14 C58 26 70 32 70 48 C70 60 61 68 50 68 C39 68 30 60 30 48 C30 40 35 35 38 30 C40 37 44 40 47 40 C45 30 46 22 50 14 z" fill="url(#f)"/>
    <path d="M50 44 C55 50 58 53 58 58 C58 63 54 66 50 66 C46 66 42 63 42 58 C42 53 46 50 50 44 z" fill="#FFF7D6"/>
    <rect x="22" y="76" width="56" height="6" rx="3" fill="#C084FC"/>
    <rect x="14" y="70" width="9" height="18" rx="3" fill="#8B5CF6"/>
    <rect x="77" y="70" width="9" height="18" rx="3" fill="#8B5CF6"/>
    <rect x="8" y="73" width="6" height="12" rx="2" fill="#8B5CF6"/>
    <rect x="86" y="73" width="6" height="12" rx="2" fill="#8B5CF6"/>
  </g>`;
};

const svg = (scale) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="#0B0D1A"/>${glyph(scale)}</svg>`);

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
