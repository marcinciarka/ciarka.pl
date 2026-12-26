// What can go wrong without anyone noticing: the served files drifting from the
// source, a colour nobody can read, and dots that merge while they move.
// Reading the stamp back with OCR is `npm run stamp:readability`, which needs
// tools CI does not have.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderLlmsTxt } from "../src/lib/crawlerContent.ts";
import { contactLinks, identity, showcases, work } from "../src/content.ts";
import { textFiles } from "./instructions.mjs";
import { BUMP, COLOURS, CSS, PEAK, PITCH, contrast } from "./stamp.mjs";

const PUBLIC = new URL("../public/", import.meta.url);
const files = textFiles();

describe("served files", () => {
  // Fails after an edit in stamp/ that was not followed by `npm run stamp`.
  it.each(Object.keys(files))("%s is current", (name) => {
    expect(readFileSync(new URL(name, PUBLIC), "utf8")).toBe(files[name]);
  });

  it("has a PNG for every fixed-colour SVG and nothing left over", () => {
    const svgs = Object.keys(files).filter((f) => f.endsWith(".svg"));
    const pngs = svgs
      .filter((f) => !f.includes("auto"))
      .map((f) => f.replace(".svg", ".png"));
    const expected = [...Object.keys(files), ...pngs]
      .filter((f) => f.startsWith("stamp/"))
      .map((f) => f.slice("stamp/".length));
    expect(readdirSync(new URL("stamp/", PUBLIC)).sort()).toEqual(
      expected.sort(),
    );
  });

  it("serves every file the instructions link to", () => {
    const urls = files["stamp.txt"].match(/ciarka\.pl\/stamp\/[\w.-]+/g);
    expect(urls.length).toBeGreaterThan(2);
    for (const url of urls)
      expect(existsSync(new URL(url.replace("ciarka.pl/", ""), PUBLIC))).toBe(
        true,
      );
  });

  it("carries the exact component in stamp.txt, linked from llms.txt", () => {
    expect(files["stamp.txt"]).toContain(files["stamp/CiarkaStamp.tsx"]);
    const stats = { commits: 1, pullRequests: 1 };
    expect(
      renderLlmsTxt({ identity, work, showcases, contactLinks, stats }),
    ).toContain("https://ciarka.pl/stamp.txt");
  });
});

describe("colours", () => {
  it.each(Object.entries(COLOURS))("%s has enough contrast", (_, c) => {
    expect(contrast(c.ground, c.dots)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.ground, c.text)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("motion", () => {
  it("never grows a dot past its neighbour", () => {
    const sizes = [...CSS.matchAll(/stroke-width: ([\d.]+)px/g)].map(
      (m) => +m[1],
    );
    expect(sizes.length).toBeGreaterThan(3);
    expect(Math.max(BUMP, PEAK, ...sizes)).toBeLessThanOrEqual(PITCH);
  });
});
