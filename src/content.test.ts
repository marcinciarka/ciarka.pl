import { describe, expect, it } from "vitest";
import { identity, showcases, work } from "./content";
import { SITE_PATHS } from "./lib/crawlerContent";

// Standalone punctuation tokens are separators, not words.
function wordCount(...parts: string[]): number {
  return parts
    .join(" ")
    .split(/\s+/)
    .filter((t) => t.length > 0 && t !== "—" && t !== "-" && t !== "/").length;
}

describe("work entries", () => {
  it("keeps at most 5 details per entry", () => {
    for (const entry of work) {
      expect(entry.details.length, entry.company).toBeLessThanOrEqual(5);
    }
  });

  it("keeps every detail at or under 20 words", () => {
    for (const entry of work) {
      for (const d of entry.details) {
        expect(
          wordCount(d.lead, d.text),
          `${entry.company}: ${d.lead}`,
        ).toBeLessThanOrEqual(20);
      }
    }
  });

  it("gives every detail a lead anchor and an em-dash-prefixed body", () => {
    for (const entry of work) {
      for (const d of entry.details) {
        expect(d.lead.length, entry.company).toBeGreaterThan(0);
        expect(d.lead.endsWith("."), d.lead).toBe(false);
        expect(d.text.startsWith("— "), d.text).toBe(true);
      }
    }
  });

  it("keeps Supersmooth out of Experience - it is an undated side project", () => {
    expect(work.some((e) => e.company === "Supersmooth")).toBe(false);
  });

  it("names or explains every employer - no bare anonymity", () => {
    for (const entry of work) {
      expect(entry.company, "anonymous employer").not.toMatch(/unnamed/i);
    }
  });
});

describe("claims the audits found unverifiable or false", () => {
  const banned: [RegExp, string][] = [
    [/zero-dependency/i, "@chainvibe/components depends on abitype@1.2.3"],
    [/60\s*fps/i, "not guaranteeable across client devices"],
    [/billions in combined TVL/i, "borrowed scale, nothing owned"],
    [/core contributor/i, "fails the swap test - any name pastes over it"],
    [/\$300M/i, "someone else's goal, not an outcome"],
    [/Advisory backed by shipped code/i, "assertion without evidence"],
    [
      /Where the habits came from/i,
      "cover-letter register, duplicates the summary",
    ],
    [
      /\b6\s*kB/i,
      "size script exists, no limit is encoded (git analysis 2026-10)",
    ],
    [
      /Wagmi v2/i,
      "no wagmi v2 migration in git; WalletConnect v2 is what shipped",
    ],
    [/84k|84,000|17 statements/i, "commit-message figure, never measured"],
    [/aphelion/i, "internal codename; the public name is Supersmooth"],
    [
      /Dec 2025/i,
      "Supersmooth start date stays private (spec: undated side project)",
    ],
    [/1,648|48%/, "commit share dates the Supersmooth overlap"],
    [
      /risk-automation layer|can never collide/i,
      "cross-validation rules were Jakub's; Marcin extended them",
    ],
    [/Gnosis Safe iframe/i, "task-level bullet, cut per spec"],
    // Disproved by the 2026-12-01 primary-source audit
    // (job-tracker/docs/job-hunt/claims-ledger.md).
    [/11 min to about 3|11 to ~3/i, "CI runs show ~15 to ~4 min, not 11 to 3"],
    [
      /brought Morpho Blue|Morpho Blue's isolated markets/i,
      "Morpho Blue markets were mostly Piekarczyk's",
    ],
    [
      /defend itself|2\.5% clear/i,
      "2022 automation was Piekarczyk/Konowrocki's; 2.5% was a ticket slider bound",
    ],
    [
      /yield engines|brought Aave in/i,
      "Aave and stEthYield.ts were started by colleagues",
    ],
    [
      /every position (is )?held|approached \$200M|sole author/i,
      "overclaims: perps off-Safe, TVL from 2025, 1 non-Marcin auth commit",
    ],
    [
      /two (more|later) incidents|handled two more|20 minutes into/i,
      "11 Feb 2025 was the planned launch window, not an incident; incident start time is unrecorded",
    ],
  ];

  const corpus = JSON.stringify({ identity, showcases, work });

  for (const [pattern, why] of banned) {
    it(`does not contain ${pattern.source} (${why})`, () => {
      expect(corpus).not.toMatch(pattern);
    });
  }
});

describe("recruiter call to action", () => {
  it("exposes a downloadable CV", () => {
    expect(identity.cvUrl).toBe("/marcin_ciarka_cv.pdf");
  });
});

describe("showcases", () => {
  it("features jaksietumieszka", () => {
    expect(showcases[0].id).toBe("jaksietumieszka");
  });

  it("lists supersmooth as a showcase without dates", () => {
    const entry = showcases.find((s) => s.id === "supersmooth");
    expect(entry).toBeTruthy();
    expect(JSON.stringify(entry)).not.toMatch(/20\d\d/);
  });

  // Only the featured card renders media; the rest are small text blocks.
  it("gives the featured card a recording or a still - no empty media frame", () => {
    const featured = showcases[0];
    expect(!!featured.recording || !!featured.image, featured.id).toBe(true);
  });

  it("describes every still with alt text", () => {
    for (const s of showcases) {
      if (s.image) expect(s.imageAlt, s.id).toBeTruthy();
    }
  });

  it("points every case study link at a page the build emits", () => {
    for (const s of showcases) {
      if (s.caseStudyUrl) {
        expect(SITE_PATHS as readonly string[], s.id).toContain(s.caseStudyUrl);
      }
    }
  });

  // The card never renders the <video> itself, only this poster - WebKit
  // decodes no frame at preload="metadata", so a recording without a poster is
  // an empty card in Safari. Showcases.tsx skips a recording that has no
  // poster, which makes the omission silent; this is what catches it.
  it("pairs a poster with every recording", () => {
    for (const s of showcases) {
      if (s.recording) {
        expect(s.poster, s.id).toBeTruthy();
        expect(s.poster, s.id).toMatch(/^\/recordings\/.+\.webp$/);
      }
    }
  });

  // liveUrl is now optional on the type to make room for the aurora's
  // in-page modal; every other showcase still needs somewhere to link out to.
  it("explains every archived showcase with a note", () => {
    for (const s of showcases) {
      if (s.status === "archived") expect(s.note, s.id).toBeTruthy();
    }
  });

  it("keeps a liveUrl on every non-aurora showcase", () => {
    for (const s of showcases) {
      if (s.kind !== "aurora") {
        expect(s.liveUrl, s.id).toBeTruthy();
      }
    }
  });
});
