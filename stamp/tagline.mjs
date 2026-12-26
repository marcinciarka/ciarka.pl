// Writes tagline.json: the small line of text as an outline, so nothing that
// shows the stamp has to load a font. Only needed when the wording, its size
// or the font changes: `npm install && npm run tagline` in this folder.
import { readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";

const TEXT = "a ciarka.pl project";
const SIZE = 20;

const here = (path) => new URL(path, import.meta.url);
const buf = readFileSync(
  here(
    "node_modules/@fontsource/familjen-grotesk/files/familjen-grotesk-latin-700-normal.woff",
  ),
);
const font = opentype.parse(
  buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
);

// Relative whole numbers at 10x scale. The font's own path data repeats points
// and is three times as long, and this text gets copied into every project.
let x = 0;
let y = 0;
let d = "";
const r = (v) => Math.round(v * 10);
const rel = (...points) =>
  points
    .map((v, i) => v - (i % 2 ? y : x))
    .join(" ")
    .replaceAll(" -", "-");
for (const c of font.getPath(TEXT, 0, 0, SIZE).commands) {
  if (c.type === "Z") {
    d += "z";
    continue;
  }
  const [nx, ny] = [r(c.x), r(c.y)];
  if (c.type === "L" && nx === x && ny === y) continue;
  if (c.type === "M") d += `M${nx} ${ny}`;
  if (c.type === "L") d += `l${rel(nx, ny)}`;
  if (c.type === "Q") d += `q${rel(r(c.x1), r(c.y1), nx, ny)}`;
  if (c.type === "C") throw new Error("cubic curves are not handled");
  [x, y] = [nx, ny];
}
writeFileSync(
  here("tagline.json"),
  JSON.stringify({ text: TEXT, size: SIZE, d }, null, 2) + "\n",
);
console.log(`tagline.json: ${d.length} characters`);
