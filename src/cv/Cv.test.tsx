// The PDFs are binary and nobody diffs them in review, so this checks the
// HTML they're printed from: every piece of copy in content.ts reaches the
// page.
import { describe, expect, it } from "vitest";
import { variants } from "./content.ts";
import { renderCv } from "./Cv.tsx";

const strings = (v: unknown): string[] =>
  typeof v === "string"
    ? [v]
    : Object.values(v ?? {}).flatMap((x: unknown) => strings(x));

// Undo React's text escaping so copy can be compared verbatim.
const decode = (html: string) =>
  html
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&");

// Same claims content.test.ts bans from the site; the CV is a separate corpus.
const BANNED = [
  /Dec 2025/i,
  /1,648|48%/,
  /risk-automation layer|can never collide/i,
  /Gnosis Safe iframe/i,
  /Wagmi v2/i, // no wagmi v2 migration in git
  // Disproved by the primary-source audit (job-tracker/docs/job-hunt/claims-ledger.md).
  /11 to ~3 min|11 min to about 3/i,
  /approached \$200M|main contributor from 2025\b/i,
  /Sole author/i,
  /Stop-Loss automation\.?$|first Spark/i,
];

const PROJECTS: Record<string, string[]> = {
  "marcin_ciarka_cv.pdf": ["Supersmooth", "ChainVibe"],
  "marcin_ciarka_cv_nondefi.pdf": ["Supersmooth", "Jak się tu mieszka?"],
};

describe.each(variants.map((v) => [v.file, v] as const))("%s", (_, cv) => {
  const html = decode(renderCv(cv, "file:///cv/"));
  // `file` names the output PDF; it's not page copy.
  const { file: _file, ...copy } = cv;

  it("renders every string from content.ts", () => {
    const missing = strings(copy)
      .flatMap((s) => s.split("\n"))
      .filter((s) => !html.includes(s));
    expect(missing).toEqual([]);
  });

  it("renders job items as a bulleted list", () => {
    expect(html).toMatch(/<ul class="items[^"]*"><li class="item">/);
  });

  it("contains no banned claim", () => {
    const corpus = JSON.stringify(copy);
    for (const pattern of BANNED) expect(corpus).not.toMatch(pattern);
  });

  // One side project per variant, so each fits one page at 9pt body text.
  it("lists the projects chosen for this variant", () => {
    expect(cv.projects.map((p) => p.name)).toEqual(PROJECTS[cv.file]);
  });
});

it("keeps DeFi protocol names out of the non-DeFi variant", () => {
  const nondefi = variants.find(
    (v) => v.file === "marcin_ciarka_cv_nondefi.pdf",
  );
  expect(JSON.stringify(nondefi)).not.toMatch(
    /\b(Aave|Morpho|Spark|Maker|DeFi|Web3|Layer 2|L2)\b/,
  );
});
