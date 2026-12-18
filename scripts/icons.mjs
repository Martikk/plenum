// One source for the interface, install icons, notification badge and favicon.
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
const { background, blade, colors } = JSON.parse(
  readFileSync("src/lib/brand.json", "utf8"),
);
function mark(kind = "standard") {
  const mono = kind === "badge",
    full = kind === "maskable";
  const paths = colors
    .map(
      (fill, i) =>
        `<path d="${blade}" fill="${mono ? "white" : fill}" transform="rotate(${i * 90} 16 16)"/>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${mono ? "" : `<rect width="32" height="32" rx="${full ? 0 : 8}" fill="${background}"/>`}<g transform="translate(16 16) scale(${full ? 0.92 : mono ? 1.3 : 1}) translate(-16 -16)">${paths}</g></svg>`;
}
const render = (size, kind) =>
  sharp(Buffer.from(mark(kind)), { density: 1200 })
    .resize(size, size)
    .png();
for (const [size, file, kind] of [
  [192, "icon-192"],
  [512, "icon-512"],
  [512, "maskable-512", "maskable"],
  [180, "apple-touch-icon", "maskable"],
  [96, "badge-96", "badge"],
]) {
  await render(size, kind).toFile("public/icons/" + file + ".png");
}
const png = await render(48).toBuffer();
const header = Buffer.from([
  0, 0, 1, 0, 1, 0, 48, 48, 0, 0, 1, 0, 32, 0, 0, 0, 0, 0, 22, 0, 0, 0,
]);
header.writeUInt32LE(png.length, 14);
writeFileSync("src/app/favicon.ico", Buffer.concat([header, png]));
