// One-off generator for the PWA icon set. Draws a white rupee glyph on the
// app's teal brand background and writes PNGs into ./public. Re-run with
// `node scripts/gen-icons.mjs` if the design or colours change.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "public");
mkdirSync(outDir, { recursive: true });

// Brand palette (see src/styles.css).
const TEAL = [16, 145, 122]; // #10917a
const WHITE = [255, 255, 255];

// "₹" on an 8-wide x 11-tall bitmap grid (1 = ink): two top bars, a left
// vertical with the bowl, and the diagonal down-stroke.
const GLYPH = [
  [1, 1, 1, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 1, 0],
  [1, 0, 0, 0, 0, 0, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 0],
  [0, 0, 0, 0, 0, 1, 0, 0],
  [0, 0, 0, 0, 1, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 0],
  [0, 0, 1, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 0, 0, 0],
];
const GW = GLYPH[0].length;
const GH = GLYPH.length;

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

// coverage: fraction of the icon the glyph occupies (smaller for maskable so it
// sits inside the ~80% safe zone).
function makePng(size, coverage) {
  const px = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    px[i * 3] = TEAL[0];
    px[i * 3 + 1] = TEAL[1];
    px[i * 3 + 2] = TEAL[2];
  }

  const glyphH = Math.round(size * coverage);
  const cell = Math.max(1, Math.round(glyphH / GH));
  const drawH = cell * GH;
  const drawW = cell * GW;
  const offY = Math.round((size - drawH) / 2);
  const offX = Math.round((size - drawW) / 2);

  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      if (!GLYPH[gy][gx]) continue;
      for (let dy = 0; dy < cell; dy++) {
        for (let dx = 0; dx < cell; dx++) {
          const x = offX + gx * cell + dx;
          const y = offY + gy * cell + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const idx = (y * size + x) * 3;
          px[idx] = WHITE[0];
          px[idx + 1] = WHITE[1];
          px[idx + 2] = WHITE[2];
        }
      }
    }
  }

  // Add filter byte (0) at the start of each scanline.
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    px.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const targets = [
  ["pwa-192x192.png", 192, 0.55],
  ["pwa-512x512.png", 512, 0.55],
  ["maskable-512x512.png", 512, 0.42],
  ["apple-touch-icon.png", 180, 0.55],
];
for (const [name, size, coverage] of targets) {
  writeFileSync(join(outDir, name), makePng(size, coverage));
  console.log(`wrote public/${name}`);
}
