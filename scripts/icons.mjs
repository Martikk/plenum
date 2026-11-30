// Renders the app icons (PWA install, iOS home screen, notifications) from the Plenum mark. Run: node scripts/icons.mjs
import sharp from "sharp";
const mark = (pad, radius) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect x="${pad}" y="${pad}" width="${32 - 2 * pad}" height="${32 - 2 * pad}" rx="${radius}" fill="#1f5f99"/>
  <g transform="translate(16 16) scale(${(32 - 2 * pad) / 30}) translate(-16 -16)">
    <path d="M7 10h9.5a5.5 5.5 0 0 1 0 11H7" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M7 15.5h13" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".7"/>
    <path d="M22 15.5h3" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></g></svg>`;
// Maskable: full-bleed background, mark inside the 80% safe zone.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#1f5f99"/>
  <g transform="translate(16 16) scale(.62) translate(-16 -16)">
    <path d="M7 10h9.5a5.5 5.5 0 0 1 0 11H7" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M7 15.5h13" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".7"/>
    <path d="M22 15.5h3" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></g></svg>`;
// Monochrome badge for the Android status bar (white on transparent).
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <path d="M5 8h11.5a7.5 7.5 0 0 1 0 15H5" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    <path d="M5 15.5h16" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M24.5 15.5h3" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/></svg>`;
const out = (svg, size, file) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(`public/icons/${file}`);
await Promise.all([
  out(mark(1, 7), 192, "icon-192.png"), out(mark(1, 7), 512, "icon-512.png"),
  out(maskable, 512, "maskable-512.png"), out(maskable, 180, "apple-touch-icon.png"), out(badge, 96, "badge-96.png"),
]);
console.log("icons written");
