// Writes everything the site serves for the stamp: public/stamp/* and
// public/stamp.txt. Run with `npm run stamp` in the project root after any
// change in stamp.mjs or instructions.mjs. Needs rsvg-convert for the PNGs
// (brew install librsvg).
import { execFile } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { textFiles } from "./instructions.mjs";

const run = promisify(execFile);
const PUBLIC = fileURLToPath(new URL("../public/", import.meta.url));

rmSync(`${PUBLIC}stamp`, { recursive: true, force: true });
mkdirSync(`${PUBLIC}stamp`);
const files = textFiles();
for (const [name, text] of Object.entries(files))
  writeFileSync(PUBLIC + name, text);

// A PNG beside every still image, big enough for a 3x screen.
const queue = Object.keys(files).filter(
  (f) => /\.svg$/.test(f) && !/auto/.test(f),
);
const total = queue.length;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let f; (f = queue.shift());)
      await run("rsvg-convert", [
        "-w",
        f.includes("/mark-") ? "512" : "640",
        PUBLIC + f,
        "-o",
        PUBLIC + f.replace(".svg", ".png"),
      ]);
  }),
);
console.log(
  `${Object.keys(files).length} text files and ${total} PNGs in public/`,
);
