// Can the stamp be read? Draws it in every colour at real pixel widths and has
// OCR read it back. Run with `npm run stamp:readability` in the project
// root. It takes about 30 seconds and needs rsvg-convert and tesseract (brew install librsvg tesseract).
//
// The name is made of separate dots, and OCR looks for connected strokes, so
// the picture is softened first by a fraction of the dot spacing, which is what
// happens to it at reading distance. It is drawn at its real size before that,
// so whatever small sizes lose stays lost. Three amounts of softening are tried
// and two must give exactly "ciarka.pl". The tagline is read as it is.
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { COLOURS, CUTS, PITCH, contrast, svg } from "./stamp.mjs";

const run = promisify(execFile);
// The wordmark is not listed: it is the full cut without the tagline, so its
// name is the same drawing and is already read there.
const WIDTHS = {
  full: [100, 120, 140, 160, 208, 320],
  compact: [40, 56, 72, 96, 140, 208],
};
const SOFTEN = [0.25, 0.35, 0.45];
// Regions to read, with some of the ground around them.
const NAME = [-10, -10, 295.6, 94]; // the dots of the full cut
const LINE = [-10, 84, 295.6, 34]; // its tagline
const around = ([x, y, w, h]) => [x - 10, y - 10, w + 20, h + 20];
let id = 0;

// Reads one region of an SVG drawn `width` pixels wide.
async function read(dir, source, cutBox, region, width, soften, ground) {
  const f = join(dir, String(id++));
  const scale = width / cutBox[2];
  const [w, h] = [region[2] * scale, region[3] * scale].map(Math.round);
  writeFileSync(
    `${f}.svg`,
    source.replace(
      /viewBox="[^"]+" width="[^"]+" height="[^"]+"/,
      `viewBox="${region.join(" ")}" width="${w}" height="${h}"`,
    ),
  );
  await run("rsvg-convert", ["-b", ground, `${f}.svg`, "-o", `${f}.png`]);
  const k = 1000 / w;
  const dark = contrast(ground, "#fff") > contrast(ground, "#000");
  const filter = [
    `<feColorMatrix type="saturate" values="0"/>`, // must not depend on hue
    dark &&
      `<feColorMatrix values="-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0"/>`,
    soften && `<feGaussianBlur stdDeviation="${PITCH * scale * soften}"/>`,
  ]
    .filter(Boolean)
    .join("");
  writeFileSync(
    `${f}b.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w * k}" height="${h * k}" viewBox="0 0 ${w} ${h}"><filter id="f" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">${filter}</filter><image width="${w}" height="${h}" filter="url(#f)" xlink:href="data:image/png;base64,${readFileSync(`${f}.png`).toString("base64")}"/></svg>`,
  );
  await run("rsvg-convert", [`${f}b.svg`, "-o", `${f}b.png`]);
  const { stdout } = await run("tesseract", [`${f}b.png`, "-", "--psm", "7"], {
    env: { ...process.env, OMP_THREAD_LIMIT: "1" },
    timeout: 20_000,
  });
  return stdout.trim();
}

export async function measure(jobs) {
  const dir = mkdtempSync(join(tmpdir(), "stamp-"));
  const results = [];
  const queue = [...jobs];
  try {
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let job; (job = queue.shift());) {
          const {
            cut,
            colour,
            width,
            source,
            box,
            name = around(box),
            line,
          } = job;
          const { ground } = COLOURS[colour];
          const reads = [];
          for (const s of SOFTEN)
            reads.push(await read(dir, source, box, name, width, s, ground));
          const nameOk =
            reads.filter((r) => r.toLowerCase() === "ciarka.pl").length >= 2;
          const tagline = line
            ? await read(dir, source, box, line, width, 0, ground)
            : null;
          const lineOk = line
            ? tagline.toLowerCase() === "a ciarka.pl project"
            : null;
          results.push({ cut, colour, width, nameOk, lineOk, reads, tagline });
        }
      }),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return results;
}

export function table(results) {
  const cuts = [...new Set(results.map((r) => r.cut))];
  for (const cut of cuts) {
    const rows = results.filter((r) => r.cut === cut);
    const widths = [...new Set(rows.map((r) => r.width))].sort((a, b) => a - b);
    console.log(
      `\n${cut.padEnd(9)}${widths.map((w) => `${w}px`.padStart(8)).join("")}`,
    );
    for (const colour of [...new Set(rows.map((r) => r.colour))])
      console.log(
        colour.padEnd(9) +
          widths
            .map((w) => {
              const r = rows.find((q) => q.colour === colour && q.width === w);
              const line =
                r.lineOk === null ? "" : r.lineOk ? "+line" : "-line";
              return `${r.nameOk ? "ok" : "no"}${line}`.padStart(8);
            })
            .join(""),
      );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const jobs = Object.entries(WIDTHS).flatMap(([cut, widths]) =>
    Object.keys(COLOURS).flatMap((colour) =>
      widths.map((width) => ({
        cut,
        colour,
        width,
        source: svg({ cut, colour }),
        box: CUTS[cut].box,
        ...(cut === "full" && { name: NAME, line: LINE }),
      })),
    ),
  );
  const results = await measure(jobs);
  table(results);
  // A width counts only if it and every larger one is read in all colours.
  const failed = [];
  for (const cut of Object.keys(WIDTHS)) {
    const bad = results.filter(
      (r) =>
        r.cut === cut &&
        r.width >= CUTS[cut].minWidth &&
        !(r.nameOk && r.lineOk !== false),
    );
    failed.push(...bad);
  }
  for (const f of failed)
    console.log(
      `\nFAIL ${f.cut} ${f.colour} ${f.width}px:`,
      f.reads,
      f.tagline,
    );
  console.log(
    `\n${failed.length ? `${failed.length} failures` : "all readable"} at the advertised minimum widths (${Object.entries(
      CUTS,
    )
      .map(([k, v]) => `${k} ${v.minWidth}px`)
      .join(", ")})`,
  );
  process.exitCode = failed.length ? 1 : 0;
}
